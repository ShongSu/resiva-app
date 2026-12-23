# Resiva — 架构决策记录（Decisions）

依据：`components.md`（本目录）、`inception/requirements-analysis/requirements.md`、`inception/user-stories/stories.md`、`inception/practices-discovery/team-practices.md`，以及本阶段 Q1 至 Q4。状态均为"Proposed"，在本阶段审批通过后视为 Accepted。

---

## ADR-001：拆成四个业务组件

## Status: Proposed

- **Context**：PRD 8.1 要求计算规则独立于界面和存储，并建议了按包划分的代码结构。项目由一人开发，第一版是本地网页应用（团队实践 Way of Working）。组件拆得越细，边界越清楚，但接口和调用也越多。
- **Decision**：拆成 HouseholdFacts（事实数据）、ResidencyEngine（规则计算，含日历归一和规划）、DataPortability（数据进出）、AppSettings（设置）四个业务组件。界面作为调用层，不算业务组件（Q1）。
- **Consequences**：
  - 正面：接口少，一人开发容易推进；规则计算仍然是一个独立、可单独测试的组件。
  - 负面：HouseholdFacts 和 ResidencyEngine 内部内容较多，以后可能需要再拆。
  - 中性：以后如果拆分，组件之间的关系不变，只是内部再分。
- **Alternatives Rejected**：
  - 8 个细组件：边界更细，但第一版接口太多（Q1 B 以外的选项 A）。
  - 在 8 个的基础上再拆 PR 和入籍：两条规则共用每日归一和窗口计算，拆开会重复（Q1 选项 C）。
- **Security and compliance**：事实数据只由 HouseholdFacts 写入，减少了能写入敏感数据的地方；所有组件都不访问网络（NFR1）。

---

## ADR-002：PR 境外例外和入籍排除期归事实数据组件

## Status: Proposed

- **Context**：例外和排除期由用户录入，内容是关于某人某段时间的情况，但只有规则计算会用到（FR8.4、FR9.5）。每份数据只能有一个负责的组件。
- **Decision**：RuleException 和 ExclusionPeriod 归 HouseholdFacts 所有，ResidencyEngine 只读取（Q2）。
- **Consequences**：
  - 正面：所有用户录入的事实都在一个地方，备份、恢复、删除人员时规则一致；规则组件保持纯计算。
  - 负面：HouseholdFacts 需要知道这两种记录对应哪条规则（通过 ruleId 引用 RuleDefinition）。
- **Alternatives Rejected**：归 ResidencyEngine 管。这样规则组件就要负责持久化和校验用户数据，破坏"纯计算"的边界。
- **Security and compliance**：排除期可能涉及服刑、假释等敏感信息，放在事实数据里可以和其他敏感事实一起管理：删除人员时一并删除，备份时一并标注为敏感。

---

## ADR-003：计划行程与实际出行分开存放，归规则计算组件

## Status: Proposed

- **Context**：需求要求计划行程永远不影响实际天数，只有用户确认后才转为实际（FR7.3、FR13.4）。产品负责人选择让计划行程与实际出行完全分开存放（Q3）；因为 Q1 选了粗拆，规划属于 ResidencyEngine。
- **Decision**：PlannedParticipation 和 Scenario 归 ResidencyEngine 所有，与 HouseholdFacts 中的 Trip、TripParticipation 完全分开。转为实际时，ResidencyEngine 调用 HouseholdFacts 新建一条实际出行，成功后才删除计划记录。
- **Consequences**：
  - 正面：实际事实中不可能混入计划数据，PR 和入籍的主结果天然不受计划影响。
  - 负面：转为实际需要跨组件的两步操作。如果第二步（删除计划）失败，会出现计划和实际并存，需要在功能设计阶段定义补救方式，例如用唯一标记识别"已转换"。
  - 中性：出行列表的"计划"标签要从 ResidencyEngine 读取，"实际"标签从 HouseholdFacts 读取。
- **Alternatives Rejected**：放在 HouseholdFacts 里，用"计划/实际"标记区分（Q3 选项 B）。实现更简单，但只要漏掉一个筛选条件，计划就会被算进实际天数。
- **Security and compliance**：无额外影响；计划行程同样只保存在本地，同样包含在备份中。

---

## ADR-004：计算结果不保存，按需重算

## Status: Proposed

- **Context**：PRD 6.1 和第 7 节要求结果必须能由事实、评估日期和规则版本重新算出，不能把总数当作事实保存。NFR6 要求一个人五年数据的重新计算少于 250 ms。
- **Decision**：结果不写入数据库，只在内存里缓存；事实、设置或规则版本变化时，缓存失效（Q4）。
- **Consequences**：
  - 正面：不会出现缓存与事实不一致；规则版本升级后，结果自动按新规则重算（PRD 8.2）。
  - 负面：每次打开应用都要重算。20 个人、每人 1,000 次出行时（NFR7）需要实测；如果超过性能目标，再考虑按人员懒加载计算。
- **Alternatives Rejected**：把结果缓存保存到本地数据库（Q4 选项 B）。打开更快，但多一处数据要维护一致性，也会让备份和恢复更复杂。
- **Security and compliance**：本地少存一份派生数据，敏感数据面更小。

---

## ADR-005：计算核心是纯函数，通过接口读取数据

## Status: Proposed

- **Context**：团队实践要求用一条 lint 规则检查计算规则模块，确保它不引用界面、存储、浏览器 API 或 Capacitor（team-practices Code Style，PRD 8.1）。规则需要黄金测试，测试中要写死日期（NFR14）。
- **Decision**：ResidencyEngine 的计算核心只接受普通数据作为输入，包括事实快照、评估日期、规则版本和设置值，输出确定的结果；不调用任何外部 API，也不读取系统当前时间。组件对外由一层很薄的服务负责从 HouseholdFacts 和 AppSettings 取数据并调用计算核心；计划行程的持久化通过存储接口完成。
- **Consequences**：
  - 正面：可以完全离线测试，结果确定可复现（NFR13）；以后换成原生 SQLite 或接入同步时，规则代码不用改。
  - 负面：调用方要先准备好完整的事实快照。
- **Alternatives Rejected**：让规则直接查询数据库。写起来省事，但无法单独测试，也违反团队的模块边界规则。
- **Security and compliance**：计算核心不接触网络和存储，不可能泄露数据。

---

## ADR-006：出行拆成"出行"和"每人参与记录"两层

## Status: Proposed

- **Context**：一次家庭出行只录一次（FR6.1），但每个人的日期可能不同，例如父亲提前回来，而且修改一个人不能影响其他人（FR6.2）。
- **Decision**：Trip 保存这次出行的共同信息（目的、目的地、备注）；TripParticipation 保存每个人自己的离开和返回日期。两者都归 HouseholdFacts，共享编辑以 Trip 为单位在一个事务里完成。
- **Consequences**：
  - 正面："只改一个人"只改他的参与记录；删除一个人只删他的参与记录（FR2.3）。
  - 负面：冲突检查必须按人进行，读取一个人的出行时要关联两层数据。
- **Alternatives Rejected**：每人一条完整的出行记录，用一个分组编号关联。修改共同信息时要同步多条记录，容易不一致。
- **Security and compliance**：不带来额外影响。
