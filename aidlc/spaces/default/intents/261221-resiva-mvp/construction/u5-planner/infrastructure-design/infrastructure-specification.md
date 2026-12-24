# U5 u5-planner — 基础设施规格（Infrastructure Specification）

依据：`construction/u5-planner/nfr-design/`（performance-design.md、security-design.md、logical-components.md）、`functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`，以及 U1 至 U4 已建立的基础设施（本地 IndexedDB 版本 2、Service Worker 预缓存、CSP、GitHub Actions CI）。

U5 不新增任何服务器、云资源或外部服务。新增的是：本地数据库升到版本 3（三张计划表），以及一个随应用打包的 Web Worker。

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| 计算模型 | 全部在用户浏览器中运行；总览计算不变（主线程同步纯函数）；规划计算放在同源的模块 Web Worker 里，Worker 创建失败时在主线程逐人计算并让出 | performance-design 第 3 节 |
| 网络 | 不新增网络请求；Worker 脚本同源加载，现有 CSP 的 `worker-src 'self'` 已允许，不改 CSP | security-design 第 6 节 |
| 存储 | IndexedDB 数据库 `resiva` 从版本 2 升到 3：新增 `scenarios`（`id`）、`plannedTrips`（`id, scenarioId, status`）、`plannedParticipations`（`id, plannedTripId, profileId`）；`MIGRATION_V3` 同时把 `households` 和 `settings` 的 `schemaVersion` 改为 3 | security-design 第 4 节 |
| 环境 | 不变：本地开发、本地预览、CI | U1 |
| 基础设施即代码 | 不适用（没有新的云资源）；仓库级配置改动见下 | — |
| 资源规模 | 不适用；计划最多 200 条，存储占用可忽略（每条计划约 1 KB） | NFR7.5 |

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| IndexedDB（浏览器） | database | 版本 3；跨表事务：`convertToActual`（`trips`、`tripParticipations`、`plannedTrips`、`plannedParticipations`、`people`）、`deletePerson`（原有的表加两张计划表）；上限计数和新建在同一个事务里 | 升级只建表，除 `schemaVersion` 外原有数据不变；回滚到旧版本时，旧版本打开版本 3 的数据库会失败（见 `cicd-pipeline.md` 的发布注意） |
| Web Worker（浏览器） | 后台计算 | 模块 worker，由 Vite 构建为 `assets/` 下的单独文件；一个 Worker 实例，新请求到来时作废旧请求（实现方式见代码计划：每算完一个人让出事件循环，或终止并重建） | 不访问 IndexedDB，不读时间，不发网络请求 |
| Service Worker | cdn（本地缓存） | 不变；Worker 产物在 `assets/*.js` 下，被现有的预缓存规则覆盖；`check:dist` 新增一条检查：预缓存清单里有规划 Worker 文件 | 离线时"计划"标签照常可用 |
| GitHub Actions | CI | 不改工作流文件；U5 的测试自动纳入 `npm run verify` | 见 `cicd-pipeline.md` |

## 仓库级配置和依赖改动（不是基础设施，列在这里便于审阅）

| 文件 | 改动 | 原因 |
|---|---|---|
| `eslint.config.js` | 新增 `PLANNER_FUNCTIONS`（`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`、`planScenario`），作为单独的 `paths` 和 `patterns` 条目加入 `apps/web/src/**` 块（不并进现有的 `ENGINE_FUNCTIONS` 条目，避免现有测试按位置取条目时失败）；为 `features/planner/PlannerProvider.tsx`、`planner.worker.ts`、`plannerRunner.ts` 加一个例外块，只放开 `PLANNER_FUNCTIONS`，仍然禁止 `evaluate*`、dexie、直接读系统时间和 `NO_INNER_HTML` | NFR10.6、NFR8.8 |
| `apps/web/src/lib/eslintGuards.test.ts` | 规划函数的调用点只在上述三个文件；`CalculationProvider.tsx` 不含 `planned`、`projection`、`PlannerRepository`、`listPlannedTrips`；故意违规的代码片段（在普通组件里导入 `comparePlan`）报错 | NFR8.8 |
| `packages/domain/src/contracts/common.ts` | `DOMAIN_ERROR_CODES` 新增 `LIMIT_REACHED` | NFR2.17 |
| `packages/persistence/src/migrations/index.ts`、`db.ts` | `MIGRATION_V3`，`SCHEMA_VERSION` 为 3 | NFR3.8 |
| `scripts/check-dist.mjs` | 新增"预缓存清单里有规划 Worker 文件"的检查 | NFR1.6 |
| `vitest.config.ts` | 不改（`packages/domain/src/**` 95% 的门槛已有） | NFR14.5 |
| `package.json`、`package-lock.json` | 不新增依赖 | tech-stack-decisions |

这些改动都是计划中写明的，不是为了让某一步通过而调低阈值；它们在代码生成计划里各占一个明确的步骤，并在 `code-summary.md` 中记录。

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| 计划表（`scenarios`、`plannedTrips`、`plannedParticipations`）和 `PlannerRepository` | U5 | U6（备份和恢复：`listScenarios` 的新形状、C7 新增 `plannedTrips`、恢复时超过 200 条按格式错误拒绝） | 只能经 `packages/persistence` 访问 |
| 投影分类和 `normalizeDays` 的 `planned` 参数 | U5（`normalizeDays` 由 U1 建立） | U7（日历上的"计划中"） | 在 `packages/domain`，纯函数 |
| `writeTripInTx`（从 `saveTrip` 拆出的出行写入核心） | U5（`saveTrip` 由 U1、U3 建立） | U7（CSV 导入的整体写入可以复用） | 只在 `packages/persistence` 内部使用，不导出到 `apps/web` |
| `LIMIT_REACHED` 错误代码 | U5 | U6、U7 | `packages/domain` 的通用错误代码 |

## Sources

- `construction/u5-planner/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u5-planner/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
