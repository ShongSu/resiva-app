# U3 u3-travel-ledger — 代码生成计划

## Summary
- Builds: 出行记录与家庭共享：一次录入多人的共享出行（可展开单独日期）、进行中的出行、多个国家目的地；改和删共享出行前选"只改这一个人 / 所有同行人"并先预览；出行页的"实际"标签（桌面表格、手机卡片、筛选和搜索）
- Touches: `packages/domain/src/`（出行计划规则、契约、国家代码清单）、`packages/persistence/src/`（`saveTrip`、`previewTripChange`、`applyTripChange`、`listTrips`、注入时钟）、`packages/i18n/src/`、`packages/ui/src/`（`DialogContent` 的 `dismissible`）、`apps/web/src/features/trips/`、`apps/web/src/app/`、`apps/web/e2e/`、`eslint.config.js`、`vitest.config.ts`、`aidlc/.../inception/contract-design/contract-summary.md`
- Tests: 约 110 个：出行计划规则和契约单元测试、存储集成测试（含回滚、`STALE`、批量取数计数、规模）、文案和国家名称测试、对话框和组件测试，以及 3 个端到端流程（两种视口，含触摸目标断言）
- Already changed before you approved: none.

## 依据
- 功能设计：`construction/u3-travel-ledger/functional-design/functional-spec.md`（WF1 至 WF4、V1 至 V9、T1 至 T33）、`frontend-components.md`
- 非功能需求和设计：`construction/u3-travel-ledger/nfr-requirements/`、`nfr-design/`（`planTripChange`、`basis`、批量取数、`dismissible`、`useMediaQuery`、注入 `today` 和 `now`）
- 基础设施设计：`construction/u3-travel-ledger/infrastructure-design/`（数据格式不变，配置改动：`eslint.config.js`、`vitest.config.ts`）
- 契约：`inception/contract-design/contract-summary.md`（C1）
- 故事：US3.2、US3.3、US3.4、US3.5、US3.6、US3.7、US3.8
- U2 代码审阅（review-01）留下的 Minor：删除进行中对话框仍可用 Esc 关闭（本单元用 `dismissible` 处理）；`DocumentsSection` 证件名用 ASCII 括号拼接（本单元顺带改成整句插值）
- Testing Contract：test-after，标准策略，80% 行覆盖率（`packages/domain/src` 95%），CI 中运行

## 前几个阶段审阅留下、在本计划中定下的做法
| 来源 | 问题 | 本计划的做法 |
|---|---|---|
| 功能设计审阅 | 错误代码与现有两层结构不符 | 只用现有顶层代码（`VALIDATION_FAILED`、`PARTICIPANT_REQUIRED`、`TRIP_OVERLAP`、`PERSON_ARCHIVED`、`NOT_FOUND`），新增细分代码 `DUPLICATE`、`STALE`；不再返回 `TOO_MANY_PARTICIPANTS` |
| 功能设计审阅 | `originalShared`、`newShared`、`overrides` 的确定性规则 | Step 3 的 `computeOriginalShared` 和 `planTripChange` 按 WF2 第 3 步实现，并列取离开日期最早 |
| 功能设计审阅 | `listTrips` 的语义 | 返回出行带全部参与记录和 `matchedParticipationIds`；界面一行一条参与记录；不显示天数 |
| NFR 需求审阅 | 预览之后数据被改动时静默按新数据执行 | `TripChange.basis` 加 `computeTripBasis`（JSON 数组序列化的内容指纹）；`applyTripChange` 在事务内重算并比较，不一致返回 `STALE` |
| NFR 需求审阅 | 仓储直接读系统时间；ESLint 只管 domain | Step 2 先删除 `defaultNow`，`today` 和 `now` 由调用方注入，ESLint 规则扩展到 `packages/persistence/src` |
| NFR 需求审阅 | `packages/domain/src` 95% 只写在文档里 | Step 2 在 `vitest.config.ts` 的 `coverage.thresholds` 为该目录加 95% 的行覆盖门槛（计划写明的配置改动，不是调低阈值） |
| NFR 设计审阅 | 校验失败不能靠抛错回滚 | 事务内先读取并校验全部参与人，通过后才写；校验失败在写入之前 `return err(...)` |
| NFR 设计审阅 | Dialog 提交中不可关闭不存在 | Step 9 给 `DialogContent` 加 `dismissible` 并测试 Esc、点遮罩、关闭键 |
| NFR 设计审阅 | `useMediaQuery` 首次渲染要同步 | Step 10 用 `useSyncExternalStore`，jsdom 无 `matchMedia` 时返回桌面，测试里 `vi.stubGlobal` 模拟手机 |
| 基础设施审阅 | U7 需要整批导入的入口 | 本单元不做；`code-summary.md` 记一条留给 U7 的说明：`saveTrip` 每次一个事务，U7 的功能设计要提出批量保存方法 |

## 实施步骤
每一层先实现，再写这一层的测试并运行，通过后进入下一层（Testing Contract：test-after）。
- [x] **Step 1 — 测试运行环境确认**
  - 运行 `unit-test-instructions.md` 第一条命令，确认 U1、U2 的测试全部通过，作为起点。
- [x] **Step 2 — 时钟注入和仓库配置改动**
  - 删除 `packages/persistence/src/db.ts` 里的 `defaultNow`；`openDatabase`、`settingsRepository`、`householdFactsRepository`（`deps` 里的 `now`）、`apps/web/src/main.tsx`、`apps/web/src/test/appHarness.tsx` 都显式传入 `today` 和 `now`；persistence 测试的 `helpers.ts`、`infrastructure.test.ts`、`householdFacts.test.ts`、`migrations.test.ts` 传入固定时钟。
  - `eslint.config.js`：把"禁止 `Date.now()` 和 `new Date()`"扩展到 `packages/persistence/src`，保留已有的 `NO_INNER_HTML` 限制不被覆盖。
  - `vitest.config.ts`：`coverage.thresholds` 为 `packages/domain/src/**` 加 95% 的行覆盖门槛，全局 80% 不变。
  - 运行 U1、U2 的完整测试命令、`npx eslint .` 和 `npx vitest run --coverage`，全部通过后才进入下一步；搜索 `defaultNow`、`Date.now`、`new Date` 确认 `packages/persistence/src` 里没有遗漏。
- [x] **Step 3 — 计算层：出行计划规则和契约（实现）**（US3.2 至 US3.8；V1 至 V9）
  - `packages/domain/src/`：新增国家代码清单（有效的 ISO 3166-1 两位代码，不含已废弃代码）；新增 `computeOriginalShared`、`computeTripBasis`（`JSON.stringify` 数组指纹）、`planTripChange(existing, change, context)`（`context` 类型见 NFR 设计 security-design 第 3 节），输出 `{ changed, unchanged, added, removed, commonChanged, issues }`；单人和共享出行的保存校验函数共用同一套 V1 至 V8。
  - `contracts/`：`TripParticipantInput.returnDate` 改为"字符串或 `null`"；写用严格结构（目的地必须是国家代码且不重复）、读用宽松结构（目的地接受旧的自由文本，最长 120 字符）；`TripChange` 拆成 `update/this-person`、`update/all-participants`、`delete` 三种并都带 `basis`；`TripChangePreview`、`TripFilter`（`profileId` 可为 `'all'`、`period`、`country`、`status`）；`ISSUE_CODES` 加 `DUPLICATE`、`STALE`；`HouseholdFactsRepository` 的 `previewTripChange`、`listTrips` 返回 `matchedParticipationIds`。
- [x] **Step 4 — 契约文档写回**
  - 在 `inception/contract-design/contract-summary.md` 的 C1（以及相关的 C3）中写回：拆分后的 `TripChange`、`basis`、`TripChangePreview`、`TripFilter`、参与人 `returnDate` 可为 `null`、`DUPLICATE`、`STALE`、`listTrips` 的 `matchedParticipationIds`，以及"U3 起不再返回 `TOO_MANY_PARTICIPANTS`"。只追加，不改原有内容的含义。
- [x] **Step 5 — 计算层（测试）**
  - `computeOriginalShared`（含并列和进行中，T28）；`planTripChange`（单独日期、日期相同、曾被单独改过，T11、T29；增删同行人，T12、T30；`this-person`，T10、T31；重叠含进行中，T7、T25；归档只检查新加入的人，T27）；`computeTripBasis`（内容互换、含引号和逗号时指纹不同）；校验正反例（T26）；国家代码清单有效。约 30 个测试。
- [x] **Step 6 — 存储层（实现）**（US3.2 至 US3.8）
  - `packages/persistence/src/householdFactsRepository.ts`：
    - `saveTrip`：多参与人，返回日期为 `null` 写 `ongoing: true`；事务（`trips`、`tripParticipations`、`people`）内先读取并用共用校验验证全部参与人，通过后才写；成功后发一条 `DataChanged`（kind `trip`，`profileIds` 为所有参与人）；出行 `updatedAt` 用注入的 `now()`。
    - `previewTripChange`：只读事务，用 `planTripChange`，不写、不发通知。
    - `applyTripChange`：事务内重新读取出行，出行已不存在返回 `NOT_FOUND`，`basis` 不一致返回 `STALE`，否则用 `planTripChange` 重做 V4 和 V5 检查后写入；删除某人最后一条参与记录时一并删除出行；`DataChanged` 的 `profileIds` 为改动前后参与人的并集。
    - `listTrips`：按 NFR 设计第 1 节的四步实现（`profileId` 索引或全表、内存过滤时间和状态、`bulkGet` 取出行、`anyOf` 一次取全部参与记录），孤立参与记录跳过，结果按匹配参与记录的最晚离开日期倒序，进行中在最前。
    - 所有错误只返回 `Result` 或经 `guardStorage` 抛 `StorageFailure`；日志只经 `logErrorCode`。
- [x] **Step 7 — 存储层（测试）**
  - T2、T3、T5、T6、T7、T8、T9、T10 至 T12、T14 至 T18、T25 至 T27、T29 至 T33（存储部分）；预览与实际结果逐项相等；预览后另一个连接只改备注也返回 `STALE`；出行被删除返回 `NOT_FOUND`；中途失败后重新打开连接核对没有半途数据（T32）；`listTrips` 查询次数在 100 次和 1,000 次出行下相同；1,000 次出行的重叠检查和 10 人共享出行的保存、编辑、删除。约 35 个测试。
- [x] **Step 8 — 中英文（实现和测试）**
  - `packages/i18n/src/en-CA.json`、`zh-Hans.json`：U3 全部文字（整句插值，带数量的英文用 `_one` / `_other`）；`formatCountryName(code, language)`（缓存 `Intl.DisplayNames`，认不出时显示代码）；`DocumentsSection` 的证件名改用整句插值（U2 审阅 Minor）。
  - 测试：键一致性（去掉复数后缀）、整句测试、清单里每个国家代码在两种语言下都能解析出与代码不同的名称（不断言具体文字）、国家排序用 `Intl.Collator`。约 10 个测试。
- [x] **Step 9 — `packages/ui`：Dialog 可禁止关闭（实现和测试）**
  - `DialogContent` 加 `dismissible`（默认 `true`）；为 `false` 时隐藏关闭按钮，并在 `onEscapeKeyDown`、`onPointerDownOutside`、`onInteractOutside` 里 `preventDefault()`。
  - 测试：提交进行中按 Esc、点遮罩都不关闭，关闭按钮不显示；恢复后可关闭；默认行为不变。约 4 个测试。
- [x] **Step 10 — 网页应用（实现）**（US3.2 至 US3.8；WF1 至 WF4）
  - `apps/web/src/lib/useMediaQuery.ts`：`useSyncExternalStore`，jsdom 无 `matchMedia` 时返回桌面。
  - `apps/web/src/features/trips/`：`TripsPage`（三个标签，URL 参数只有 `tab`）、`ActualTripsTab`（`TripFilters`、`TripSearchBox`、`TripTable`、`TripCardList`、`EmptyState`，行为一条参与记录一行，不显示天数）、`ComingSoonPanel`、`TripForm`（`ParticipantPicker`、`SharedDateFields`、`PerPersonDates` 默认折叠、`CountryMultiSelect`，"未识别：原文"标签）、`TripScopeDialog`、`TripChangePreviewDialog`、`TripDeleteDialog`。
  - 编辑时重新读取一次 `listTrips` 取这次出行的完整数据，在打开编辑时计算 `originalShared` 和 `basis`；"只改这一个人"时共同内容和同行人名单只读；单人出行编辑不弹"改谁"。
  - 提交进行中对话框传 `dismissible={false}`；筛选和搜索条件只存在组件状态里，搜索不调用存储；所有错误只经 `logErrorCode`；交互元素加 `data-testid`；`AppContext` 里 `allPeople` 用于显示已归档的人。
- [x] **Step 11 — 网页应用（组件测试）**
  - 出行页标签（T19）、表格和卡片切换（`matchMedia` 模拟）、筛选和搜索（T20 至 T23、T33）、添加表单默认勾选当前人员和单独日期（T1、T2、T4 至 T6）、冲突提示（T7、T8）、编辑三条路径（T10 至 T13、T29 至 T31）、删除（T15 至 T18）、`STALE` 提示、预览失败禁用确认、日志不含个人数据和搜索文字（T24）、纯键盘完成"添加共享出行"和"取消删除"。约 35 个测试。
- [x] **Step 12 — 端到端测试**
  - `apps/web/e2e/trips.spec.ts`：添加共享出行并核对两人结果；只改一个人、所有同行人；删除共享出行。三个流程纳入 U1 已有的网络和 CSP 自动检查，做 axe 扫描，并在 360 px 和 1280 px 下断言触摸目标不小于 44×44 px。两个 Chromium 视口。约 3 个用例。
- [x] **Step 13 — 构建和验证**
  - 运行 `npm run verify`，全部通过；除 Step 2 写明的 `eslint.config.js`、`vitest.config.ts` 外不改任何 CI 或测试配置，也不改 `ci.yml`。
- [x] **Step 14 — 说明和对照**
  - `code-summary.md`：如何运行、新增和修改的文件、偏离和未运行的测试、留给 U7 的批量保存说明、U2 追溯的更正（如有）；`traceability.json`；`source-manifest.json`。

## 故事与步骤对照
| 故事 | 步骤 |
|---|---|
| US3.2 记录目的地和目的 | 3、5、6、7、8、10、11、12 |
| US3.3 记录还在境外的出行 | 3、5、6、7、10、11 |
| US3.4 防止重叠的出行 | 3、5、6、7、11 |
| US3.5 一次录入全家共同出行 | 3、5、6、7、10、11、12 |
| US3.6 只修改其中一人的共享出行 | 3、5、6、7、9、10、11、12 |
| US3.7 删除共享出行 | 3、5、6、7、9、10、11、12 |
| US3.8 查看和筛选出行列表 | 6、7、8、10、11 |

## 不在本计划内
- 不提交、不推送；不用 `gh`；不连接任何外部服务。
- "计划"标签的数据（U5）、"日历"标签的内容、CSV 导入和批量保存方法（U7）、备份（U6）、列表分页和虚拟滚动（U8，NFR6.13）、性能数值的实测脚本（U8）。
- 入籍计算和结果说明（U4）；U3 只发 `DataChanged`，计算沿用 U1 的缓存。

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
