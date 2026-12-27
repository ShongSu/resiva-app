# 架构决定记录（ADR）：OAS 居住年限参考统计

对应 `components.md`。来源：`requirements.md`、`domain-design-questions.md`、代码知识库。

## ADR-001: OAS 统计单独成组件，不进现有规则框架

- **Context**：现有规则框架（`RuleId`、`listRuleDefinitions`、`RuleResult`）只装 PR 和入籍两条规则，结果形状是"天数 / 目标 / 状态"，报告、规划、规则说明页都按这个形状读。OAS 结果是"年数、生日年明细、两类未计入、三个门槛差距"（FR4.4、FR4.5），规则来源也不同（S7、S8）。
- **Decision**：在 `@resiva/domain` 里新增 `OasResidenceEvaluator`，有自己的结果类型、统计版本号和来源链接，不加进 `listRuleDefinitions`（Q1 A）。
- **Consequences**：PR、入籍、报告、规划、日历都不受影响，回归风险小。代价是以后若要在报告或说明页展示 OAS，需要单独接入。
- **Alternatives Rejected**：作为第三条规则加进规则框架（Q1 B）。要改 `RuleResult` 形状，所有读规则列表的地方都要检查，改动面和风险都大，而这次范围不含报告和说明页（requirements 第 7 节）。

## ADR-002: 复用现有逐日分类和整天在外计数，不改它们

- **Context**：FR3.1 要求"每天都在已确认的记录覆盖区间内"，FR3.3 要求整天在外和出行列表用同一算法。计算模块已经有 `coverageIntervals`、`DayClassifier` 和 `countFullDaysAbroad`（返回 − 离开 − 1）。出行列表的 `sumFullDaysAbroad` 在界面目录里，计算模块不能引用（审阅 R-03）。
- **Decision**：`OasResidenceEvaluator` 依赖现有的 `DayClassification`，用 `coverageIntervals` 判记录完整，用 `countFullDaysAbroad` 的同一公式算每次出行在各生日年里的整天在外天数。不改这些函数。
- **Consequences**：一种算法、一处实现；PR、入籍结果不变。功能设计要写清"一次出行切到某个生日年里"的天数怎么算（离开日和返回日按在加拿大算）。
- **Alternatives Rejected**：把 `sumFullDaysAbroad` 挪进计算模块（会动界面代码，且计算模块已有等价函数）；在 OAS 里另写一套逐日判定（两套算法可能不一致）。

## ADR-003: OAS 结果经由 CalculationProvider 计算和缓存

- **Context**：ESLint 规定只有 `CalculationProvider` 能调用计算模块的 `evaluate*`；它负责缓存、事件失效和 `knownThrough`。FR5.1 要求 OAS 和另外两张卡片同时更新。
- **Decision**：在 `CalculationProvider` 里和 PR、入籍同一个时机计算 OAS 结果，同一个评估日期和 `knownThrough`，用单独的缓存键，同一批数据变化事件让它失效。
- **Consequences**：保持"一处计算、一处失效"，不用改 ESLint 规则。NFR3 要求加上 OAS 后重新计算耗时增加不超过 20%，构建测试阶段实测。
- **Alternatives Rejected**：OAS 卡片自己调用计算模块（违反现有 ESLint 边界，缓存和失效会分叉）；放进规划 Worker 里算（Worker 只服务规划页，总览不走它）。

## ADR-004: 修改人员资料时保留未提供的出生日期

- **Context**：代码知识库发现现在的 `updatePerson` 在调用方没带 `birthDate` 时会把它清掉（FR1.2）。同时 FR1.3 要求用户能主动清空。
- **Decision**：`HouseholdFacts` 修改人员资料时，未提供的出生日期保留原值；只有表单明确提交空值时才删除。具体的接口形状（例如"未提供"和"清空"如何区分）在功能设计里定。
- **Consequences**：其他编辑入口（归档、改名、改颜色）不会再误删出生日期。需要回归测试覆盖现有的人员编辑流程。
- **Alternatives Rejected**：只靠表单每次都带上出生日期（任何新的编辑入口漏带一次就会丢数据）。

## ADR-005: 数据格式保持第 4 版

- **Context**：请求写了"数据格式升级"，但出生日期已在第 4 版里存储和备份，OAS 结果是现算的，没有新数据要存（F6）。
- **Decision**：不升版本，不改 `MIGRATIONS`、备份升级步骤和 `SCHEMA_VERSION`。`BackupService` 只补往返和旧备份升级的测试（FR6.2、FR6.3）。
- **Consequences**：不用改写死版本号的测试和"更新版本"样例；回滚风险为零。以后真的要存 OAS 相关设置时再升级。
- **Alternatives Rejected**：照请求升到第 5 版（F6 B）或加一个设置一起升级（F6 C）。没有数据变化的升级只会带来测试和回滚成本。

## ADR-006: 新写 OAS 卡片组件

- **Context**：现有 `RuleResultCard` 写死了 `pr` 和 `citizenship` 两种 `kind`、图标和标题键，内容按"天数 / 目标"排版。
- **Decision**：新增 `OasResultCard`，用 `@resiva/ui` 的基础卡片，放在 `PersonResultSection` 的 PR、入籍卡片之后（Q2 A）。
- **Consequences**：现有两张卡片和它们的测试不动。`PersonResultSection` 的网格从两列变三张卡片，要检查 360 像素宽不横向滚动（NFR6）。
- **Alternatives Rejected**：扩展 `RuleResultCard` 加第三种 `kind`（Q2 B），会让三种卡片的排版互相牵连。

## ADR-007: 出生日期加进共用字段，只在新建页显示

- **Context**：新建人员页和首次引导页共用 `PersonFields`，里面没有出生日期；编辑页 `ProfileSection` 已经有。FR1.1 只要求新建页，引导页不在范围内。
- **Decision**：在 `PersonFields` 里加出生日期栏，由调用方决定是否显示；新建页显示，引导页不显示（Q3 A）。校验和编辑页一致。
- **Consequences**：以后要在引导页加上，只需打开开关。共用字段多一个选项参数。
- **Alternatives Rejected**：只在新建页单独加一个栏（Q3 B），会和共用字段的布局、校验分叉。
