# U1 u1-walking-skeleton — 性能设计（Performance Design）

依据：`construction/u1-walking-skeleton/nfr-requirements/performance-requirements.md`（NFR5.1、NFR6.1 至 NFR6.5、NFR7.1）、`tech-stack-decisions.md`（NFR4.1、NFR8.1、NFR9.1、NFR11.1、NFR13.1、NFR14.1）、`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C2、C3）、本阶段 Q3、Q4。

## 1. 计算算法（NFR6.1、NFR6.3）

PR 计算对一个人只遍历一次计算范围（最多约 1,827 天）：

1. 把出行、覆盖区间、PR 身份区间都换成整数天数区间（日历日工具），各自按开始日排序。
2. 把覆盖区间合并成不重叠的区间；把出行换成"整天在外"区间（离开 + 1 到返回 − 1）。
3. 用三个指针同时扫描计算范围，逐日判断状态并累计合格天数、未知天数，同时记录未知区间的起止。

复杂度为 O(天数 + 记录数 × log 记录数)。对一个人五年、1,000 次出行，预计远低于 250 ms；实际数值在 U8 实测（NFR 需求 Q5）。

`countFullDaysAbroad` 只做两个整数相减（NFR6.5）。

## 2. 计算缓存（NFR6.4）

- 计算缓存放在 `apps/web` 的一个 React Context 里：键是"人员 id + 评估日 + 规则版本"，值是 `RuleEvaluation`。
- 订阅 `DataChanged`：只删除 `profileIds` 中人员的缓存条目；`kind` 为 `settings` 时不影响 PR 结果（U1 的 PR 计算不读设置）。
- 改"计算到"日期只会用新键计算当前人员，旧键留在缓存里，切回原日期时直接用。缓存只在内存中，刷新页面后清空。

## 3. 首屏和加载（NFR6.2）

- 各区域页面用 `React.lazy` 按路由拆分；首屏只加载外壳、总览和计算包。
- Service Worker 预缓存全部应用文件，第二次打开不依赖网络。
- 打开总览时只读取当前人员的快照（`getPersonSnapshot`），不读取全部人员的数据。

## 4. 响应式和交互（NFR5.1、NFR4.1）

- 用 Tailwind 的断点：小于 1024 px 底部导航，达到或超过 1024 px 侧栏；按钮和可点区域最小 44×44 px。
- 计算中显示骨架占位，不阻塞整页。
- Playwright 在 360 px 和 1280 px 两种宽度下跑 U1 的端到端流程，并用 axe 扫描每个页面。

## 5. 规模测试数据（NFR7.1）

- `packages/test-fixtures` 提供一个确定性的数据生成函数：输入人数、每人出行数、年数和固定的随机种子，生成虚构人员和不重叠的出行。
- U1 用"1 人、1,000 次出行、10 年"的数据跑一次正确性测试（结果与逐日暴力计算的参考实现一致）；20 人的完整规模在 U8 实测。

## 6. 应用更新（Q4）

- vite-plugin-pwa 设为 `registerType: 'autoUpdate'`：新版本在后台下载，下次打开应用时生效，不弹提示。
- 新版本启动时，Dexie 按数据格式版本号依次执行升级步骤；任何一步失败，整个升级事务回滚，原有数据不变，整页显示"无法升级本地数据"，附"重试"（functional-spec WF7、契约 C7）。

## 7. 其他技术栈要求的设计

| ID | 设计 |
|---|---|
| NFR8.1 | 每个存储接口方法内部用一个 Dexie 事务（`db.transaction('rw', ...)`）完成全部写入；抛错时 Dexie 自动回滚；方法把错误包装成 `StorageFailure` 再抛出；不重试 |
| NFR9.1 | Vite 的 `build.target` 按支持的浏览器设置；Playwright 配置 Chromium、Firefox、WebKit 三个项目 |
| NFR11.1 | 文案键放在 `packages/i18n/src/en-CA.json` 和 `zh-Hans.json`；一个单元测试比较两份文件的键完全相同 |
| NFR13.1 | 计算函数只接收参数，不读系统时间；"今天"由 `apps/web` 读取设备当地日期后换算成 ISO 日期传入 |
| NFR14.1 | Vitest 覆盖率用 v8，阈值 `lines: 80`，在根目录统一配置，CI 中低于阈值即失败；黄金测试 G1 至 G19 放在 `packages/domain/test/golden/` |

## Sources

- `construction/u1-walking-skeleton/nfr-requirements/performance-requirements.md`
- `construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`
- `construction/u1-walking-skeleton/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
- [Q4] 后台自动更新

## Assumptions & Open Questions

None.
