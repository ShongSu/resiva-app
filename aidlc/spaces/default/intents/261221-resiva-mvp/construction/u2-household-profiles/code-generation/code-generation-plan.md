# U2 u2-household-profiles — 代码生成计划

## Summary

- Builds: 家庭档案完整版：归档、永久删除、身份时间线、PR 境外例外、入籍排除期、证件；本地数据格式升到版本 2；顺带修复 U1 审阅留下的三处问题
- Touches: `packages/domain/src/`（契约、区间规则）、`packages/persistence/src/`（三张新表、版本 2 升级、U2 方法）、`packages/i18n/src/`、`apps/web/src/features/family/`、`apps/web/src/features/people/`、`apps/web/src/app/`、`apps/web/e2e/`、`aidlc/.../inception/contract-design/contract-summary.md`
- Tests: 约 75 个：区间规则和契约单元测试、存储集成测试（含删除事务、归档检查、版本升级）、文案测试、组件测试，以及 3 个端到端流程（两种视口）

## 依据

- 功能设计：`construction/u2-household-profiles/functional-design/functional-spec.md`、`frontend-components.md`（V1 至 V10、WF1 至 WF6、T1 至 T22）
- 非功能需求和设计：`construction/u2-household-profiles/nfr-requirements/`、`nfr-design/`
- 基础设施设计：`construction/u2-household-profiles/infrastructure-design/`
- 契约：`inception/contract-design/contract-summary.md`（C1、C3、C7）
- 故事：US2.2、US2.3、US2.4、US2.7、US2.8、US2.9
- U1 已建成的代码和 U1 代码审阅（review-01）中产品负责人批准时要求修复的三条
- Testing Contract：test-after，标准策略，80% 行覆盖率，CI 中运行

## 前几个阶段审阅留下、在本计划中定下的做法

| 来源 | 问题 | 本计划的做法 |
|---|---|---|
| U1 代码审阅 R-01（Major，产品负责人要求修复） | 编辑人员时人员和 PR 区间分两次事务写入 | U2 去掉编辑页的"PR 获批日期"字段（功能设计 Q1），档案分组只调用 `updatePerson`，身份区间在身份时间线分组单独保存，所以不再有跨两个对象的一次保存；删除 `saveExisting` 中先后两次写入的代码。引导第 3 步仍用 U1 已有的单事务方法 `createPersonWithInitialFacts` |
| U1 代码审阅 R-02（Minor） | U1 追溯表三条不准确 | 在本单元的代码追溯里不涉及 U1 的行；在本单元 `code-summary.md` 中记录 U1 追溯的更正：NFR6.2 应为 Deferred 到 U8，NFR10.2 的目标应为仓库本地 git 配置而非 `ci.yml`，NFR2.5 的 Dependabot 部分由产品负责人在 GitHub 网页上开启（D1 之后） |
| U1 代码审阅 R-03（Minor） | `today.ts` 和计算出错分支缺测试 | Step 13 补 `apps/web/src/lib/today.ts` 的单元测试（跨月、跨年、"昨天"）和 `CalculationProvider` 计算失败、读取失败分支的测试 |
| U2 功能设计审阅（Major） | V10 由谁、在哪执行；编辑时如何区分新旧参与人 | `saveTrip` 和 `applyTripChange` 的事务加入 `people` 表；用 `packages/domain` 的纯函数 `findArchivedNewParticipants(existing, next, archivedIds)`，只检查本次新加入的参与人 |
| U2 功能设计审阅（Minor） | 新增错误代码和方法要尽早写回契约 | Step 3 把 `SPECIAL_OVERLAP`、`PERSON_ARCHIVED`、细分代码 `FUTURE_DATE`、`TOO_LONG`、`previewDeletePerson`、`deletePerson` 返回 `DeletePersonSummary`、V10，以及本地数据格式版本 2 和 C7 第一版版本号的说明，写回 `contract-summary.md` 的 C1、C3、C7 |
| U2 NFR 设计审阅（Major） | 中文复数键与键一致性测试冲突；整句测试 | 键一致性测试比较时去掉 `_one`、`_other` 等复数后缀；中文只写不带后缀的键；新增整句测试：两种语言、数量 1 和 2，以及带区间的重叠提示 |
| U2 NFR 设计审阅（Minor） | 删除顺序会漏删只有他一人的出行 | `deletePerson` 先收集这个人参加的出行 id，再删参与记录，最后检查这些出行是否还有参与人 |
| U2 NFR 设计审阅（Minor） | 删除预览每次出行一次查询 | 预览用 `tripParticipations.where('tripId').anyOf(ids)` 一次批量取回，在内存里按出行计数 |
| U2 基础设施审阅（Major） | Dexie 4 打开更高版本数据库的真实行为未核实 | Step 7 写一个测试：用版本 2 建库后，用只登记版本 1 的 Dexie 实例打开，记录实际行为；`code-summary.md` 按测试结果写明回滚说明（若旧版本能打开，则写明"不回退到 U1 版本，改为发修复版本"） |
| U2 基础设施审阅（Major） | 升级后 schemaVersion 仍为 1 | 版本 2 的升级步骤写一个 upgrade 函数，只把 households 和 settings 记录的 `schemaVersion` 改为 2，不改其他数据 |

## 实施步骤

每一层先实现，再写这一层的测试并运行，通过后进入下一层（Testing Contract：test-after）。

- [x] **Step 1 — 测试运行环境确认**
  - 运行 `unit-test-instructions.md` 第一条命令，确认 U1 的测试全部通过，作为起点。
- [x] **Step 2 — 计算层：区间规则和契约（实现）**（US2.4、US2.7、US2.8；V1 至 V10）
  - `packages/domain/src/engine/`：通用区间重叠检查（首尾都计入，结束留空视为无限远，编辑时排除自身）、身份空档计算、`findArchivedNewParticipants`。
  - `packages/domain/src/contracts/`：U2 字段的 zod 结构和取值（`statusType` 五种、`certainty` 两种、例外类别三种、排除期类别四种、证件类型三种、`reviewState: unverified`、备注 500 字符、证件昵称 40 字符，例外和排除期结束日期可留空或为将来）；新增错误代码 `SPECIAL_OVERLAP`、`PERSON_ARCHIVED` 和细分代码 `FUTURE_DATE`、`TOO_LONG`；`HouseholdFactsRepository` 加 `setArchived`、`previewDeletePerson`、`deletePerson`、`saveRuleException`、`saveExclusionPeriod`、`saveDocument`、`deleteSpecialRecord`，`listPeople({ includeArchived })`；`DeletePersonSummary`（statusPeriods、coveragePeriods、ruleExceptions、exclusionPeriods、documents、participations、tripsRemoved）。这些实体和字段都来自 `components.md`，不新增字段。
- [x] **Step 3 — 契约文档写回**
  - 在 `inception/contract-design/contract-summary.md` 的 C1、C3、C7 中加入上一步的新增方法、错误代码、V10，以及"本地数据格式版本 2；备份第一版的版本号取 U6 建备份时的本地版本"。只追加，不改原有内容的含义。
- [x] **Step 4 — 计算层（测试）**
  - 重叠：首尾相接重叠（T1）、相邻不重叠（T2）、结束留空（T16）、编辑排除自身、50 段区间的正确性；空档计算（T5）；`findArchivedNewParticipants`；结构校验的正反例（T3、T15、T17、T18、T19）。约 20 个测试。
- [x] **Step 5 — 存储层（实现）**（US2.2、US2.3、US2.4、US2.7、US2.8、US2.9）
  - `packages/persistence/src/migrations/`：版本 2，表 `ruleExceptions: 'id, profileId'`、`exclusionPeriods: 'id, profileId'`、`documents: 'id, profileId'`；upgrade 函数只把 households 和 settings 记录的 `schemaVersion` 改为 2。
  - `db.ts` 声明三张新表。
  - 仓储：U2 的全部方法；每个写方法先 zod 校验，再在一个 `rw` 事务里写入，成功后发一条 `DataChanged`（person、status、special、document）；`deletePerson` 按"审阅留下的做法"的顺序删除八张表，返回实际数量；`previewDeletePerson` 用索引批量计数；`saveTrip`、`applyTripChange` 加 V10（事务加入 people 表）；仓储构造函数接收 `today: () => IsoDate`，`apps/web` 传入 U1 的 `today()`。
  - `getPersonSnapshot` 包含例外、排除期、证件。
- [x] **Step 6 — 存储层（测试）**
  - T7、T8、T10、T11、T12、T14、T20、T21、T22；删除后用他的 id 查询八张表都为空；预览数量与删除一致；通知只在成功后发一条。约 20 个测试。
- [x] **Step 7 — 数据格式升级行为测试**
  - 版本 1 建库写入虚构数据 → 用版本 2 打开：已有数据保留、三张新表存在、`schemaVersion` 为 2。
  - 版本 2 建库 → 用只登记版本 1 的 Dexie 实例打开：记录实际行为（报错或照常打开），测试断言记录下来的行为，结果写入 `code-summary.md` 的回滚说明。
  - 升级被另一个连接阻塞时触发 `onBlocked`。约 4 个测试。
- [x] **Step 8 — 中英文（实现）**
  - `packages/i18n/src/en-CA.json`、`zh-Hans.json`：U2 全部文字，带变量的句子用整句插值（如"与 {{period}} 重叠"，`period` 由一个专门的格式化函数生成"{类型}，{起} 起，至今"或"{类型}，{起} 至 {止}"，两种语言各一套模板），带数量的英文句子用 `_one` / `_other`，中文只用无后缀键；"特殊情况"和"证件"分组顶部的明文存储说明；"不要填写证件号"提示。
- [x] **Step 9 — 中英文（测试）**
  - 键一致性测试改为比较时去掉复数后缀；英文带 `count` 的键都有 `_one` 和 `_other`；整句测试（两种语言、数量 1 和 2、重叠提示）。约 6 个测试。
- [x] **Step 10 — 网页应用（实现）**（US2.2、US2.3、US2.4、US2.7、US2.8、US2.9；WF1 至 WF6）
  - `PersonFormPage` 改为人员详情页：六个 `details` 分组（id `section-profile` 等，地址带 `#section-...` 时滚动、展开并聚焦），新建人员时只显示档案和记录覆盖。
  - `ProfileSection`（去掉 PR 获批日期字段，只调用 `updatePerson`，修复 U1 审阅 R-01）、`StatusTimelineSection` 和 `StatusPeriodForm`（空档行、"估计"标记）、`SpecialCasesSection`、`RuleExceptionForm`、`ExclusionPeriodForm`、`DocumentsSection`、`DocumentForm`（"已到期"标记）、`ManageSection`、`ArchiveDialog`、`DeletePersonDialog`（预览、默认焦点"取消"、预览失败禁用、提交后禁用、成功后显示实际数量）。
  - `FamilyPage` 和 `PersonList`：最早 PR 开始日期、"记录覆盖：完整 / 有空缺"、"显示已归档（N）"开关（N 为 0 不显示）、"所有人都已归档"。
  - `PersonSwitcher` 和总览：只列未归档的人；当前人员被归档或删除时切到第一个未归档的人，全部归档时显示"所有人都已归档"和"去家庭页面"。
  - `ActualTripList`：归档的参与人名字旁标"已归档"。
  - 所有错误只经 `logErrorCode` 输出。交互元素加 `data-testid`。
- [x] **Step 11 — 网页应用（组件测试）**
  - 六个分组和锚点跳转；身份区间添加、重叠提示（T1、T4）；例外和排除期表单（T7、T15）；证件（T8、T19）；归档和恢复（T9）；删除确认框（T12、T13、预览失败）；切换器在当前人员被归档时切换；明文存储说明和"不要填写证件号"在两种语言下显示；删除、归档、校验失败路径的控制台输出不含测试昵称和日期；纯键盘完成"添加身份区间"和"取消删除"。约 22 个测试。
- [x] **Step 12 — 端到端测试**
  - `apps/web/e2e/`：添加一段临时身份和一段 PR，列表和空档行正确；归档后列表和切换器不显示、"显示已归档"后出现；永久删除流程（确认框数量、取消不变、确认后删除）。这三个流程纳入 U1 已有的网络和 CSP 自动检查，并做 axe 扫描。两个 Chromium 视口。约 3 个用例。
- [x] **Step 13 — U1 测试缺口（U1 代码审阅 R-03）**
  - `apps/web/src/lib/today.test.ts`：用 Vitest 假时钟，覆盖本地日期换算、"昨天"、跨月、跨年。
  - `CalculationProvider` 测试：计算抛错时卡片显示"暂时无法计算"和错误代码；读取快照失败时同样处理。约 5 个测试。
- [x] **Step 14 — 构建和验证**
  - 运行 `npm run verify`，全部通过；不改 CI 配置文件。
- [x] **Step 15 — 说明和对照**
  - 由 Step 5 文件（`code-summary.md` 等）完成：回滚说明（按 Step 7 结果）、U1 追溯更正、契约新增项清单、偏离和未运行的测试。

## 故事与步骤对照

| 故事 | 步骤 |
|---|---|
| US2.2 归档不再需要的人 | 2、5、6、10、11、12 |
| US2.3 永久删除一个人 | 2、5、6、10、11、12 |
| US2.4 录入身份时间线 | 2、4、5、6、8、10、11、12 |
| US2.7 录入 PR 境外例外 | 2、4、5、6、10、11 |
| US2.8 录入入籍排除期 | 2、4、5、6、10、11（AC2.8.1 的扣除在 U4） |
| US2.9 记录证件到期日 | 2、4、5、6、10、11 |

## 不在本计划内

- 不提交、不推送；不用 `gh`；不连接任何外部服务。
- 入籍计算、例外估算、证件到期提醒、"需要确认的数量"列在 U4；共享出行在 U3；计划参与记录的清理在 U5；备份在 U6。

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
