# U6 u6-reports-backup — 基础设施规格（Infrastructure Specification）

依据：`construction/u6-reports-backup/nfr-design/`（performance-design.md、security-design.md、logical-components.md）、`functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`，以及 U1 至 U5、U7 已建立的基础设施（本地 IndexedDB 版本 3、13 张表，Service Worker 预缓存，CSP，GitHub Actions CI）。

U6 不新增服务器、云资源、外部服务或 Worker，CSP 不改，不新增依赖。基础设施上的变化有两项：本地数据库升到版本 4，新增两张恢复点表；报告页带一份打印样式。

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| 计算模型 | 全部在用户浏览器的主线程运行。恢复检查分段让出（每 2,000 行一次），写入在一个 IndexedDB 读写事务里完成。导出和 CSV 是一次性同步计算。不用 Web Worker，规模基准下各步都在秒级以内 | performance-design 第 2 至 5 节 |
| 网络 | 不新增网络请求。备份、CSV、恢复点下载用 `Blob` 加对象网址；打印用 `window.print()`；恢复文件本地读取 | security-design 第 7 节 |
| 存储 | 数据库 `resiva` 从版本 3 升到 4：新增 `restorePoints`（`id, createdAt`，只放元数据）和 `restorePointData`（`id`，放 13 张表的原样行）。本地共 15 张表。`MIGRATION_V4` 只建表，并把 `households`、`settings` 的 `schemaVersion` 改为 4 | security-design 第 2 节 |
| 备份文件格式 | C7 `resiva-backup`，`schemaVersion` 4，紧凑 JSON，最大 50 MB | performance-design 第 2 节、NFR7.7 |
| 环境 | 不变：本地开发、本地预览、CI | U1 |
| 基础设施即代码 | 不适用（没有云资源）；仓库级改动见下表 | — |
| 资源规模 | 规模基准下备份约 9 MB；恢复点最多 3 个，共约 27 MB，在浏览器给本站的配额内（U1 已申请持久存储）；配额不足时事务整体回滚 | NFR7.7 |

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| IndexedDB（浏览器） | database | 版本 4，15 张表。`replaceAll`、`resetAll`、`importTrips` 的读写事务覆盖 13 张数据表和两张恢复点表；导出用 13 张数据表的只读事务 | 失败整体回滚。版本 4 升级失败时 Dexie 回滚整个升级，原数据不变，显示 U1 的存储错误页。回滚代码见 `cicd-pipeline.md` 第 4 节 |
| Service Worker | cdn（本地缓存） | 不变；报告页、备份和隐私界面的代码和 `print.css` 在 `assets/` 下，被现有的预缓存规则覆盖；`check:dist` 不改 | 离线时导出、恢复、重置、报告都可用（端到端断网用例） |
| 浏览器打印 | 报告输出 | `@media print` 样式；免责声明在布局表格的 `<thead>` 和 `<tfoot>` 里 | 不引入 PDF 库；Firefox 和 Safari 的打印效果在 U8 人工走查 |
| GitHub Actions | CI | 不改工作流文件；U6 的测试自动纳入 `npm run verify` | 见 `cicd-pipeline.md` |

## 仓库级代码和配置改动（不是基础设施，列在这里便于审阅）

| 文件 | 改动 | 原因 |
|---|---|---|
| `packages/domain/src/contracts/backup.ts`（新）和 `index.ts` 导出 | 备份外层结构、13 张表的 strict 结构、恢复点结构 | NFR2.21 |
| `packages/domain/src/contracts/entities.ts` | `LocalSettings` 新增可选 `backupReminderEnabledAt`、`backupReminderDismissedAt`；`backupReminderFrequencyDays` 限定为 7、30、90 | 规格第 5.2 节 |
| `packages/domain/src/import/csvWriter.ts`（新）、`csvParser.ts`、`validateImport.ts` | `buildTripCsv`、`escapeCell`；U7 的每格上限 2,001、先 trim 再 `unguardCell` | NFR2.22 |
| `packages/domain/src/engine/report.ts`、`backupReminder.ts`（新） | `buildReportFacts`、`isBackupReminderDue` | 规格第 5.2、8 节 |
| `packages/persistence/src/backup/*`（新）、`migrations/backup.ts`（新）、`migrations/index.ts`（`MIGRATION_V4`） | 全表读出、形状转换、备份组装、检查、迁移 | performance-design 第 1 至 3 节 |
| `packages/persistence/src/dataTransaction.ts` | `replaceAll`、`resetAll`、`listRestorePoints`、`getRestorePoint`、`exportBackup`；`importTrips` 先建恢复点 | performance-design 第 4 节 |
| `packages/persistence/src/db.ts` | `ensureHousehold` 的建立逻辑抽成 `buildHousehold`，供重置复用；表类型加两张恢复点表 | NFR8.16 |
| `packages/persistence/src/settingsRepository.ts` | `normalizeSettingsRow` 规范化两个新字段和频率 | 规格第 5.2 节 |
| `apps/web/src/app/App.tsx`、`CalculationProvider.tsx` | `ReadyApp` 在 `restore`、`reset`、`settings` 时刷新；`computeReport` | security-design 第 9 节、规格第 8.3 节 |
| `apps/web/src/lib/logErrorCode.ts` | `ErrorCode` 新增五个代码 | NFR12.9 |
| `apps/web/src/lib/eslintGuards.test.ts` | 新增一条检查：报告页文件导入 `evaluatePrResidency` 时报错 | NFR10.8 |
| `apps/web/src/features/{reports,backup,privacy}/*`、`overview/BackupReminderBanner.tsx`、`features/settings/SettingsPage.tsx`、`AppShell.tsx` | 新界面；报告路由由 `ReportsPage` 替换 `ReportsPlaceholder`；设置页的"存储"一节换成备份和隐私两节 | frontend-components |
| `packages/i18n` 的 `en-CA`、`zh-Hans` | 新增 `reports.*`、`backup.*`、`privacy.*`，删掉 `reports.placeholder` | NFR11.9 |
| `eslint.config.js`、`scripts/check-dist.mjs`、`vitest.config.ts`、`.github/workflows/*` | 不改 | — |
| `package.json`、`package-lock.json` | 不新增依赖 | tech-stack-decisions |

这些改动在代码生成计划里各占明确的步骤，并在 `code-summary.md` 中记录；没有为了让某一步通过而调低任何阈值。

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| 恢复点表 `restorePoints`、`restorePointData` | U6 | U7（导入前恢复点）、U8（无） | 只经 `packages/persistence` 的 `DataTransaction` |
| `DataTransaction`（`dataTransaction.ts`） | U7 建立，U6 扩充 | U6、U7 的界面 | 只经 `StorageServices.dataTransaction` |
| 备份格式 C7 版本 4 和迁移链 | U6 | 以后的版本迁移、P1 原生应用 | 共享数据格式；迁移是纯函数 |
| CSV 写法（`escapeCell` 与 `unguardCell`） | U6（导出）、U7（导入） | 用户 | `packages/domain/src/import/` |
| `computeReport` | U6 | 报告页 | 只在 `CalculationProvider.tsx` |

## Sources

- `construction/u6-reports-backup/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u6-reports-backup/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`
- U7 的 `infrastructure-design/infrastructure-specification.md`

## Assumptions & Open Questions

None.
