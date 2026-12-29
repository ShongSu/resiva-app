# 代码摘要：申请进度卡片和时间线

依据：`code-generation-plan.md`（13 步，48 项全部打勾）、`unit-test-instructions.md`、`traceability.json`（54 个编号全部 OK）。

## 改动和新建的文件

### 领域（`packages/domain`）
- 修改 `src/contracts/entities.ts`：`APPLICATION_KINDS`、`APPLICATION_STATUSES`、`APPLICATION_PRESETS`、`ApplicationStepSchema`、`ApplicationSchema`。
- 修改 `src/contracts/inputs.ts`：`ApplicationInputSchema`、`ApplicationStepInputSchema`；`DeletePersonSummary.applications`。
- 修改 `src/contracts/validation.ts`：`validateApplicationInput(input, today, existing)`、`normalizeApplicationName`。
- 修改 `src/contracts/common.ts`：`ISSUE_CODES` 加 `APPLICATION_CONFLICT`、`TOO_MANY`。
- 修改 `src/contracts/events.ts`：通知种类 `application`。
- 修改 `src/contracts/repositories.ts`：`saveApplication`、`deleteApplication`、`listApplicationsForProfiles`。
- 修改 `src/contracts/backup.ts`：`applications` 表和行结构；恢复点里 `applications` 可选。
- 新建 `src/applications/progress.ts`：`sortTimeline`、`latestStep`、`submittedDate`、`waitingDays`、`sortApplications`、`landingDate`、`needsLandingPrompt`；`src/index.ts` 导出。
- 新建 `test/applications.test.ts`（53 个测试）。

### 存储（`packages/persistence`）
- 修改 `src/migrations/index.ts`（`MIGRATION_V5`）、`src/migrations/backup.ts`（`step4To5`）、`src/index.ts`、`src/db.ts`。
- 修改 `src/householdFactsRepository.ts`：申请读写、删除人员连带、数量预览。
- 修改 `src/backup/checkBackup.ts`、`src/backup/shape.ts`、`src/backup/payload.ts`；新建 `src/backup/applicationRows.ts`（预设是否属于类型，检查和导出共用）。
- 修改 `src/dataTransaction.ts`：`restorePointTablesOf`，旧恢复点先升级再检查。
- 新建 `test/applications.test.ts`（16 个测试）；更新 `test/` 下 `migrations`、`backup-check`、`backup-roundtrip`、`backup-u6`、`householdFacts-u2`、`import-u7`、`infrastructure`、`rollback-u5`、`settings-u4` 测试。

### 测试夹具（`packages/test-fixtures`）
- 修改 `src/backup.ts`（`applications: []`，`BACKUP_FIXTURE_SCHEMA_VERSION` 为 5）、`src/scale.ts`（`generateScaleApplications`）、`src/index.ts`。

### 网页（`apps/web`）
- 修改 `src/app/CalculationProvider.tsx`、`src/features/planner/PlannerProvider.tsx`、`src/features/reports/CalculationReportPanel.tsx`：忽略 `application` 通知；三个对应测试各加一例。
- 新建 `src/features/applications/useApplications.ts`。
- 新建 `src/features/family/ApplicationsSection.tsx`、`ApplicationFormDialog.tsx`、`ApplicationEndDialog.tsx`、`LandingStatusPrompt.tsx`。
- 修改 `src/features/family/PersonFormPage.tsx`、`ManageSection.tsx`、`FamilyPage.tsx`、`RecordParts.tsx`（`DeleteRecordDialog` 加可选 `onCloseAutoFocus`）。
- 新建 `src/features/overview/ApplicationProgressCard.tsx`；修改 `PersonResultSection.tsx`。
- 新建 `src/features/family/ApplicationsSection.test.tsx`（16 个）、`src/features/overview/ApplicationProgressCard.test.tsx`（6 个）；修改 `PersonDetail.test.tsx`（七个分组）；更新 `src/features/backup/` 下三个测试。
- 端到端：新建 `e2e/applications.spec.ts`（4 个场景）；修改 `e2e/accessibility.spec.ts`、`e2e/fixtures.ts`、`e2e/backup-reports.spec.ts`；`e2e/data/backup-v5.json` 改为 `backup-v6.json`。
- 性能：修改 `perf/fixtures.ts`、`perf/catalog.ts`、`perf/judge.ts`（`judgeOverhead`）、`perf/report.ts`、`perf/helpers.ts`、`perf/scenarios.spec.ts`；`scripts/test/perfJudge.test.ts` 加测试。

### 文案和文档
- 修改 `packages/i18n/src/en-CA.json`、`zh-Hans.json`：`applications.*`、`detail.sections.applications`、`manage.applications`、`backup.table.applications` 和几条 `validation.*`。
- 修改 `docs/release/rollback-check.md`：第 5 版之后回滚检查脚本里写死的版本号需要更新。

## 主要实现决定
- 一张新表 `applications`，步骤内嵌在申请行里（ADR-001）；数据格式升到第 5 版，旧数据库和第 2–4 版备份自动补空表。
- 冲突的问题路径是 `['kind']`，"其他"类型是 `['otherName']`。
- 超过 40 步在行结构校验里失败，检查时改报 `LIMIT_EXCEEDED`；每人 50 个在关系检查里判断。
- 导出时剔除预设不属于类型的申请，避免导出自检失败。
- 写入失败：存储层只抛出带错误码的 `StorageFailure`，不记日志；`RESIVA_ERROR STORAGE_WRITE_FAILED` 这一行由 `apps/web/src/lib/save.ts` 输出，界面测试核对。
- 总览卡片加载时不显示骨架屏（多数人没有进行中申请，骨架屏会闪一下）。
- 弹窗有改动时，取消、关闭和 Esc 先问"放弃这些改动？"；"进行中""已结束"小标题只在两组都有时显示。

## 测试结果
| 命令 | 结果 |
|---|---|
| 第 2 条（领域） | 53 个通过 |
| 第 3 条（存储、迁移、备份） | 10 个文件 273 个通过 |
| 第 4 条（通知订阅） | 59 个通过 |
| 第 5 条（界面组件） | 4 个文件 61 个通过 |
| 第 6 条（文案） | i18n 73 个、完整性 4 个通过 |
| 第 7 条（端到端） | chromium-mobile、chromium-desktop、webkit-mobile 47 个通过，2 个原有跳过；firefox-desktop 15 个失败（见下） |
| 第 8 条（性能快速模式） | NFR8.1：有申请 755 ms，无申请 755 ms，达到；NFR8.2：132 ms，达到 |
| `npm run typecheck --workspaces --if-present` | 通过 |
| prettier、eslint | 通过 |

## 写了但本阶段没有执行或没有通过的测试
- **firefox-desktop 端到端 15 个失败**：本机 Firefox 里 `navigator.storage.persist()` 不返回，引导第 3 步停住；没有改动的 `backup-reports.spec.ts` 也一样失败。这是已有问题，与申请功能无关。产品负责人选择按已知失败接受。CI 只跑两个 Chromium 项目。
- **全仓库覆盖率（80%，domain 95%）**：按文件运行的命令不检查覆盖率，留到构建测试阶段的 `npm run verify`。
- **性能正式测量**：本阶段只跑了快速模式，正式测量在构建测试阶段。

## 偏离计划的地方
- 第 43 项"全部通过"：Firefox 未通过，产品负责人接受为已知失败后打勾。
- 新增共用文件 `packages/persistence/src/backup/applicationRows.ts`，`RecordParts.tsx` 加了一个可选属性，`e2e/fixtures.ts` 加了辅助函数和常量；计划没有逐个列出。
- `validateRows` 让游标跳过末尾的空表，检查结果不变。
- 性能夹具的 `toBackupFile` 补了 `applications`，否则第 5 版恢复会被拒绝。
- 开发者有一次用 `sed -i` 改 `scenarios.spec.ts`（规则要求用文件工具），结果已核对无误。
