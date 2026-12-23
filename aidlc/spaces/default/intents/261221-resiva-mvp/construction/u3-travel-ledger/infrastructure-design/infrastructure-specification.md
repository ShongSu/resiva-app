# U3 u3-travel-ledger — 基础设施规格（Infrastructure Specification）

依据：`construction/u3-travel-ledger/nfr-design/`（performance-design.md、security-design.md、logical-components.md）、`construction/u3-travel-ledger/functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`，以及 U1、U2 已建立的基础设施（本地 IndexedDB 版本 2、Service Worker、GitHub Actions CI）。

U3 不新增任何服务器、云资源或外部服务，**也不改本地数据库的数据格式**：没有新表、没有新索引、不递增版本号。`trips` 和 `tripParticipations` 已有 U1 建立的 `tripId`、`profileId` 索引，足够 `listTrips` 的批量取数（性能设计第 1 节）。

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| 计算模型 | 不变：全部在用户浏览器中运行 | U1 |
| 网络 | 不变：不新增网络请求；国家名称来自设备自带的 `Intl.DisplayNames` | security-design 7 |
| 存储 | IndexedDB 数据库 `resiva` 保持版本 2，不新增表和索引 | performance-design 1 |
| 环境 | 不变：本地开发、本地预览、CI | U1 |
| 基础设施即代码 | 不适用（没有新资源）；代码侧的配置改动见下 | — |
| 资源规模 | 不适用 | — |

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| IndexedDB（浏览器） | database | 不变（版本 2）；`listTrips` 用 `profileId` 索引取候选参与记录，用 `tripId` 索引（`anyOf`）批量取同一批出行的全部参与记录 | "全部家人"没有可用索引，全表读取，规模见 NFR7.3 |
| Service Worker | cdn（本地缓存） | 不变；预缓存清单随构建自动包含 U3 新增的文件 | 新增文件仍不跨域，`check:dist` 照常检查 |
| GitHub Actions | CI | 不变（`ci.yml` 和 `cross-browser.yml` 不改）；U3 的测试自动纳入 `npm run verify` | 见 `cicd-pipeline.md` |

## 代码侧的配置改动（不是基础设施，但属于仓库级配置，列在这里便于审阅）

| 文件 | 改动 | 原因 |
|---|---|---|
| `eslint.config.js` | 把"禁止 `Date.now()` 和 `new Date()`"的规则范围从 `packages/domain` 扩展到 `packages/persistence/src` | NFR13.3 |
| `vitest.config.ts` | `coverage.thresholds` 为 `packages/domain/src/**` 增加 95% 的行覆盖门槛；全局 80% 不变 | NFR14.3 |
| `packages/ui` 的 `DialogContent` | 新增 `dismissible` 属性 | NFR 设计第 6 节 |

这些改动都是计划中写明的，不是为了让某一步通过而降低阈值；它们在代码生成计划里各占一个明确的步骤，并在 `code-summary.md` 中记录。

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| `trips` 和 `tripParticipations` 两张表及 `TripChange`、`listTrips` 接口 | U1 建表，U3 扩充接口 | U4（计算读取参与记录）、U5（计划参与记录清理）、U6（备份）、U7（CSV 导入写入出行） | 只能经 `packages/persistence` 访问；U7 导入时复用 `packages/domain` 里 `saveTrip` 使用的校验函数；`saveTrip` 每次调用一个事务，不能逐行调用来做整个 CSV 的"全部成功或全部不写"，也看不到同一个文件里各行之间的重叠。U7 需要的"整批校验加整批一个事务写入"的新入口（例如批量保存方法）由 U7 的功能设计提出并写入契约，U3 不预先做 |
| `planTripChange`、`computeTripBasis`、国家代码清单、归档检查（只检查新加入的参与人） | U3 | U5（计划出行）、U7（CSV 导入的国家代码校验） | 在 `packages/domain`，不依赖存储和界面 |

事务和索引说明：`saveTrip` 和 `applyTripChange` 的事务范围是 `trips`、`tripParticipations`、`people`，先校验后写入；`previewTripChange` 是同样范围的只读事务，按 `profileId` 索引取每个受影响的人的其他参与记录、按 `tripId` 索引取这次出行的参与记录，不扫描全表。
| `packages/ui` 的 `DialogContent` 的 `dismissible` 属性 | U3 | 之后所有使用对话框的单元 | 默认 `true`，不影响已有对话框 |

## Sources

- `construction/u3-travel-ledger/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u3-travel-ledger/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
