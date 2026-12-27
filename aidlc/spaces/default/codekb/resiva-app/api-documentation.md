# API Documentation

本系统没有网络 API，没有后端，没有 HTTP 端点。下面是内部接口面。

## 1. 数据契约（`packages/domain/src/contracts/`）

### PersonProfile（`entities.ts`）

字段：`id`、`householdId`、`nickname`、`homeCountry`（只能是 `CA`）、`trackingStartDate`、`birthDate?`（`IsoDateSchema`，第 49 行）、`displayColor?`、`nationality?`、`notes?`、`archived`、`createdAt`、`updatedAt`。

### PersonInput（`inputs.ts`）

`birthDate: z.string().optional()`（第 30 行）。`validation.ts`（第 126 行）按选填日期校验：合法日期且不晚于今天；空字符串在 `normalizePerson` 中被去掉。

### PersonFactsSnapshot（`inputs.ts`）

`profile` + `statusPeriods` + `coveragePeriods` + `participations` + `ruleExceptions` + `exclusionPeriods` + `documents`。快照带完整 `profile`，引擎可直接读 `snapshot.profile.birthDate`。

### EvaluationInput 与结果

- `EvaluationInput`：`snapshot`、`evaluationDate`、`knownThrough?`、`ruleVersion?`、`options?`（`citizenshipSafetyMarginDays`、`projection`、`planned`）。
- `RuleId`：`CA_PR_RESIDENCY`、`CA_CITIZENSHIP_PRESENCE`（常量 `RULE_IDS`）。
- `EvaluationStatus`：八个值。`RuleEvaluation` 没有 `isEligible` 类字段，常量 `FORBIDDEN_RESULT_FIELDS` 记录禁用字段。

### 备份信封（`backup.ts`）

`{ format: 'resiva-backup', schemaVersion, exportedAt, appVersion, encrypted: false, data }`。`data` 含 `household`、`people` 等 13 个键。上限 50 MB、200 条计划、最多 20 条问题。`PersonProfileStrictSchema = PersonProfileSchema.strict()`。

## 2. 仓库接口（`contracts/repositories.ts`）

### HouseholdFactsRepository（约 24 个方法）

- 人员：`createPerson`、`createPersonWithInitialFacts`、`updatePerson(id, input)`、`listPeople({ includeArchived })`、`setArchived`、`previewDeletePerson`、`deletePerson`、`getPersonSnapshot(profileId)`。
- 另有：状态区间、覆盖区间、特殊记录、证件批量读取；出行 `saveTrip`、`previewTripChange`、`applyTripChange`、`listTrips`。
- 注意：`updatePerson` 用传入的 `PersonInput` 重建行，只保留旧的 `displayColor`、`archived`、`createdAt`、`householdId`、`id`；`birthDate`、`nationality`、`notes` 取决于入参。

### SettingsRepository

`get`、`update`。

### DataTransaction（`contracts/backup.ts`）

`importTrips`、`exportBackup`、`countUnreadableRows`、`replaceAll`、`resetAll`、`listRestorePoints`、`getRestorePoint`。

### PlannerRepository

`contracts/planner.ts`，本次只浏览，没有细读。

### DataChangeBus（`contracts/events.ts`）

`subscribe`、`publish`。事件种类：`person`、`status`、`coverage`、`special`、`document`、`trip`、`planned`、`settings`、`restore`、`reset`。

## 3. 计算引擎入口（`packages/domain/src/engine/index.ts`）

- 规则：`evaluatePrResidency`、`evaluateCitizenshipResidency`，输入 `EvaluationInput`，返回 `Result<RuleEvaluation>`。
- 日与扫描：`normalizeDays(snapshot, range, planned?, { knownThrough? })` 返回逐日 `DailyStatus`（`state`、`qualifyingStatus`）；`scanWindow`（规则参数仅 `'pr' | 'citizenship'`，以身份区间为前提）；`decide`；`summarizeDays`；`clipPlannedToFuture`。
- 规划与报告：`comparePlan`、`planScenario` 等、`buildReportFacts`。
- 元数据：`listRuleDefinitions`、`sourceRefs`、`isOfficialUrl`。
- 在各自文件导出、未从 `engine/index.ts` 再导出：`DayClassifier`、`abroadIntervals`、`coverageIntervals`、`statusIntervals`、`mergeIntervals`、`IntervalCursor`（要求按天递增调用）。
- `DayClassifier.stateOf(day)`：见 `architecture.md` 的日分类优先级。只有 `completenessAttested: true` 的覆盖区间才算数。

## 4. 日历工具（`calendar/calendar.ts`）

`toDayNumber`、`fromDayNumber`、`addDays`、`daysBetween`、`countDaysInclusive`、`compareIsoDate`、`sameDayYearsBefore`、`sameDayYearsAfter`（2 月 29 日在非闰年取 3 月 1 日）。

## 5. 持久化接口（`packages/persistence/src/`）

- `createStorageServices` 返回 `{ facts, settings, planner, dataTransaction, bus }`（`index.ts`）。
- 备份检查（`backup/checkBackup.ts`）：`parseBackupText`、`parseBackupValue`、`prepareBackup`、`validateRows`、`checkRelations`、`finishBackupCheck`、`checkBackupSync`、`checkBackupValue`、`findConflicts`。
- 升级：`migrateTables(tables, fromVersion)`（`migrations/backup.ts`），常量 `MIN_BACKUP_SCHEMA_VERSION = 2`；`parseBackupValue` 对高于当前的版本返回 `NEWER_BACKUP_VERSION`，`useRestoreCheck.ts` 对低于最小版本报 `UNSUPPORTED_VERSION`。
- 导出：`toBackupPayload`（`backup/payload.ts`），逐行校验，剔除损坏行并计数 `droppedCount`。
- 恢复点：`snapshotToRestorePoint`、`loadRestorePointTables`（`dataTransaction.ts`）。

## 6. i18n（`packages/i18n/src/index.ts`）

`createI18n`、`switchLanguage`、`loadLanguage`、`formatDisplayDate`（固定 UTC）、`formatDays`（整数不带小数，半天显示一位小数）、`formatPeriod`、`formatCountryName`。英文键带 `_one/_other` 复数后缀，中文没有。已有键包括 `family.birthDate`、`result.cardTitle.pr|citizenship`、`result.state.*`、`result.countedDays`、`result.notOfficial`、`explanation.*`。

## 7. React 层 API（`apps/web/src/app/`）

- `CalculationProvider`：`useRuleEvaluation`，缓存策略见 `architecture.md`。
- `RuleResultCard`：`kind: 'pr' | 'citizenship'`，`CardStateKey`、`STATE_ICONS`、`result.cardTitle.<kind>` 均按这两种写死。
- `PersonResultSection`：入参 `person: PersonProfile`、`evaluationDate`、`knownThrough`。
