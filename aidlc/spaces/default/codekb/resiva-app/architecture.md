# Architecture

## Architecture Analysis

### System Overview

npm workspaces 单仓库，纯前端。`@resiva/web` 是 React 19 PWA；`@resiva/domain` 放契约和纯计算；`@resiva/persistence` 用 Dexie 封装 IndexedDB 并实现契约接口；`@resiva/i18n` 放词表；`@resiva/ui` 放基础组件。各包以源码入口（`exports: ./src/index.ts`）直接暴露，没有包级构建。没有后端。组件职责见 `component-inventory.md`，依赖版本见 `technology-stack.md`。

### Architectural Style

分层单体加端口与适配器：

- `domain` 定义契约（zod 实体、输入、`HouseholdFactsRepository`、`SettingsRepository`、`DataTransaction`、`DataChangeBus`）和不读时间的纯引擎。
- `persistence` 实现这些接口。
- `web` 装配并注入。

边界由 ESLint 强制，不靠约定：domain 不读系统时间、不引用 UI、存储或 React；persistence 不读系统时间；`apps/web` 不直接引用 `dexie`；只有 `CalculationProvider.tsx` 和测试能调用引擎函数。例外与缺口见 `code-quality-assessment.md`。

### Component Relationships

```mermaid
flowchart TD
  web["@resiva/web"] --> domain["@resiva/domain"]
  web --> persistence["@resiva/persistence"]
  web --> i18n["@resiva/i18n"]
  web --> ui["@resiva/ui"]
  persistence --> domain
  ui --> domain
  ui --> i18n
  fixtures["@resiva/test-fixtures"] -.types only.-> domain
```

文字回退：`web` 依赖 `domain`、`persistence`、`i18n`、`ui`；`persistence` 依赖 `domain`；`ui` 依赖 `domain` 和 `i18n`；`test-fixtures` 只引用 `domain` 的类型；`domain` 不依赖其他内部包。`web` 另把 `test-fixtures` 当开发依赖。

### Data Flow

1. 界面表单调用仓库接口，仓库在一个 Dexie 读写事务里校验并写入，事务提交后才向 `DataChangeBus` 发 `DataChanged { kind, profileIds }`。
2. 订阅者按需响应：`CalculationProvider` 对除 `settings` 外的事件按 `profileIds` 清掉快照缓存和结果缓存；`usePersonSnapshot` 对除 `settings` 外的事件重新读取；`DocumentReminders` 只订阅 `document`、`person`、`restore`、`reset`。
3. 总览组件经 `useRuleEvaluation`、`useOasResidence` 取结果。缓存未命中时读 `getPersonSnapshot`，调用引擎。OAS 的缓存键包含统计版本 `OAS_STAT_VERSION`。
4. 证件提醒不经过引擎和 `CalculationProvider`，直接调 `listDocumentsForProfiles`。
5. "今天"总是由调用方传入，`domain` 和 `persistence` 里禁止读系统时间。

### Key Design Decisions

- 日期一律是不带时间的 ISO 日期，内部转整数天数计算（`toDayNumber`）。
- 实体和备份行都用 zod，行结构 `.strict()`。新增字段在旧备份里不存在，所以必须可选，或者靠升级步骤补上。
- `PersonFactsSnapshot` 整个嵌在 `EvaluationInputSchema` 里，给快照加字段会影响三个引擎入口的输入校验。
- 数据格式升级有两个落点：Dexie 的 `MIGRATIONS`（本地库）和 `migrateTables` 的 `STEPS`（备份和恢复点）。细节与风险见 `code-quality-assessment.md`。
- 身份模型没有"申请中"：`StatusPeriod` 同一人区间不能重叠，由 `qualifyingStatus` 推导的 `'none'`、`'temporary'` 等也来自它。
- Workbox 预缓存构建产物，支持离线（`vite-plugin-pwa`）。规划计算在 Web Worker 里运行。

### Improvement Opportunities

- 备份表清单散在十几处，没有单一来源（清单见 `code-quality-assessment.md`）。
- `ENGINE_FUNCTIONS` 不含 `evaluateOasResidence`，OAS 入口只靠约定限制调用方。
- `updatePerson` 整份替换，调用方必须传完整输入。

## Interaction Diagrams

### 1. 保存证件后总览提醒更新

```mermaid
sequenceDiagram
  participant Form as DocumentsSection
  participant Repo as HouseholdFactsRepository
  participant DB as Dexie documents table
  participant Bus as DataChangeBus
  participant Snap as usePersonSnapshot
  participant Calc as CalculationProvider
  participant Rem as DocumentReminders
  Form->>Repo: saveDocument(input)
  Repo->>Repo: validateDocumentInput
  Repo->>DB: write in one rw transaction
  DB-->>Repo: committed
  Repo->>Bus: publish kind document with profileIds
  Bus->>Snap: event, reread getPersonSnapshot
  Bus->>Calc: event, clear caches for profileIds
  Bus->>Rem: event, kind document is subscribed
  Rem->>Repo: listDocumentsForProfiles(profileIds)
  Repo-->>Rem: documents and skipped count
  Rem->>Rem: split expired and upcoming by documentReminderDays
```

文字回退：详情页的分组调用 `saveDocument`；仓库校验后在一个读写事务里写入，提交后发 `document` 事件。详情页的快照重新读取；计算缓存被清掉；总览的 `DocumentReminders` 因为订阅了 `document`，重新批量读取证件，再按 `documentReminderDays` 分为已到期和即将到期。没有可显示项时整块不显示。`DocumentReminders` 若要显示新实体，订阅集合必须包含它的事件种类。

### 2. 备份导出

```mermaid
flowchart TD
  A["exportBackup"] --> B["read tx: toArray on 13 data tables"]
  B --> C["toBackupPayload: per-row strict check"]
  C --> D["drop bad rows, count droppedCount, drop orphan rows by profileId"]
  D --> E["envelope with schemaVersion = SCHEMA_VERSION"]
  E --> F["self check: checkBackupValue"]
  F -->|"fails"| X["throw UNKNOWN, no file handed out"]
  F --> G["size check against 50 MB"]
  G --> H["payload and droppedCount returned"]
```

文字回退：导出在一个只读事务里读 13 张数据表，逐行 strict 校验，剔除损坏行和指向不存在人员的孤立行并累计 `droppedCount`，写当前版本的信封，再用恢复检查自检；自检失败不交出文件，超过 50 MB 返回 `FILE_TOO_LARGE`。

### 3. 备份恢复与数据格式升级

```mermaid
sequenceDiagram
  participant UI as Restore dialog
  participant Chk as checkBackup
  participant Mig as migrateTables
  participant Tx as DataTransaction.replaceAll
  participant DB as Dexie
  participant Bus as DataChangeBus
  UI->>Chk: parseBackupText then parseBackupValue
  Chk-->>UI: NEWER_BACKUP_VERSION when version above current
  Chk->>Chk: prepareBackup, key check by file version
  Chk->>Mig: migrateTables(tables, file.schemaVersion)
  Mig-->>Chk: tables in current shape
  Chk->>Chk: validateRows, checkRelations, findConflicts
  Chk-->>UI: BackupCheckResult with payload
  UI->>Tx: replaceAll(source file, payload)
  Tx->>Chk: checkBackupValue again at entry
  Tx->>DB: rw transaction over all 15 tables
  Tx->>DB: snapshotToRestorePoint before-restore, keep last 3
  Tx->>DB: clear 13 data tables, bulkAdd rows
  Tx->>Bus: publish kind restore with old and new profileIds
```

文字回退：恢复先检查信封，版本高于当前直接拒绝，低于 `MIN_BACKUP_SCHEMA_VERSION`（2）也拒绝。通过后按文件版本检查键（旧版本允许缺少后来加的表），经 `migrateTables` 补到当前形状，逐行 strict 校验，再检查关系（`id` 唯一、`profileId` 指向存在的人）和冲突。用户确认后 `replaceAll` 入口再检查一次，然后在一个事务里先写 `before-restore` 恢复点（只保留最近 3 个），清空并写入全部数据表，提交后发 `restore` 事件。

### 4. 从恢复点恢复（旧版本恢复点）

```mermaid
sequenceDiagram
  participant UI as RestoreDialog or RestorePointList
  participant Tx as DataTransaction
  participant DB as Dexie restorePointData
  participant Mig as migrateTables
  UI->>Tx: getRestorePoint(id)
  Tx->>DB: read meta and data in r transaction
  Tx->>Tx: rawTablesOf requires every table key
  Tx-->>UI: CORRUPT_DATA when a key is missing
  Tx-->>UI: summary and tables when all keys exist
  UI->>Mig: migrateTables(tables, summary.schemaVersion)
  UI->>Tx: replaceAll(source restorePoint, id)
  Tx->>Tx: loadRestorePointTables: rawTablesOf then migrateTables
```

文字回退：`getRestorePoint` 和 `replaceAll` 里的 `loadRestorePointTables` 都先用 `rawTablesOf` 要求所有表名的键都在，之后才（在界面层或 `loadRestorePointTables` 里）调用 `migrateTables`。所以升级前创建的、缺少新表键的恢复点，在这两处会先于升级被判为损坏。这是新增表时必须处理的点，见 `code-quality-assessment.md`。
