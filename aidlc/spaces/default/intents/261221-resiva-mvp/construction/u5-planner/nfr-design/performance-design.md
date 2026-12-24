# U5 u5-planner — 性能设计（Performance Design）

依据：本单元 `nfr-requirements/performance-requirements.md`（NFR5.5、NFR6.18 至 NFR6.22、NFR7.5）、`nfr-requirements/security-requirements.md`、`nfr-requirements/tech-stack-decisions.md`（NFR9.4、NFR10.6）、`functional-design/functional-spec.md`（第 3、5、6 节）、`inception/contract-design/contract-summary.md`（C2、C4）。上一阶段评审记下的待解决点（对比目标与 U4 基准不符、复杂度只能靠耗时验证、对比本身也会占用主线程、多人搜索的总时间）在本文件里给出设计。

## 1. 为什么不能直接调用现有规则函数

U4 的基准：一个人、一个评估日期、两条规则，4 倍降速下约 40 ms，其中包括对整份快照的 zod 校验。对比最多是 20 人 × 3 个日期 × 2 列 = 120 次这样的计算，约 4.8 秒；最早达标日期逐日搜五年，每人约 1,826 × 2 次，几十秒。所以规划不走公开的 `evaluate*` 入口，改用下面的"一次分类、前缀和取数"。

## 2. 一次分类、前缀和取数（NFR6.18、NFR6.19）

对每个人、每一列（"不出行"一列，"出行"一列），只做一次逐日分类：

1. **快照只解析一次**：规划入口先用 zod 校验快照和计划一次，之后的内部函数接收已校验的对象，不再校验（公开的 `evaluate*` 保持原样，供总览使用）。
2. **分类范围**：从"今天前五年"到"今天后五年"（约 3,653 天），覆盖全部评估日期（最多到今天后五年）的窗口，也覆盖最早达标搜索的全部候选日期。分类沿用 `scanWindow` 的 `DayClassifier` 和游标，按 functional-spec 第 3 节的判断顺序加上 `planned` 和 `projection`。
3. **前缀和数组**：分类时为每条规则建整数前缀和：PR 的"计入天数""未知天数"；入籍的"PR 期间计入半天""PR 之前计入半天""PR 期间未知""PR 之前未知""排除天数"。任意窗口 [a, b] 的各项数量 = `prefix[b] - prefix[a-1]`，O(1)。
4. **判断**：取出的数量交给现有的 `decide`（同一个函数，不复制规则），首五年的"剩余天数"、入籍 730 个半天封顶和"最好情况"都按 U4 的公式从这些数量算出。
5. **只在需要时生成完整结果**：对比表和搜索只要状态和数量。某一格是 `needs-review` 或 `cannot-calculate`、需要显示缺失信息时，才对那一格调用内部的完整计算（不校验的那条路径）取 `missingInfo`。

每人两次分类，约 2 × 3,653 天。按 U4 的每天成本估算，4 倍降速下每人约 50 到 80 ms，20 人约 1 到 1.6 秒。

### 2.1 最早达标日期

在"出行"一列的前缀和上，从明天起逐日取状态（每天 O(1)），按 functional-spec 第 6.1 节的表停止。每人每条规则最多 1,826 次 O(1) 取数。

### 2.2 最晚返回日期

只有一条计划时计算。对第一个评估日期 E 的窗口，在"不出行"一列的前缀和上，把计划延长到返回日 r 新增的整天在外日子（[离开日 + 1, r - 1] 与窗口的交集）从"计入"和"未知"里扣掉。在外天数随 r 单调增加，结果只会变差，所以对 r 做二分查找，每次 O(1)。

### 2.3 可验证的复杂度指标（NFR6.19）

- 分类函数有一个只在测试里打开的计数器。测试断言：一个人做完对比、最早达标和最晚返回，逐日分类调用次数不超过 2 × 分类范围的天数（约 7,306）。搜索天数增加时，计数不变。
- **参考实现对照**：测试里用逐日调用完整规则函数的慢实现，在固定夹具和随机生成的 200 组小数据上，逐项比较快路径的状态、已计入天数、未知天数，必须完全相同。PRD T-16 和规格的 T1 至 T20 都同时跑快慢两条路径。

## 3. 后台线程（NFR6.20、NFR9.4）

- 规划计算放在一个模块 Web Worker（`apps/web/src/features/planner/planner.worker.ts`，`new Worker(new URL(...), { type: 'module' })`），对比和搜索都在里面算，主线程只发送请求、接收结果。主线程上不做任何规划计算，"勾选后 200 ms 内有反应"对对比和搜索都成立。
- **退回路径**：创建 Worker 失败时（例如浏览器不支持模块 worker），同一套任务在主线程上逐人执行，每算完一个人用 `setTimeout(0)` 让出一次，单次连续执行控制在 50 ms 以内。两条路径调用同一个纯函数，结果相同（单元测试对照）。
- 发给 Worker 的是已经读出的快照、计划和 `knownThrough`（结构化克隆），Worker 不访问 IndexedDB，也不读系统时间。

## 4. 请求、逐人出结果和作废（NFR6.18、NFR6.21）

- 每次勾选、评估日期或数据变化都生成一个新的请求号。界面只接受最新请求号的消息。旧请求在 Worker 里每算完一个人检查一次是否已作废，作废就停止。
- **逐人出结果**：Worker 按受影响的人的顺序，每算完一个人就发一条消息，内容是这个人的对比、最早达标和最晚返回。界面先显示已到达的人，其余的人显示"正在计算"。
- **调整后的目标**（对上游 NFR6.18、NFR6.19 的细化，U8 实测后再定）：
  - 第一个人的完整结果在 300 ms 内出现。
  - 6 人以内的家庭，全部结果在 1 秒内出现，即原目标。
  - 20 人时全部结果在 2.5 秒内出现，逐人显示。
  - 以上都按 4 倍降速的 Chromium 计。CI 基准：不降速的 Node 里，20 人的全部纯计算少于 1 秒。
  - 偏离说明：20 人时总时间超过需求写的 1 秒，但第一个人在 300 ms 内出现，之后逐人显示，页面一直可用。这是按 U4 的实测基准算出的可达数字，原样记在 U8 的实测清单里。
- 规划提供者监听 `DataChanged`：任何事实或计划变化都让当前请求作废并重新发起。

## 5. 列表和界面（NFR6.22、NFR5.5、NFR7.5）

- 计划列表一次取全部计划（最多 200 条），按 functional-spec 第 4 节排序后渲染。分页或虚拟滚动沿用 NFR6.13，由 U8 统一决定。
- 对比表在宽度小于 640 px 时改为每人一块的纵向排列（每个评估日期一组"不出行 / 出行 / 差值"），不出现横向滚动。
- 上限检查放在 `savePlannedTrip` 的同一个 Dexie 事务里：只在新建时计数，编辑不受限（security-design NFR2.17）。勾选框在已勾选 10 条时其余不可用，并说明原因。

## Sources

- `construction/u5-planner/nfr-requirements/performance-requirements.md`、`security-requirements.md`、`tech-stack-decisions.md`
- `construction/u5-planner/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C2、C4
- `construction/u5-planner/nfr-requirements/reviews/review-01.md` 的待解决点

## Assumptions & Open Questions

None.
