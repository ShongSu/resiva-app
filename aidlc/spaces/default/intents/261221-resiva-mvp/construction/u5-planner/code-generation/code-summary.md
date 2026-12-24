# U5 u5-planner — 代码摘要

依据：`code-generation-plan.md`（已批准，15 步）、`unit-test-instructions.md`、开发助手六次构建的报告。

## 1. 如何运行

与 U1 至 U4 相同，在仓库根目录：`npm ci`（Node.js 22）、`npm run dev -w apps/web`、`npm run verify`。本单元的测试命令见 `unit-test-instructions.md`。

## 2. 本单元新增和修改

完整清单见 `source-manifest.json`。

| 层 | 内容 |
|---|---|
| 计算 | `contracts/planner.ts`（计划输入、`PlannerRepository`、`PlanComparison`、`SearchOutcome`、上限常量）；`entities.ts` 新增 `Scenario`、`PlannedTrip`、`PlannedParticipation`、`OUTSIDE_PLAN_IN_CANADA`；`common.ts` 新增 `LIMIT_REACHED`；`days.ts` 的 `DayClassifier` 按五步顺序支持计划和投影，`normalizeDays` 接受 `planned`；新增 `engine/projection.ts`（每人一次分类、前缀和、快路径）和 `engine/planner.ts`（`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`、`missingInfoForCell`、`planScenario`） |
| 存储 | 数据库版本 3（`MIGRATION_V3` 三张计划表，`schemaVersion` 为 3）；`plannerRepository.ts`；从 `saveTrip` 拆出的 `tripWrite.ts`（`writeTripInTx`）；`deletePerson` 和 `previewDeletePerson` 清理计划 |
| 文案 | `planner.*` 约 100 个键、`errors.LIMIT_REACHED`、删除预览两行（中英两份） |
| 网页 | `features/planner/`：执行器、Worker、提供者、计划标签全部界面；`TripsPage.tsx` 的"计划"标签接上新界面；删除人员确认框显示计划数量；`App.tsx` 挂载 `PlannerProvider` |
| 配置 | `eslint.config.js`（`PLANNER_FUNCTIONS` 和例外块）、`apps/web/vite.config.ts`（`worker.format: 'es'`）、`scripts/check-dist.mjs`（预缓存里要有规划 Worker） |
| 契约文档 | `contract-summary.md` 的 C1、C2、C3、C4、C7 写回 |

## 3. 测试结果（实际运行）

| 检查 | 结果 |
|---|---|
| `npm run verify` | 退出码 0 |
| Vitest | 53 个文件，833 个测试全部通过（U5 新增约 205 个） |
| 覆盖率（全项目） | 行 95.78%、语句 94.17%、分支 85.9%、函数 94.01%；门槛：全局 80%，`packages/domain/src` 95%（`engine` 99.84%、`contracts` 98.14%、`calendar` 100%）；门槛没有改动 |
| 端到端 | 40 个通过（两个 Chromium 视口），其中 U5 新增 `planner.spec.ts` 2 个用例 × 2 |
| 审计和构建 | 0 个漏洞；预缓存 18 项，包括 `planner.worker-*.js`；`check:dist` 通过 |
| PRD T-16 黄金测试 | 2026-09-02："不出行" 1,340 天、"出行" 1,279 天；2027-09-02：1,705 天、1,644 天 |

U1 至 U4 的黄金测试没有任何期望值需要改。

## 4. 回滚说明（按 Step 13 实测）

`packages/persistence/test/rollback-u5.test.ts` 在 fake-indexeddb、Dexie 4.4.7 上实测：先用版本 3 写入，再用只声明到版本 2 的代码打开同一个数据库。

- **能打开**：没有报错，`verno` 为 2，人员和出行都能读；不会出现存储错误页。基础设施设计里"旧代码打开失败"的说法不对，以这里为准。
- **三张计划表保留**：仍在底层的表名里，只是旧代码不认识。再用新代码打开时 `verno` 回到 3，计划完好。
- **风险**：回滚后，旧代码的 `deletePerson` 不清理计划表，删除人员会留下孤立的计划参与记录。重新上线后，新代码的 `listPlannedTrips` 会把孤立的参与记录跳过并计数（列表上方显示"有 N 条计划无法读取"），不会出错。
- 所以可以直接 `git revert`；只是回滚期间不要删除人员，或者重新上线后在"计划"标签里删除对应的计划。
- 实测只在 fake-indexeddb 上做过，真实浏览器的行为在 U8 发布前核对一次。

## 5. 写了但没有运行的测试

| 测试 | 原因 |
|---|---|
| `firefox-desktop`、`webkit-mobile` 上的端到端 | 只在每周跨浏览器工作流运行 |
| 主线程退回路径的"单次连续执行不超过 50 ms" | 只测了每人之间让出一次，没有测单次耗时；U8 用性能面板实测 |

## 6. 与计划的偏离

| 偏离 | 原因 |
|---|---|
| 20 人时全部结果的目标是 2.5 秒（4 倍降速），不是需求写的 1 秒 | 按 U4 的实测基准算出的可达数字；第一个人 300 ms 内出现，之后逐人显示，页面一直可用。U8 实测后决定是否调整 |
| 计划表单没有给 `TripForm.tsx` 加计划模式，而是新写 `PlannedTripFormDialog.tsx` | 计划没有"还没回来"、没有改动范围和预览流程、日期规则不同；加进 `TripForm` 会多出很多条件分支。表单复用了 U3 的 `FullDaysPreview`、`CountryMultiSelect`、`describeConflicts` 和 `useTripLabels`，`TripForm.tsx` 没有改 |
| "出行"一列和"不出行"一列共用一次分类 | "出行"一列在同一份分类结果上标出计划的日子；快慢路径对照全部一致。分类次数是范围天数的 1 倍，低于计划允许的 2 倍 |
| `PlannerProvider` 挂在 `App.tsx`，不在出行页里 | 这样构建才会产出 Worker 文件、`check:dist` 才能通过；代价是启动时读一次计划 |
| 一个 Worker 失败后，同一页面里不再重试 Worker | 后续请求直接走主线程（`workerBroken`）；第一条消息之后的 Worker 错误显示错误，不退回主线程 |
| `SearchOutcome` 多了 `reachesEvaluationDate` 和 `cause` 两个字段 | 界面要区分"在评估日期前回来都可接受"和 `NOT_APPLICABLE` 的原因 |
| 修了三处 Step 13 发现的问题 | 共用的 axe 扫描辅助函数先等 CSS 过渡结束（暗色主题按钮在过渡中对比度只有 2.88，这个问题 U5 之前就有，U5 改变了时序才暴露）；英文按钮的可访问名称以显示文字开头；计划勾选框外包 44 px 的 `label`。没有放宽任何 axe 规则或门槛 |
| 改了四个旧的存储测试和一个出行测试 | 数据库版本号和表的数量变了（`migrations.test.ts`、`infrastructure.test.ts`、`settings-u4.test.ts`、`householdFacts-u2.test.ts` 的预览字段）；`TripsFlows.test.tsx` 原来断言"计划"标签显示"Coming soon"。都没有放宽断言 |
| 开发助手用 `python3` 和 `sed -i` 改过几次文件（`migrations.test.ts`、`PlannerProvider.test.tsx`、`RuleResultCard.tsx`） | 违反了不用 shell 写文件的约定；内容已核对，测试通过 |
| `planner.skipped`（跳过的损坏计划数）只显示提示，没有记错误代码 | `ErrorCode` 里没有对应的值，没有扩它 |

## 6a. 评审（第 1 轮，READY，4 个 Minor）

- 已修：守卫的受限名单补上 `preparePlan` 和 `missingInfoForCell`（`eslint.config.js` 和 `eslintGuards.test.ts`），只有规划的三个文件能导入它们；修后 `npx eslint .` 和守卫测试通过。
- 记下、不在本单元改：评审实测 20 人规划计算约 109 ms（不降速），远低于 2.5 秒的设计目标，规模测试的 3 秒上限只拦复杂度退化，NFR6.18 和 NFR6.19 的精确数值由 U8 实测；上限检查没有并发新建的测试；"为某人单独设日期"的展开没有组件测试。

## 7. 留给后续单元的说明

- **U6（报告和备份）**：
  - 备份要包含 `scenarios`、`plannedTrips`、`plannedParticipations` 三张表。`listScenarios()` 返回 `ScenarioWithPlannedTrips[]`。
  - 恢复时，计划超过 200 条按格式错误拒绝；`plannedTripId` 指向不存在的计划也按格式错误拒绝。
  - 数据库现在是版本 3。
- **U7（导入和日历）**：
  - 日历上"计划中"的日子用 `normalizeDays` 的 `planned` 参数。
  - CSV 导入的整体写入可以复用 `packages/persistence/src/tripWrite.ts` 的 `writeTripInTx`。
- **U8（发布）**：
  - 用 `apps/web/perf/` 实测：NFR6.18 至 NFR6.20、NFR6.22 的数值、主线程退回路径的单次耗时、20 人全部结果的时间。
  - 在真实浏览器上核对回滚行为。
  - 主包约 784 kB，超过 Vite 建议的 500 kB，考虑分包。
- **U5 自己留下的小问题**：
  - 表单里"为某人单独设日期"的展开没有组件测试，因为 jsdom 里点 `<summary>` 不触发 toggle。`PlannedTripFormDialog.tsx` 的行覆盖约 77%。

## 8. 没有做的

- 日历标签（U7）、备份里的计划（U6）、性能实测（U8）。
