## Developer Code Scan Results

扫描对象：工作区根目录 `./`（单仓库 resiva-app，head_commit `a34e0db9fa9dfaf04126ddfde78b47ff9c5c300d`，深度 Standard，范围 FULL 重扫）。工作树里除 AI-DLC 自己的文件外，只有 `apps/web/vite.config.ts` 有未提交改动（`preview.host: true`，与本意图无关）。没有运行任何测试、构建或程序。上一次扫描（commit b83ba13）只当作线索，下面的事实都已对照当前源码重新核对；OAS 改动（d38baab）的相关文件已读。

### Scan Coverage
- **Analyzed deeply**:
  - `./package.json`、`./vitest.config.ts`、`./.github/workflows/ci.yml`
  - `./packages/domain/src/contracts/`（`entities.ts`、`inputs.ts`、`validation.ts`、`backup.ts`、`repositories.ts`、`events.ts`）
  - `./packages/domain/src/engine/oasResidence.ts`（只读签名、常量和入口，约前 280 行）、`./packages/domain/src/engine/index.ts`（OAS 导出）
  - `./packages/persistence/src/`（`db.ts`、`rows.ts`、`index.ts`、`dataChangeBus.ts`、`dataTransaction.ts`、`settingsRepository.ts`、`householdFactsRepository.ts`）
  - `./packages/persistence/src/migrations/`（`index.ts`、`backup.ts`）
  - `./packages/persistence/src/backup/`（`checkBackup.ts`、`shape.ts`、`payload.ts`、`readAll.ts`、`countUnreadable.ts`）
  - `./packages/persistence/package.json`
  - `./packages/test-fixtures/src/backup.ts`
  - `./apps/web/src/features/family/`（`PersonFormPage.tsx`、`DocumentsSection.tsx`、`ManageSection.tsx`、`FamilyPage.tsx`、`RecordParts.tsx`、`usePersonSnapshot.ts`、`StatusTimelineSection.tsx` 前 120 行）
  - `./apps/web/src/features/overview/`（`OverviewPage.tsx`、`PersonResultSection.tsx`、`DocumentReminders.tsx`、`OasResultCard.tsx`）
  - `./apps/web/src/app/`（`CalculationProvider.tsx`、`AppShell.tsx`）
  - `./apps/web/package.json`
  - `./apps/web/e2e/data/backup-v5.json`，以及 `./apps/web/e2e/backup-reports.spec.ts` 第 195 至 235 行
- **Skimmed only**（用搜索确认引用，没有逐行读）:
  - `./packages/persistence/test/`（15 个测试文件：只看了 `SCHEMA_VERSION`、15 张表、13 张表的硬编码位置）
  - `./packages/domain/test/`（`fixtures-u6.test.ts`、`backup-u6.test.ts`、`contracts.test.ts` 的相关行）
  - `./packages/i18n/`（`en-CA.json`、`zh-Hans.json` 只确认了 `detail.sections`、`documents`、`reminders`、`manage`、`oas`、`backup.table` 等分组存在；`test/i18n.test.ts` 只看到 `backup.table.<表名>` 的键检查）
  - `./packages/ui/src/`（只看目录）、`./packages/domain/src/engine/`（其余引擎文件）、`./packages/domain/src/calendar/`、`./packages/domain/src/import/`
  - `./apps/web/src/features/`（`backup`、`calendar`、`import`、`onboarding`、`planner`、`privacy`、`reports`、`settings`、`trips`、`people`）、`./apps/web/src/lib/`、`./apps/web/src/components/`、`./apps/web/src/test/`
  - `./apps/web/src/features/family/`（`ProfileSection.tsx`、`CoverageSection.tsx`、`SpecialCasesSection.tsx`、`PersonList.tsx` 只通过搜索看过片段）
  - `./apps/web/e2e/`（其余 spec）、`./apps/web/perf/`（`rollback.spec.ts`、`fixtures.ts` 的相关行）
  - `./scripts/`（`rollback-check.mjs`、`lib/rollbackRecord.mjs`、`test/rollbackCheck.test.ts` 的版本号相关行）、`./docs/`（PRD 第 7 节数据模型表，`release/rollback-check.md`）
  - `./eslint.config.js`（只看到 `ENGINE_FUNCTIONS` 一段）、`./.github/workflows/cross-browser.yml`（只确认存在）
- **Left out**（没有打开）:
  - `./.git/`、`./node_modules/`、`./coverage/`、`./test-results/`、`./.vitest/`、`./.tmp/`（构建产物、缓存、本地临时文件）
  - AI-DLC 自身：`./.kiro/`、`./aidlc/`（除上一次扫描交接文件外）、`./AGENTS.md` 和 `./.gitignore` 里 AI-DLC 标记的部分

### Packages Found
- `resiva-app`（根）— npm workspaces 根，私有，0.1.0，`engines.node` 22.x — TypeScript — 汇总脚本（format、lint、typecheck、test、test:coverage、build、check:dist、test:e2e、verify、rollback-check 等）。
- `@resiva/domain` — 库 — TypeScript — 纯计算与契约：`contracts/`（zod 实体、输入、校验、备份、仓库接口、事件）、`engine/`（PR、入籍、OAS 居住年限、规划、报告）、`calendar/`、`import/`。
- `@resiva/persistence` — 库 — TypeScript — Dexie 仓库（`HouseholdFactsRepository`、`SettingsRepository`、`PlannerRepository`、`DataTransaction`）、数据格式升级、备份检查、恢复点。依赖 `@resiva/domain`、`dexie ^4.4.7`、`zod ^4.6.7`。
- `@resiva/i18n` — 库 — TypeScript、JSON — `en-CA.json` 与 `zh-Hans.json`。
- `@resiva/ui` — 库 — TSX — Radix + Tailwind 组件（`Button`、`Card`、`DateField`、`Dialog`、`Input`、`Select`、`Label`、`Skeleton` 等）。
- `@resiva/test-fixtures` — 仅测试用 — TypeScript — 确定性夹具，只用虚构人物。
- `@resiva/web`（`apps/web`）— 应用 — TSX — React 19 PWA，无后端。路由在 `app/AppShell.tsx`：`/`、`/family`、`/family/new`、`/family/:personId`、`/trips`、`/reports`、`/settings`，其余懒加载。
- `scripts/` — 发布与审计工具（`.mjs`）及其测试。

依赖方向：`web → {domain, persistence, i18n, ui}`；`persistence → domain`；`test-fixtures → domain`（仅类型）；`domain` 不依赖其他包。

### Build System
- **Type**: npm workspaces 单仓库；Vite 8 + `vite-plugin-pwa` 构建 `apps/web`；各包以源码直接暴露（`exports: ./src/index.ts`），没有单独的包构建。
- **Config Files**: `package.json`、`package-lock.json`、`tsconfig.base.json`、各包 `tsconfig.json`、`vitest.config.ts`、`eslint.config.js`、`.prettierrc`、`.nvmrc`、`apps/web/vite.config.ts`、`apps/web/playwright.config.ts`。
- **Build Dependencies**: `npm run verify` 的顺序为 format:check、lint、typecheck、test:coverage、audit:check、licenses:check、build、check:dist、Playwright（`chromium-mobile`、`chromium-desktop`）。

### APIs Discovered
- 没有网络 API，没有后端。下面是本意图相关的内部接口：
- `HouseholdFactsRepository`（C1）— `packages/domain/src/contracts/repositories.ts` — 约 24 个方法。证件（最接近新实体的现有模式）：`saveDocument(input)`、`deleteSpecialRecord('document', id)`（`SPECIAL_RECORD_KINDS` 只有 `rule-exception`、`exclusion-period`、`document` 三种）、`listDocumentsForProfiles(profileIds)`（总览批量读取，一次 `anyOf`，坏行跳过并返回 `skipped` 计数）。`getPersonSnapshot(profileId)` 一次读出六类事实。
- `PersonFactsSnapshot`（`contracts/inputs.ts`）— `profile`、`statusPeriods`、`coveragePeriods`、`participations`、`ruleExceptions`、`exclusionPeriods`、`documents`。`EvaluationInputSchema` 把整个快照嵌进去，所以给快照加字段会影响 `evaluatePrResidency`、`evaluateCitizenshipResidency`、`evaluateOasResidence` 的输入校验（新字段需可选或同步所有构造快照的地方）。
- `DataTransaction`（C6）— `contracts/backup.ts` — `importTrips`、`exportBackup`、`countUnreadableRows`、`replaceAll`、`resetAll`、`listRestorePoints`、`getRestorePoint`。
- `DataChangeBus`（C3）— `contracts/events.ts` — `DATA_CHANGE_KINDS` 共 10 种：`person`、`status`、`coverage`、`special`、`document`、`trip`、`planned`、`settings`、`restore`、`reset`。`DocumentReminders.tsx` 只订阅 `document`、`person`、`restore`、`reset`；`CalculationProvider` 对除 `settings` 外的所有事件按 `profileIds` 清缓存；`usePersonSnapshot` 对除 `settings` 外的事件按 `profileIds` 重新读取。
- 备份契约 — `contracts/backup.ts` — `BACKUP_TABLE_NAMES`（13 项）、`BACKUP_ROW_SCHEMAS`（13 个 strict 结构）、`BackupTables`、`RawBackupTables`、`BackupDataSchema`（`.strict()`，键为 `household` 和另外 12 个）、`RestorePointDataSchema`（`tables` 也是 `.strict()` 的 13 个键）、`BackupCounts`（只含 `people`、`trips`、`plannedTrips`）。
- 备份检查与升级 — `packages/persistence/src/backup/checkBackup.ts`、`migrations/backup.ts` — `parseBackupText`、`parseBackupValue`（`schemaVersion > SCHEMA_VERSION` 时返回 `NEWER_BACKUP_VERSION`）、`prepareBackup`、`validateRows`、`checkRelations`、`finishBackupCheck`、`checkBackupSync`、`checkBackupValue`、`migrateTables(tables, fromVersion)`、`MIN_BACKUP_SCHEMA_VERSION = 2`。

### Frameworks & Libraries
- React / react-dom `^19.3.1`、react-router `^7.18.8`、i18next `^27.2.16`、react-i18next `^18.0.4` — 界面、路由、国际化
- Dexie `^4.4.7` — IndexedDB 封装，只在 `packages/persistence` 使用
- zod `^4.6.7` — 实体、输入、备份行校验
- Vite `^8.4.5`、`@vitejs/plugin-react ^6.3.1`、`vite-plugin-pwa ^2.0.0` — 构建与 PWA
- Tailwind CSS `^3.4.19`、PostCSS、autoprefixer、`lucide-react ^1.94.0`、Radix（经 `@resiva/ui`）
- TypeScript `~6.0.3`、ESLint `^10.17.0`、typescript-eslint `^8.77.0`、eslint-plugin-react-hooks `^7.1.1`、Prettier `^3.10.3`
- Vitest `^5.1.2`（`@vitest/coverage-v8`）、jsdom `^31.3.0`、`@testing-library/react ^16.3.3`、`fake-indexeddb ^6.2.9`、Playwright `^1.66.1`、`@axe-core/playwright ^4.14.1`

### Test Coverage
- **Test Directories**: `packages/domain/test/`、`packages/persistence/test/`（15 个文件）、`packages/i18n/test/`、`packages/ui/test/`、`scripts/test/`、`apps/web/src/**/*.test.{ts,tsx}`、`apps/web/e2e/`（Playwright）、`apps/web/perf/`（性能和回滚，不在 `verify` 和 CI 里）。
- **Test Frameworks**: Vitest（六个项目：domain、persistence、i18n、scripts、ui、web），Playwright。
- **Coverage Config**: 有。`vitest.config.ts` 用 v8，统计 `packages/*/src/**` 与 `apps/web/src/**`（排除测试、`packages/test-fixtures/**`、`apps/web/src/main.tsx`、i18n JSON），全局行覆盖率 80%，`packages/domain/src/**` 行覆盖率 95%。`packages/persistence/src/**` 和 `apps/web/src/**` 没有单独门槛，只受全局 80% 约束。
- 本意图会碰到的现有测试：
  - 版本号写死 4：`packages/persistence/test/migrations.test.ts`（`SCHEMA_VERSION` 为 4、版本列表 `[2, 3, 4]`、`v4.tables` 长度 15、恢复点 `schemaVersion: 4`）、`backup-check.test.ts`（`payload.schemaVersion` 为 4，升级后 household 和 settings 的 `schemaVersion` 为 4）、`import-u7.test.ts`（"15 张表、版本 4"）、`infrastructure.test.ts`（设置夹具 `schemaVersion: 4`）、`apps/web/src/features/backup/{BackupExportDialog,RestorePointList}.test.tsx`（导出的 `schemaVersion` 为 4，household 和 settings 也是 4）。
  - 表数量写死：`migrations.test.ts`（`toHaveLength(15)`、`readThirteen`）、`backup-u6.test.ts`（`ALL_TABLE_NAMES` 由 `BACKUP_TABLE_NAMES` 加两张恢复点表组成，所以会自动跟随，但注释和 "13 张表都有行，各 bulkAdd 一次" 的断言依赖夹具每张表都有行）、`BackupExportDialog.test.tsx` 第 128 行起对 `Object.keys(payload.data).sort()` 做完整列表比较（要加新键）。
  - 数据变更：`packages/domain/test/fixtures-u6.test.ts`（`BACKUP_FIXTURE_TABLES` 必须等于 `BACKUP_TABLE_NAMES`；每张表的 `buildCorruptRow` 必须不能通过 strict 校验）、`packages/i18n/test/i18n.test.ts` 第 793 行（每个 `BACKUP_TABLE_NAMES` 必须有 `backup.table.<表名>` 键，所以新表要补中英文两个键）。
  - 界面：`apps/web/src/features/family/PersonDetail.test.tsx`（"shows six collapsible sections" 逐个检查 `profile`、`status`、`coverage`、`special`、`documents`、`manage`；新增分组不会让它失败，但不覆盖新分组）。
  - 当前表示"更新版本备份"的版本 5：`apps/web/e2e/data/backup-v5.json`（`schemaVersion: 5`、`data: {}`，被 `backup-reports.spec.ts` 的 T-22 使用，期望出现 "comes from a newer version of Resiva"）；`RestoreDialog.test.tsx` 第 238、673 行 `schemaVersion: 5`；`packages/persistence/test/backup-check.test.ts` 第 66 行 `root['schemaVersion'] = 5`。升级到 5 之后，这几处会变成当前版本：`checkBackupSync` 对 `backup-check.test.ts` 第 66 行那种改了版本号的完整备份会开始接受它或给出别的错误；`backup-v5.json` 的 `data: {}` 会变成缺键的 `INVALID_FILE`，而不是 `NEWER_BACKUP_VERSION`，T-22 会失败。这几处要改成 6 或更高。`backup-check.test.ts` 第 108 行用的是 9，不受影响。

### Code Quality Indicators
- **Linting**: ESLint flat config（`eslint.config.js`）用 `no-restricted-imports`、`no-restricted-syntax` 强制边界：domain 不读系统时间、不引用 UI、存储或 React；persistence 不读系统时间；`apps/web` 不直接引用 `dexie`；只有 `CalculationProvider.tsx` 和测试文件能调用引擎函数。注意：`ENGINE_FUNCTIONS`（第 66 行）只列出 `evaluatePrResidency`、`evaluateCitizenshipResidency`，没有 `evaluateOasResidence`，所以 OAS 入口目前没有受同一条限制（`CalculationProvider.tsx` 是它唯一的调用方，是约定而不是规则）。TypeScript 严格模式。Prettier 配置在 `.prettierrc`。
- **CI/CD**: `.github/workflows/ci.yml`（推送到 `main` 或手动：npm ci、format:check、lint、typecheck、test:coverage、audit:check、licenses:check、build、check:dist、Playwright Chromium 两个项目）；`.github/workflows/cross-browser.yml`（每周，四个浏览器项目）。没有部署流水线。
- **Documentation**: 根目录无 README。`docs/requirements/resiva-prd-v1.0.md` 第 7 节列出概念实体（`DocumentMetadata`、`Scenario` 等），没有"申请进度"类实体；`docs/release/rollback-check.md` 写着 v2、v3、v4 三个构建。源码注释很多（中文），常引用不在本仓库里的设计文档章节号。

### Technical Debt Signals
- **表清单散落在十几处，没有单一来源**（新增第 14 张表必须逐一改）：
  1. `packages/domain/src/contracts/backup.ts`：`BACKUP_TABLE_NAMES`、`BACKUP_ROW_SCHEMAS`、`*StrictSchema`、`BackupTables`、`BackupDataSchema`、`RestorePointDataSchema.tables`（13 个键写了两遍）、注释里的 "13"。
  2. `packages/persistence/src/db.ts`：`ResivaDb` 的 `declare` 字段；`migrations/index.ts`：新 `MIGRATION_V5`、`MIGRATIONS` 数组、`SCHEMA_VERSION`（由数组最大版本自动得出）、`index.ts` 导出 `MIGRATION_V5`。
  3. `packages/persistence/src/backup/shape.ts`：`dataToTables`、`tablesToData` 各写一遍 13 个键。
  4. `packages/persistence/src/backup/checkBackup.ts`：`DATA_KEYS`（第 119 行起）、`ADDED_IN_V3` 模式（给版本 2 备份缺失的表放行）、`checkRelations`（对每张按人的表做 `id` 唯一和 `profileId` 指向存在的检查，第 280 行起的列表）。
  5. `packages/persistence/src/backup/payload.ts`：`ofPerson` 的泛型限定五张按人的表、`kept` 的构造、`droppedCount` 的循环（这个循环用 `BACKUP_TABLE_NAMES`，自动跟随）。
  6. `packages/persistence/src/backup/readAll.ts`、`dataTransaction.ts`：`dataTables`/`allTables`/`readAllTables`/`writeAllTables`/`rawTablesOf` 都用 `BACKUP_TABLE_NAMES`，自动跟随；`resetAll` 用 `dataTables(db)` 清空，也自动跟随。
  7. `packages/persistence/src/backup/countUnreadable.ts`：用 `BACKUP_TABLE_NAMES`，自动跟随。
  8. `householdFactsRepository.ts`：`countPersonRecords`、`deletePerson` 的事务表清单和逐表删除、`getPersonSnapshot`、`deleteSpecialRecord` 的 `tables` 映射、`saveXxx`；`DeletePersonSummary`（`contracts/inputs.ts`）要加计数字段。
  9. 界面：`ManageSection.tsx` 的 `SUMMARY_KEYS` 和 `manage.<key>` 文案、`FamilyPage.tsx` 的 `DeletedNotice` 求和（`family.deletedDetail` 的总数）、两种语言的 `manage.*`。
  10. 测试夹具：`packages/test-fixtures/src/backup.ts` 的 `BACKUP_FIXTURE_SCHEMA_VERSION = 4`、`payloadOf`、`buildBackupFamily`、`buildBackupScaleFixture`（`tables` 和 `data` 都手写所有键）、`BACKUP_FIXTURE_TABLES`、`oldData`（版本 2 和 3 的手写备份）、`apps/web/perf/fixtures.ts`（第 223 行起手写 `data` 键）、`apps/web/src/app/AppRefresh.test.tsx`（第 159 行起手写 `data`）。
  11. 回滚脚本和文档：`scripts/rollback-check.mjs`（`dataVersion: 4`，标签 `v2/v3/v4`）、`scripts/lib/rollbackRecord.mjs`（文字写着 "版本 3 到版本 4"、"13 张表"）、`apps/web/perf/rollback.spec.ts`（`Label = 'v2' | 'v3' | 'v4'`）、`scripts/test/rollbackCheck.test.ts`、`docs/release/rollback-check.md`。这套检查不在 `verify` 和 CI 里，升到 5 之后不会自动失败，但内容会过时。
- **升级函数有两个落点，必须同步**：Dexie 的 `MIGRATIONS`（`migrations/index.ts`，每版一个 `Migration`，`stores` 写新表和索引，`upgrade` 把 `households` 和 `settings` 的 `schemaVersion` 改成新版本）与备份和恢复点用的 `STEPS`（`migrations/backup.ts`，现有 `step2To3` 补三张空表，`step3To4` 只改版本号）。新增 `step4To5` 要补空表 `<新表>: []` 并 `bumpVersion` 到 5。`migrateTables` 的判断是 `fromVersion <= step.from && step.from < SCHEMA_VERSION`。`prepareBackup` 对"旧版本备份缺少新表"的放行靠 `ADDED_IN_V3` 这种硬编码集合，按 `file.schemaVersion < 3` 判断；新表同样需要 `ADDED_IN_V5`，条件是 `file.schemaVersion < 5`，否则版本 2 到 4 的备份会因缺键报 `INVALID`。反过来，版本 5 的备份带有这个键时，`prepareBackup` 对 `file.schemaVersion < 5` 又会把"多出来的键"报 `EXTRA_FIELD`，这条逻辑目前只对版本 3 写过。
- **恢复点保存的是原样行**：`snapshotToRestorePoint` 用 `readAllTables` 读出 13 张表，写 `schemaVersion: SCHEMA_VERSION`；`loadRestorePointTables` 对旧版本恢复点执行 `migrateTables`。版本 4 创建的恢复点（没有新表）在版本 5 恢复时要靠 `step4To5` 补空表，否则 `writeAllTables` 会读到 `tables[name]` 为 undefined（`rawTablesOf` 会因为缺键返回 null，然后 `INVALID`）。`rawTablesOf` 也在 `getRestorePoint` 里被调用，没有先 `migrateTables`，所以 `getRestorePoint` 对版本 4 恢复点会返回 `CORRUPT_DATA`；`RestorePointList.tsx` 和 `RestoreDialog.tsx` 在调用后自己做 `migrateTables`，但 `getRestorePoint` 在 `migrateTables` 之前就已经用 `rawTablesOf` 要求 13（将变成 14）个键都在，这是升级时的一个必须验证的风险点。
- **strict 备份校验**：所有行结构 `.strict()`，`BackupDataSchema`、`RestorePointDataSchema.tables` 也是 strict。版本 4 的程序读版本 5 的备份会直接 `NEWER_BACKUP_VERSION`；这是预期行为，没有回退路径。回滚（旧代码打开新库）：Dexie 对旧版本定义打开新库能打开，新表对旧代码不可见，数据留着。
- **按人的删除依赖手写清单**：`deletePerson` 的事务表清单、`countPersonRecords`、`previewDeletePerson` 都要加新表，漏掉任一处会留下孤立行，而 `checkRelations` 会在下一次导出恢复时报 `MISSING_REFERENCE`，`toBackupPayload` 的 `ofPerson` 则会把这些孤立行静默剔除并计入 `droppedCount`。
- **`updatePerson` 整份替换**：必须提交完整的 `PersonInput`，没带的选填字段被删（接口注释写明 BR1.2）。若新实体挂在人员行上而不是单独表，这条会变成风险；若单独成表（像证件），不受影响。
- **没有 "申请进度" 的状态模型**：`STATUS_TYPES` 只有 `permanent-resident`、`temporary-visitor`、`temporary-student`、`temporary-worker`、`protected-person`；`StatusPeriod` 要求同一人区间不重叠（`STATUS_OVERLAP`）。"申请中" 不是身份区间，也不应进入这张表（`DailyStatus.qualifyingStatus` 的 `'none'`、`'temporary'` 等由它推导）。新实体应该独立，不改身份表和计算输入。
- **ESLint 对 OAS 没有限制**：见上面 Linting。
- **其他**：`PlannerProvider.tsx` 有两处带说明的 `eslint-disable-next-line react-hooks/exhaustive-deps`；没有 `TODO`、`FIXME` 标记。
- **词表检查**：`wording-release.test.ts` 禁止 `eligible`、`qualified`、`guarantee`、`officially` 等词和中文 `合格`、`保证`、`官方认证`；`i18n.test.ts` 要求两种语言键与插值变量一致，英文用 `_one/_other`、中文不用。`i18nCompleteness.test.tsx`（上一次扫描读过）对页面文字检查中英文混杂；新标题若含缩写要核对豁免清单。申请进度文案要避免"批准"一类像官方结论的措辞。

### 意图相关细节（供合成阶段使用）

**现有"按人、带日期的条目"最接近的模式是证件（`DocumentMetadata`）**
- 实体：`DocumentMetadataSchema { id, profileId, documentType, expiryDate, nickname? }`（`entities.ts`）；输入：`DocumentInputSchema`（`inputs.ts`）；校验：`validateDocumentInput`（`validation.ts`，到期日必填且可为将来日期，昵称最长 40 个字素）；存储：`saveDocument`、`deleteSpecialRecord('document', id)`，`write()` 辅助函数在一个 `rw` 事务里写入，成功后发 `DataChanged { kind: 'document', profileIds }`；表：`documents: 'id, profileId'`（版本 2 加入）。
- 界面：详情页 `PersonFormPage.tsx` 的 `Section`（六个 `<details>`，`SectionId` 联合类型、`id=section-<id>`、`data-testid=section-<id>`，标题文案 `detail.sections.<id>`，地址 `#section-...` 可展开并聚焦）；`DocumentsSection.tsx`（`FormDialog`、`DateField`、`RowActions`、`DeleteRecordDialog` 来自 `RecordParts.tsx`；`runSave`、`fieldErrorsFrom`、`focusFirstError` 来自 `apps/web/src/lib`）；快照由 `usePersonSnapshot` 读取，事件到来时重读。
- 总览提醒：`DocumentReminders.tsx` 单独调用 `listDocumentsForProfiles`，订阅 `document`、`person`、`restore`、`reset`；按"真实今天"（`useToday`）分已到期和即将到期；`settings.documentReminderDays`（90、180、365，缺省 180）控制范围；没有要提醒的项目时整个区域不显示。这是总览上"有日期的条目"的现成模板，新卡片的读取和订阅方式可以参照它，注意订阅的事件种类要包含新实体的 kind。

**人员与身份**
- `PersonProfile`（`entities.ts` 第 46 至 59 行）：`id`、`householdId`、`nickname`、`homeCountry`（只有 `CA`）、`trackingStartDate`、`birthDate?`、`displayColor?`、`nationality?`、`notes?`、`archived`、`createdAt`、`updatedAt`。`validatePersonInput` 对 `birthDate` 只检查是合法日期且不晚于今天。
- `StatusPeriod`：`{ id, profileId, country, statusType, startDate, endDate|null, certainty?, notes? }`，保存时检查同一人不重叠。

**总览布局**
- `OverviewPage.tsx` 顺序：标题、`RestoreDoneNotice`、`BackupReminderBanner`、`CalculationDateBar`、`PersonSwitcher`（默认"全部家人"）、每位成员一个 `PersonResultSection`（外面包 `ErrorBoundary`）、`DocumentReminders`、`QuickAddTripButton`。
- `PersonResultSection.tsx`：标题；`lg:grid-cols-2` 网格放 `PrResultCard` 与 `CitizenshipResultCard`；网格下面单独一行 `OasResultCard`（OAS 变更加入，占满一行）。新卡片可放在这里同一位置，或放在 `OverviewPage` 里与证件提醒并列。
- `OasResultCard.tsx` 是"未建立读取路径的卡片"的最近范例：`useOasResidence`（`CalculationProvider.tsx`）；状态文案 `oas.status.*`；`OfficialLink` 用于外链。它依赖引擎计算，而申请进度卡只是读取、排序和展示日期，不需要进入 `CalculationProvider`。

**数据格式 4 到 5 的当前状态**
- `SCHEMA_VERSION = 4`（`migrations/index.ts` 由 `MIGRATIONS` 最大值得出，当前为 `MIGRATION_V4`）；Dexie 数据库名 `resiva`；本地共 15 张表（13 张数据表加 `restorePoints`、`restorePointData`），备份文件的 `data` 有 13 个键（`household` 为单个对象，`settings` 为单个对象，其余 11 个数组）。
- 新增一张按人的表的最小改动面：`db.ts` 的 `declare`、`MIGRATION_V5.stores`（如 `'id, profileId'`，可选再加日期索引）、`MIGRATIONS` 数组、`BACKUP_TABLE_NAMES` 与 `BACKUP_ROW_SCHEMAS` 与 `BackupTables` 与 `BackupDataSchema` 与 `RestorePointDataSchema`、`dataToTables`、`tablesToData`、`DATA_KEYS`、`ADDED_IN_V5`（新）、`checkRelations`（`profileId` 指向存在、`id` 唯一）、`toBackupPayload` 的 `ofPerson`、`step4To5`、`deletePerson` 与 `countPersonRecords` 与 `DeletePersonSummary`、`getPersonSnapshot`（若要进快照）、`DATA_CHANGE_KINDS`（若新增事件种类）。
- 恢复点计数 `RestorePointSchema.counts` 只有 `people`、`trips`、`plannedTrips`，不需要加。

## Handoff Summary
- **Intent-relevant finding**: 数据格式从 4 升到 5 加一张按人的新表，现有的证件（`DocumentMetadata`）就是完整模板，从契约、校验、存储、变更通知、详情页分组到总览读取都能照着做：`packages/domain/src/contracts/entities.ts` 的 `DocumentMetadataSchema`、`inputs.ts` 的 `DocumentInputSchema`、`validation.ts` 的 `validateDocumentInput`、`packages/persistence/src/householdFactsRepository.ts` 的 `saveDocument`、`deleteSpecialRecord`、`listDocumentsForProfiles`、`apps/web/src/features/family/DocumentsSection.tsx`、`apps/web/src/features/overview/DocumentReminders.tsx`。现有身份模型（`STATUS_TYPES` 五种，`StatusPeriod` 要求不重叠）没有"申请中"的位置，且 `PersonFactsSnapshot` 是引擎输入，应让申请进度独立成表，不进身份表，也尽量不进引擎快照。升级点是 `packages/persistence/src/migrations/index.ts` 新增 `MIGRATION_V5`（`stores` 写新表，`upgrade` 把 `households` 和 `settings` 的 `schemaVersion` 改成 5）、`migrations/backup.ts` 新增 `step4To5`（补空表并 `bumpVersion` 到 5）；备份的 13 个表名在 `packages/domain/src/contracts/backup.ts`、`packages/persistence/src/backup/shape.ts`、`checkBackup.ts` 的 `DATA_KEYS` 等处各写了一遍，没有单一来源（清单见 Technical Debt Signals 第一条）。
- **Risks / follow-up**:
  1. `getRestorePoint`（`dataTransaction.ts`）在返回前用 `rawTablesOf` 要求所有表名的键都在，而且没有先 `migrateTables`；版本 4 创建的恢复点没有新表这个键，升级后 `getRestorePoint` 会对它返回 `CORRUPT_DATA`。`RestorePointList.tsx` 和 `RestoreDialog.tsx` 都是先调用 `getRestorePoint` 再 `migrateTables`，所以升级后旧恢复点的列表、下载、恢复都可能出问题。这是升级时需要明确处理的点（让 `rawTablesOf` 容忍缺键，或在它之前升级），也要有测试。
  2. `prepareBackup` 对"旧版备份缺少新表"靠硬编码集合 `ADDED_IN_V3` 和 `file.schemaVersion < 3` 判断；新表需要同样的 `ADDED_IN_V5` 和 `< 5` 判断，否则版本 2 至 4 的备份会因缺键被拒；同时要决定版本 5 之前的备份里意外带有新键时的处理（现有逻辑对这种情形报 `EXTRA_FIELD`）。
  3. 版本 5 现在代表"比当前新的备份"，升级后需要改成 6 或更高：`apps/web/e2e/data/backup-v5.json`（`backup-reports.spec.ts` T-22，且 `data: {}` 在 5 成为当前版本后会变成 `INVALID_FILE`）、`apps/web/src/features/backup/RestoreDialog.test.tsx` 第 238、673 行、`packages/persistence/test/backup-check.test.ts` 第 66 行；文件名最好同步改。
  4. 写死版本 4 或 15 张表的测试和夹具：`packages/persistence/test/{migrations,backup-check,import-u7,infrastructure}.test.ts`、`apps/web/src/features/backup/{BackupExportDialog,RestorePointList}.test.tsx`、`packages/test-fixtures/src/backup.ts`（`BACKUP_FIXTURE_SCHEMA_VERSION`、`BACKUP_FIXTURE_TABLES`、`payloadOf`、两处规模和家庭夹具）、`apps/web/perf/fixtures.ts`、`apps/web/src/app/AppRefresh.test.tsx`、`packages/domain/test/fixtures-u6.test.ts`、`packages/i18n/test/i18n.test.ts`（每个表名要有 `backup.table.<表名>` 中英文键，`RestoreProblems.tsx` 用它显示问题所在的表）。回滚脚本（`scripts/rollback-check.mjs`、`scripts/lib/rollbackRecord.mjs`、`apps/web/perf/rollback.spec.ts`、`scripts/test/rollbackCheck.test.ts`、`docs/release/rollback-check.md`）写死 v2 至 v4，不在 `verify` 和 CI 里，升级后会过时。
  5. 人员删除要同步：`deletePerson`、`countPersonRecords`、`previewDeletePerson` 的表清单，`DeletePersonSummary`，`ManageSection.tsx` 的 `SUMMARY_KEYS`，`FamilyPage.tsx` 的 `DeletedNotice` 合计，`manage.*` 中英文文案。漏掉会留下孤立行，导出时被 `toBackupPayload` 的 `ofPerson` 静默剔除并计入 `droppedCount`，恢复时 `checkRelations` 报 `MISSING_REFERENCE`。
  6. 通知与缓存：新实体若用新的 `DataChangeKind`，要加入 `DATA_CHANGE_KINDS`，并让用到它的组件订阅；`CalculationProvider` 对除 `settings` 外的所有事件都清该人的结果缓存，所以新事件会让 PR、入籍、OAS 的缓存无谓失效，要决定是否复用现有 kind（例如 `special`）或接受这一点；`usePersonSnapshot` 同样对除 `settings` 外的事件按 `profileIds` 重读。
  7. 质量门槛：`packages/domain/src/**` 行覆盖率 95%、全局 80%（`vitest.config.ts`）；新增的校验函数放在 domain 里要有足够测试；`PersonDetail.test.tsx` 目前只检查六个分组，新增分组要补测试；两种语言文案键一致，且不能出现 `wording-release` 禁用的词；总览新卡片和详情分组要过 `i18nCompleteness.test.tsx` 和 axe 检查（`e2e/accessibility.spec.ts`）。
  8. 没有从代码里得出的待确认事项（交给后续阶段）：申请类型是固定枚举还是自由文本；里程碑是固定类型加日期，还是自由标题加日期；每个申请的里程碑是嵌在一行里的数组，还是第二张子表；"进行中"和"已完成"如何表示；是否要进 CSV 或报告导出；是否影响 PR 或入籍规则（现有证据显示不应影响）；总览显示"全部家人"时的排序和数量上限。
  9. 工作树里 `apps/web/vite.config.ts` 有未提交的 `preview.host: true`，与本意图无关，改动时不要覆盖。
