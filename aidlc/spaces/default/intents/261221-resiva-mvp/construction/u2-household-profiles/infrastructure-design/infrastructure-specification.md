# U2 u2-household-profiles — 基础设施规格（Infrastructure Specification）

依据：`construction/u2-household-profiles/nfr-design/`（performance-design.md、security-design.md、logical-components.md）、`construction/u2-household-profiles/functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`，以及 U1 已建立的基础设施（本地 IndexedDB、Service Worker、GitHub Actions CI）。

U2 不新增任何服务器、云资源或外部服务。唯一的基础设施变化是本地数据库的数据格式升级。

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| 计算模型 | 不变：全部在用户浏览器中运行 | U1 |
| 网络 | 不变：不新增网络请求 | security-design 7 |
| 存储 | IndexedDB 数据库 `resiva` 从版本 1 升到版本 2，新增三张表 | performance-design 4、functional-spec 第 5 节 |
| 环境 | 不变：本地开发、本地预览、CI | U1 |
| 基础设施即代码 | 升级步骤写在 `packages/persistence/src/migrations/`，随代码版本控制 | NFR10 |
| 资源规模 | 不适用 | — |

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| IndexedDB（浏览器） | database | 版本 2 新增 `ruleExceptions: 'id, profileId'`、`exclusionPeriods: 'id, profileId'`、`documents: 'id, profileId'`；不写 upgrade 函数，已有数据不变 | 升级被其他窗口阻塞时显示等待提示；旧窗口提示刷新 |
| Service Worker | cdn（本地缓存） | 不变；新版本按 U1 的方式在后台下载、下次打开生效 | 新版本首次启动时执行版本 2 升级 |
| GitHub Actions | CI | 不变；U2 的测试自动纳入 `npm run verify` | 见 `cicd-pipeline.md` |

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| IndexedDB 数据库 `resiva` 版本 2 的三张新表 | U2 | U4（计算读取例外、排除期、证件）、U6（备份和恢复）、U3、U5（删除人员时同一事务） | 只能经 `packages/persistence` 访问；以后的单元新增表时继续递增版本号 |
| `saveTrip` 和 `applyTripChange` 中的归档检查（V10） | U2 | U3、U5、U7 | 检查函数在 `packages/domain`，所有出行写入都经过它 |

## Sources

- `construction/u2-household-profiles/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u2-household-profiles/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
