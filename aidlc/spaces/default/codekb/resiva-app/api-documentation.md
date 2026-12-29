# API Documentation

本系统没有网络 API，没有后端，没有 HTTP 端点。下面是内部接口面，只记录签名和约定；文件位置的总览见 `code-structure.md`。

## 1. 数据契约（`packages/domain/src/contracts/`）

- `PersonProfile`（`entities.ts`）：`id`、`householdId`、`nickname`、`homeCountry`（只有 `CA`）、`trackingStartDate`、`birthDate?`、`displayColor?`、`nationality?`、`notes?`、`archived`、`createdAt`、`updatedAt`。`validatePersonInput` 对 `birthDate` 只检查合法日期且不晚于今天。
- `StatusPeriod`：`{ id, profileId, country, statusType, startDate, endDate|null, certainty?, notes? }`。`STATUS_TYPES` 有五个值，保存时同一人区间不能重叠（`STATUS_OVERLAP`）。
- `DocumentMetadata`：`{ id, profileId, documentType, expiryDate, nickname? }`，输入 `DocumentInputSchema`，校验 `validateDocumentInput`。
- `PersonFactsSnapshot`（`inputs.ts`）：`profile`、`statusPeriods`、`coveragePeriods`、`participations`、`ruleExceptions`、`exclusionPeriods`、`documents`。`EvaluationInputSchema` 嵌入整个快照。
- `DeletePersonSummary`（`inputs.ts`）：删除预览和结果的计数。

## 2. 备份契约（`contracts/backup.ts`）

- `BACKUP_TABLE_NAMES`：13 项。`BACKUP_ROW_SCHEMAS`：13 个 strict 行结构。
- `BackupTables`、`RawBackupTables`、`BackupDataSchema`（`.strict()`，`data` 有 `household` 加另外 12 个键）、`RestorePointDataSchema`（`tables` 也是 strict 的 13 个键）。
- 信封：`{ format: 'resiva-backup', schemaVersion, exportedAt, appVersion, encrypted: false, data }`，上限 50 MB。
- `BackupCounts` 只含 `people`、`trips`、`plannedTrips`（`RestorePointSchema.counts` 同样如此）。
- 当前 `SCHEMA_VERSION` 是 4；本地库 15 张表，13 张数据表加 `restorePoints`、`restorePointData`。

## 3. 仓库接口（`contracts/repositories.ts`）

- `HouseholdFactsRepository`（约 24 个方法）：人员的创建、更新、列表、归档、`previewDeletePerson`、`deletePerson`、`getPersonSnapshot(profileId)`；状态、覆盖区间、特殊记录和证件的保存；出行 `saveTrip`、`previewTripChange`、`applyTripChange`、`listTrips`。
  - `deleteSpecialRecord(kind, id)` 的 `SPECIAL_RECORD_KINDS` 只有 `rule-exception`、`exclusion-period`、`document`。
  - `listDocumentsForProfiles(profileIds)`：一次 `anyOf` 批量读，坏行跳过并返回 `skipped` 计数。
  - `updatePerson(id, input)` 整份替换，没带的选填字段被删。
- `SettingsRepository`：`get`、`update`。`settings.documentReminderDays` 取 90、180、365，缺省 180。
- `DataTransaction`：`importTrips`、`exportBackup`、`countUnreadableRows`、`replaceAll`、`resetAll`、`listRestorePoints`、`getRestorePoint`。
- `PlannerRepository`：`contracts/planner.ts`，本次没有细读。

## 4. 事件（`contracts/events.ts`）

`DataChangeBus` 提供 `subscribe` 和 `publish`。`DATA_CHANGE_KINDS` 共 10 种：`person`、`status`、`coverage`、`special`、`document`、`trip`、`planned`、`settings`、`restore`、`reset`。各订阅者订阅了哪些见 `architecture.md` 的 Data Flow。

## 5. 引擎入口（`engine/index.ts`）

- 规则：`evaluatePrResidency`、`evaluateCitizenshipResidency`，输入 `EvaluationInput`。
- OAS：`evaluateOasResidence(input: OasResidenceInput)`，输入 `{ snapshot, evaluationDate, knownThrough }`，返回 `Result<OasResidenceResult>`。结果有三种 `state`：`missing-birth-date`、`under-eighteen`、`computed`。常量 `OAS_TEN_YEARS`（10）、`OAS_TWENTY_YEARS`（20）、`OAS_FORTY_YEARS`（40）、`OAS_LONG_ABSENCE_DAYS`（183）、`OAS_STAT_VERSION`（`0.1.0`）、`OAS_SOURCE_LINKS`。
- 日与扫描：`normalizeDays`、`scanWindow`（规则参数 `ScanRule`）、`decide`、`summarizeDays`、`clipPlannedToFuture`。
- 规划与报告：`comparePlan`、`planScenario`、`preparePlan`、`buildReportFacts`。
- 其他：`listRuleDefinitions`、`sourceRefs`、`isOfficialUrl`、`isBackupReminderDue`、出行计划函数（`planTripChange` 等）。

## 6. 持久化接口（`packages/persistence/src/`）

- `createStorageServices` 返回 `facts`、`settings`、`planner`、`dataTransaction`、`bus`。
- 备份检查（`backup/checkBackup.ts`）：`parseBackupText`、`parseBackupValue`（版本高于当前返回 `NEWER_BACKUP_VERSION`）、`prepareBackup`、`validateRows`、`checkRelations`、`finishBackupCheck`、`checkBackupSync`、`checkBackupValue`。
- 升级：`migrateTables(tables, fromVersion)`，`MIN_BACKUP_SCHEMA_VERSION = 2`。
- 导出：`toBackupPayload`，逐行校验，剔除损坏行并累计 `droppedCount`。
- 迁移常量：`MIGRATION_V4` 等由 `index.ts` 导出，`SCHEMA_VERSION` 由 `MIGRATIONS` 数组最大版本得出。

## 7. React 层（`apps/web/src/app/CalculationProvider.tsx`）

`useRuleEvaluation`、`usePrEvaluation`、`useCitizenshipEvaluation`、`useOasResidence`、`useComputeReport`，缓存键函数 `cacheKey`、`oasCacheKey`。
