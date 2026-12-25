# U6 u6-reports-backup — 性能设计（Performance Design）

依据：本单元 `nfr-requirements/performance-requirements.md`（NFR5.7、NFR6.27 至 NFR6.32、NFR7.7）、`nfr-requirements/security-requirements.md`（NFR8.15 至 NFR8.21）、`nfr-requirements/tech-stack-decisions.md`、`functional-design/functional-spec.md`（第 2 至 8 节）、`inception/contract-design/contract-summary.md`（C6、C7）。现有代码：`packages/persistence/src/dataTransaction.ts`（U7 的 `importTrips`）、`migrations/index.ts`（版本 3，13 张表）、`settingsRepository.ts`（`normalizeSettingsRow`、`defaultSettings`）、`db.ts`（`ensureHousehold`）。

规模基准：20 人，每人 1,000 次出行（约 20,000 条参与记录和出行），加身份、覆盖、证件和 200 条计划，共约 41,000 行。

## 1. 共用的读出：`readAllTables`（NFR6.27、NFR6.29、NFR6.32）

`packages/persistence/src/backup/readAll.ts` 的 `readAllTables(tx)` 在调用方的事务里，对 13 张数据表各调用一次 `toArray()`，返回 `RawTables`（每张表的原样行数组）。只读，不校验。三处使用：

| 使用者 | 之后的处理 |
|---|---|
| 导出备份（第 2 节） | `toBackupPayload(raw)`：严格校验并剔除损坏行及其依赖 |
| 建恢复点（第 4 节） | 原样存入 `restorePoints`（NFR8.19） |
| 确认步骤的提示 | `countUnreadable(raw)`：只数不剔除 |

## 2. 导出备份（NFR6.27、NFR7.7）

1. 一个只读事务（13 张数据表）里调用 `readAllTables`。
2. 事务外调用 `toBackupPayload(raw, settingsFallback)`：
   - 每张表的每一行用 strict zod 结构 `safeParse`，一遍 O(n)。
   - 按依赖图从上往下剔除，每一层一遍，用 `Set` 记下留下的 id：
     1. `households`：留下第一条通过校验的；一条都没有时导出不可用，提示"家庭记录无法读取，不能导出备份"。
     2. `people`：通过校验且 `householdId` 等于留下的家庭。
     3. 按人的五张表（身份、覆盖、例外、排除期、证件）：通过校验且 `profileId` 在留下的人里。
     4. `trips` 和 `tripParticipations`：参与记录通过校验，且 `tripId` 指向通过校验的出行、`profileId` 在留下的人里；之后没有参与记录的出行也剔除。
     5. `scenarios` → `plannedTrips` → `plannedParticipations`：情景通过校验；计划的 `scenarioId` 在留下的情景里；计划参与记录的 `plannedTripId` 在留下的计划里、`profileId` 在留下的人里。
     共约 6 遍 O(n)。
   - 自检：剔除后对结果跑一次第 3 节的逐行和关联检查。不通过时说明剔除规则有遗漏，不下载，记 `BACKUP_EXPORT_FAILED`。这样"导出的文件一定能通过恢复检查"由代码保证，不只靠规则。
   - `settings` 用 `normalizeSettingsRow(raw.settings[0])`，没有行时用 `defaultSettings()`；`lastBackupAt` 写为 `exportedAt`。
   - 返回 `{ payload, droppedCount }`。
3. `JSON.stringify(payload)`，不缩进（NFR7.7）。
4. 文本长度按 UTF-8 字节数计算（`new TextEncoder().encode(text).byteLength`，只在 `apps/web`）。超过 52,428,800 字节时不下载，显示提示并记 `BACKUP_EXPORT_FAILED`。
5. 用 `Blob` 下载，然后经设置存储把 `lastBackupAt` 设为 `exportedAt`。

估算：规模基准约 41,000 行，两遍校验在 Node 里约 200 ms；`JSON.stringify` 约 9 MB，约 100 ms。U8 在 4 倍降速下实测，目标 2 秒。

## 3. 恢复检查（NFR6.28、NFR2.21）

`packages/persistence/src/backup/checkBackup.ts` 由几个同步的纯函数组成，自己不让出：`parseBackupText`、`migrateTables`、`validateRows(tables, cursor, budget)`（从 `cursor` 起校验最多 `budget` 行，返回新的 `cursor` 和已收集的问题）、`checkRelations`、`findConflicts`。`apps/web` 的 `useRestoreCheck` 依次调用它们，`validateRows` 以 `budget = 2000` 反复调用，每次之间 `setTimeout(0)` 让出；用 `AbortController` 和检查序号取消（与 U7 同法）。`checkBackupSync(text)` 把这几步一次做完，供存储层入口再校验和测试使用。

**统一的数据形状**：迁移和检查都作用在"表形状" `BackupTables`（13 个键，每个是行数组，`households` 和 `settings` 也是数组）上。备份文件的 `data`（`household` 单个对象、`settings` 单个对象）在第 1 段用 `dataToTables` 转成表形状，写出时用 `tablesToData` 转回。恢复点直接存表形状。所以备份文件和恢复点共用同一套迁移函数。

| 段 | 内容 | 复杂度 |
|---|---|---|
| 1 外层 | `JSON.parse`（一次）；`format`、`schemaVersion`；版本大于当前版本时返回 `NEWER_BACKUP_VERSION` | O(文本长度) |
| 2 升级 | `migrateTables(tables, fromVersion)`：依次调用 2 → 3、3 → 4 的纯函数，每一步返回新对象，不修改输入 | O(n) |
| 3 逐行校验 | 每张表用 strict 结构校验，每 2,000 行让出一次；问题最多记 20 条，记满后继续计数但不再记明细 | O(n) |
| 4 关联 | 各表 id 建 `Set`，一遍检查重复和指向；计划数不超过 200 | O(n) |
| 5 冲突 | 按人分组的实际出行，用 U7 的 `buildOverlapIndex` 加 `overlapsAny` 找出互相重叠的出行（只报告，不阻止） | O(n log n) |

检查结果是 `BackupCheckResult`：
- 通过时：`{ ok: true, payload, counts, conflicts }`；
- 不通过时：`{ ok: false, reason, problems }`。

估算：规模基准在 Node 里第 3、4 段合计约 300 ms。CI 测试只设固定上限 1 秒。

## 4. 恢复、重置和导入的写入（NFR6.29、NFR6.32、NFR8.15、NFR8.16、NFR8.18）

**恢复点拆成两张表**（`MIGRATION_V4` 一次建好）：IndexedDB 读一条记录会把整条反序列化，约 9 MB 的内容和列表要用的元数据放在一起时，列表也要读全部内容。所以：
- `restorePoints`（索引 `id, createdAt`）：`{ id, createdAt, reason, counts, schemaVersion }`，列表只读这张表；
- `restorePointData`（索引 `id`）：`{ id, tables }`，`id` 与 `restorePoints` 相同，只在恢复或下载时读一条。

三个方法都在 `dataTransaction.ts`，共用一个内部函数 `snapshotToRestorePoint(tx, reason)`：
1. 调用 `readAllTables(tx)`，得到原样行。
2. 计算 `counts`：`people`、`trips`、`plannedTrips` 的行数。
3. `restorePoints.add(元数据)`、`restorePointData.add({ id, tables: raw })`。
4. `restorePoints.orderBy('createdAt').primaryKeys()` 取全部 id（按时间从旧到新），超过 3 个时对两张表各 `bulkDelete` 最旧的那些。

| 方法 | 事务表集 | 步骤 |
|---|---|---|
| `replaceAll(input)` | 13 张数据表 + `restorePoints` + `restorePointData` | 1. `snapshotToRestorePoint('before-restore')`；2. 每张数据表 `clear()`；3. 每张表 `bulkAdd(要写入的行)`（空数组跳过） |
| `resetAll({ keepRestorePoint, language })` | 同上 | 1. 选项为真时 `snapshotToRestorePoint('before-reset')`，否则两张恢复点表都 `clear()`；2. 每张数据表 `clear()`；3. `households.add(新 Household)`、`settings.add(默认设置，语言为 language)` |
| `importTrips(groups, options)` | 同上 | 1. `snapshotToRestorePoint('before-import')`；2. 照 U7 的第 1 至 6 步 |

- `replaceAll` 的参数是 `{ source: 'file', payload }` 或 `{ source: 'restorePoint', id }`：
  - `file`：入口用 `checkBackupSync` 再检查一次（NFR8.20），通过后用 `dataToTables` 得到要写入的行。
  - `restorePoint`：在事务里先读 `restorePoints.get(id)` 和 `restorePointData.get(id)`，把 `tables` 读进内存。元数据的 `schemaVersion` 低于当前版本时，先用 `migrateTables` 升级；然后只检查外层结构（13 个键，每个是数组，每行是带字符串 `id` 的对象），再执行第 1 步。这样即使这个点在第 1 步被删掉，内容也已经在内存里。
- 调用次数（存储测试断言）：数据表每张 `clear` 1 次、`bulkAdd` 1 次（导入按 U7）、`add` 和 `put` 0 次，重置时 `households` 和 `settings` 各 `add` 1 次；两张恢复点表各 `add` 1 次、`bulkDelete` 最多 1 次。
- U7 导入目标随之修订（NFR6.32）：5,000 行导入从 3 秒改为 4 秒（4 倍降速），fake-indexeddb 粗上限从 5 秒改为 10 秒；U7 现有测试只监视 `trips`、`tripParticipations`、`people` 的写调用，恢复点步骤不写这三张表，断言不变。
- 估算：规模基准下读 41,000 行约 1 秒（fake-indexeddb），恢复点 `add` 一行约 9 MB 结构化克隆约 0.5 秒，`clear` 加 `bulkAdd` 约 41,000 行约 3 至 5 秒。所以 CI 上限：恢复 15 秒、导入 10 秒，与 NFR 需求一致。浏览器数值由 U8 实测。

## 5. CSV 导出（NFR6.30）

- `apps/web` 读出所选人员的出行：复用现有 C1 的 `listTrips(profileId)`，每人一次；全家时共 20 次，每次按 `profileId` 索引查询。
- `buildTripCsv(rows)`（`packages/domain/src/import/csvWriter.ts`）：
  - 先排序：O(n log n)。
  - 逐单元格转义：防公式前缀；含逗号、引号、CR、LF 时加引号，引号写两遍。
  - 用数组 `push` 后一次 `join('\r\n')`，开头加 `\uFEFF`。
- 规模基准 20,000 行在 Node 里约 50 ms，测试上限 1 秒。

## 6. 报告（NFR6.31、NFR5.7）

- `computeReport(profileId, evaluationDate, rules)` 只读一个人的快照（`getPersonSnapshot`，与总览同一函数），对所选规则各算一次。不进入总览的结果缓存，也不改动它。
- `buildReportFacts(snapshot, results)` 用规则窗口的并集筛出出行，一遍 O(m)。
- `ReportDocument` 一次渲染全部出行行（一个人最多约 1,000 行）。
- 打印样式 `apps/web/src/features/reports/print.css`，用 `@media print`：
  - 导航、选择区、按钮 `display: none`；
  - `thead { display: table-header-group }`，表头每页重复；
  - `tr { break-inside: avoid }`，行不跨页截断；
  - 每页的免责声明和"未完成"不用 `position: fixed`（各浏览器打印时对固定元素是否每页重复、会不会盖住内容，表现不一致）。改用整份报告外面套一个布局表格：`<thead>` 和 `<tfoot>` 里放免责声明和"未完成"，`<tbody>` 里放报告内容。打印时表头和表尾在每页重复，而且占文档流里的位置，不会盖住内容。另外在报告正文的开头和结尾各放一次（屏幕上只显示这两处，布局表格的表头表尾在屏幕上隐藏）；
  - 验证：Chromium 用 `page.pdf()` 生成两页以上的报告，逐页提取文本，断言免责声明在每页，并断言每页第一行内容完整（与生成前的行文本比较）。Firefox 和 WebKit 没有 `page.pdf()`，每周跨浏览器工作流只断言打印样式生效（`emulateMedia({ media: 'print' })` 后布局表格的表头表尾可见、导航隐藏）。真正的打印效果写进 U8 的人工走查清单（Firefox、Safari 各打印一次多页报告）；
  - `@page { margin: 16mm }`，不写纸张大小，A4 和 Letter 都适用。

## 7. 窄屏（NFR5.7）

报告页、对话框在 360 px 下纵向排列；报告预览的表格容器自己横向滚动（`overflow-x: auto`），页面不横向滚动；按钮和输入框至少 44 px 高。

## Sources

- `construction/u6-reports-backup/nfr-requirements/performance-requirements.md`、`security-requirements.md`、`tech-stack-decisions.md`
- `construction/u6-reports-backup/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C6、C7
- `packages/persistence/src/dataTransaction.ts`、`migrations/index.ts`、`settingsRepository.ts`、`db.ts`

## Assumptions & Open Questions

None.
