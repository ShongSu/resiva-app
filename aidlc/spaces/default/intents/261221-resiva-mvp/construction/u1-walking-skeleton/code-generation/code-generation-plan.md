# U1 u1-walking-skeleton — 代码生成计划

## Summary

- Builds: 最薄端到端版本：多包项目、PR 居住义务计算、本地存储、三步引导、总览、人员和单人出行、中英文、离线、CI
- Touches: 根目录配置、`apps/web/`、`packages/domain/`、`packages/persistence/`、`packages/ui/`、`packages/i18n/`、`packages/test-fixtures/`、`.github/workflows/`
- Tests: 约 120 个：单元和规则测试（含黄金测试 G1 至 G19 与规模对照测试）、存储集成测试、组件测试，以及 Playwright 端到端测试（两种视口）

## 依据

- 功能设计：`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`frontend-components.md`
- 非功能需求：`construction/u1-walking-skeleton/nfr-requirements/`（性能、安全、技术栈）
- 非功能设计：`construction/u1-walking-skeleton/nfr-design/`（性能、安全、逻辑组件）
- 基础设施设计：`construction/u1-walking-skeleton/infrastructure-design/`（规格、监控、CI/CD）
- 契约：`inception/contract-design/contract-summary.md`（C1、C2、C3、C5、C6）
- 单元定义和故事：`inception/units-generation/unit-of-work.md`、`unit-of-work-story-map.md`、`inception/user-stories/stories.md`
- Testing Contract：test-after，标准策略，80% 行覆盖率，CI 中运行

## 前几个阶段审阅留下、在本计划中定下的做法

| 来源 | 问题 | 本计划的做法 |
|---|---|---|
| 功能设计审阅 R-04（Major） | 契约 C2 规定 `counts` 只在 `cannot-calculate` 时为 `null`，`window` 必填；功能设计 4.1a 写成"不适用"时 `counts` 也为 `null`、两种状态 `window` 为 `null` | 按契约实现：`cannot-calculate` 时 `counts` 为 `null`；`not-applicable` 时 `counts` 全部为 0；两种状态的 `window` 都填"评估日五年前同一天至计算到"。`explanation.countedRanges` 和 `unknownRanges` 在 `needs-review`、`met`、`below-target` 和首五年状态下按计算范围填写，在另外两种状态下为空数组 |
| 功能设计审阅（Minor） | PR 获批日为 2 月 29 日时首五年截止日的取法 | 按功能设计实现（五年后同一天取 3 月 1 日，再减一天），并在 `assumptions` 中带 `BOUNDARY_RULE_PENDING`，与其他边界情况一起待核实 |
| NFR 设计审阅 R-01（Major） | 自动更新会让已打开页面混用新旧文件 | vite-plugin-pwa 用 `registerType: 'prompt'`，但不显示提示：新版本下载后处于等待状态，所有页面关闭后下次打开才生效，符合"后台更新、下次打开生效"（NFR 设计 Q4）。`React.lazy` 的加载失败由错误边界显示"请刷新页面"作为兜底 |
| NFR 设计审阅（Major） | 深色主题第一帧 | `apps/web/public/theme-init.js`（外部文件，放在 `<head>` 中、样式表之前，作为普通脚本同步执行）：读 localStorage 的 `resiva-theme`，值为 `light` 或 `dark` 时给 `<html>` 加对应 class；否则按 `prefers-color-scheme` 加。Tailwind 用 `darkMode: 'class'`。IndexedDB 中的设置是唯一的权威值；每次改主题都同时写 localStorage；启动读到设置后若两者不同，以 IndexedDB 为准并改写 localStorage。这个文件也被 Service Worker 预缓存 |
| 基础设施审阅（Minor） | `test:e2e` 传参、预览端口 | 根目录 `test:e2e` 脚本直接调用 `playwright test --config apps/web/playwright.config.ts`；`vite preview --port 4173 --strictPort` |
| 基础设施审阅（Minor） | `npm audit` 例外 | 漏洞例外用 npm `overrides` 固定到无漏洞版本；没有可用版本时，CI 步骤 8 改为对该例外名单之外的漏洞失败（脚本 `scripts/audit-check.mjs` 读取 `docs/security/audit-exceptions.json`）。U1 开始时名单为空 |
| 基础设施审阅（Minor） | 构建产物检查的范围 | `check:dist` 只检查应被预缓存的文件（排除 `sw.js` 和 `workbox-*.js`），从 `dist/sw.js` 中读取预缓存清单；同时检查清单中没有跨域网址、包含 `manifest.webmanifest` |
| 基础设施审阅（Minor） | 根目录 `AGENTS.md` 会被 Prettier 检查 | `.prettierignore` 排除 `AGENTS.md`、`.kiro/`、`aidlc/`、`docs/`；不修改 `AGENTS.md` 本身 |
| 基础设施审阅（Minor） | 并发组会跳过中间提交 | 推送工作流不设并发组，每次推送各自完整运行；超时 20 分钟，监控阈值一并改为 20 分钟（在 `code-summary.md` 记录） |

## 实施步骤

每一层先实现，再写这一层的测试并运行，通过后进入下一层（Testing Contract：test-after）。

- [x] **Step 1 — 项目结构和生产配置骨架**（全部故事的基础）
  - 根目录：`package.json`（npm workspaces：`apps/*`、`packages/*`；`engines.node` 为 22；脚本 `format:check`、`lint`、`typecheck`、`test`、`test:coverage`、`build`、`check:dist`、`test:e2e`、`verify`）、`.nvmrc`（22）、`tsconfig.base.json`（strict）、`.prettierrc`、`.prettierignore`、`eslint.config.js`（含边界规则 `no-restricted-imports`、禁用 `dangerouslySetInnerHTML`、`eval`、`console.log`/`info`/`debug`，以及 `packages/domain` 内禁用 `Date.now()`、无参 `new Date()` 和 `Math.random`）、`.gitignore` 追加 `node_modules/`、`dist/`、`coverage/`、`playwright-report/`、`test-results/`（只追加，不改原有内容）。
  - 六个包各自的 `package.json` 和 `tsconfig.json`；`packages/domain` 的 `lib` 不含 DOM。
  - `apps/web`：Vite、React、Tailwind（`darkMode: 'class'`）、shadcn/ui 基础配置、`index.html`。
- [x] **Step 2 — 测试运行环境**
  - 根目录 `vitest.config.ts`（`projects` 指向各包；覆盖率 v8，`coverage.include` 为 `packages/*/src/**`、`apps/web/src/**`，排除 `*.d.ts`、测试文件、`packages/test-fixtures/**`、`apps/web/src/main.tsx`、`packages/i18n/**/*.json`；`thresholds.lines: 80`）。
  - `apps/web/playwright.config.ts`：项目 `chromium-mobile`（360×740）、`chromium-desktop`（1280×800）、`firefox-desktop`、`webkit-mobile`；`webServer` 为 `npm run preview -w apps/web`（`vite preview --port 4173 --strictPort`）。
  - 安装开发依赖：vitest、@vitest/coverage-v8、jsdom、@testing-library/react、@testing-library/user-event、@testing-library/jest-dom、fake-indexeddb、@playwright/test、@axe-core/playwright。
  - 写一个冒烟测试，确认 `unit-test-instructions.md` 里的命令可以运行。
- [x] **Step 3 — 计算层：日历日工具（实现）**（US2.5、US3.1、US4.1、US4.2）
  - `packages/domain/src/calendar/`：ISO 日期校验和解析、与整数天数互换、加减天数、`sameDayYearsBefore`、`sameDayYearsAfter`（2 月 29 日取 3 月 1 日）、区间天数。
- [x] **Step 4 — 计算层：日历日工具（测试）**
  - 闰年、世纪年、月末、2 月 29 日、非法日期，约 12 个测试。
- [x] **Step 5 — 契约类型和数据结构（实现）**（契约 C1、C2、C3、C5）
  - `packages/domain/src/contracts/`：`IsoDate`、`Id`、`Result`、`DomainError`（错误代码按契约第 3 节，U1 用到 `VALIDATION_FAILED`、`TRIP_OVERLAP`、`NOT_FOUND`、`PARTICIPANT_REQUIRED`）、`StorageFailure`（reason 加入 `CORRUPT_DATA`，见 security-design 3）、`DataChanged`。
  - 实体 zod 结构，字段按 `components.md`：Household（id、displayName、schemaVersion、createdAt、updatedAt）、PersonProfile（id、householdId、nickname、homeCountry、trackingStartDate、birthDate、displayColor、nationality、notes、archived、createdAt、updatedAt）、StatusPeriod（id、profileId、country、statusType、startDate、endDate、certainty、notes）、CoveragePeriod（id、profileId、startDate、endDate、initialLocation、completenessAttested、notes）、Trip（id、purpose、destinations、notes、createdAt、updatedAt）、TripParticipation（id、tripId、profileId、departureDate、returnDate、ongoing、source、confidence）、LocalSettings（id、language、theme、citizenshipSafetyMarginDays、backupReminderEnabled、backupReminderFrequencyDays、lastBackupAt、onboardingCompleted、schemaVersion）。U2 以后才用到的字段现在就定义为可选，保证数据格式从第一版起一致。
  - 输入结构：`PersonInput`、`StatusPeriodInput`、`CoveragePeriodInput`、`TripInput`（functional-spec 第 7 节）、`PersonFactsSnapshot`、`EvaluationInput`、`RuleEvaluation`（含新增可选字段 `counts.remainingDays`、`explanation.firstFiveYearsEnd`）。zod 使用无 eval 模式（`z.config({ jitless: true })`，在 `packages/domain` 入口设置一次）。
  - 存储接口 `HouseholdFactsRepository`（U1 子集加 `createPersonWithInitialFacts`、`deleteStatusPeriod`）、`SettingsRepository`、`DataChangeBus`（`subscribe(handler): () => void`、`publish`）。
- [x] **Step 6 — 契约类型和数据结构（测试）**
  - 合法和非法输入、可选字段、禁止字段（结果中没有 `isEligible`、`eligible`、`qualified`），约 10 个测试。
- [x] **Step 7 — 计算层：业务规则（实现）**（US2.5、US2.6、US3.1、US4.1、US4.2；functional-spec 第 3、4、6 节）
  - `normalizeDays`、`countFullDaysAbroad`、`evaluatePrResidency`（按 4.1 步骤和本计划"审阅留下的做法"第一行填写字段）、`findTripOverlap`（纯函数，供存储层校验，编辑时排除自身）、`listRuleDefinitions`（`CA_PR_RESIDENCY` 0.1.0，`boundaryStatus: pending`）。
  - 算法按 performance-design 1：排序、合并、单遍扫描。
- [x] **Step 8 — 计算层：业务规则（测试）**
  - 黄金测试 G1 至 G19（`packages/domain/test/golden/`），每个都写死日期和期望值。
  - 规模对照测试：`packages/test-fixtures` 提供确定性数据生成函数（固定种子，1 人、1,000 次出行、10 年），结果与逐日暴力参考实现一致。为避免包之间循环依赖，`packages/test-fixtures` 只依赖 `packages/domain` 的类型，测试文件放在 `packages/domain/test/` 并把 `test-fixtures` 作为开发依赖引入。
  - 确定性测试：同一输入多次计算结果相同。约 30 个测试。
- [x] **Step 9 — 存储层（实现）**（US1.3、US2.1、US2.6、US3.1、US8.3；契约 C1、C3、C5、C6）
  - `packages/persistence/src/db.ts`：Dexie 数据库 `resiva`，版本 1，表和索引：`households`（id）、`people`（id、householdId）、`statusPeriods`（id、profileId）、`coveragePeriods`（id、profileId）、`trips`（id）、`tripParticipations`（id、tripId、profileId）、`settings`（id）。版本号即数据格式版本（Household 和 LocalSettings 的 `schemaVersion` 写入时与它一致，以 Dexie 版本为准）。
  - 首次打开时自动建立唯一的 Household。
  - 仓储实现：每个写方法先用 zod 校验，再在一个 `rw` 事务里写入；重叠检查调用 `findTripOverlap`；写入成功后发布 `DataChanged`；Dexie 错误包装为 `StorageFailure`；读出时再校验，失败抛 `StorageFailure('CORRUPT_DATA')`；不重试。
  - 数据格式升级框架：`migrations/` 目录和按版本执行的入口（U1 只有版本 1，没有升级步骤）；升级失败时整个事务回滚；`blocked` 和 `versionchange` 事件时关闭旧连接并提示刷新。
  - 持久存储申请：`requestPersistence()`，结果只读，不写入数据库。
- [x] **Step 10 — 存储层（测试）**
  - 用 fake-indexeddb：增删改查、`createPersonWithInitialFacts` 原子性（模拟第二步失败时什么都不写）、重叠拒绝和"当天回来又走"允许、编辑时排除自身、通知只在成功后发出、读出损坏记录得到 `CORRUPT_DATA`、Household 自动建立，约 20 个测试。
- [x] **Step 11 — 中英文（实现）**（US1.1、US8.1；FR19、NFR11）
  - `packages/i18n`：`en-CA.json`、`zh-Hans.json`（U1 的全部界面文字，包括引导隐私说明中"浏览器存储没有加密，建议开启设备锁屏"），i18next 初始化（插值转义开启），`formatDisplayDate(iso, language)`（英文 "Dec 21, 2026"，中文"2026年12月21日"，用 `Intl.DateTimeFormat` 且固定 `timeZone: 'UTC'`）。
- [x] **Step 12 — 中英文（测试）**
  - 两份文案的键完全一致、没有空值；日期格式化两种语言各两个例子，约 6 个测试。
- [x] **Step 13 — 共用界面组件（实现）**（`packages/ui`）
  - shadcn/ui 组件：Button、Input、Label、Checkbox、Select、Dialog、Card、Skeleton；自建 DateField（可输入 YYYY-MM-DD，也可点日历按钮选择，支持最大日期限制）、ResultCard（按 functional-spec 4.2 显示，状态用图标加文字，底部"边界规则待核实"，`aria-live="polite"`）。交互元素加 `data-testid`。
- [x] **Step 14 — 共用界面组件（测试）**
  - DateField 输入、非法日期、最大日期；ResultCard 七种状态的显示和"信息不完整"时不显示天数，约 12 个测试。
- [x] **Step 15 — 网页应用（实现）**（US1.1 至 US1.4、US2.1、US2.6、US3.1、US4.1、US4.2、US8.1、US8.3；functional-spec WF1 至 WF7）
  - 启动流程：打开数据库 → 读设置 → 引导 / 外壳 / 错误页（StorageErrorPage）。
  - AppShell：小于 1024 px 底部导航，达到或超过 1024 px 侧栏；SkipLink；React Router 路由（总览、家庭、人员编辑、出行、报告占位、设置），按路由 `React.lazy` 拆分，路由参数只用随机 id。
  - OnboardingFlow（三步）、OverviewPage（PersonSwitcher、CalcToDateControl 最晚昨天、PrResultCard、QuickAddTripButton）、FamilyPage 和 PersonForm（含 CoverageSection、PR 获批日期的补填、修改和清空）、TripsPage（ActualTripList、TripForm，实时"整天在外"）、SettingsPage（语言、外观、持久存储状态）。
  - 计算缓存 Context（按"人员 id + 评估日 + 规则版本"缓存，订阅 `DataChanged` 只失效对应人员）。"今天"由这里读取设备当地日期。
  - 主题：`public/theme-init.js` 和设置同步（见上文"审阅留下的做法"）。
  - 错误边界：包住结果卡片和每个路由；`logErrorCode(code)` 只输出错误代码。
  - Service Worker：vite-plugin-pwa，`registerType: 'prompt'` 且不显示提示，`injectRegister: 'script'`，`globPatterns` 为 `**/*.{js,css,html,woff2,svg,png,ico,webmanifest}`；Web App Manifest（名称 Resiva，`display: standalone`）和图标文件。
  - CSP：Vite 插件 `cspPlugin`，`transformIndexHtml` 把按模式生成的 meta 标签插到 `<head>` 第一个位置（security-design 1）；`build.assetsInlineLimit: 0`。
- [x] **Step 16 — 网页应用（组件测试）**
  - React Testing Library：引导三步（只两个语言选项、昵称为空的提示和内容保留、勾选覆盖后建立覆盖区间、无示例数据）；总览七种状态；"计算到"不能选今天；TripForm 实时天数、日期顺序错误、重叠错误；PersonForm 清空 PR 日期；语言切换后 `<html lang>` 变化；切换人员只重算该人员，约 25 个测试。
- [x] **Step 17 — 端到端测试**（US1.4、US8.3；NFR1.1、NFR2.1、NFR4.1、NFR5.1）
  - `apps/web/e2e/`：引导到 PR 结果的完整流程；断网后刷新、新建人员、录入出行，数据和结果仍在；全部请求只发往本站且不含测试昵称和日期（含 Service Worker 发出的请求）；用 `page.addInitScript` 注册 `securitypolicyviolation` 监听，流程中打开一次对话框，断言没有 CSP 违规；axe 扫描每个页面无严重问题。两个 Chromium 视口都跑，约 8 个测试。
- [x] **Step 18 — 构建和环境配置**
  - `vite.config.ts` 的 `build.target` 按支持的浏览器设置；`scripts/check-dist.mjs`（CSP 标签是 `<head>` 第一个子元素、预缓存清单完整且无跨域网址）；`scripts/audit-check.mjs` 和空的 `docs/security/audit-exceptions.json`。
  - `.github/workflows/ci.yml`（cicd-pipeline 第 2 节，不设并发组，`timeout-minutes: 20`，`permissions: contents: read`，第三方 Action 固定版本）和 `.github/workflows/cross-browser.yml`（第 3 节）。
  - 运行 `npm run verify`，全部通过。
- [x] **Step 19 — 说明和对照**
  - 在 `code-summary.md` 中写明如何运行、项目结构、偏离和未执行的测试（由 Step 5 文件完成，不在仓库里新建或修改 README、AGENTS.md 等已有文件）。

## 故事与步骤对照

| 故事 | 步骤 |
|---|---|
| US1.1 第一次打开时选择语言 | 11、12、15、16 |
| US1.2 看懂数据保存在哪里 | 11、15、16 |
| US1.3 创建第一个人 | 5、9、10、15、16 |
| US1.4 不注册就能用 | 15、17 |
| US2.1 为家人建立和编辑档案 | 5、9、10、15、16 |
| US2.5 身份空档不被当作合格身份 | 7、8 |
| US2.6 确认哪段时间的出行记录是完整的 | 7、8、9、15、16 |
| US3.1 录入一次实际出行 | 3、7、8、9、10、15、16 |
| US4.1 查看 PR 居住义务（已满五年） | 3、7、8、13、15、16 |
| US4.2 查看新 PR 的首五年情况 | 3、7、8、13、15、16 |
| US8.1 随时切换语言 | 11、12、15、16 |
| US8.3 没有网络也能用 | 9、15、17（AC8.3.2 离线导出属于 U6） |

## 不在本计划内

- 不提交、不推送代码：本单元确认后，由产品负责人决定是否提交；推送要等 GitHub 仓库 `Shongsu/resiva-app` 建好（交付计划 D1）。
- 不使用 `gh` 命令行，不连接任何外部服务。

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
