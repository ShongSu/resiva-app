# 代码生成计划：申请进度卡片和时间线

## Summary

- Builds: 按人记录申请和时间线（第 5 版数据格式），人员详情"申请"分组，总览"申请进度"卡片，PR 登陆后询问新增身份
- Touches: packages/domain/src/contracts 和新的 applications 模块、packages/persistence（迁移、备份、存储）、apps/web 的 family 和 overview、计算和规划的通知订阅、i18n、e2e 和 perf
- Tests: 约 75 个：领域规则约 30 个，存储、迁移和备份约 20 个，通知订阅 4 个，界面组件约 15 个，端到端 4 个，性能 2 项

输入：`requirements.md`（FR1–FR6、NFR1–NFR8）、`refined-mockups/`（`mockups.md`、`interaction-spec.md`、`design-system-mapping.md`、`accessibility-checklist.md`）、`domain-design/components.md` 和 `decisions.md`（ADR-001 至 ADR-005）、`nfr-requirements/` 的六份文件（NFR1.1–NFR8.4）、代码知识库 `code-quality-assessment.md`（D1–D9）。本计划没有工作单元和用户故事，也跳过了功能设计；每一步对应到需求编号和组件。

方法：按团队的 Testing Contract，先实现一层，再写这一层的测试并运行（test-after）。

新增的数据模型元素（都由上游要求，名称见步骤）：
- 表 `applications`（ADR-001、FR1、FR6.1），索引 `id`（主键）、`profileId`（按人查询和删除连带，FR6.5）。
- 行 `Application`：`id`、`profileId`、`kind`、`otherName`、`status`、`endDate`、`steps`、`notes`（FR1.1–FR1.4、FR2.1），`createdAt`、`updatedAt`（与现有每张表相同的技术栏位，同一理由）。
- 内嵌 `ApplicationStep`：`presetKey`、`customName`、`date`、`position`（FR2.1–FR2.5；`position` 是同日按加入顺序排序的依据，领域设计审阅 R-06）。
- 通知种类 `application`（ADR-003）。
- `DeletePersonSummary` 新栏位 `applications`（FR6.5，领域设计审阅 R-04）。

## 已审阅意见的处理（审批时请确认）

| 来源 | 处理 |
|---|---|
| 需求审阅 R-01、R-04 | 冲突检查覆盖添加、改类型、改名称、改回进行中；结束日期不早于最晚步骤（Step 2） |
| 需求审阅 R-03、界面审阅 R-01 | "提交"按预设标识 `submitted` 识别；"其他"类型不显示"还没有记录提交日期"，只显示最近一步（Step 2、Step 10） |
| 界面审阅 R-02 | 申请弹窗里"添加一步"栏有未加入的内容时，保存先校验并加入；校验不过则显示错误、不保存（Step 10） |
| 界面审阅 R-03、R-04、R-05、R-06 | 英文冲突提示不用冠词；"已记录"写进选项文字；"改""删"按钮的无障碍名称带步骤名称和日期；结束、改回、删除后焦点移到分组状态行；写入失败沿用现有保存失败提示（Step 10） |
| 领域设计审阅 R-01、NFR 审阅 R-04 | 计算入口、规划器、计算报告面板都忽略 `application`；`usePersonSnapshot` 照常重读（Step 8） |
| 领域设计审阅 R-02 | 两个新界面订阅 `application`、`person`、`restore`、`reset`（Step 10） |
| 领域设计审阅 R-03 | 旧恢复点"先升级再检查"改在 `dataTransaction.ts` 的 `getRestorePoint` 和 `loadRestorePointTables`（Step 6） |
| NFR 审阅 R-02 | 备份检查执行：严格形状、长度、预设标识属于该类型、`profileId` 引用、50/40 上限（`LIMIT_EXCEEDED`）。不执行：未来日期、进行中唯一、结束日期顺序（这些在保存时检查；恢复的是当时已通过保存校验的数据，导入时不依赖设备时钟）（Step 6） |
| NFR 审阅 R-01、R-03 | 性能在真实浏览器里测，同一次运行成对测量"无申请"和"有申请"两份家庭数据，各 5 次取中位数；另加绝对上限：有申请比无申请多不超过 150 ms；NFR8.2 也放进性能脚本（Step 12） |
| NFR 审阅 R-05 | 申请写入失败用现有错误码 `STORAGE_WRITE_FAILED`，测试检查 `console.error` 只输出错误码（Step 7） |
| NFR 审阅 R-06 | 升级测试核对 13 张数据表加两张恢复点表（Step 7） |
| NFR 审阅 R-07 | 新的申请端到端测试使用带网络和 CSP 检查的现有测试夹具（Step 11） |

## 步骤

### Step 1: 确认测试命令可以运行

- [x] 不改代码，运行 `unit-test-instructions.md` 第 1 条命令（现有的证件、迁移、备份测试），确认通过。
- 对应：Testing Contract runner_step。

### Step 2: 领域 — 申请契约、校验和派生规则

- [x] `packages/domain/src/contracts/entities.ts`：新增 `APPLICATION_KINDS`（`pr`、`citizenship`、`other`）、`APPLICATION_STATUSES`（`in-progress`、`ended`）、`APPLICATION_PRESETS`（pr：`submitted`、`biometrics`、`medical`、`background`、`ppr`、`copr`、`landing`；citizenship：`submitted`、`test`、`interview`、`oath`；other：无）、`ApplicationStepSchema`、`ApplicationSchema`（严格模式，栏位见上）。
- [x] `packages/domain/src/contracts/inputs.ts`：`ApplicationInputSchema`（新增时没有 `id`、`createdAt`、`updatedAt`）。
- [x] `packages/domain/src/contracts/validation.ts`：`validateApplicationInput(input, today, existing)`：名称和自定义步骤 1–60 字、备注最多 500 字、步骤日期不晚于今天、预设标识属于该类型、同一预设最多一次、ended 必须有结束日期且不晚于今天、不早于最晚步骤、in-progress 时没有结束日期、每个申请最多 40 步、每人最多 50 个申请、同人同类型（other 按名称，去首尾空格、不分大小写）只能有一个 in-progress（与 `existing` 比较，排除自己）（FR1.1–FR1.3、FR2.2–FR2.5、NFR4.3、NFR4.4）。
- [x] 新建 `packages/domain/src/applications/progress.ts`：纯函数，不读系统日期——`sortTimeline`（日期升序，同日按 `position`）、`waitingDays(app, today)`（预设 `submitted` 到今天或结束日期，没有就 `null`）、`latestStep`、`sortApplications`（进行中在前，组内按提交日期从新到旧，没有提交的排最后）、`needsLandingPrompt(before, after, statusPeriods)`（PR 申请的 `landing` 新增或日期变化，且没有同一天开始的 PR 身份）（FR2.4、FR3.2、FR4.1、FR4.3、FR5.1、FR5.2）。从 `packages/domain/src/index.ts` 导出。
- [x] `packages/domain/src/contracts/events.ts`：`DATA_CHANGE_KINDS` 新增 `application`（ADR-003）。
- [x] `packages/domain/src/contracts/repositories.ts`：`HouseholdFactsRepository` 新增 `saveApplication(input)`、`deleteApplication(id)`、`listApplicationsForProfiles(profileIds)`；`DeletePersonSummary` 新增 `applications`（FR1.5、FR6.5）。
- [x] `packages/domain/src/contracts/backup.ts`：`BACKUP_TABLE_NAMES` 加 `applications`，`BACKUP_ROW_SCHEMAS` 加申请行（FR6.2）。
- 对应：FR1–FR2、FR3.2、FR4.1、FR4.3、FR5.1–FR5.2、NFR4.2–NFR4.4；ApplicationRecords、ADR-002。

### Step 3: 领域 — 写测试并运行

- [x] 新建 `packages/domain/test/applications.test.ts`：每条校验的通过和失败（含添加、改类型、改名称、改回进行中时的冲突，结束日期早于最晚步骤，未来日期，预设不属于该类型，重复预设，40/50 上限，多余栏位被拒绝）；排序（同日按 position）；天数（例：2026-06-01 到 2026-12-27 为 209 天；已结束 2024-02-02 到 2025-03-10 为 402 天；other 为 null）；最近一步；登陆判定的四种情况。
- [x] 运行第 2 条命令，全部通过。
- 对应：NFR7.2；FR1.2、FR1.3、FR2.3、FR2.5、FR5。

### Step 4: 存储 — 第 5 版迁移

- [x] `packages/persistence/src/migrations/index.ts`：`MIGRATION_V5`，`stores` 加 `applications: 'id, profileId'`，`upgrade` 把 `households` 和 `settings` 的 `schemaVersion` 改为 5；`MIGRATIONS` 加入它（FR6.1、NFR1.1、NFR1.2）。
- [x] `packages/persistence/src/migrations/backup.ts`：`step4To5` 补空的 `applications` 并把版本改为 5（FR6.3）。
- 对应：FR6.1、FR6.3；SchemaMigration、ADR-004。

### Step 5: 存储 — 申请读写和删除连带

- [x] `packages/persistence/src/householdFactsRepository.ts`：实现 `saveApplication`（事务内读出这个人的其他申请，调用 `validateApplicationInput`，写入一整行；成功后发出 `application` 通知）、`deleteApplication`、`listApplicationsForProfiles`；`deletePerson`、`countPersonRecords`、`previewDeletePerson` 和事务表清单都加入 `applications`；`resetAll` 已经跟随 `BACKUP_TABLE_NAMES`，确认包括（FR1.5、FR6.5、FR6.7，D7）。
- [x] 申请不进入 `getPersonSnapshot`（NFR3.3）。
- 对应：FR1、FR6.5、FR6.7；HouseholdFacts。

### Step 6: 存储 — 备份和恢复点

- [x] `packages/persistence/src/backup/checkBackup.ts`：`ADDED_IN_V5` 集合，`schemaVersion < 5` 时允许没有 `applications`，第 5 版必须有；申请行做严格形状、长度、预设属于类型、`profileId` 引用检查，以及每人 50、每申请 40 的上限（`LIMIT_EXCEEDED`）；不检查未来日期、进行中唯一和结束日期顺序（NFR 审阅 R-02）（FR6.3、NFR4.5、D3）。
- [x] `packages/persistence/src/backup/shape.ts` 和 `payload.ts`：两处表转换和 `toBackupPayload` 加入 `applications`（D1）。
- [x] `packages/persistence/src/dataTransaction.ts`：`getRestorePoint` 和 `loadRestorePointTables` 先按恢复点的版本调用升级步骤，再用 `rawTablesOf` 检查（FR6.4、D4）。
- 对应：FR6.2–FR6.4、NFR2.1–NFR2.4、NFR4.5；BackupService。

### Step 7: 存储 — 写测试并运行

- [x] `packages/persistence/test/migrations.test.ts`：版本列表 `[2, 3, 4, 5]`，`SCHEMA_VERSION` 为 5；第 4 版数据库（13 张数据表都有数据，加两张恢复点表）升级后每张表行数和内容不变、`applications` 为空、版本为 5（NFR1.1）；更新现有写死 4 和 15 张表的断言（D6）。
- [x] `packages/persistence/test/backup-check.test.ts`：第 2、3、4 版没有 `applications` 通过；第 5 版缺 `applications` 无效；第 6 版被拒绝（原来用 5 表示"更新版本"的断言改为 6，D5）；超上限 `LIMIT_EXCEEDED`；引用不存在的人报引用错误。
- [x] `packages/persistence/test/backup-roundtrip.test.ts`：两人带申请和步骤，导出再恢复逐字段一致（NFR2.3）；第 4 版恢复点在升级后能预览和恢复（NFR2.2）。
- [x] 新建 `packages/persistence/test/applications.test.ts`：保存、冲突被拒绝且不写入、删除、删除人员连带删除且数量一致、清空后为空、保存成功只发一次 `application` 通知、写入失败时 `console.error` 只输出 `RESIVA_ERROR STORAGE_WRITE_FAILED`（NFR2.5、NFR4.1）。
- [x] 用到 `schemaVersion` 4 或第 5 版"更新版本"的其他现有测试按 D5、D6 更新：`apps/web/src/features/backup/RestoreDialog.test.tsx`、`BackupExportDialog.test.tsx`、`RestorePointList.test.tsx`、`packages/persistence/test/backup-u6.test.ts`、`packages/domain/test/backup-u6.test.ts`、`packages/test-fixtures/src/backup.ts` 的 `BACKUP_FIXTURE_SCHEMA_VERSION`；`apps/web/e2e/data/backup-v5.json` 改为 `backup-v6.json`（`schemaVersion: 6`），并更新 `backup-reports.spec.ts` 的 T-22。
- [x] 运行第 3 条命令，全部通过。
- 对应：NFR1、NFR2、NFR7.2。

### Step 8: 通知订阅 — 计算、规划和报告忽略申请

- [x] `apps/web/src/app/CalculationProvider.tsx`：`application` 和 `settings` 一样不清缓存（NFR3.1）。
- [x] `apps/web/src/features/planner/PlannerProvider.tsx`：`application` 不触发重新加载（NFR3.2）。
- [x] `apps/web/src/features/reports/CalculationReportPanel.tsx`：`application` 不触发重新计算（NFR 审阅 R-04）。
- [x] `apps/web/src/features/family/usePersonSnapshot.ts`：保持现状（照常重读，ADR-003 接受）。
- 对应：NFR3；CalculationProvider、ADR-003。

### Step 9: 通知订阅 — 写测试并运行

- [x] `apps/web/src/app/CalculationProvider.test.tsx`：`application` 通知后三种计算函数调用次数为 0。
- [x] `apps/web/src/features/planner/PlannerProvider.test.tsx`：`application` 通知后计划不重新加载。
- [x] `apps/web/src/features/reports/CalculationReportPanel.test.tsx`：`application` 通知后不重新计算。
- [x] 运行第 4 条命令，全部通过。
- 对应：NFR3.1、NFR3.2。

### Step 10: 界面 — "申请"分组、弹窗、总览卡片、文案

- [x] 新建 `apps/web/src/features/applications/useApplications.ts`：按人员读申请，订阅 `application`、`person`、`restore`、`reset` 后重读（领域设计审阅 R-02）。
- [x] 新建 `apps/web/src/features/family/ApplicationsSection.tsx`、`ApplicationFormDialog.tsx`、`ApplicationEndDialog.tsx`、`LandingStatusPrompt.tsx`：按 `interaction-spec.md` 第 2–5 节和本计划"已审阅意见的处理"表；顶部明文存储提示和"不记录申请号或 UCI"（NFR4.2、NFR4.6）；登陆询问选"新增"时调用现有 `saveStatusPeriod`（FR5）；测试 id 按 `interaction-spec.md`。
- [x] `apps/web/src/features/family/PersonFormPage.tsx`：新增分组 `applications`（排在证件之后、管理之前），id `section-applications`（FR4、FR3.3）。
- [x] `apps/web/src/features/family/ManageSection.tsx` 和 `FamilyPage.tsx`：删除确认和删除后的通知显示申请数（FR6.5）。
- [x] 新建 `apps/web/src/features/overview/ApplicationProgressCard.tsx`；`PersonResultSection.tsx` 在 OAS 卡片后加入它，占满一行，只在有进行中申请时显示（FR3）。
- [x] `packages/i18n/src/en-CA.json`、`zh-Hans.json`：`applications.*` 文案（`interaction-spec.md` 第 6 节加审阅调整），英文复数用 `_one/_other`；`detail.sections.applications`；`manage.*` 和 `backup.table.applications`（D1）。不用禁用词（FR3.4、NFR5.1）。
- 对应：FR1–FR5、FR6.5、NFR4.2、NFR4.6、NFR5、NFR6；ApplicationsSection、ApplicationProgressCard、ADR-005。

### Step 11: 界面和端到端 — 写测试并运行

- [x] 新建 `apps/web/src/features/family/ApplicationsSection.test.tsx`：添加 PR 申请并加步骤；预设已记录项显示"（已记录）"且不可选；"添加一步"栏未加入时保存会加入；冲突提示；结束和改回进行中（含冲突）；删除确认；焦点移到状态行；写入失败提示且弹窗保留内容；登陆询问的出现、新增和不新增、同日已有 PR 身份时不出现。
- [x] 新建 `apps/web/src/features/overview/ApplicationProgressCard.test.tsx`：没有进行中申请不显示；每个申请一行；天数和最近一步；"其他"类型不显示提交提示；链接到 `section-applications`；中文界面不出现禁用词；收到 `restore` 后刷新。
- [x] `apps/web/src/features/family/PersonDetail.test.tsx`：七个分组（含申请）（D6）。
- [x] 新建 `apps/web/e2e/applications.spec.ts`（使用 `fixtures.ts` 里带网络和 CSP 检查的测试夹具，NFR 审阅 R-07）：在详情页添加 PR 申请和三个步骤，总览出现卡片和天数；记录登陆后选"新增 PR 身份"，身份时间线出现新的一段；导出备份、重置、恢复后申请还在；360 像素无横向滚动。
- [x] `apps/web/e2e/accessibility.spec.ts`：带申请卡片的总览和"申请"分组过 axe。
- [x] 运行第 5、6、7 条命令，全部通过。
- 对应：FR1–FR6、NFR4.1、NFR5.1、NFR6.1。

### Step 12: 性能

- [x] `packages/test-fixtures/src/scale.ts`：新增家庭基准的"带申请"版本（20 人，每人 3 个申请、每个 8 步），以及一个"上限"单人数据（50 个申请、每个 40 步）。
- [x] `apps/web/perf/catalog.ts` 和 `scenarios.spec.ts`：新增 NFR8.1（同一次运行里交替打开"无申请"和"带申请"两份家庭数据的总览，各 5 次取中位数；判定：带申请的中位数不超过无申请的 1.2 倍，且多出的部分不超过 150 ms）和 NFR8.2（上限数据下打开人员详情到"申请"分组出现，少于 1 秒）。
- [x] 运行第 8 条命令（快速模式），确认两项能跑出结果；正式测量在构建测试阶段。
- 对应：NFR8.1–NFR8.4。

### Step 13: 文档和追溯

- [x] `docs/release/rollback-check.md`：加一行说明第 5 版之后回滚检查脚本里写死的版本号需要更新（D 段"回滚检查"，不在 CI）。
- [ ] 写 `code-summary.md`、`traceability.json`（本阶段 Step 5 文件）。
- 对应：NFR7.2。

## 需求对应

| 步骤 | 需求 |
|---|---|
| Step 2–3 | FR1.1–FR1.4、FR2.1–FR2.5、FR3.2、FR4.1、FR4.3、FR5.1、FR5.2、NFR4.2–NFR4.4、NFR7.2 |
| Step 4–7 | FR1.5、FR6.1–FR6.5、FR6.7、NFR1.1、NFR1.2、NFR2.1–NFR2.5、NFR4.1、NFR4.5 |
| Step 8–9 | NFR3.1–NFR3.3 |
| Step 10–11 | FR1–FR5、FR2.6、FR3.1、FR3.3、FR3.4、FR4.2、FR5.3、FR6.5、FR6.6、NFR2.6、NFR4.6、NFR4.7、NFR5.1、NFR6.1 |
| Step 12 | NFR8.1–NFR8.4 |
| Step 13 | NFR7.2 |

FR6.6（出行 CSV 和计算报告不含申请）：这两处只读 `PersonFactsSnapshot` 和出行，申请不进入快照（Step 5），现有导出测试保持通过即可证明。

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "team",
  "ordering": "每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。",
  "scope": "security-patch",
  "test_strategy": "standard",
  "project_type": "brownfield",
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
      "Include a targeted regression for the bug or vulnerability.",
      "Keep the existing test suite green."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Verify the existing test runner/configuration and record the exact unit-scoped command.",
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
      "Verify the existing test runner/configuration and record the exact unit-scoped command.",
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
  "input_sha256": "sha256:81c8792dd6b2866c0f943bef9381b08f8fb8556b1abb9579b62dfa3217d6a0cf",
  "contract_sha256": "sha256:39bda65760518c7a18ff2d8f8cf0125eb8b6a156ad1ea8ef07473eb66bd28117"
}
```
