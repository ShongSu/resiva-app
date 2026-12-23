# U4 u4-citizenship-results — 基础设施规格（Infrastructure Specification）

依据：`construction/u4-citizenship-results/nfr-design/`（performance-design.md、security-design.md、logical-components.md）、`functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`，以及 U1 至 U3 已建立的基础设施（本地 IndexedDB 版本 2、Service Worker、GitHub Actions CI）。

U4 不新增任何服务器、云资源或外部服务，**也不改本地数据库的数据格式**：没有新表、没有新索引、不递增版本号。证件的批量读取用 `documents` 表在 U2 建立的 `profileId` 索引；设置记录只多一个可选字段，读出时补缺省值。

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| 计算模型 | 不变：全部在用户浏览器中运行；计算是主线程里的同步纯函数 | U1；performance-requirements 说明 |
| 网络 | 不变：不新增网络请求；规则定义和来源链接随应用打包，链接只在用户点击时才离开应用 | security-design 8 |
| 存储 | IndexedDB 数据库 `resiva` 保持版本 2，不新增表和索引；`settings` 记录新增可选字段 `documentReminderDays` | performance-design 4、security-design 4 |
| 环境 | 不变：本地开发、本地预览、CI | U1 |
| 基础设施即代码 | 不适用（没有新资源）；仓库级配置改动见下 | — |
| 资源规模 | 不适用 | — |

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| IndexedDB（浏览器） | database | 不变（版本 2）；`listDocumentsForProfiles` 用 `documents.where('profileId').anyOf(...)`；设置记录读出前规范化，不需要升级 | 旧版本写入的设置记录没有 `documentReminderDays` 时读出补 180 |
| Service Worker | cdn（本地缓存） | 不变；预缓存清单随构建自动包含 U4 新增的文件；`docs/rules/rules-verification.md` 不在应用的构建输入里，不进入预缓存 | `check:dist` 照常检查没有跨域网址 |
| GitHub Actions | CI | 不变（`ci.yml` 和 `cross-browser.yml` 不改）；U4 的测试自动纳入 `npm run verify` | 见 `cicd-pipeline.md` |

## 仓库级配置和依赖改动（不是基础设施，列在这里便于审阅）

| 文件 | 改动 | 原因 |
|---|---|---|
| `eslint.config.js` | 新增 `apps/web/src/**` 块：禁止直接读系统时间（`Date.now()`、无参数的 `new Date()`），并用 `no-restricted-imports` 限制只有 `CalculationProvider.tsx` 和测试文件能导入 `evaluatePrResidency`、`evaluateCitizenshipResidency`；三个例外块（`lib/today.ts`、`main.tsx` 和测试文件、`CalculationProvider.tsx`）；每个块都要复制现有块里的 dexie 导入限制和 `NO_INNER_HTML` | NFR13.4、NFR10.5 |
| `apps/web/package.json` 和 `package-lock.json` | 把工作区内的 `@resiva/test-fixtures` 加为 `apps/web` 的开发依赖（不新增外部依赖） | NFR7.4 的 20 人夹具 |
| `docs/rules/rules-verification.md` | 新增《规则核实清单》 | Q1 |
| `vitest.config.ts` | 不改（`packages/domain/src/**` 95% 的门槛 U3 已加） | NFR14.4 |
| `apps/web/perf/` | 不创建（U8 负责） | NFR6.14 至 NFR6.17 的数值实测 |

这些改动都是计划中写明的，不是为了让某一步通过而调低阈值；它们在代码生成计划里各占一个明确的步骤，并在 `code-summary.md` 中记录。

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| `evaluatePrResidency`、`evaluateCitizenshipResidency`、`scanWindow`、`decide`、`knownThrough` 约定、`EvaluationCounts.citizenship`、`isManualReview`、`formatHalfDays`（`normalizeDays` 由 U1 建立，U4 的 `scanWindow` 不替代它） | U4（PR 规则和 `normalizeDays` 由 U1 建立，U4 扩充） | U5（规划：在假设的出行下再次调用两条规则；逐日搜索不一定走缓存提供者）、U6（打印报告要在 `CalculationProvider` 之外取规则结果和说明）、U7（日历：`normalizeDays`） | 在 `packages/domain`，不依赖存储和界面；`apps/web` 里只有 `CalculationProvider.tsx` 能调用引擎（ESLint 限制）。U5 的规划需要在 `CalculationProvider` 之外调用引擎时，要在 U5 的设计里决定是扩展 `CalculationProvider` 还是新增一个同样受限的提供者，并相应调整 ESLint 例外 |
| `listDocumentsForProfiles` | U4 | U6（备份校验可复用） | 只能经 `packages/persistence` 访问 |
| 规则定义（`listRuleDefinitions`）、`isOfficialUrl`、`RuleDefinition.guidanceLinks` | U4 | U6（报告里的来源）、U8（设置里的"规则来源"） | 在 `packages/domain`；链接白名单只在 `isOfficialUrl` 一处维护 |
| `LocalSettings.documentReminderDays` 和读出前规范化 | U4 | U6（备份和恢复要带这个字段并在恢复时同样规范化）、U8 | 只能经 `SettingsRepository` 访问 |

事务和索引说明：U4 没有新的写事务；`listDocumentsForProfiles` 是单表只读，按 `profileId` 索引批量取数；设置写入沿用 U1 的单事务写入。

## Sources

- `construction/u4-citizenship-results/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u4-citizenship-results/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
