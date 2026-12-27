# 代码生成计划：OAS 居住年限参考统计

## Summary

- Builds: 计算模块里的 OAS 生日年统计、总览上每人一张 OAS 卡片、新建人员页的出生日期栏
- Touches: packages/domain/src/engine/oasResidence.ts（新）、CalculationProvider.tsx、features/overview/（新卡片和布局）、ProfileSection.tsx、i18n 两个词表
- Tests: 约 40 个测试：计算模块单元测试约 24 个，存储和备份 4 个，界面组件 10 个，端到端 2 个

输入：`requirements.md`（FR1–FR6、NFR1–NFR7）、`components.md`、`decisions.md`（ADR-001 至 ADR-007）、`construction/functional-design/` 的 `entities.md`、`rules.md`（BR1.1–BR6.2）、`functional-spec.md`（W1–W6、算例 E1–E16）、`frontend-components.md`。本计划没有工作单元划分，也没有用户故事，每一步对应到需求和规则编号。

方法：按团队的 Testing Contract，先实现一层，再写这一层的测试并运行（test-after）。数据格式保持第 4 版，没有数据模型元素的增删（BR6.1），所以没有 `Adds:` 一行。

## 与功能设计的差异（审批时请确认）

- **新建页的出生日期栏不放进 `PersonFields`。** 功能设计审阅 R-01 指出：新建页 `/family/new` 实际渲染的是 `ProfileSection profile={null}`，出生日期的值已经在 `ProfileSection` 的 `extra.birthDate` 里，编辑页的 `person-form-birth` 栏也在这里。所以做法是把现有的出生日期栏从"只在编辑时显示"改为"新建和编辑都显示"，引导页（用 `PersonFields`）不受影响。这样满足 FR1.1 和 BR1.3（新建页显示、引导页不显示、同一栏同一校验），不会产生重复的栏位 id，也不需要改 `PersonFields`。
- **OAS 结果用单独的缓存**（功能设计审阅 R-03）：`CalculationProvider` 里新开一个 `Map`，键仍是"人员 id | 评估日期 | oas | 统计版本 | knownThrough"，按人员失效和按 knownThrough 清理两段逻辑同时作用于两个缓存。不改 `RuleId`。
- **补充算例**（功能设计审阅 R-04、R-05）：366 天的年里 183 天和 184 天得出不同结果、离境横跨 18 岁生日、同一生日年两次长时间离境、进行中的出行让被扣的年随截止日变化。

## 步骤

### Step 1: 确认测试命令可以运行

- [x] 在不改代码的情况下运行 `unit-test-instructions.md` 第 1 条命令里已存在的两个测试文件（`packages/domain/test/engine-u4.test.ts`、`apps/web/src/features/overview/ResultCards.test.tsx`），确认 vitest 项目配置可用。
- 对应：Testing Contract runner_step。

### Step 2: 计算模块 — 实现 OAS 统计

- [x] 新建 `packages/domain/src/engine/oasResidence.ts`：
  - 导出 `OAS_STAT_VERSION = '0.1.0'`、`OAS_SOURCE_LINKS`（PRD S7、S8 两个官方链接，过现有 `isOfficialUrl` 白名单）、门槛常量 10 / 20 / 40、长时间离境阈值 183。
  - 导出类型 `OasResidenceResult`、`OasBirthdayYear`、`LongAbsence`，字段按 `entities.md`；`chargedYearIndexes` 允许为空列表（审阅 R-06）。
  - 导出 `evaluateOasResidence(input: { snapshot, evaluationDate, knownThrough }): Result<OasResidenceResult>`，按 W1 实现 BR2.1–BR2.4、BR3.1–BR3.5、BR4.1–BR4.4：
    - 18 岁生日和生日年起止用 `calendar` 的 `sameDayYearsAfter`；
    - 记录完整性用 `days.ts` 的 `coverageIntervals`；
    - 整天在外的日子用和 `abroadIntervals` 相同的定义（离开日 +1 到返回日 −1，进行中到截止日），按参与记录逐条处理，不合并；
    - 当前生日年已确认天数：在已确认覆盖内、且不在任何整天在外区间里的日子。
  - 日期不合法时返回失败结果，不抛出（W1 失败分支）。不读系统日期。
- [x] 在 `packages/domain/src/engine/index.ts` 导出以上内容。
- 对应：FR2.1–FR2.3、FR3.1–FR3.3、FR4.4、FR4.5、NFR7；BR2.1–BR4.4；ADR-001、ADR-002。

### Step 3: 计算模块 — 写测试并运行

- [x] 新建 `packages/domain/test/oas-residence.test.ts`，全部用虚构人物和固定日期，覆盖：
  - 算例 E1–E14（functional-spec 第 3 节）；
  - 366 天的年：一次离境在第 3 年（366 天）里 183 天、第 4 年（365 天）里 200 天时，只扣第 4 年；同样的离境在第 3 年里 184 天时，第 3、4 年都扣（183 和 184 结果不同，审阅 R-04）；
  - 离境横跨 18 岁生日：生日前 150 天、生日后 40 天，共 190 天，是长时间离境，扣第 1 年（兜底）；
  - 离境全部在 18 岁之前：不扣任何年，`chargedYearIndexes` 为空；
  - 同一生日年两次长时间离境：这一年只记一次 long-absence；
  - 进行中的出行：截止日推后时被扣的年从第 5 年变成第 6 年（R-05，记录为有意行为）；
  - 截止日取评估日期和 knownThrough 中较早的一个；
  - 日期不合法返回失败结果。
- [x] 运行 `unit-test-instructions.md` 第 2 条命令，全部通过。
- 对应：NFR1、NFR2；BR2.1–BR4.4。

### Step 4: 存储 — 确认整份替换语义，写测试

- [x] `packages/domain/src/contracts/repositories.ts` 的 `updatePerson` 上加注释：修改人员资料必须提交完整资料，没带的选填字段（包括出生日期）会被删除（BR1.2）。不改 `householdFactsRepository.ts` 的行为。
- [x] 在 `packages/persistence/test/householdFacts.test.ts` 加两个测试：带着原出生日期只改名字，出生日期不变；不带出生日期保存，出生日期被删除。
- [x] 在 `packages/persistence/test/backup-roundtrip.test.ts` 加两个测试：一个有出生日期、一个没有的两个人，导出再恢复后出生日期一致（BR6.2）；第 4 版以前的旧备份恢复后出生日期保留（用现有旧版本夹具，没有则在测试内构造）。
- [x] 运行 `unit-test-instructions.md` 第 3 条命令，全部通过。
- 对应：FR1.2、FR1.3、FR6.1–FR6.3；BR1.2、BR6.1、BR6.2；ADR-004、ADR-005。

### Step 5: 计算入口 — CalculationProvider 接入 OAS

- [x] `apps/web/src/app/CalculationProvider.tsx`：
  - 新增 `oasCache: Map<string, OasResidenceResult>` 和 `oasCacheKey(profileId, evaluationDate, knownThrough)`，键形状"人员 id | 评估日期 | oas | OAS_STAT_VERSION | knownThrough"。
  - knownThrough 变化和数据变化事件的两段清理同时作用于 `resultCache` 和 `oasCache`。
  - 上下文加 `evaluateOas` 和 `peekOas`；新增 hook `useOasResidence(profileId, evaluationDate)`，返回 `{ result, computing, failed }`，写法和 `useRuleEvaluation` 一致，结果只在快照没有变化且 knownThrough 没变时写缓存。
- 对应：FR5.1；BR5.1；ADR-003；NFR7（ESLint 规定只有这个文件能调用 `evaluate*`）。

### Step 6: 计算入口 — 写测试并运行

- [x] 在 `apps/web/src/app/CalculationProvider.test.tsx` 加测试：同一人同一评估日期第二次取 OAS 结果命中缓存；该人的数据变化事件后 OAS 结果重新计算；knownThrough 变化后旧 OAS 条目被删除；设置变化不影响 OAS 结果。
- [x] 运行 `unit-test-instructions.md` 第 4 条命令，全部通过。
- 对应：FR5.1；BR5.1。

### Step 7: 界面 — OAS 卡片、布局、新建页出生日期栏、文案

- [x] 新建 `apps/web/src/features/overview/OasResultCard.tsx`：用 `@resiva/ui` 的基础卡片，按 BR4.6 显示加载、无法计算、缺出生日期（链接到 `/family/<id>#section-profile`）、未满 18 岁、已计算五种状态；已计算时显示年数、三个门槛差距（0 时"已达到"）、n/40（任何年数都显示，Q3 B）、当前生日年已确认天数、两类未计入年数（为 0 时不显示）；固定说明（BR4.5）。`data-testid` 用 `oas-card-<personId>` 及其子项。
- [x] `apps/web/src/features/overview/PersonResultSection.tsx`：PR 和入籍仍在两列网格里，OAS 卡片放在网格下方、占满一行（BR4.7、Q4 A）；保持 `min-w-0` 和换行，360 像素宽不横向滚动。
- [x] `apps/web/src/features/family/ProfileSection.tsx`：把出生日期栏从"只在编辑时显示"移到新建和编辑共用的位置，id、校验、`max={today()}` 不变；新建时 `toInput` 照现有方式带上出生日期（BR1.1、BR1.3）。引导页不受影响。
- [x] `packages/i18n` 的 `en-CA.json` 和 `zh-Hans.json`：新增 `oas.*` 文案键（卡片标题、各状态、门槛、比例、当前年天数、两类未计入、固定说明），英文年和天用 `_one/_other`。不用"eligible/qualified/有资格/合格/保证"。中文标题如含 "OAS"，按 `apps/web/src/app/i18nCompleteness.test.tsx` 的现有方式加豁免。
- 对应：FR1.1、FR1.3、FR4.1–FR4.7、NFR5、NFR6；BR1.1、BR1.3、BR4.5–BR4.7；ADR-006、ADR-007。

### Step 8: 界面 — 写测试并运行

- [x] 新建 `apps/web/src/features/overview/OasResultCard.test.tsx`：缺出生日期显示提示和编辑链接；未满 18 岁显示 18 岁生日；已计算显示年数、"已达到"、n/40、两类未计入（为 0 时不显示）；中文界面不出现禁用词；固定说明一直显示；计算失败显示"暂时无法计算"。
- [x] 在 `apps/web/src/features/overview/ResultCards.test.tsx` 加测试：每个人的结果区依次有 PR、入籍、OAS 三张卡片；总览选一个人时只有这个人的 OAS 卡片。
- [x] 在 `apps/web/src/features/family/PersonFormPage.test.tsx` 加测试：新建页显示出生日期栏，填写后保存，详情页显示同一日期；填未来日期显示错误不保存。
- [x] 运行 `unit-test-instructions.md` 第 5 条命令，全部通过；再运行第 6 条命令（i18n 键一致性、词表和完整性检查）。
- 对应：FR1.1、FR4.1–FR4.7、NFR5。

### Step 9: 端到端

- [x] 在 `apps/web/e2e/overview.spec.ts` 加一个测试：新建一个有出生日期的虚构人物、加记录覆盖，总览出现 OAS 卡片并显示年数；在 360 像素宽下没有横向滚动。
- [x] 在 `apps/web/e2e/accessibility.spec.ts` 加一个 axe 检查：带 OAS 卡片的总览没有违规。
- [x] 运行 `unit-test-instructions.md` 第 7 条命令（运行前先停掉预览服务，跑完再启动）。
- 对应：FR4.1、NFR6。

### Step 10: 文档和追溯

- [x] 在 `docs/rules/rules-verification.md` 加一节 OAS：门槛 10 / 20 / 40 年和"居住与在场不同"的说明，列出 S7、S8 链接，标"待对照原文核对"。
- [x] 写 `code-summary.md`、`traceability.json`（本阶段 Step 5 文件）。
- 对应：requirements 第 8 节待定问题；NFR1。

## 需求和规则对应

| 步骤 | 需求 | 规则 |
|---|---|---|
| Step 2–3 | FR2.1–FR2.3、FR3.1–FR3.3、FR4.4、FR4.5、NFR1、NFR2、NFR7 | BR2.1–BR2.4、BR3.1–BR3.5、BR4.1–BR4.4 |
| Step 4 | FR1.2、FR1.3、FR6.1–FR6.3 | BR1.2、BR6.1、BR6.2 |
| Step 5–6 | FR5.1、NFR3、NFR7 | BR5.1 |
| Step 7–8 | FR1.1、FR1.3、FR4.1–FR4.7、NFR4、NFR5 | BR1.1、BR1.3、BR4.5–BR4.7 |
| Step 9 | FR4.1、NFR6 | BR4.7 |
| Step 10 | NFR1 | — |

NFR3（性能）在构建测试阶段用现有性能脚本实测。NFR4（隐私）：本计划不新增任何网络请求或外部脚本。

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "team",
  "ordering": "每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。",
  "scope": "refactor",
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
      "Keep the existing test suite green.",
      "This scope adds no extra new-test floor beyond the selected test strategy."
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
  "input_sha256": "sha256:1aededac937b7ecc9163bdc503ca517bb34a350c34d2ed2b7133d3cd01697f78",
  "contract_sha256": "sha256:74256d8d72c6f1effb6b1677fdbbd82bdb876a0a172a4f306d8269c33e707ff5"
}
```
