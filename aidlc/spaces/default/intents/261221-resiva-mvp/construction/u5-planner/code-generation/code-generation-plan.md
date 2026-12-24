# U5 u5-planner — 代码生成计划

## Summary
- Builds: 出行区域的"计划"标签：计划行程的录入、编辑和删除（与实际出行分开存放）；"不出行 / 出行"对比（最多 3 个评估日期，每个日期重新计算窗口）；最早达标日期和最晚返回日期（最多五年）；计划转为实际（一个事务，防重复）；删除人员时清理计划；规划计算放在 Web Worker 里，逐人出结果
- Touches: `packages/domain/src/`（契约、投影分类和前缀和、规划计算、错误代码）、`packages/persistence/src/`（数据库版本 3、规划存储、出行写入核心、删除人员）、`packages/i18n/src/`、`packages/test-fixtures/src/`、`apps/web/src/features/planner/`（新）、`apps/web/src/features/trips/`、`apps/web/src/features/family/`（删除确认框的预览）、`apps/web/src/lib/eslintGuards.test.ts`、`apps/web/e2e/planner.spec.ts`、`apps/web/vite.config.ts`、`eslint.config.js`、`scripts/check-dist.mjs`、`aidlc/.../inception/contract-design/contract-summary.md`
- Tests: 约 170 个：规划计算和 PRD T-16 黄金测试、快慢路径对照、分类计数、存储事务和迁移、文案和用词检查、ESLint 守卫、规划执行器和提供者、计划标签的组件测试，以及计划到转换的端到端流程（两种视口）

## 依据
- 功能设计：`construction/u5-planner/functional-design/functional-spec.md`（第 2 至 11 节、R1 至 R10、T1 至 T20）、`frontend-components.md`
- 非功能需求和设计：`construction/u5-planner/nfr-requirements/`、`nfr-design/`（一次分类加前缀和、Web Worker、逐人出结果、事务和提交后通知、`LIMIT_REACHED`、`MIGRATION_V3`、受限词）
- 基础设施设计：`construction/u5-planner/infrastructure-design/`（数据库版本 3、Worker 打包和预缓存、ESLint 和 `check-dist` 的改动）
- 契约：`inception/contract-design/contract-summary.md`（C1、C2、C3、C4、C7）
- 故事：US5.1、US5.2、US5.3、US5.4；`unit-of-work.md` 里 U5 的"删除人员时清除计划参与记录"
- Testing Contract：test-after，标准策略，80% 行覆盖率（`packages/domain/src` 95%），CI 中运行

## 前几个阶段审阅留下、在本计划中定下的做法
| 来源 | 问题 | 本计划的做法 |
|---|---|---|
| NFR 需求审阅 | 对比目标按 U4 基准达不到；不能每次都走带 zod 校验的入口 | 规划入口只校验一次输入；每人每列只分类一次、建前缀和，状态和数量 O(1) 取出；20 人全部结果的目标是 2.5 秒（4 倍降速），逐人显示，在 `code-summary.md` 写明这是对需求"1 秒"的偏离，由 U8 实测 |
| NFR 需求审阅 | `LIMIT_REACHED` 没有契约依据；上限检查的并发 | 加入 `DOMAIN_ERROR_CODES` 并写回契约；新建时在同一个事务里计数，编辑不计数 |
| NFR 需求审阅 | 迁移会改 `schemaVersion` | `MIGRATION_V3` 和 V2 一样把 `schemaVersion` 改为 3；升级测试断言"除 `schemaVersion` 外逐项相等" |
| NFR 需求审阅 | 受限词与功能规格冲突 | 规划文案完全不出现"合格"；"保证安全""一定安全"只在固定否定句 `planner.notGuaranteed` 里 |
| NFR 需求审阅 | 通知时机；已转换计划的过期编辑 | 出行写入拆出 `writeTripInTx`；`convertToActual` 提交后发 `trip` 和 `planned` 各一次；保存已转换的计划返回 `CONVERSION_ALREADY_DONE` |
| NFR 设计审阅（Major） | Worker 是单线程，同步循环里读不到作废消息 | 新请求到来时 `terminate()` 旧 Worker 并新建一个；主线程退回路径每算完一个人用 `setTimeout(0)` 让出再检查请求号 |
| NFR 设计审阅（Major） | 需要确认的格子取缺失信息要做完整计算，成本没算入 | 对比和搜索只返回状态和数量；某一格的缺失信息只在用户展开那一格时，才对那一格做一次完整计算 |
| NFR 设计审阅 | 快速路径要复现 `decide` 之前的三步；首五年窗口从获批日起算 | 快路径按 `prResidency.ts`、`citizenshipResidency.ts` 的顺序：无 PR 区间为 `cannot-calculate`；评估日不晚于获批日为 `not-applicable`；类别为"其他"的排除期为 `needs-review`；首五年窗口从获批日起；快慢路径对照覆盖这三种 |
| NFR 设计审阅 | ESLint 例外块和条目位置 | `PLANNER_FUNCTIONS` 是单独的 `paths` 和 `patterns` 条目；规划三个文件的例外块仍禁止 `evaluate*`；`CalculationProvider.tsx` 的例外块保留 `PLANNER_FUNCTIONS` 限制 |
| NFR 设计审阅 | 表名；Worker 启动失败 | 事务表名用 `people`；Worker 创建失败或在第一条消息前出错，都改走主线程退回路径 |
| 基础设施审阅（Major） | 回滚说法：Dexie 4 遇到更高版本会按现有版本重新打开 | Step 13 实测一次：用版本 2 的表定义打开已升级到 3 的数据库，记录 Dexie 的实际行为；`code-summary.md` 按实测写回滚说明（风险是旧代码的 `deletePerson` 不清理计划表） |
| 基础设施审阅 | 耗时断言；退回路径的覆盖；Worker 文件检查 | 耗时断言只用固定上限 3 秒；退回路径由组件测试覆盖（不写成每周工作流覆盖）；`check-dist` 按 Vite 清单匹配带哈希的 Worker 文件，`worker.format` 设为 `es`；`planner.worker.ts` 只做消息转发，逻辑都在可测的 `plannerRunner.ts` |

## 实施步骤
每一层先实现，再写这一层的测试并运行，通过后进入下一层（Testing Contract：test-after）。
- [x] **Step 1 — 测试运行环境确认**
  - 运行 `unit-test-instructions.md` 的起点命令，确认 U1 至 U4 的测试全部通过，作为起点。
- [x] **Step 2 — 仓库配置**
  - `eslint.config.js`：新增 `PLANNER_FUNCTIONS`（`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`、`planScenario`），作为单独的 `paths` 和 `patterns` 条目加入 `apps/web/src/**` 块；为 `apps/web/src/features/planner/PlannerProvider.tsx`、`planner.worker.ts`、`plannerRunner.ts` 加例外块，只放开 `PLANNER_FUNCTIONS`，仍禁止 `evaluate*`、dexie、直接读系统时间和 `NO_INNER_HTML`；`CalculationProvider.tsx` 的例外块加上 `PLANNER_FUNCTIONS` 限制。
  - `apps/web/vite.config.ts`：`worker: { format: 'es' }`。
  - `scripts/check-dist.mjs`：检查预缓存清单里有规划 Worker 文件（按 Vite 清单或 `planner.worker` 文件名前缀匹配带哈希的文件），且不跨源。
  - 运行 `npx eslint .`、`npm run typecheck`、U1 至 U4 的完整测试，通过后才继续。
- [x] **Step 3 — 计算层：契约和规划计算（实现）**（US5.1 至 US5.3）
  - `packages/domain/src/contracts/`：
    - `PlannedTrip`：`id`、`scenarioId`、`purpose?`、`destinations?`、`notes?`、`status`（`planned`、`converted`）、`convertedTripId?`、`convertedAt?`、`createdAt`、`updatedAt`（functional-spec 第 2.1 节）。
    - `PlannedParticipation`：`id`、`plannedTripId`、`scenarioId`、`profileId`、`plannedDepartureDate`、`plannedReturnDate`（functional-spec 第 2.1 节）。
    - `Scenario`：契约 C4 已有的字段。
    - 其他：`PlannedTripInputSchema`；`PlannedParticipationInput`；`EvaluationInput.options.projection`（`true`）和 `planned`；`AssumptionCode` 加 `OUTSIDE_PLAN_IN_CANADA`；`DOMAIN_ERROR_CODES` 加 `LIMIT_REACHED`；`DeletePersonSummary` 加 `plannedParticipations`、`plannedTripsRemoved`；`PlannerRepository`（`savePlannedTrip`、`deletePlannedTrip`、`listPlannedTrips` 返回 `{ items, skipped }`、`listScenarios` 返回 `ScenarioWithPlannedTrips[]`、`deleteScenario`、`convertToActual`）；`PlanComparison`（`deltaDays: number \| null`，`warnings`）和 `SearchOutcome`（按规则：`found`、`date`、`alreadyMet`、`acceptedStatus`、`reason`、`blockingDate`、`missingInfo`）。
  - `packages/domain/src/engine/days.ts` 的 `DayClassifier`：按 functional-spec 第 3 节的五步顺序支持 `planned` 和 `projection`；`normalizeDays` 实现第三个参数 `planned`；不传时行为与现在完全相同。
  - 新增 `engine/projection.ts`：
    - 每人每列逐日分类一次，范围是今天前五年到今天后五年。
    - 建 PR 和入籍的整数前缀和；任意窗口的数量 O(1) 取出。
    - 按 `prResidency.ts`、`citizenshipResidency.ts` 的顺序判断：无 PR 区间、评估日不晚于获批日、"其他"类排除期、首五年窗口从获批日起；之后交给现有的 `decide`，封顶和最好情况按 U4 公式。
    - 分类次数计数器只在测试里可见。
  - 新增 `engine/planner.ts`：
    - `planScenario`：入口只做一次 zod 校验，不走公开的 `evaluate*`。
    - `comparePlan`：每人、每个评估日期、两列；差值；`SELECTED_PLANS_OVERLAP`。
    - `findEarliestMetDate`：从明天起逐日，按 functional-spec 第 6.1 节的表停止。
    - `findLatestReturnDate`：只在一条计划时计算；按第一个评估日期二分；`first-five-years-achievable` 算可接受。
    - 单格缺失信息：内部的不校验完整计算，只在调用方要某一格时才算。
  - 所有规划函数是纯函数，不读系统日期，不修改输入。
- [x] **Step 4 — 契约文档写回**
  - 在 `inception/contract-design/contract-summary.md` 写回 functional-spec 第 8 节和 NFR 设计的全部改动：
    - C1：`DeletePersonSummary` 的两个字段；`LIMIT_REACHED` 作为通用错误代码。
    - C2：`projection`、`planned`、`OUTSIDE_PLAN_IN_CANADA`。
    - C3：`planned` 通知的发出时机。
    - C4：`PlannedTrip`、`PlannerRepository` 的新签名、`PlanComparison`、`SearchOutcome`、`listScenarios` 的新形状。
    - C7：备份格式加 `plannedTrips`；恢复时超过 200 条计划按格式错误拒绝。
  - 只追加和更正，不改原有内容的含义。
- [x] **Step 5 — 计算层（测试）**
  - 黄金测试：PRD T-16（规格 T1，两个评估日期的四个数字），以及 T2、T3、T5、T7、T8、T9、T10、T16 至 T19。
  - `normalizeDays` 带计划的 `planned` 状态；不传 `projection` 和 `planned` 时与 U4 结果逐项相同；U1 至 U4 黄金测试不改。
  - 快慢路径对照：慢路径逐日调用完整规则函数。在固定夹具和 200 组随机小数据（种子固定）上，状态、已计入天数、未知天数逐项相同；包括无 PR、评估日不晚于获批日、"其他"类排除期、首五年、封顶、身份空档。
  - 分类计数：一个人做完对比、最早达标和最晚返回，计数不超过 2 × 分类范围天数。
  - 确定性：打乱计划和出行顺序、冻结输入。
  - 20 人规模的耗时粗检查（固定上限 3 秒）。
  - 约 60 个测试。全部通过且 `packages/domain/src` 行覆盖率不低于 95% 后才继续。
- [x] **Step 6 — 测试数据**
  - `packages/test-fixtures`：规划夹具（规格的人物 A、新 PR 人物、多人共享计划），以及 `buildFamily(20)` 加每人若干计划的规模夹具。确定性，只用虚构数据。约 4 个测试。
- [x] **Step 7 — 存储层（实现）**（US5.1、US5.4）
  - `packages/persistence/src/db.ts`、`migrations/index.ts`：版本 3，`MIGRATION_V3` 新建三张表：`scenarios`（`id`）、`plannedTrips`（`id, scenarioId, status`）、`plannedParticipations`（`id, plannedTripId, profileId`），`schemaVersion` 改为 3。
  - `householdFactsRepository.ts`：
    - 从 `saveTrip` 拆出 `writeTripInTx`（只写，不发通知），公开的 `saveTrip` 行为不变。
    - `deletePerson` 和 `previewDeletePerson` 加上计划参与记录和空计划的删除和计数，在同一个事务里，提交后发通知。
  - 新增 `plannerRepository.ts`：
    - `savePlannedTrip`：新建时在事务里取得或建立默认情景并检查 200 条上限；参与人至少一人、不重复、未归档（事务里读 `people`）；日期范围；与本人实际出行的重叠检查复用 U3 的函数；已转换的返回 `CONVERSION_ALREADY_DONE`。
    - `deletePlannedTrip`、`listPlannedTrips`（逐行 `safeParse`，跳过并计数）、`listScenarios`、`deleteScenario`。
    - `convertToActual`：一个读写事务覆盖 `trips`、`tripParticipations`、`plannedTrips`、`plannedParticipations`、`people`；提交后发 `trip` 和 `planned`。
  - 所有写入提交后才发 `DataChanged`（kind `planned`，`profileIds` 为改动前后参与人的并集）。
- [x] **Step 8 — 存储层（测试）**
  - 迁移：版本 2 升到 3 后除 `schemaVersion` 外逐项相等，共 13 张表，没有结果表。
  - 计划增删改查。上限：第 201 条返回 `LIMIT_REACHED`，编辑第 200 条不受限。重叠（T4）。已归档的人。读出宽松（损坏的行、孤立的参与记录）。
  - 转换：成功（T13）；注入失败后回滚；重复和两个并发调用只有一条出行（T11）；与实际出行重叠时计划不变（T12）；已转换后保存被拒；通知只在提交后各发一次。
  - 删除人员清理计划和预览数量（T14）。约 30 个测试。
- [x] **Step 9 — 中英文（实现和测试）**
  - `packages/i18n`：`planner.*` 全部文字（计划标签、表单、对比、假设、`planner.notGuaranteed`、两个日期、转换对话框、已转换分组、重叠提醒、上限、错误），以及 `errors.LIMIT_REACHED`、删除预览的两行。
  - 测试：键一致、整句插值和英文复数、用词检查（T15：中文不含"合格"，"保证安全""一定安全"只在 `planner.notGuaranteed`；英文不含 `eligible`、`qualified`、`safe to travel`、`guaranteed`，`guarantee` 只在 `planner.notGuaranteed`）。约 10 个测试。
- [x] **Step 10 — 网页应用：规划执行器、Worker 和提供者（实现和测试）**
  - `apps/web/src/features/planner/plannerRunner.ts`：
    - 接收请求号、快照、计划、`knownThrough` 和评估日期，逐人调用 `planScenario`，每人结果回调一次。
    - 主线程模式每人之间 `setTimeout(0)` 让出并检查请求号。
    - 单格缺失信息按需计算。
  - `planner.worker.ts`：只把消息转发给 `plannerRunner`。
  - `PlannerProvider.tsx`：
    - 读计划和快照，`knownThrough` 取 `useToday` 的前一天。
    - 每个新请求 `terminate()` 旧 Worker 并新建；Worker 创建失败或在第一条消息前出错时改走主线程退回。
    - 只接受最新请求号；监听 `DataChanged` 重新请求。
    - 失败时 `logErrorCode('PLANNER_FAILED')`。
  - `apps/web/src/lib/eslintGuards.test.ts`：
    - 规划函数调用点只在三个文件。
    - `CalculationProvider.tsx` 不含 `planned`、`projection`、`PlannerRepository`、`listPlannedTrips`、`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`、`planScenario`。
    - `ESLint.lintText` 对普通组件里导入 `comparePlan`、规划文件里导入 `evaluatePrResidency` 都报错。
  - 测试：逐人回调、作废（连续五次改动只显示最后一次）、退回路径（模拟 Worker 创建失败）、按需缺失信息、日志只含错误代码、守卫。约 20 个测试。
- [x] **Step 11 — 网页应用：计划标签（实现）**（US5.1 至 US5.4；frontend-components）
  - `features/planner/`：
    - `PlannedTripsTab`：替换"计划"标签的 `ComingSoonPanel`；加载中、空、出错三种视图。
    - `PlannedTripList` 和 `PlannedTripRow`：勾选（最多 10 条）、"计划中"、重叠提醒、编辑、删除、转为实际。
    - `ConvertedPlansGroup`。
    - `PlannedTripFormDialog`：复用 U3 的 `TripForm`，传 `mode="planned"`。
    - `PlannedTripDeleteDialog`。
    - `PlanComparisonPanel`、`EvaluationDatesField`（默认日期规则含"计划已结束，按今天对比"）、`PlanAssumptionNotice`、`PersonComparison` 和 `ComparisonTable`（原生表格，640 px 以下纵向排列，需要确认的格子不显示天数，可展开看缺失信息）、`MilestoneRows`。
    - `ConvertToActualDialog`：已归档的人不可勾选；提交中不可再点。
  - `features/trips/TripForm.tsx`：加计划模式（隐藏"还没回来"，日期范围按计划规则）。
  - `features/family/` 的删除确认框：预览显示计划参与记录的数量。
  - 所有错误只经 `logErrorCode`；交互元素加 `data-testid`；结果区域 `aria-live="polite"`；触摸目标不小于 44 px。
- [x] **Step 12 — 网页应用（组件测试）**
  - 空列表和此人没有计划、列表排序、勾选上限、重叠提醒、已转换分组（含实际出行已删除）。
  - 计划表单：校验、`TRIP_OVERLAP` 指出冲突的出行、上限错误、保存失败保留输入。
  - 删除计划。
  - 对比：默认评估日期、过去的计划（T16）、加到三个日期、超出范围、逐人显示和"正在计算"、需要确认的格子（T7）、展开缺失信息、计划之间重叠提示（T5）、"不出行"不随勾选变化。
  - 两个日期：已达标、找到、未知和原因、勾选多条（T9）、首五年（T18）。
  - 转换：已归档的人（T20）、双击、失败保持打开、`CONVERSION_ALREADY_DONE` 刷新。
  - 总览不受计划影响（T6）；删除确认框的计划数量；纯键盘操作；200 条计划渲染并通过 axe。
  - 约 40 个测试。
- [x] **Step 13 — 端到端测试和回滚实测**
  - `apps/web/e2e/planner.spec.ts`：新建共享计划、勾选对比、看两个日期、转为实际后总览变化、删除人员后计划消失；断网下打开"计划"标签并对比（Worker 来自预缓存）；网络请求记录；axe；360 px 和 1280 px 下无横向滚动和触摸目标。两个 Chromium 视口，约 4 个用例。
  - 回滚实测（存储测试，不进入发布代码）：用版本 2 的表定义打开已升级到 3 的数据库，记录 Dexie 4 的实际行为（能否打开、计划表是否保留），写进 `code-summary.md` 的回滚说明。
- [x] **Step 14 — 构建和验证**
  - 运行 `npm run verify`，全部通过；除 Step 2 写明的 `eslint.config.js`、`apps/web/vite.config.ts`、`scripts/check-dist.mjs` 外不改任何 CI 或测试配置，也不改 `ci.yml` 和覆盖率门槛。
- [x] **Step 15 — 说明和对照**
  - `code-summary.md`：
    - 如何运行、新增和修改的文件、偏离和未运行的测试。
    - 20 人 2.5 秒是对需求的偏离，由 U8 实测。
    - 回滚说明，按 Step 13 实测写。
    - 留给后续单元的说明：U6 的备份和恢复要处理计划表和 `listScenarios` 的新形状；U7 的日历用 `normalizeDays` 的 `planned`，CSV 导入可以复用 `writeTripInTx`；U8 的性能实测。
  - `traceability.json`；`source-manifest.json`。

## 故事与步骤对照
| 故事 | 步骤 |
|---|---|
| US5.1 添加计划中的出行 | 3、7、8、9、11、12、13 |
| US5.2 对比出行和不出行的结果 | 3、5、10、11、12、13 |
| US5.3 看到最早达标日期和最晚返回日期 | 3、5、10、11、12、13 |
| US5.4 把计划转为实际出行 | 7、8、11、12、13 |
| 删除人员时清除计划参与记录（unit-of-work U5） | 7、8、11、12、13 |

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
