# Code Quality Assessment

本次扫描没有运行任何测试、构建或程序，以下都是读配置和源码得到的静态结论。

## 测试

- 目录：`packages/domain/test/`（含 `golden/`、`import/`）、`packages/persistence/test/`、`packages/i18n/test/`、`packages/ui/test/`、`scripts/test/`、`apps/web/src/**/*.test.{ts,tsx}`、`apps/web/src/test/`、`apps/web/e2e/`、`apps/web/perf/`（性能和回滚检查，不在 `verify` 和 CI 里）。
- 框架：见 `technology-stack.md`。persistence 用 `fake-indexeddb`，ui 和 web 用 jsdom。
- 覆盖率：`vitest.config.ts` 用 v8，统计 `packages/*/src/**` 与 `apps/web/src/**`；全局行覆盖率下限 80%，`packages/domain/src/**` 下限 95%（配置注释写明不得为通过某一步而调低）；CI 的 `test:coverage` 强制。
- 与本意图相关的现有测试：
  - 引擎：`engine.test.ts`、`engine-u4.test.ts`、`intervals.test.ts`、`golden/{pr,citizenship,planner}-golden.test.ts`、`rules-verification.test.ts`、`calendar*.test.ts`。
  - 契约：`contracts.test.ts`（含 `birthDate` 结构用例）、`contracts-u2.test.ts`、`backup-u6.test.ts`。
  - 存储：`migrations.test.ts`、`backup-check.test.ts`、`backup-roundtrip.test.ts`、`backup-u6.test.ts`、`householdFacts*.test.ts`、`rollback-u5.test.ts`。
  - 界面：`overview/{OverviewPage,ResultCards,OverviewSafety,ExplanationPanel}.test.tsx`、`family/{PersonFormPage,PersonDetail}.test.tsx`、`backup/*.test.tsx`、`app/i18nCompleteness.test.tsx`。
  - 国际化：`i18n.test.ts`、`wording-release.test.ts`、`lazy-language.test.ts`。
  - 端到端：`e2e/{overview,household,backup-reports,onboarding,...}.spec.ts`。

## Lint 与格式

ESLint flat config（`eslint.config.js`）用 `no-restricted-imports` 与 `no-restricted-syntax` 强制架构边界，并由 `apps/web/src/lib/eslintGuards.test.ts` 测试这些规则本身：

- `packages/domain`：不得引用 UI、存储、React、Dexie、Capacitor，不得调用 `Date.now()`、无参数 `new Date()`、`Math.random()`。
- `packages/persistence/src`：不得读系统时间，"现在"由调用方注入。
- `apps/web`：不得直接引用 `dexie`；不得直接写 `target="_blank"`（须经 `OfficialLink`）。
- 只有 `CalculationProvider.tsx` 和测试能调用 `evaluatePrResidency`、`evaluateCitizenshipResidency`（NFR10.5，函数名清单为 `ENGINE_FUNCTIONS`）。
- 规划函数只有 `PlannerProvider.tsx`、`planner.worker.ts`、`plannerRunner.ts` 能调用（NFR10.6）。
- `no-console` 只允许 `console.error`。

Prettier 配置在 `.prettierrc`。

## CI/CD

- `.github/workflows/ci.yml`：推送到 `main` 或手动触发。步骤：`npm ci`、format:check、lint、typecheck、`test:coverage`、`audit:check`、`licenses:check`、全依赖 `npm audit`（只提示）、build、`check:dist`、Playwright Chromium 两个项目；失败时上传报告；只读 `GITHUB_TOKEN`。
- `.github/workflows/cross-browser.yml`：每周一 UTC 06:00 或手动触发，四个 Playwright 项目跑全部端到端。
- `npm run verify` 顺序：format:check、lint、typecheck、test:coverage、audit:check、licenses:check、build、check:dist、Playwright（两个 Chromium 项目）。
- 没有部署流水线。

## 文档

根目录没有 README。`docs/` 下有 PRD（`requirements/resiva-prd-v1.0.md`）、`rules/rules-verification.md`、`release/`（构建、发布清单、回滚检查、性能、可访问性、兼容性、托管清单、发布说明）、`security/audit-exceptions.json`。源码注释多，用中文，常引用本仓库没有的设计文档章节号。

## 技术债与风险

### 本意图直接相关

1. **`birthDate` 已存在，并非新字段**：契约、校验、存储、备份都支持，编辑页有输入框（`ProfileSection.tsx` 的 `person-form-birth`，`max=today()`），新建人员和引导流程（`PersonFields.tsx`、`OnboardingFlow.tsx`）不显示。当前没有计算使用它。家庭夹具里 Test Dad 已有 `birthDate: '1985-03-04'`。
2. **出生日期校验偏弱**：只检查合法且不晚于今天，没有与开始记录日期、18 岁生日的关系检查，也没有年龄上限。
3. **`scanWindow` 不适合 OAS**：只支持 `'pr' | 'citizenship'`，以身份区间为前提（无身份的日子算空档）。OAS 不要求身份，需要用 `DayClassifier` 或 `normalizeDays` 另做。`mergeIntervals`、`IntervalCursor` 可复用。
4. **卡片类型写死两种**：`RuleResultCard` 的 `kind`、`CardStateKey`、`STATE_ICONS`、`result.cardTitle.<kind>`，以及 `PersonResultSection` 的 `lg:grid-cols-2` 布局。
5. **新引擎函数的入口限制**：新 OAS 函数若放在 `domain` 引擎，须加入 `ENGINE_FUNCTIONS` 并走 `CalculationProvider` 缓存路径，否则会绕过缓存和 `knownThrough` 约定。
6. **覆盖率门槛**：新增引擎代码须配套测试，否则 `domain` 的 95% 下限使 CI 失败。

### 数据格式从 4 升到 5：四处必须同时改

- `migrations/index.ts`：新增 `MIGRATION_V5`。人员表只有 `id, householdId` 索引（`STORES_V1`），`birthDate` 不是索引，所以 `stores` 可为空对象，`upgrade` 只改 households 和 settings 的 `schemaVersion`。
- `migrations/backup.ts`：新增 `step4To5` 加入 `STEPS`（现有 `step2To3`、`step3To4`）。`migrateTables` 用 `step.from < SCHEMA_VERSION` 和 `fromVersion <= step.from` 判断执行哪些步骤。
- `checkBackup.ts` 的 `prepareBackup`：对版本 2 的特殊处理（缺三张表），不用变。
- `SCHEMA_VERSION` 的写入点：`settingsRepository.ts`、`payload.ts`、`dataTransaction.ts`（恢复点）、`db.ts`（`buildHousehold`）。
- 备份行用 strict 校验：新增人员或设置字段必须在 `PersonProfileSchema` 或 `LocalSettingsSchema` 里为可选，版本 4 备份升级后才能通过。旧备份升级、新备份导出再恢复、恢复点升级三条路径都需要测试。

### 会随版本号失效或改变含义的现有测试与夹具

- `packages/persistence/test/migrations.test.ts`：断言 `SCHEMA_VERSION` 为 4，版本列表 `[2, 3, 4]`。
- `packages/test-fixtures/src/backup.ts`：`BACKUP_FIXTURE_SCHEMA_VERSION = 4`。
- `BackupExportDialog.test.tsx`、`RestorePointList.test.tsx`：断言导出 `schemaVersion` 为 4。
- `packages/domain/test/backup-u6.test.ts`：恢复点摘要里 `schemaVersion: 4`。
- "更新版本备份"夹具：`apps/web/e2e/data/backup-v5.json`（只含 `data: {}`，`backup-reports.spec.ts` 的 T-22 使用）、`RestoreDialog.test.tsx` 第 238、673 行的 `schemaVersion: 5`。升到 5 后它们不再测试 `NEWER_BACKUP_VERSION`，需要改成 6 或更高。
- 回滚检查：`scripts/rollback-check.mjs`、`scripts/lib/rollbackRecord.mjs`、`apps/web/perf/rollback.spec.ts`、`scripts/test/rollbackCheck.test.ts` 写死 `v2`、`v3`、`v4` 与"版本 4"；不在 `verify` 和 CI 里，`docs/release/rollback-check.md` 会过期。

### 词表与界面检查

- `wording-release.test.ts` 禁止在非白名单键里出现 `eligible`、`qualified`、`guarantee`、`officially`、`IRCC` 和 `合格`、`保证`、`官方认证`、`官方应用`。OAS 文案要避免"有资格"类措辞。
- `i18n.test.ts` 要求两种语言键相同（复数后缀除外）、插值变量相同、无空串。
- `i18nCompleteness.test.tsx` 渲染总览，检查英文界面无中文字符、中文界面导航和标题无拉丁字母。标题里若出现 OAS 缩写，需要像 `PR`、`CSV`、`Resiva` 一样加入豁免。

### 其他

- `updatePerson` 不合并旧字段（见 `api-documentation.md`）。目前 `ProfileSection.toInput` 带齐 `birthDate`、`nationality`、`notes`，所以没问题；新调用方只传部分字段会清掉它们。
- 18 岁生日可用 `sameDayYearsAfter(birthDate, 18)`，2 月 29 日出生者的 3 月 1 日约定是否沿用需上游确认（见 `business-overview.md`）。
- `PlannerProvider.tsx` 有两处带说明的 `eslint-disable-next-line react-hooks/exhaustive-deps`；`domain/test/fixtureSentinels.test.ts` 有一处 `@ts-expect-error`（读取无类型 `.mjs`）。没有 `TODO` 或 `FIXME`。
- 工作树里 `apps/web/vite.config.ts` 有一处未提交的 `preview.host: true`，与本意图无关，改动时不要覆盖。
