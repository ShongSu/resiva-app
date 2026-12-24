# U7 u7-import-calendar — 基础设施规格（Infrastructure Specification）

依据：`construction/u7-import-calendar/nfr-design/`（performance-design.md、security-design.md、logical-components.md）、`functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`，以及 U1 至 U5 已建立的基础设施（本地 IndexedDB 版本 3、Service Worker 预缓存、CSP、GitHub Actions CI）。

U7 不新增服务器、云资源、外部服务、数据表或 Worker。数据库版本仍为 3，CSP 不改，不新增依赖。新增的只是随应用打包的代码：CSV 解析和检查（`packages/domain`）、`importTrips` 事务（`packages/persistence`）、导入对话框和日历标签（`apps/web`）。

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| 计算模型 | 全部在用户浏览器的主线程运行：解析和逐行检查每 500 行让出一次，汇总段一次同步完成；日历每次只算一个月。不用 Web Worker（5,000 行的检查估计在 50 ms 量级，U8 实测超过时再按人分段） | performance-design 第 1、2、4 节 |
| 网络 | 不新增网络请求。读文件用 `<input type="file">` 和 `File.arrayBuffer()`；模板下载用 `Blob` 加 `URL.createObjectURL` 和锚点的 `download` 属性，不经过 `connect-src`，现有 CSP 不改 | security-design 第 5 节 |
| 存储 | IndexedDB 数据库 `resiva` 版本不变（3），表名集合不变（13 张），不加字段、不加索引。导入只新增 `trips` 和 `tripParticipations` 的记录，参与记录的 `source` 为 `import:` 加 12 位十六进制（19 字符，在已有的 32 字符上限内） | security-design 第 2、3 节 |
| 环境 | 不变：本地开发、本地预览、CI | U1 |
| 基础设施即代码 | 不适用（没有云资源）；仓库级改动见下表 | — |
| 资源规模 | 文件最大 1 MB、5,000 行；一次导入最多新增约 5,000 条出行和相同数量的参与记录（每条约 0.3 KB，约 3 MB），在浏览器给本站的配额之内；超过配额时 `bulkAdd` 失败，整个事务回滚，显示现有的存储空间不足提示 | NFR7.6、NFR8.12 |

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| IndexedDB（浏览器） | database | 版本 3 不变；`importTrips` 用一个读写事务，表集为 `people`、`trips`、`tripParticipations`；事务内一次 `bulkGet`、一次 `anyOf`、一次 `tripParticipations` 整表游标、每张表一次 `bulkAdd` | 只新增，不 `put`、`update`、`delete`；失败时整体回滚。没有数据格式变化，代码回滚不需要数据迁移（见 `cicd-pipeline.md` 第 4 节） |
| Service Worker | cdn（本地缓存） | 不变；导入和日历的代码在 `assets/*.js` 下，被现有预缓存规则覆盖；`check:dist` 不改 | 离线时导入和日历照常可用（端到端断网用例覆盖） |
| GitHub Actions | CI | 不改工作流文件；U7 的测试自动纳入 `npm run verify` | 见 `cicd-pipeline.md` |

## 仓库级代码和配置改动（不是基础设施，列在这里便于审阅）

| 文件 | 改动 | 原因 |
|---|---|---|
| `packages/domain/src/import/`（`csvParser.ts`、`validateImport.ts`、`overlapIndex.ts`、`template.ts`）和 `index.ts` 导出 | 新增 | performance-design 第 1、2 节 |
| `packages/domain/src/engine/days.ts`、`engine/calendar.ts` | `normalizeDays` 第四个参数 `{ knownThrough }`；新增 `summarizeDays`、`clipPlannedToFuture` | security-design 第 4 节 |
| `packages/persistence/src/tripWrite.ts` | 新增 `buildTripRecords`；`writeTripInTx` 改为调用它，签名和行为不变 | performance-design 第 3 节 |
| `packages/persistence/src/dataTransaction.ts` | 新增 `importTrips(groups, markerFactory?)`，`markerFactory` 默认用 `crypto.randomUUID()`，测试可注入 | performance-design 第 3 节；功能规格写的 `importTrips(groups, batchMarker)` 以这里为准，`code-summary.md` 注明 |
| `apps/web/src/lib/logErrorCode.ts` | `ErrorCode` 新增 `IMPORT_READ_FAILED`、`IMPORT_FAILED`、`CALENDAR_FAILED` | NFR12.8 |
| `packages/i18n` 的 `en-CA`、`zh-Hans` 资源 | 新增 `import.*`、`calendar.*` 命名空间 | NFR11.8 |
| `eslint.config.js` | 不改。解析、检查、日历函数不是规则判断函数，不加入 `ENGINE_FUNCTIONS` 或 `PLANNER_FUNCTIONS`；`packages/domain` 的边界规则（禁止浏览器接口、dexie、`Date.now()`）照常约束新代码 | NFR10.7 |
| `apps/web/src/lib/eslintGuards.test.ts` | 不改；已有的"`CalculationProvider.tsx` 不碰计划"检查不受影响（日历是另一个文件） | NFR10.7 |
| `scripts/check-dist.mjs`、`vitest.config.ts` | 不改（没有新的构建产物种类；覆盖率门槛已有） | NFR14.6 |
| `package.json`、`package-lock.json` | 不新增依赖（CSV 解析自己写） | tech-stack-decisions |

这些改动在代码生成计划里各占明确的步骤，并在 `code-summary.md` 中记录；没有为了让某一步通过而调低任何阈值。

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| 出行写入核心 `tripWrite.ts`（`loadPlanContext`、`writeTripInTx`、新增 `buildTripRecords`） | U5（由 U1、U3 的 `saveTrip` 拆出） | U3（单条保存）、U5（转为实际）、U7（导入） | 只在 `packages/persistence` 内部使用，不导出到 `apps/web` |
| `trips`、`tripParticipations` 表和 `source` 字段的 `import:` 标记 | U1、U3（表）；U7（标记格式） | U6（备份和恢复要原样保留 `source`，导入前的恢复点由 U6 补上） | 只能经 `packages/persistence` 访问 |
| `listPlannedTrips` 和计划表 | U5 | U7（日历只读 `planned`） | 经 U5 的规划存储接口 |
| `normalizeDays`、`clipPlannedToFuture`、`summarizeDays` | U1（`normalizeDays`）、U7（新参数和两个新函数） | U4 总览（不传第四个参数，行为不变）、U7 日历 | 在 `packages/domain`，纯函数 |

## Sources

- `construction/u7-import-calendar/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u7-import-calendar/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`
- U5 的 `infrastructure-design/infrastructure-specification.md`

## Assumptions & Open Questions

None.
