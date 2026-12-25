# U6 u6-reports-backup — 代码生成计划

## Summary
- Builds:
  - 设置里的"备份和恢复"：导出完整备份（未加密提示）、从备份恢复（检查、预览、可取消、整体替换）、最近 3 个恢复点（恢复或下载）、备份提醒（7、30、90 天）。
  - "隐私和本地数据"：说明和重置所有数据（确认文字随语言，可选同时删除恢复点）。
  - 总览上的备份提醒。
  - 报告页：CSV 出行清单导出、打印计算报告（每页免责声明，"需要确认"时每页标"未完成"）。
  - 给 U7 的导入补上导入前恢复点。
- Touches:
  - `packages/domain/src/`：备份结构、设置字段、CSV 写出、U7 导入的对称调整、报告事实、提醒判定。
  - `packages/persistence/src/`：数据库版本 4 和两张恢复点表、`backup/*`、`migrations/backup.ts`、`dataTransaction.ts`、`db.ts`、`settingsRepository.ts`。
  - `packages/i18n/src/`、`packages/test-fixtures/src/`。
  - `apps/web/src/`：`app/App.tsx`、`app/CalculationProvider.tsx`、`app/AppShell.tsx`、`lib/logErrorCode.ts`、`lib/eslintGuards.test.ts`、`features/{reports,backup,privacy}/`（新）、`features/overview/`、`features/settings/SettingsPage.tsx`、`features/import/`（结果提示）。
  - `apps/web/e2e/backup-reports.spec.ts`、`apps/web/e2e/fixtures.ts`。
  - `aidlc/.../inception/contract-design/contract-summary.md`。
- Tests: 约 200 个。计算层：CSV 往返、提醒判定、报告事实、备份结构。存储层：备份检查和迁移、事务回滚、恢复点、往返契约（PRD T-21）、版本 4 升级。另有文案和用词检查、ESLint 守卫、组件测试（对话框、设置、报告页、应用刷新），以及端到端：导出、重置、恢复、CSV、打印、断网，两种视口。

## 依据
- 功能设计：`construction/u6-reports-backup/functional-design/functional-spec.md`（第 2 至 12 节、R1 至 R13、T1 至 T19）、`frontend-components.md`
- 非功能需求和设计：`construction/u6-reports-backup/nfr-requirements/`、`nfr-design/`。要点：
  - 紧凑 JSON 和 50 MB 上限；
  - 依赖闭包剔除和导出自检；
  - 表形状和迁移链；
  - 恢复点两张表、原样保存；
  - 一个事务覆盖 15 张表；
  - 重置写新 Household；
  - 应用刷新；
  - 布局表格的表头表尾；
  - CSV 对称（每格 2,001、先 trim 再去前缀）。
- 基础设施设计：`construction/u6-reports-backup/infrastructure-design/`（版本 4、CSP 和 ESLint 配置不改、CI 新检查）
- 契约：`inception/contract-design/contract-summary.md`（C2、C3、C5、C6、C7、C8）
- 故事：US6.1 至 US6.3、US7.1 至 US7.5；PRD T-21、T-22、T-24
- Testing Contract：test-after，标准策略，80% 行覆盖率（`packages/domain/src` 95%），CI 中运行

## 前几个阶段审阅留下、在本计划中定下的做法
| 来源 | 问题 | 本计划的做法 |
|---|---|---|
| 功能设计审阅（Major） | 恢复和重置后设置不刷新 | Step 10：`ReadyApp` 订阅 `restore`、`reset`、`settings`，重读设置、重新应用语言和主题、重设引导和当前人员、导航 |
| 功能设计审阅（Major） | CSV 不能往返 | Step 3：`escapeCell` 对以 `'` 开头的单元格也加前缀；U7 改为先 trim 再 `unguardCell`，`person`、`purpose`、`notes` 三列；已归档人员提示 |
| 功能设计审阅（Major） | 严格校验拒绝自己的备份 | `settings` 经 `normalizeSettingsRow`，缺行用默认；导出自检 |
| NFR 需求审阅（Major） | 重置后新建第一个人失败 | `resetAll` 写入新 Household（`buildHousehold`）；存储测试重置后直接建人 |
| NFR 需求审阅（Major） | 文件大小估算偏低 | 紧凑 JSON；恢复上限 50 MB；导出超过 50 MB 不下载；规模文件 5 至 15 MB 的测试 |
| NFR 需求审阅（Major） | 恢复和重置丢掉损坏行 | 恢复点保存原样行；只有导出和下载时剔除并提示 |
| NFR 需求审阅（Major） | 带恢复点的导入没有目标 | U7 导入改为 4 秒（浏览器）和 10 秒（CI 粗上限） |
| NFR 设计审阅（Major） | 剔除规则不完整 | 按依赖图从家庭到计划参与记录逐层剔除，再跑一次恢复检查自检；分别损坏 5 类行的存储测试 |
| NFR 设计审阅（Major） | 恢复点列表无法只读元数据 | `MIGRATION_V4` 一次建 `restorePoints`（元数据）和 `restorePointData`（内容） |
| NFR 设计审阅（Major） | 打印页眉页脚无依据 | 免责声明放在外层布局表格的 `<thead>` 和 `<tfoot>`，正文首尾各一次 |
| NFR 设计审阅（Minor） | 低版本恢复点、形状转换、长度和 trim、参数不一致、让出机制 | `dataToTables` 和 `tablesToData`；恢复点按 `schemaVersion` 先升级；每格 2,001、去前缀后查长度；`resetAll({ keepRestorePoint, language })`；`validateRows(tables, cursor, budget)` 由 `useRestoreCheck` 让出 |
| 基础设施审阅（Major） | `page.pdf()` 读不出逐页文字，又不能加 PDF 库 | 不解析 PDF 文字。Chromium 里断言两件事：一是 `page.pdf()` 生成的字节里 `/Type /Page`（不含 `/Pages`）至少出现 2 次，说明报告有两页以上；二是 `emulateMedia({ media: 'print' })` 后，免责声明和"未完成"在外层布局表格的 `thead` 和 `tfoot` 里、可见、计算样式 `display` 为 `table-header-group` 和 `table-footer-group`。"每页都有"依赖浏览器重复表头表尾的行为，在 `code-summary.md` 说明，并列入 U8 人工走查（Chromium、Firefox、Safari 各打印一次） |
| 基础设施审阅（Major） | 默认 5 秒的测试超时会先于粗上限触发 | 不改 `vitest.config.ts`。规模测试在 `it` 上写明各自的超时（`{ timeout: 30_000 }`），断言耗时上限：导出 10 秒、恢复 15 秒、导入 10 秒；Node 检查 1 秒改为 3 秒（覆盖率插桩下，与 U4、U5 的固定上限相同） |
| 基础设施审阅（Minor） | CI 20 分钟超时；回滚说法；NFR3.10 的目标 | Step 14 记录 `npm run verify` 的总耗时，写进 `code-summary.md`（超过 15 分钟时把规模测试拆到单独的文件并说明）；回滚只写 fake-indexeddb 的实测结果，并注明真实浏览器由人工核对；`code-summary.md` 写明恢复点不进备份文件 |

## 实施步骤
每一层先实现，再写这一层的测试并运行，通过后进入下一层（Testing Contract：test-after）。

- [x] **Step 1 — 测试运行环境确认**
  - 运行 `unit-test-instructions.md` 的起点命令，确认 U1 至 U5、U7 的测试全部通过，作为起点。

- [x] **Step 2 — 计算层：契约（实现）**（US7.1、US7.2、US7.4）
  - `packages/domain/src/contracts/backup.ts`（新）：
    - `BackupFileSchema`（`format`、`schemaVersion`、`exportedAt`、`appVersion`、`encrypted: false`、`data`）；
    - 13 张表的 strict 结构（现有结构加 `.strict()`，现有结构本身不改）；
    - `BackupTables` 类型（13 个键的行数组）；
    - `RestorePointSchema`（元数据）、`RestorePointDataSchema`（外层）；
    - `BackupCheckResult`、`BackupProblem`（`table`、`index`、`field`、`code`，不含值）；
    - `RestoreSummary`、`RestorePointSummary`。
  - `contracts/entities.ts`：
    - `LocalSettings` 新增可选 `backupReminderEnabledAt`、`backupReminderDismissedAt`；
    - `backupReminderFrequencyDays` 限定为 7、30、90。
  - `DataTransaction` 接口扩充：
    - `exportBackup(): Promise<Result<{ payload, droppedCount }>>`；
    - `replaceAll(input: { source: 'file'; payload } | { source: 'restorePoint'; id })`；
    - `resetAll({ keepRestorePoint, language })`；
    - `listRestorePoints()`、`getRestorePoint(id)`。

- [x] **Step 3 — 计算层：CSV、报告、提醒（实现）**（US6.1 至 US6.3、US7.4）
  - `packages/domain/src/import/csvWriter.ts`（新）：
    - `escapeCell`：以 `=+-@`、制表符、回车或 `'` 开头时加 `'`；含逗号、引号、换行时加引号，引号写两遍；
    - `buildTripCsv(rows)`：开头 BOM、CRLF、按昵称、离开、返回排序。
  - U7 调整：
    - `csvParser.ts`：每格上限改为 2,001；
    - `validateImport.ts`：`stripLeadingQuote` 改为 `unguardCell`，用于 `person`、`purpose`、`notes`；顺序是先 `trim` 再 `unguardCell`，字段长度在之后检查。
  - `engine/report.ts`（新）：`buildReportFacts(snapshot, results)`，日期范围是规则窗口的并集。
  - `engine/backupReminder.ts`（新）：`isBackupReminderDue(settings, today)`，按规格第 5.2 节。
  - `index.ts` 导出。全部是纯函数，不读系统日期，不用浏览器接口。

- [x] **Step 4 — 契约文档写回**
  - 在 `inception/contract-design/contract-summary.md` 写回规格第 10 节和 NFR 设计的改动：
    - C5：两个设置字段和频率；
    - C6：`exportBackup`、`replaceAll`、`resetAll`、`listRestorePoints`、`getRestorePoint` 的签名；`importTrips` 先建恢复点；事务表集 15 张；
    - C7：版本 4、紧凑 JSON、50 MB、表形状和迁移链、版本 1 拒绝、strict 校验和关联检查、恢复点两张表不进备份；
    - C8：导出前缀包含 `'`；导入先 trim 再去前缀，每格 2,001；
    - C3：`restore`、`reset`。
  - 只追加和更正，不改原有内容的含义。

- [x] **Step 5 — 计算层（测试）**
  - `escapeCell` 和 `buildTripCsv`：
    - 每种开头字符、引号逗号换行、中文、BOM、CRLF、排序；
    - 规模基准 20,000 行，固定上限 3 秒。
  - CSV 往返（规格 T11、T12）：经 `parseTripCsv` 和 `validateImportRows` 的完整导入路径，用例包括：
    - 每种开头字符、`'abc`、以制表符开头的备注；
    - 2,000 字符以 `=` 开头的备注、200 字符以 `-` 开头的目的、以 `@` 开头的昵称；
    - 共享出行、进行中出行。
  - U7 原有的解析和检查用例：按新规则更新（"无条件去掉单引号"和"2,000 上限"），并在 `code-summary.md` 列出。
  - `isBackupReminderDue`：规格 T9 的五种情况，加上频率 7 和 90、`lastBackupAt` 优先于开启时间。
  - `buildReportFacts`：窗口并集、只含实际出行。
  - 备份 strict 结构：合法行通过；多余字段和 `__proto__` 键被拒绝；可选字段缺省时通过。
  - 不用 `Math.random`、`Date.now()`；U1 至 U5、U7 的黄金测试不改。
  - 约 45 个测试。全部通过且 `packages/domain/src` 行覆盖率不低于 95% 后才继续。

- [x] **Step 6 — 测试数据**
  - `packages/test-fixtures`：
    - `buildBackupFamily()`：规格 T2 的家庭（Test Mom、Test Dad、一个已归档的人、共享出行、计划、证件、例外）；
    - 手写的版本 2 和版本 3 备份夹具；
    - 规模夹具：20 人每人 1,000 次出行，加 200 条计划；
    - 损坏行的生成函数：按表名生成一条不能通过结构校验的行。
  - 确定性，只用虚构数据。约 4 个测试。

- [x] **Step 7 — 存储层（实现）**（US7.1 至 US7.5）
  - `migrations/index.ts`：`MIGRATION_V4` 新建 `restorePoints: 'id, createdAt'`、`restorePointData: 'id'`，`upgrade` 只改 `households` 和 `settings` 的 `schemaVersion`。
  - `db.ts`：
    - 表类型加两张恢复点表；
    - `ensureHousehold` 的建立逻辑抽成 `buildHousehold(now, newId)`。
  - `migrations/backup.ts`（新）：表形状上的 2 → 3（补三张计划表为空数组）、3 → 4（只改版本号），每一步同时改 `households` 和 `settings` 行的 `schemaVersion`；`migrateTables(tables, fromVersion)`。
  - `backup/`（新）：
    - `readAll.ts`：`readAllTables`；
    - `shape.ts`：`dataToTables`、`tablesToData`；
    - `payload.ts`：`toBackupPayload`，依赖闭包剔除、`normalizeSettingsRow` 或 `defaultSettings`、`lastBackupAt = exportedAt`、自检；
    - `checkBackup.ts`：`parseBackupText`、`migrateTables` 调用、`validateRows(tables, cursor, budget)`、`checkRelations`、`findConflicts`（复用 U7 的重叠索引）、`checkBackupSync`。
  - `dataTransaction.ts`：
    - `exportBackup`：只读事务；
    - `replaceAll`：两条来源路径，入口再校验，恢复点路径先升级；
    - `resetAll`；
    - `listRestorePoints`：只读 `restorePoints`；
    - `getRestorePoint`；
    - 内部 `snapshotToRestorePoint`：保留 3 个，两张表 `bulkDelete`；
    - `importTrips`：先建 `before-import` 恢复点，事务扩大到 15 张表；
    - 全部提交后才发通知（`restore`、`reset`、`trip`）。
  - `settingsRepository.ts`：`normalizeSettingsRow` 规范化两个新字段（不合法时去掉）和频率（缺省或不合法时为 30）。
  - `index.ts` 导出。

- [x] **Step 8 — 存储层（测试）**
  - 备份检查（`backup-check.test.ts`）：
    - 版本 5 返回 `NEWER_BACKUP_VERSION`；版本 1、非 JSON、`format` 错返回 `INVALID_FILE`；
    - `__proto__` 和多余字段、每种关联错误、超过 200 条计划都被拒绝；
    - 问题列表最多 20 条，且不含字段值；
    - 版本 2、3 夹具升级后通过；
    - 冲突只报告，不阻止；
    - 规模基准下检查有 3 秒上限。
  - 导出：
    - 每表读 1 次；
    - 分别损坏 households（唯一一行时导出不可用）、scenarios、people、trips、plannedTrips，导出结果都能通过 `checkBackupSync`，且 `droppedCount` 正确；
    - 规模文件大小在 5 至 15 MB 之间；
    - 超过 50 MB 时返回错误（用缩小上限的注入参数测）；
    - 时间上限 10 秒。
  - `replaceAll`：
    - 文件和恢复点两条路径都成功；
    - 入口再校验：直接传不合法的对象被拒绝，数据不变；
    - 在建恢复点、清空、写入三处分别注入失败，15 张表与之前逐项相等，没有通知；
    - 通知在提交后发一次；
    - 调用次数断言；
    - 时间上限 15 秒；
    - 低版本恢复点先升级。
  - 恢复点：
    - 已有 3 个时再建一个，只剩 3 个；
    - 恢复到最旧的那个点能完成；
    - 原样保存的损坏行在恢复后回来（规格 T19 的反面）；
    - 列表只读元数据表。
  - `resetAll`：
    - 两种选项；
    - 重置后不重开数据库，直接新建一个人成功；
    - `households` 恰好一行；
    - 设置的语言为传入的语言，`onboardingCompleted` 为 false。
  - 带恢复点的 `importTrips`：
    - 失败时恢复点也不留下；
    - U7 原有存储测试不改，全部通过（规模测试的上限改为 10 秒）；
    - 时间上限 10 秒。
  - `MIGRATION_V4`：
    - 升级后除 `schemaVersion` 外逐项相等，共 15 张表；
    - `upgrade` 抛错时，用版本 3 的定义仍能原样打开；
    - 回滚实测：用版本 3 的定义打开已升级到 4 的库，记录 fake-indexeddb 上的实际行为。
  - 往返契约测试（`backup-roundtrip.test.ts`，规格 T2）：
    - 导出、重置、恢复后，13 张表逐行等于导出的 `payload.data`；
    - 每个人在 2026-06-01 的 PR 和入籍结果与导出前相等。
  - 约 55 个测试。

- [x] **Step 9 — 中英文（实现和测试）**
  - `packages/i18n` 新增三组文案，删掉 `reports.placeholder`：
    - `reports.*`：两块的标题和选项、范围错误、已归档提示、报告各部分、免责声明、未完成、生成时间；
    - `backup.*`：导出提示、恢复各步骤、问题列表的原因代码、预览数量、其他标签页提示、损坏行提示、恢复点列表、提醒设置、横幅、结果、错误；
    - `privacy.*`：说明、四种情况、持久存储状态、重置对话框、确认文字 `resetConfirmWord`（中文"重置"、英文 `RESET`）。
  - 测试：
    - 键一致、整句插值、英文 `_one` / `_other`；
    - 用词检查：中文不含"合格""一定保留""永久保存"，英文不含 `eligible`、`qualified`、`guaranteed`（T17）；
    - 确认文字两种语言不同。
  - 约 8 个测试。

- [x] **Step 10 — 网页应用：应用刷新、计算入口、备份和隐私（实现）**（US7.1 至 US7.5）
  - `lib/logErrorCode.ts`：`ErrorCode` 加 `BACKUP_EXPORT_FAILED`、`RESTORE_FAILED`、`RESET_FAILED`、`CSV_EXPORT_FAILED`、`REPORT_FAILED`。
  - `app/App.tsx`（`ReadyApp`）：按 security-design 第 9 节刷新。
  - `app/CalculationProvider.tsx`：`computeReport(profileId, evaluationDate, rules)`，用与总览相同的快照读取和设置，返回 `{ snapshot, results }`。
  - `features/backup/`：
    - `readBackupFile`：`.json`、50 MB、严格解码；
    - `useRestoreCheck`：分段、每 2,000 行让出、可取消；
    - `BackupSection`：上次导出备份、导出、恢复；
    - `BackupExportDialog`：未加密提示，超过 50 MB 和损坏行时提示；
    - `RestoreDialog`：选文件、检查中、预览（两边数量、替换说明、冲突、损坏行提示、其他标签页提示）、写入中不可关闭、结果；
    - `BackupReminderSettings`；
    - `RestorePointList`：只读元数据，"恢复到这个点"复用 `RestoreDialog`；下载时先升级再走 `toBackupPayload`。
  - `features/privacy/`：
    - `PrivacySection`：说明、四种情况、持久存储状态；
    - `ResetDataDialog`：先导出备份按钮、确认文字随语言、删除恢复点选项、取消、写入中不可关闭。
  - `features/overview/BackupReminderBanner.tsx`："导出备份"跳到设置的备份一节，"关闭"写入 `backupReminderDismissedAt`。
  - `features/settings/SettingsPage.tsx`：现有的"存储"一节换成 `BackupSection` 和 `PrivacySection`。
  - `features/import/ImportResult.tsx`：结果提示改为可以回到导入前。
  - 所有错误只经 `logErrorCode`；交互元素加 `data-testid`；触摸目标不小于 44 px；文字只用 React 文本节点。

- [x] **Step 11 — 网页应用：报告页（实现）**（US6.1 至 US6.3）
  - `features/reports/`：
    - `ReportsPage`：替换 `ReportsPlaceholder`，`AppShell.tsx` 的路由随之改；删除 `ReportsPlaceholder.tsx`；
    - `TripCsvExportPanel`：人员或全家、日期范围默认最近五年、范围错误、已归档提示、下载后 `revokeObjectURL`；
    - `CalculationReportPanel`：人员、规则、评估日期、计算中、"打印或存为 PDF"调用 `window.print()`；
    - `ReportDocument`：外层布局表格的 `thead` 和 `tfoot` 放 `ReportDisclaimer`，正文首尾各一次；`ReportFacts`、`ReportResults`（版本、来源、核对日期、警告、假设、缺失清单、未完成时照常显示天数）；
    - `print.css`：`@media print` 隐藏导航和选择区、表头每页重复、行不跨页截断、`@page { margin: 16mm }`。
  - 文案不出现"合格 / 不合格"。

- [x] **Step 12 — 网页应用（组件测试）**
  - 备份：
    - 导出：提示和取消；
    - 恢复对话框：过大不读、各类拒绝和原因、预览数量、冲突、取消不写、写入中不可关闭、检查中途取消、其他标签页提示、损坏行提示；
    - 恢复点列表、恢复和下载；
    - 提醒设置。
  - 横幅：到期显示、关闭后到下一周期。
  - 重置：
    - 确认文字两种语言、切换语言清空输入；
    - 取消（T10）、两种选项；
    - 成功后到引导。
  - 应用刷新（T18）：恢复英文、引导已完成的备份后，界面变英文并显示总览；重置后显示引导，并能新建第一个人。
  - 报告页：
    - CSV 面板：范围错误、已归档提示、`createObjectURL` 和 `revokeObjectURL` 各一次；
    - 报告面板：`computeReport` 只调用一次；"需要确认"时有未完成标记和天数（T14）；免责声明首尾各一次；报告结果与总览相同（T15）。
  - 隐私说明（T16）。
  - `lib/eslintGuards.test.ts`：报告页文件导入 `evaluatePrResidency` 时报错。
  - 日志只含错误代码；键盘全程可操作；axe 无严重问题。
  - 约 60 个测试。

- [x] **Step 13 — 端到端测试**
  - `apps/web/e2e/backup-reports.spec.ts`，测试数据放在 `apps/web/e2e/data/`：
    - 导出备份、重置、恢复，总览结果相同（PRD T-21）；
    - 恢复版本 5 的文件被拒绝（PRD T-22）；
    - 重置中途取消，数据不变（PRD T-24）；
    - 导出 CSV 再导入；
    - 打印报告（只在 Chromium 运行，Firefox 和 WebKit 跳过）：`page.pdf()` 的页数至少 2；`emulateMedia({ media: 'print' })` 后导航隐藏，免责声明和未完成在布局表格的 `thead` 和 `tfoot` 里且可见；
    - 断网下导出、恢复、重置、看报告；
    - axe；360 px 和 1280 px 下无横向滚动，触摸目标不小于 44 px；
    - 网络请求记录无跨源请求，测试数据加入 `SENSITIVE_VALUES`。
  - 两个 Chromium 视口，约 5 个用例。

- [x] **Step 14 — 构建和验证**
  - 运行 `npm run verify`，全部通过，记录总耗时。
  - 不改 `eslint.config.js`、`scripts/check-dist.mjs`、`vitest.config.ts`、`ci.yml`、`cross-browser.yml` 和覆盖率门槛。

- [x] **Step 15 — 说明和对照**
  - `code-summary.md`：
    - 如何运行；新增和修改的文件。
    - 偏离：
      - 恢复点原样保存；
      - 紧凑 JSON 和 50 MB；
      - 重置写新 Household；
      - U7 导入规则调整和更新的用例；
      - U7 导入目标改为 4 秒；
      - 打印每页依赖浏览器重复表头表尾；
      - 多标签页只做提示。
    - 未运行的测试。
    - `verify` 总耗时。
    - 回滚说明：fake-indexeddb 实测结果，并注明真实浏览器由人工核对。
    - 恢复点不进备份文件。
    - 留给 U8：浏览器实测数值；Firefox、Safari、Chromium 的打印走查。
  - `traceability.json`；`source-manifest.json`。

## 故事与步骤对照
| 故事 | 步骤 |
|---|---|
| US6.1 导出出行清单 CSV | 3、5、9、11、12、13 |
| US6.2 打印计算报告 | 3、5、9、10、11、12、13 |
| US6.3 不完整时导出的报告有明显标注 | 3、9、11、12、13 |
| US7.1 导出完整备份 | 2、7、8、9、10、12、13 |
| US7.2 从备份恢复 | 2、6、7、8、9、10、12、13 |
| US7.3 了解本地数据的风险 | 9、10、12 |
| US7.4 选择是否开启备份提醒 | 2、3、5、7、9、10、12 |
| US7.5 重置所有数据 | 2、7、8、9、10、12、13 |

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "team",
  "ordering": "每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。",
  "scope": "mvp",
  "test_strategy": "standard",
  "project_type": "greenfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    },
    {
      "layer": "team",
      "text": "- **Methodology**: test-after\n- **Ordering**: 每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。\n- **Methodology evidence**: 访谈 Q4 选择 A：所有层都先写代码再写测试，计算规则也一样。\n- 覆盖率：统一要求代码行覆盖率不低于 80%，由 CI 检查；低于 80% 时 CI 失败（访谈 Q5）。\n- 计算规则必须有黄金测试，对照 IRCC 官方示例（CIT 0407）和 IRCC 在线计算器的结果核对（PRD 第 10 节、第 12 节）。这些测试照样要写，只是在实现之后写。\n- 测试只用虚构人物；评估日期、记录覆盖区间和身份日期在测试里写死，不依赖系统当天日期（PRD 第 10 节）。\n- 工具：Vitest 做单元和规则测试，React Testing Library 做组件测试，Playwright 做端到端和离线测试（PRD 第 8 节）。\n- 测试的数量和种类另由工作流的测试策略设定；上面的要求只增不减。"
    }
  ],
  "obligations": {
    "strategy": "standard",
    "strategy_volume": [
      "Five to eight tests per component.",
      "Unit tests plus integration tests for key boundaries.",
      "Add E2E, performance, or security tests when requirements demand them."
    ],
    "scope_floor": [
      "Meet an 80% line-coverage floor.",
      "Run the selected tests in CI before merge."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:5260bb9d6185c90daf9b19c849457f6ae9d3db84f5a97ab7823ea81e6cff0283",
  "contract_sha256": "sha256:3b4de8881d096eab37a2e76430dc7a68fee20be17e0fe8cb074f7754e3f550a8"
}
```
