# U4 u4-citizenship-results — 代码生成计划

## Summary
- Builds: 入籍实际居住计算（半天、封顶、排除期、签字日不计入、复杂情况人工确认、安全余量）；PR 结果的完整状态判断（已达标含未确认日期、需要确认、"若例外成立"）；总览上的结果卡片、缺失清单和"去补充"、"这是怎么算的"面板、计算日期选择器（可选将来）、证件到期提醒；设置里的入籍安全余量和提醒范围
- Touches: `packages/domain/src/`（扫描、判断、入籍和 PR 规则、规则定义、契约）、`packages/persistence/src/`（设置读出规范化、批量证件读取）、`packages/i18n/src/`、`packages/test-fixtures/src/`、`apps/web/src/app/`、`apps/web/src/features/overview/`、`apps/web/src/features/settings/`、`apps/web/src/lib/`、`apps/web/e2e/`、`eslint.config.js`、`apps/web/package.json`、`docs/rules/rules-verification.md`、`aidlc/.../inception/contract-design/contract-summary.md`
- Tests: 约 150 个：规则和黄金单元测试、设置和批量读取的存储测试、文案和用词检查、`useToday` 和缓存的测试、卡片和总览的组件测试、ESLint 自检，以及总览端到端流程（两种视口，含无横向滚动和触摸目标断言）
- Already changed before you approved: none.

## 依据
- 功能设计：`construction/u4-citizenship-results/functional-design/functional-spec.md`（第 2 至 12 节、T1 至 T32）、`frontend-components.md`
- 非功能需求和设计：`construction/u4-citizenship-results/nfr-requirements/`、`nfr-design/`（`knownThrough`、单遍扫描、缓存存 Promise、`useToday` 轮询、`normalizeSettingsRow`、`isOfficialUrl`、展开后才挂载）
- 基础设施设计：`construction/u4-citizenship-results/infrastructure-design/`（数据格式不变；`eslint.config.js`、`apps/web/package.json`、规则核实清单）
- 契约：`inception/contract-design/contract-summary.md`（C2、C5）
- 故事：US4.3、US4.4、US4.5、US4.6、US4.7、US4.8、US4.9、US4.11
- U3 代码审阅留下的 Minor：确认时返回 `TRIP_OVERLAP`、`PERSON_ARCHIVED` 只显示错误代码；`TripScopeDialog` 读屏描述用错；`planUpdateAll` 不拒绝重复的单独日期（这三条与 U4 的主题无关，本单元不处理，继续记录在 U3 的 `code-summary.md`）
- Testing Contract：test-after，标准策略，80% 行覆盖率（`packages/domain/src` 95%），CI 中运行

## 前几个阶段审阅留下、在本计划中定下的做法
| 来源 | 问题 | 本计划的做法 |
|---|---|---|
| 功能设计审阅（Critical） | 引擎不知道"记录到哪天" | `EvaluationInput.knownThrough`；`DayClassifier.stateOf` 对 `day > knownThrough` 返回 `unknown`；没传时不裁剪，U1 测试不用改 |
| 功能设计审阅 | 身份空档 vs 未知；U1 的 G11 | 身份空档既不算已确认也不算未知；说明面板列为"排除的区间（身份空档）" |
| 功能设计审阅 | 入籍最好情况的公式、首五年顺序 | 按规格第 3、4 节实现（共用 `decide.ts`），并加 T30 的 500/100/150 用例 |
| 功能设计审阅 | 契约里的函数名 | 契约 C2 的 `evaluateCitizenshipPresence` 改名为 `evaluateCitizenshipResidency` 并写回，加一条名字一致测试 |
| NFR 需求审阅 | 设置读出的坏值 | `normalizeSettingsRow` 在 `parseRow` 之前；严格写入；非对象行用默认值 |
| NFR 需求审阅 | `needs-review` 卡片不显示天数的断言 | 卡片天数用 `data-testid="days-count"`，面板里用 `panel-days` 并标"未完成" |
| NFR 设计审阅 | `useToday` 建立在注入的 `today()` 上 | 轮询加焦点事件；计算日期 `null` 表示跟随今天；只假装间隔计时器 |
| NFR 设计审阅 | 快照缓存的竞态 | 缓存存 Promise，失败即删，`DataChanged` 删除条目 |
| NFR 设计审阅 | 存储层不能调用 `logErrorCode` | `listDocumentsForProfiles` 返回 `{ documents, skipped }`，界面层记录 |
| 基础设施审阅 | flat config 同名规则整体替换；导入名与契约不一致 | 新块复制 dexie 限制和 `NO_INNER_HTML`；两条自检测试（`ESLint.lintText` 违规代码；名字一致） |
| 基础设施审阅 | 回滚和 U5、U6 的引擎调用 | 写入 `code-summary.md` 的"留给后续单元的说明" |

## 实施步骤
每一层先实现，再写这一层的测试并运行，通过后进入下一层（Testing Contract：test-after）。
- [x] **Step 1 — 测试运行环境确认**
  - 运行 `unit-test-instructions.md` 第一条命令，确认 U1 至 U3 的测试全部通过，作为起点。
- [x] **Step 2 — 仓库配置、依赖和规则核实清单**
  - `apps/web/package.json`：加开发依赖 `@resiva/test-fixtures`（工作区内的包），运行 `npm install` 更新锁文件。
  - `eslint.config.js`：新增 `apps/web/src/**` 块（禁止直接读系统时间；`no-restricted-imports` 限制 `evaluatePrResidency`、`evaluateCitizenshipResidency` 的具名导入，覆盖命名空间导入），复制现有块里的 dexie 限制和 `NO_INNER_HTML`；例外块（`lib/today.ts`、`main.tsx`、测试文件和 `apps/web/src/test/**`、`CalculationProvider.tsx`），每个例外块同样复制其余限制。
  - `docs/rules/rules-verification.md`：新建《规则核实清单》：逐条列出待对照官方资料的边界规则（评估日、五年窗口起点、2 月 29 日、出入境当天、签字日、半天封顶、进行中出行、将来日子）、对应的测试编号、官方来源（PRD 第 15 节 S1 至 S9）、核对结果和核对日期两栏留空。
  - 运行 `npx eslint .`、`npm run typecheck`、U1 至 U3 的完整测试，通过后才继续。（ESLint 自检测试在 Step 9 的测试里写。）
- [x] **Step 3 — 计算层：契约、扫描、判断和两条规则（实现）**（US4.3 至 US4.9）
  - `packages/domain/src/contracts/`：`EvaluationInput.knownThrough`；`EvaluationCounts.citizenship`；`EvaluationExplanation.estimatedRanges`；`AssumptionCode` 加 `FUTURE_UNKNOWN`；`RuleDefinition.guidanceLinks`；`LocalSettings` 加 `documentReminderDays`、`citizenshipSafetyMarginDays` 加 `.max(365)`；`HouseholdFactsRepository.listDocumentsForProfiles`。
  - `packages/domain/src/engine/`：`days.ts` 的 `DayClassifier` 加 `knownThrough`；新增 `scan.ts`（`scanWindow`，单遍、最多 8 个游标）、`decide.ts`（第 3 节判断顺序、最好情况、首五年）、`citizenshipResidency.ts`（`evaluateCitizenshipResidency`、`isManualReview`、`formatHalfDays`）；重写 `prResidency.ts` 使用它们（规则版本 0.2.0，`conditionalWithExceptions`）；`rules.ts`：两条规则的定义（版本、来源、核对日期、`boundaryStatus: 'pending'`）、`isOfficialUrl`、`sourceRefs()` 按规则 id 取。
  - 保证两个引擎函数是纯函数，不读系统日期，不修改传入的快照。
- [x] **Step 4 — 契约文档写回**
  - 在 `inception/contract-design/contract-summary.md` 的 C2、C5 中写回：`evaluateCitizenshipPresence` 改名、`knownThrough`、`EvaluationCounts.citizenship`、`EvaluationExplanation.estimatedRanges`、`FUTURE_UNKNOWN`、规则版本变化和 U1 简化规则的取代、`LocalSettings` 的改动、`listDocumentsForProfiles`。只追加和更正名字，不改原有内容的含义。
- [x] **Step 5 — 计算层（测试）**
  - 黄金测试：T1 至 T8（入籍和例外）、T9 至 T11、T13、T16、T17、T25、T26；判断顺序每个分支；T28（`knownThrough` 裁剪和不传时与 U1 相同）；T30（首五年）；T31（`isManualReview`）；确定性（冻结、打乱顺序）；`isOfficialUrl` 含反例；契约和代码名字一致；20 人规模的耗时粗检查（上限 3 秒）；更新 U1 黄金测试中受影响的期望值（T27），逐条记录。约 60 个测试。
  - 全部通过且 `packages/domain/src` 行覆盖率不低于 95% 后才继续。
- [x] **Step 6 — 测试数据**
  - `packages/test-fixtures`：`buildFamily(n)`（每人 1,000 次出行、十年以上、50 段身份、50 段例外、50 段排除期、20 个证件；确定性、虚构数据）和入籍黄金场景的夹具；`apps/web` 的测试可以导入。约 6 个测试（夹具本身的正确性）。
- [x] **Step 7 — 存储层（实现和测试）**
  - `packages/persistence/src/settingsRepository.ts`：`normalizeSettingsRow`（非对象行、余量的非数字、非整数、小于 0、大于 365、提醒范围缺省或非法）、`defaultSettings` 加提醒范围、严格写入；`householdFactsRepository.ts`：`listDocumentsForProfiles`（`anyOf` 一次读取、坏行跳过计数）。
  - 测试：坏值读出、`update()` 修复、表名集合不含结果表、`LocalSettings` 结构没有结果字段、调用次数在 5 人和 20 人下都是 1。约 16 个测试。
- [x] **Step 8 — 中英文（实现和测试）**
  - `packages/i18n`：U4 全部文字（命名空间 `result.*`、`explanation.*`、`reminders.*`，设置里的两项）；`formatDays`；把 U1 和 U2 里的"合格天数"类用词改成"计入的天数"并并入检查范围；测试：键一致（去掉复数后缀）、整句、用词检查（中文无"合格"，英文无 `eligible`、`qualified`）、T26 的数字显示。约 12 个测试。
- [x] **Step 9 — 网页应用：时间、计算和缓存（实现和测试）**
  - `apps/web/src/lib/useToday.ts`（注入的 `today()`、60 秒轮询、`focus`、`pageshow`、`visibilitychange`）、`lib/calculationDate.ts`（`parseCalculationDate`）；`CalculationProvider` 扩展：快照缓存（Promise，失败即删）、结果缓存（键含 `knownThrough`，今天变了清旧条目）、两条规则、多人、`DataChanged` 失效；只有它调用引擎。
  - 测试：两张卡片冷启动只读一次快照、在途旧读取不写回、改变安全余量不调用引擎、过了午夜重新计算（注入的 `today` 变化加 `focus` 事件）、`useToday` 轮询（`renderHook`，只假装间隔计时器）、`parseCalculationDate`（无效、早于 1900、晚于 5 年后）、ESLint 自检两条（`ESLint.lintText` 违规代码；名字一致；调用点只有 `CalculationProvider.tsx`）。约 20 个测试。
- [x] **Step 10 — 网页应用：总览和设置（实现）**（US4.3 至 US4.9、US4.11；frontend-components）
  - `features/overview/`：`CalculationDateBar`（跟随今天的 `null`、将来提示、回到今天）、`PersonResultSection`、`PrResultCard`、`CitizenshipResultCard`（状态到文案的映射、`days-count`、安全余量一行、"含估计日期"、复杂情况）、`MissingInfoList`（"去补充"跳转）、`ConditionalLine`、`ExplanationPanel`（`details` 加 `onToggle` 展开后才挂载、`RangeList` 前 10 条、`panel-days` 标"未完成"、规则、假设、不评估的内容、官方链接带 `rel`）、`DocumentReminders`（批量读取、订阅 `DataChangeBus` 含 `restore` 和 `reset`、真实今天、提醒范围）。
  - `features/settings/`：入籍安全余量（0 至 365 整数，字段下方错误）、提醒范围（90、180、365 单选）。
  - 所有错误只经 `logErrorCode`；交互元素加 `data-testid`；360 px 布局和 44 px 触摸目标。
- [x] **Step 11 — 网页应用（组件测试）**
  - 卡片各状态（T1、T2、T9、T10、T11、T13、T24、T25）、`needs-review` 卡片没有 `days-count`、复杂情况、"去补充"跳转（T12）、说明面板（T14：展开后才有区间、前 10 条、离线显示规则版本和来源、官方链接 `rel`）、将来的计算日期提示（T23）、安全余量（T6）、证件区域（T18、T20、T21、T22）、PR 卡到期与居住义务分开（T18）、日志不含个人数据、设置校验（T32）、纯键盘操作、20 人总览 axe。约 45 个测试。
- [x] **Step 12 — 端到端测试**
  - `apps/web/e2e/overview.spec.ts`：总览（含选将来的计算日期）、说明面板展开、断网后展开（规则版本、来源、核对日期仍在）、设置里改余量和提醒范围后总览更新、证件区域；网络和 CSP 检查、axe、360 px 和 1280 px 下无横向滚动和触摸目标。两个 Chromium 视口。约 4 个用例。
- [x] **Step 13 — 构建和验证**
  - 运行 `npm run verify`，全部通过；除 Step 2 写明的 `eslint.config.js`、`apps/web/package.json`（加开发依赖）外不改任何 CI 或测试配置，也不改 `ci.yml`。
- [x] **Step 14 — 说明和对照**
  - `code-summary.md`：如何运行、新增和修改的文件、被取代的 U1 黄金测试清单、偏离和未运行的测试、留给后续单元的说明（U5、U6 要在 `CalculationProvider` 之外调用引擎；U8 的性能实测、分页决定、规则核实清单；回滚说明）；`traceability.json`；`source-manifest.json`。

## 故事与步骤对照
| 故事 | 步骤 |
|---|---|
| US4.3 低于目标时知道该怎么办 | 3、5、7、10、11 |
| US4.4 查看入籍实际居住天数 | 3、5、10、11 |
| US4.5 设置入籍安全余量 | 7、8、10、11、12 |
| US4.6 查看"若例外成立"的估算 | 3、5、10、11 |
| US4.7 信息不完整时知道缺什么 | 3、5、9、10、11 |
| US4.8 部分未确认但不影响结论时照常显示 | 3、5、10、11 |
| US4.9 查看"这是怎么算的" | 3、5、8、10、11、12 |
| US4.11 在总览上看到证件快到期 | 7、10、11、12 |

## 不在本计划内
- 不提交、不推送；不用 `gh`；不连接任何外部服务。
- 假设性规划和对比（U5）；报告和导出（U6）；CSV 导入和日历（U7）；性能数值实测、列表分页决定和 `apps/web/perf/`（U8）；把规则的 `boundaryStatus` 改为 `verified`（由你核对清单后在 U8 前完成）。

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
