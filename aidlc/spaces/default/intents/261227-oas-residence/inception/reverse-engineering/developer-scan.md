## Developer Code Scan Results

扫描对象：工作区根目录 `./`（单仓库 resiva-app，head_commit `b83ba131f7d2260497868e9f9a297556d8844561`，深度 Standard，范围 FULL）。工作树只有一处未提交改动：`apps/web/vite.config.ts` 的 `preview` 增加了 `host: true`，与本次意图无关。没有运行任何测试、构建或程序。

### Scan Coverage
- **Analyzed deeply**:
  - `./package.json`、`./vitest.config.ts`、`./eslint.config.js`、`./tsconfig.base.json`、`./.gitignore`、`./.github/workflows/ci.yml`、`./.github/workflows/cross-browser.yml`
  - `./packages/domain/src/contracts/`（`entities.ts`、`inputs.ts`、`validation.ts`、`backup.ts`、`repositories.ts`、`common.ts`、`events.ts`、`index.ts`）
  - `./packages/domain/src/engine/`（`days.ts`、`scan.ts`、`intervals.ts`、`evaluation.ts`、`decide.ts`、`rules.ts`、`prResidency.ts`、`citizenshipResidency.ts`、`index.ts`、`calendar.ts` 前 80 行）
  - `./packages/domain/src/calendar/calendar.ts`、`./packages/domain/src/index.ts`
  - `./packages/persistence/src/migrations/`（`index.ts`、`backup.ts`）、`./packages/persistence/src/backup/`（`checkBackup.ts`、`shape.ts`、`payload.ts`）、`./packages/persistence/src/db.ts`、`rows.ts`、`index.ts`
  - `./packages/persistence/src/householdFactsRepository.ts`（前 360 行：人员读写）、`./packages/persistence/src/dataTransaction.ts`（第 340 至 480 行：恢复点与恢复）
  - `./apps/web/src/features/overview/`（`OverviewPage.tsx`、`PersonResultSection.tsx`、`PrResultCard.tsx`、`RuleResultCard.tsx`）
  - `./apps/web/src/features/family/`（`ProfileSection.tsx`、`PersonFormPage.tsx`、`usePersonSnapshot.ts`）、`./apps/web/src/features/people/PersonFields.tsx`
  - `./apps/web/src/app/`（`CalculationProvider.tsx`、`App.tsx`、`AppContext.tsx`、`i18nCompleteness.test.tsx`）
  - `./packages/i18n/src/index.ts`、`./packages/i18n/src/en-CA.json`（`person`、`result` 段）、`./packages/i18n/test/wording-release.test.ts`
  - `./packages/test-fixtures/src/backup.ts`、`./packages/domain/test/helpers.ts`、`./apps/web/src/test/appHarness.tsx`
  - 各包 `package.json`、`./apps/web/vite.config.ts`、`./apps/web/playwright.config.ts`
  - `./apps/web/e2e/data/backup-v5.json`
- **Skimmed only**（只看目录、文件名或用搜索确认引用，没有逐行读）:
  - `./apps/web/src/features/`（`backup`、`calendar`、`import`、`onboarding`、`planner`、`privacy`、`reports`、`settings`、`trips`）、`./apps/web/src/lib/`、`./apps/web/src/components/`
  - `./apps/web/e2e/`（11 个 spec）、`./apps/web/perf/`（性能和回滚检查）
  - `./packages/domain/src/engine/`（`planner.ts`、`projection.ts`、`report.ts`、`tripPlan.ts`、`overlap.ts`、`dateRanges.ts`、`backupReminder.ts`）、`./packages/domain/src/import/`
  - `./packages/persistence/src/`（`plannerRepository.ts`、`settingsRepository.ts`、`tripWrite.ts`、`dataChangeBus.ts`、`errors.ts`、`storagePersistence.ts`、`backup/readAll.ts`、`backup/countUnreadable.ts`）
  - `./packages/ui/src/`、`./scripts/`（发布和审计脚本）、`./docs/`（`release/`、`requirements/`、`rules/`、`security/`）
  - 测试文件只读了名字，以及 `packages/persistence/test/migrations.test.ts`、`packages/i18n/test/i18n.test.ts` 的用例标题
  - `./packages/i18n/src/zh-Hans.json`（只通过搜索确认 `family.birthDate` 键存在）
- **Left out**（没有打开）:
  - `./.git/`、`./node_modules/`、`./coverage/`、`./test-results/`、`./apps/web/dist/`（构建产物。注意：一次内容搜索的结果里带出了 `apps/web/dist/assets/` 下压缩后的片段，没有阅读，也不作为依据）
  - `./.tmp/`、`./.vitest/`（本地临时文件和工具缓存）
  - AI-DLC 自身：`./.kiro/`、`./aidlc/`、`./AGENTS.md` 和 `./.gitignore` 里 AI-DLC 标记的部分
  - 仓库根目录没有 README。

### Packages Found
- `resiva-app`（根）— npm workspaces 根，私有 — TypeScript — 汇总脚本（format、lint、typecheck、test、build、e2e、verify），版本 0.1.0，`engines.node` 为 22.x。
- `@resiva/domain`（`packages/domain`）— 库 — TypeScript — 纯计算与契约：`calendar/`（整数天数日历）、`contracts/`（zod 实体、输入、校验、备份、仓库接口）、`engine/`（PR 和入籍规则、每日分类、单遍扫描、规划、报告、出行规划）、`import/`（CSV 导入）。只依赖 `zod`。
- `@resiva/persistence`（`packages/persistence`）— 库 — TypeScript — Dexie 实现的仓库（`HouseholdFactsRepository`、`SettingsRepository`、`PlannerRepository`、`DataTransaction`）、数据格式升级、备份检查与恢复点。依赖 `@resiva/domain`、`dexie`、`zod`。
- `@resiva/i18n`（`packages/i18n`）— 库 — TypeScript、JSON — `en-CA.json` 和 `zh-Hans.json` 两份词表、`createI18n`、`switchLanguage`（中文词表按需加载）、`formatDisplayDate`、`formatDays`、`formatPeriod`。
- `@resiva/ui`（`packages/ui`）— 库 — TSX — Radix 加 Tailwind 的组件（Button、Card、DateField、Dialog、Input、Select、ResultCard 等）。
- `@resiva/test-fixtures`（`packages/test-fixtures`）— 仅测试用 — TypeScript — 确定性夹具（`backup.ts`、`builders.ts`、`family.ts`、`planner.ts`、`scale.ts` 等），只用虚构人物。
- `@resiva/web`（`apps/web`）— 应用 — TSX — React 19 PWA，Vite 构建，无后端。按功能分目录：`overview`、`family`、`people`、`trips`、`planner`、`calendar`、`import`、`backup`、`reports`、`settings`、`privacy`、`onboarding`。
- `scripts/` — 构建与发布工具 — `.mjs` 加 `scripts/test/*.test.ts` — 审计检查、许可证列表、构建产物检查、构建对比、性能和回滚检查。

内部依赖方向：`web → {domain, persistence, i18n, ui}`；`persistence → domain`；`ui → {domain, i18n}`；`test-fixtures → domain`（只用类型）；`domain` 不依赖任何其他包。

### Build System
- **Type**: npm workspaces 单仓库（`apps/*`、`packages/*`），Vite 8 加 `vite-plugin-pwa` 构建 web 应用，各包以 `exports: ./src/index.ts` 直接暴露源码，没有单独的包构建步骤。
- **Config Files**: `package.json`、`package-lock.json`、`tsconfig.base.json`（strict、ES2022、Bundler 解析）、各包 `tsconfig.json`、`scripts/tsconfig.json`、`vitest.config.ts`、`eslint.config.js`、`.prettierrc`、`.prettierignore`、`.nvmrc`（Node 22）、`apps/web/vite.config.ts`、`apps/web/csp-plugin.ts`、`apps/web/tailwind.config.js`、`apps/web/postcss.config.js`、`apps/web/playwright.config.ts`、`apps/web/components.json`。
- **Build Dependencies**: `npm run build` 只构建 `apps/web`；构建目标 `es2022`、`chrome111`、`edge111`、`firefox114`、`safari16.4`，不出源码映射，生成 manifest 供 `check:dist` 计算首屏体积；Workbox 预缓存全部产物，没有 runtimeCaching；规划 Worker 以 ES 模块打包。`npm run verify` 的顺序为 format:check、lint、typecheck、test:coverage、audit:check、licenses:check、build、check:dist、Playwright（两个 Chromium 项目）。

### APIs Discovered
- 仓库接口 `HouseholdFactsRepository`（C1）— `packages/domain/src/contracts/repositories.ts` — 与人员相关的方法：`createPerson`、`createPersonWithInitialFacts`、`updatePerson(id, input)`、`listPeople({ includeArchived })`、`setArchived`、`previewDeletePerson`、`deletePerson`、`getPersonSnapshot(profileId)`；另有状态区间、覆盖区间、特殊记录、出行（`saveTrip`、`previewTripChange`、`applyTripChange`、`listTrips`）和证件批量读取，共约 24 个方法。
- `SettingsRepository`（C5）— 同文件 — `get`、`update`。
- `DataTransaction`（C6）— `contracts/backup.ts` — `importTrips`、`exportBackup`、`countUnreadableRows`、`replaceAll`、`resetAll`、`listRestorePoints`、`getRestorePoint`。
- `PlannerRepository` — `contracts/planner.ts`（只浏览，没有细读）。
- `DataChangeBus`（C3）— `contracts/events.ts` — `subscribe`、`publish`；事件种类 `person`、`status`、`coverage`、`special`、`document`、`trip`、`planned`、`settings`、`restore`、`reset`。
- 计算引擎入口（C2）— `packages/domain/src/engine/index.ts` — `evaluatePrResidency`、`evaluateCitizenshipResidency`（输入 `EvaluationInput`，返回 `Result<RuleEvaluation>`）、`normalizeDays`、`decide`、`scanWindow`、`summarizeDays`、`clipPlannedToFuture`、`buildReportFacts`、规划函数（`comparePlan`、`planScenario` 等）、`listRuleDefinitions`、`sourceRefs`、`isOfficialUrl`。`DayClassifier`、`abroadIntervals`、`coverageIntervals`、`statusIntervals`、`mergeIntervals`、`IntervalCursor` 在各自文件里导出，但没有从 `engine/index.ts` 再导出。
- 日历工具 — `packages/domain/src/calendar/calendar.ts` — `toDayNumber`、`fromDayNumber`、`addDays`、`daysBetween`、`countDaysInclusive`、`compareIsoDate`、`sameDayYearsBefore`、`sameDayYearsAfter`（2 月 29 日在非闰年取 3 月 1 日）。
- 备份检查 — `packages/persistence/src/backup/checkBackup.ts` — `parseBackupText`、`parseBackupValue`、`prepareBackup`、`validateRows`、`checkRelations`、`finishBackupCheck`、`checkBackupSync`、`checkBackupValue`、`findConflicts`；升级函数 `migrateTables(tables, fromVersion)`、常量 `MIN_BACKUP_SCHEMA_VERSION = 2`。
- 存储装配 — `packages/persistence/src/index.ts` — `createStorageServices` 返回 `{ facts, settings, planner, dataTransaction, bus }`。
- i18n — `createI18n`、`switchLanguage`、`loadLanguage`、`formatDisplayDate`、`formatDays`、`formatPeriod`、`formatCountryName` 等。
- 没有网络 API：没有后端，没有 HTTP 端点。

### Frameworks & Libraries
- React / react-dom — ^19.3.1 — 界面
- react-router — ^7.18.8 — 路由（测试里用 `MemoryRouter`）
- i18next / react-i18next — ^27.2.16 / ^18.0.4 — 国际化
- Dexie — ^4.4.7 — IndexedDB 封装（只在 `packages/persistence` 使用；ESLint 禁止 `apps/web` 直接引用）
- zod — ^4.6.7 — 实体、输入、备份行的校验（`zod-config.ts` 在最先导入时关闭无 eval 模式）
- Vite ^8.4.5、`@vitejs/plugin-react` ^6.3.1、`vite-plugin-pwa` ^2.0.0 — 构建与 PWA
- Tailwind CSS ^3.4.19、PostCSS、autoprefixer、`@radix-ui/*`、`class-variance-authority`、`clsx`、`tailwind-merge`、`lucide-react` ^1.94.0 — 样式与组件
- TypeScript ~6.0.3、ESLint ^10.17.0（加 typescript-eslint ^8.77.0、eslint-plugin-react-hooks ^7.1.1）、Prettier ^3.10.3
- Vitest ^5.1.2（`@vitest/coverage-v8`）、jsdom ^31.3.0、`@testing-library/react` ^16.3.3、`@testing-library/user-event`、`@testing-library/jest-dom` ^8.0.0、`fake-indexeddb` ^6.2.9、Playwright ^1.66.1、`@axe-core/playwright` ^4.14.1

### Test Coverage
- **Test Directories**: `packages/domain/test/`（含 `golden/`、`import/`）、`packages/persistence/test/`、`packages/i18n/test/`、`packages/ui/test/`、`scripts/test/`、`apps/web/src/**/*.test.{ts,tsx}`（与源文件同目录）、`apps/web/src/test/`（共用夹具和辅助）、`apps/web/e2e/`（Playwright）、`apps/web/perf/`（性能和回滚检查，不在 `verify` 和 CI 里）。
- **Test Frameworks**: Vitest（按项目分为 domain、persistence、i18n、scripts、ui、web 六个项目；persistence 用 `fake-indexeddb`，ui 和 web 用 jsdom），Playwright（四个项目：`chromium-mobile`、`chromium-desktop`、`firefox-desktop`、`webkit-mobile`）。
- **Coverage Config**: 有。`vitest.config.ts` 用 v8，统计 `packages/*/src/**` 和 `apps/web/src/**`，全局行覆盖率下限 80%，`packages/domain/src/**` 行覆盖率下限 95%（配置注释写明不得为通过某一步而调低）。CI 的 `test:coverage` 步骤强制执行。
- 与本意图相关的现有测试：
  - 引擎：`packages/domain/test/engine.test.ts`、`engine-u4.test.ts`、`intervals.test.ts`、`golden/{pr,citizenship,planner}-golden.test.ts`、`rules-verification.test.ts`、`calendar*.test.ts`。
  - 契约：`contracts.test.ts`（含 `birthDate` 的结构用例）、`contracts-u2.test.ts`、`backup-u6.test.ts`。
  - 存储：`persistence/test/migrations.test.ts`（硬编码 `SCHEMA_VERSION` 为 4、`MIGRATIONS` 版本列表为 `[2, 3, 4]`）、`backup-check.test.ts`、`backup-roundtrip.test.ts`、`backup-u6.test.ts`、`householdFacts*.test.ts`、`rollback-u5.test.ts`。
  - 界面：`overview/{OverviewPage,ResultCards,OverviewSafety,ExplanationPanel}.test.tsx`、`family/{PersonFormPage,PersonDetail}.test.tsx`、`backup/*.test.tsx`、`app/i18nCompleteness.test.tsx`。
  - 国际化：`i18n.test.ts`、`wording-release.test.ts`、`lazy-language.test.ts`。
  - 端到端：`e2e/{overview,household,backup-reports,onboarding,...}.spec.ts`。

### Code Quality Indicators
- **Linting**: ESLint flat config（`eslint.config.js`），用 `no-restricted-imports` 和 `no-restricted-syntax` 强制架构边界：
  - `packages/domain` 不能引用 UI、存储、React、Dexie、Capacitor，也不能调用 `Date.now()`、无参数 `new Date()` 和 `Math.random()`。
  - `packages/persistence/src` 不能读系统时间（"现在"由调用方注入）。
  - `apps/web` 不能直接引用 `dexie`，也不能直接写 `target="_blank"`（必须经 `OfficialLink`）。
  - 只有 `CalculationProvider.tsx` 和测试文件能调用 `evaluatePrResidency` 和 `evaluateCitizenshipResidency`（NFR10.5）。
  - 规划函数只有 `PlannerProvider.tsx`、`planner.worker.ts`、`plannerRunner.ts` 能调用（NFR10.6）。
  - `no-console` 只允许 `console.error`。
  - 另有 `apps/web/src/lib/eslintGuards.test.ts` 为这些规则本身写了测试。
  - Prettier 配置在 `.prettierrc`；TypeScript 严格模式，含 `noUnusedLocals`、`noUnusedParameters`、`noImplicitOverride`。
- **CI/CD**:
  - `.github/workflows/ci.yml`：推送到 `main` 或手动触发，Node 取自 `.nvmrc`，步骤为 `npm ci`、format:check、lint、typecheck、`test:coverage`、`audit:check`、`licenses:check`、全部依赖的 `npm audit`（只提示）、build、`check:dist`、Playwright Chromium 两个项目；失败时上传报告；使用只读 `GITHUB_TOKEN`。
  - `.github/workflows/cross-browser.yml`：每周一 UTC 06:00 或手动触发，在四个 Playwright 项目上跑全部端到端测试。
  - 没有部署流水线。
- **Documentation**: 根目录无 README。`docs/` 下有 `requirements/resiva-prd-v1.0.md`（PRD）、`rules/rules-verification.md`、`release/`（构建、发布清单、回滚检查、性能、可访问性、兼容性、托管清单、发布说明）、`security/audit-exceptions.json`。源码注释很多，用中文写成，常引用设计文档的章节号（如 `functional-spec 第 3 节`、`performance-design 1`）。这些设计文档在本仓库里没有，在 AI-DLC 的 `aidlc/` 工作区里，本次扫描没有读取。

### Technical Debt Signals
- **`birthDate` 已存在，并非新字段**：`PersonProfileSchema` 已有 `birthDate: IsoDateSchema.optional()`（`packages/domain/src/contracts/entities.ts` 第 49 行），`PersonInputSchema` 有 `birthDate: z.string().optional()`（`inputs.ts` 第 30 行），`validation.ts`（第 126 行）把它按选填日期校验，规则为合法日期且不晚于今天，空字符串在 `normalizePerson` 里被去掉。持久化层原样存取。`ProfileSection.tsx` 在"编辑已有人员"时显示 `family.birthDate` 日期框，新建人员和引导流程（`PersonFields.tsx`、`OnboardingFlow.tsx`）不显示。当前 `birthDate` 没有被任何计算使用。`backup.ts` 的家庭夹具里 Test Dad 已有 `birthDate: '1985-03-04'`。
- **没有"出生日期合理性"校验**：只检查不晚于今天，没有检查晚于开始记录日期、早于 18 岁生日等关系，也没有年龄上限。
- **版本号和"新版本"夹具被硬编码**：
  - `migrations.test.ts` 断言 `SCHEMA_VERSION` 为 4，版本列表为 `[2, 3, 4]`。
  - `BACKUP_FIXTURE_SCHEMA_VERSION = 4`（`test-fixtures/src/backup.ts`）。
  - `BackupExportDialog.test.tsx`、`RestorePointList.test.tsx` 断言导出的 `schemaVersion` 为 4。
  - 多处用"版本 5"代表"比当前新的备份"：`apps/web/e2e/data/backup-v5.json`（只含 `data: {}`，在 `backup-reports.spec.ts` 的 T-22 里使用）、`RestoreDialog.test.tsx` 第 238、673 行的 `schemaVersion: 5`。升级到 5 之后这些用例会改变含义（备份不再是"更新版本"），需要改成 6 或更高。
  - `scripts/rollback-check.mjs`、`scripts/lib/rollbackRecord.mjs`、`apps/web/perf/rollback.spec.ts`、`scripts/test/rollbackCheck.test.ts` 把标签写死为 `v2`、`v3`、`v4`，文字里说"当前构建（版本 4）"。
  - `packages/domain/test/backup-u6.test.ts` 里有 `schemaVersion: 4` 的恢复点摘要。
- **升级函数分布在四处，必须同时改**：
  - Dexie `MIGRATIONS`（`migrations/index.ts`，每一版一个 `Migration` 对象）。
  - 表形状升级 `STEPS`（`migrations/backup.ts`，现有 `step2To3`、`step3To4`）。`migrateTables` 用 `step.from < SCHEMA_VERSION` 和 `fromVersion <= step.from` 判断要执行哪些步骤。
  - `checkBackup.ts` 的 `prepareBackup`（版本 2 的备份缺少三张表的特殊处理）。
  - `SCHEMA_VERSION` 在 `settingsRepository.ts`、`payload.ts`、`dataTransaction.ts`（恢复点）、`db.ts`（`buildHousehold`）里写入。
  - 人员表只有 `id, householdId` 两个索引（`STORES_V1`），`birthDate` 不是索引，所以升到 5 不需要改表结构，只需要新增一个 `stores: {}` 的 `Migration` 和一个只改版本号的 `step4To5`。
- **备份行校验是 strict 的**：`PersonProfileStrictSchema = PersonProfileSchema.strict()`（`contracts/backup.ts`）。如果版本 5 给人员或设置加了新字段，旧版本程序读不了，且 `parseBackupValue` 对比当前更高的 `schemaVersion` 返回 `NEWER_BACKUP_VERSION`；反过来，新字段必须在 `PersonProfileSchema` 里是可选的，才能让版本 4 的备份升级后仍能通过 strict 校验。
- **`updatePerson` 不合并旧字段**：`householdFactsRepository.ts` 的 `updatePerson` 用 `validated.value` 重建行，只保留旧的 `displayColor`、`archived`、`createdAt`、`householdId`、`id`；`birthDate`、`nationality`、`notes` 完全取决于表单传入的 `PersonInput`。目前 `ProfileSection.toInput` 会带上这三项，所以没问题，但任何新的调用方只传部分字段就会把它们清掉。
- **ESLint 对引擎调用的限制**：新的 OAS 计算如果放在 `domain` 引擎里，`apps/web` 里只有 `CalculationProvider.tsx` 能调用 `evaluate*`；如果新增函数没有加进 `ENGINE_FUNCTIONS`（`eslint.config.js`）并走同一条缓存路径，卡片组件会绕过缓存和 `knownThrough` 约定。
- **覆盖率门槛**：`packages/domain/src/**` 的行覆盖率要求 95%，新增的引擎代码必须配套足够的测试，否则 CI 的 `test:coverage` 失败。
- **词表检查**：`wording-release.test.ts` 禁止在非白名单键里出现 `eligible`、`qualified`、`guarantee`、`officially`、`IRCC` 和 `合格`、`保证`、`官方认证`、`官方应用`；`i18n.test.ts` 要求两种语言键相同（复数后缀除外）、变量相同、无空串。OAS 是 Old Age Security，文案不得出现"有资格"类措辞。
- **小问题**：`PlannerProvider.tsx` 有两处 `eslint-disable-next-line react-hooks/exhaustive-deps`（带说明）；`domain/test/fixtureSentinels.test.ts` 有一处 `@ts-expect-error`，用于读取无类型的 `.mjs`。没有 `TODO`、`FIXME` 标记。
- **许可和审计**：`docs/security/audit-exceptions.json` 记录审计例外；`apps/web/src/features/settings/about/licenses.generated.json` 是生成文件，由 `scripts/licenses.mjs` 维护。

### Intent-Relevant Detail（按意图关注点逐项记录）
- **人员实体与契约**
  - `PersonProfile` 字段：`id`、`householdId`、`nickname`、`homeCountry`（只能是 `CA`）、`trackingStartDate`、`birthDate?`、`displayColor?`、`nationality?`、`notes?`、`archived`、`createdAt`、`updatedAt`。
  - `PersonFactsSnapshot`（`inputs.ts`）= `profile` + `statusPeriods` + `coveragePeriods` + `participations` + `ruleExceptions` + `exclusionPeriods` + `documents`。快照里已经带完整的 `profile`，所以引擎能直接读 `snapshot.profile.birthDate`，不需要新增读取接口。
  - `EvaluationInput` = `snapshot`、`evaluationDate`、`knownThrough?`、`ruleVersion?`、`options?`（`citizenshipSafetyMarginDays`、`projection`、`planned`）。
  - `RuleId` 只有 `CA_PR_RESIDENCY` 和 `CA_CITIZENSHIP_PRESENCE` 两个（`RULE_IDS`），`EvaluationStatus` 有八个值。`RuleEvaluation` 没有 `isEligible` 类字段，并有 `FORBIDDEN_RESULT_FIELDS` 常量。
- **每日分类逻辑（`engine/days.ts`）**
  - `DayClassifier.stateOf(day)` 的顺序：晚于 `knownThrough` 时看是否计划或投影；否则整天在外（离开日之后到返回日之前，进行中的出行一直到无穷）→ 计划 → 落在 `completenessAttested` 为真的覆盖区间内则 `in-canada` → 否则 `unknown`。出入境当天按"在加拿大"处理。
  - 只有 `completenessAttested: true` 的覆盖区间才算数（`coverageIntervals` 里 `filter`），这正是"记录覆盖区间内且确认在加拿大"的现成判断来源。
  - `normalizeDays(snapshot, range, planned?, { knownThrough? })` 返回逐日 `DailyStatus`（`state` 和 `qualifyingStatus`）。`scanWindow` 是针对 PR 和入籍的单遍扫描，规则参数只有 `'pr' | 'citizenship'`，并且以身份区间为前提（没有身份的日子算"身份空档"），OAS 不要求身份，所以不能直接复用 `scanWindow` 的计数，需要用 `DayClassifier` 或 `normalizeDays` 另做。
  - 所有区间用整数天数（`toDayNumber`），`end` 可为 `Infinity` 表示开放；`mergeIntervals`、`IntervalCursor`（要求按天递增调用）可复用。
- **总览与卡片**
  - `OverviewPage` 对每位未归档的人渲染 `PersonResultSection`，里面是两列网格：`PrResultCard` 和 `CitizenshipResultCard`，二者都是 `RuleResultCard` 的包装（`kind: 'pr' | 'citizenship'`）。`RuleResultCard` 的 `kind` 类型、`CardStateKey`、`STATE_ICONS` 和 `result.cardTitle.<kind>` 文案键都按这两种写死。
  - `PersonResultSection` 收到的 `person` 是 `PersonProfile`，已含 `birthDate`；`evaluationDate`（页面状态，可由用户改）和 `knownThrough`（今天的前一天）由 `OverviewPage` 传入。
  - 结果经 `CalculationProvider` 的 `useRuleEvaluation` 取得：快照缓存键为人员 id，结果缓存键为 `人员|评估日|规则|规则版本|knownThrough`，`DataChanged`（除 `settings` 外）会清掉受影响人员的条目；`kind: 'person'` 的通知在人员保存后触发，所以改出生日期会让缓存失效。
  - 组件测试：`OverviewPage.test.tsx`、`ResultCards.test.tsx`、`OverviewSafety.test.tsx`；端到端：`e2e/overview.spec.ts`。
- **人员表单**
  - 新建与引导：`PersonFields.tsx`（昵称、基本国家、开始记录日期、可选 PR 获批日期），`toPersonInput` 只输出这三个字段，不含 `birthDate`。
  - 编辑：`ProfileSection.tsx` 在 `profile !== null` 时额外显示出生日期、国籍、备注，其中出生日期用 `DateField`（`id=person-form-birth`，`max=today()`）。`FIELD_IDS` 把 `birthDate` 映射到该元素以便出错时聚焦。
  - 校验由 `validatePersonInput`、`validateCreatePersonWithInitialFactsInput` 做，仓库层写入前再校验一次。
- **持久化与备份**
  - Dexie 数据库名 `resiva`，当前 `SCHEMA_VERSION = 4`；共 15 张表（13 张数据表加 `restorePoints`、`restorePointData`；恢复点不进备份文件）。
  - 备份信封 `{ format: 'resiva-backup', schemaVersion, exportedAt, appVersion, encrypted: false, data }`，`data` 含 `household`、`people` 等 13 个键；上限 50 MB、200 条计划、最多 20 条问题。
  - 恢复检查分段：`parseBackupText`/`parseBackupValue`（外层和版本比较）→ `prepareBackup`（键检查和 `migrateTables`）→ `validateRows`（逐行 strict 校验，分批让出）→ `finishBackupCheck`（`checkRelations`、`findConflicts`，生成 `schemaVersion` 为当前版本的 `payload`）。
  - 导出：`toBackupPayload`（`payload.ts`）校验每行，剔除损坏行并计数（`droppedCount`），设置里的 `schemaVersion` 写当前版本。
  - 恢复点：`snapshotToRestorePoint` 保存原样行并记下 `schemaVersion`，读回时在 `loadRestorePointTables` 里按需 `migrateTables`；`RestorePointList.tsx` 和 `RestoreDialog.tsx` 下载或统计前也调用 `migrateTables`。`useRestoreCheck.ts` 对版本小于 `MIN_BACKUP_SCHEMA_VERSION` 的备份报 `UNSUPPORTED_VERSION`。
- **i18n**
  - 两份 JSON，英文键带 `_one/_other` 复数后缀，中文没有。已有键：`family.birthDate`（"Birth date (optional)" / "出生日期（选填）"）、`result.cardTitle.pr|citizenship`、`result.state.*`、`result.countedDays`、`result.notOfficial`、`explanation.*`。`formatDays` 对整数不带小数、有半天显示一位小数；`formatDisplayDate` 固定 UTC，不受时区影响。

## Handoff Summary
- **Intent-relevant finding**: 出生日期字段已经在契约、校验、存储、备份和编辑表单里存在，且当前没有任何计算使用它（`packages/domain/src/contracts/entities.ts` 第 49 行、`inputs.ts` 第 30 行、`validation.ts` 第 126 行、`apps/web/src/features/family/ProfileSection.tsx` 的 `person-form-birth`）。本意图需要新增的是：18 岁生日之后的 OAS 居住天数计算、总览上第三张卡片，以及把数据格式从 4 升到 5。引擎里"在加拿大且在覆盖区间内"的判断现成可用：`DayClassifier`（`packages/domain/src/engine/days.ts`）只把 `completenessAttested` 为真的覆盖区间里、且没被整天在外盖住的日子判为 `in-canada`。`scanWindow` 绑定了身份规则（只支持 `pr` 和 `citizenship`，没有身份的日子算空档），不适合直接套用。卡片挂接位置是 `PersonResultSection.tsx`（现为 `lg:grid-cols-2` 的两张卡片）加 `RuleResultCard.tsx`（`kind`、`STATE_ICONS`、`result.cardTitle.<kind>` 写死两种）。结果缓存和 `knownThrough` 约定都在 `CalculationProvider.tsx`，ESLint 限定只有它能调用 `evaluate*`。
- **Risks / follow-up**:
  1. 升级到版本 5 要同时改四处：`migrations/index.ts` 新增 `MIGRATION_V5`（人员表没有 `birthDate` 索引，`stores` 可为空对象，`upgrade` 只改 households 和 settings 的 `schemaVersion`）、`migrations/backup.ts` 新增 `step4To5` 加入 `STEPS`、`SCHEMA_VERSION` 随之变为 5、以及 `index.ts` 导出 `MIGRATION_V5`。`prepareBackup` 对版本 3 以下的特殊处理不用变。
  2. 备份对象用 strict 结构（`contracts/backup.ts`）：任何新增的人员或设置字段必须在 `PersonProfileSchema` 或 `LocalSettingsSchema` 里写成可选，版本 4 备份才能升级后通过校验；旧备份升级、新备份导出再恢复、恢复点升级三条路径都要有测试。
  3. 会随版本号变化而失效或改变含义的现有测试和夹具：`packages/persistence/test/migrations.test.ts`（断言 4 和 `[2, 3, 4]`）、`BACKUP_FIXTURE_SCHEMA_VERSION`（`test-fixtures/src/backup.ts`）、`BackupExportDialog.test.tsx`、`RestorePointList.test.tsx`、`packages/domain/test/backup-u6.test.ts`；"更新版本备份"的夹具 `apps/web/e2e/data/backup-v5.json`、`RestoreDialog.test.tsx` 的 `schemaVersion: 5` 要改成更高版本，否则该用例不再测试 `NEWER_BACKUP_VERSION`；回滚检查脚本 `scripts/rollback-check.mjs`、`scripts/lib/rollbackRecord.mjs`、`apps/web/perf/rollback.spec.ts`、`scripts/test/rollbackCheck.test.ts` 写死 v2/v3/v4 和"版本 4"，不在 `verify` 和 CI 里，但文档 `docs/release/rollback-check.md` 会变旧。
  4. 质量门槛：`packages/domain/src/**` 行覆盖率 95%、全局 80%（`vitest.config.ts`）；ESLint 的 domain 纯净规则（不读系统时间，今天和生日都必须由参数传入）；`i18n.test.ts` 要求中英文键和插值变量一致，`wording-release.test.ts` 禁用"eligible/qualified/合格/保证"等词，OAS 文案要避免"有资格"类措辞；`i18nCompleteness.test.tsx` 会渲染总览并检查英文界面无中文字符、中文界面导航和标题无拉丁字母（注意标题里若出现 OAS 缩写，需要同 `PR`、`CSV`、`Resiva` 一样加入该测试的豁免）。
  5. 出生日期校验现在只要求"合法且不晚于今天"，没有与开始记录日期或 18 岁生日的关系检查；18 岁生日可用 `sameDayYearsAfter(birthDate, 18)`（2 月 29 日出生者在非闰年取 3 月 1 日，这个约定需要在 OAS 规则里明确是否沿用）。新建人员和引导流程不显示出生日期框，只有编辑页有；是否前移由后续阶段决定。
  6. `updatePerson` 不合并旧字段，新增调用方必须传完整的 `PersonInput`（含 `birthDate`），否则会清掉。
  7. 开放事项（待上游确认，不是代码事实）：OAS 的"18 岁之后"边界是否包含 18 岁生日当天；计算窗口是否随 `evaluationDate` 和 `knownThrough` 裁剪（现有两条规则都是这样做的）；"保守"的含义与 `needs-review` 一类状态的关系。
  8. 工作树里 `apps/web/vite.config.ts` 有一处未提交的 `preview.host: true`，与本意图无关，改动时不要覆盖。
