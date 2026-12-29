# 架构决定记录（ADR）：申请进度卡片和时间线

对应 `components.md`。来源：`requirements.md`、`refined-mockups/`、`domain-design-questions.md`、代码知识库。

## ADR-001: 申请单独成表，按人存，步骤内嵌在申请里

- **Context**：申请是按人的、带日期的记录，和证件相似（代码知识库：证件是现成的完整模板）。身份区间不能重叠且是计算输入，不能放申请（D8 之外的 `STATUS_OVERLAP`）。界面是一个弹窗一次保存申请和全部步骤（界面稿 Q1 B）。
- **Decision**：新增一张申请表，每行一个申请，`profileId` 指向人员；步骤是这一行里的列表（Q1 A）。
- **Consequences**：数据格式只多一张表，备份、删除、恢复都只多一处；保存一次写一行，天然原子。代价是不能只改一步而不重写整行，这对小数据量没有影响。
- **Alternatives Rejected**：步骤单独一张表（Q1 B）：多一张表和连带删除；放进身份时间线：违反不重叠约束，并会影响计算。

## ADR-002: 申请规则放在计算模块的契约和校验里

- **Context**：本计划没有功能设计阶段，规则需要有一个单一、可测的位置。证件校验已经在 `@resiva/domain` 的契约和校验里，存储层保存时调用。
- **Decision**：新增 `ApplicationRecords`，放在 `@resiva/domain`：形状、校验、冲突判断、排序、天数、登陆判定都是纯函数，"今天"由调用方传入。存储层保存前调用同一套校验。
- **Consequences**：规则在界面和存储两处一致，用单元测试覆盖；不进入 `PersonFactsSnapshot` 和三种计算（NFR3）。
- **Alternatives Rejected**：把规则写在界面组件里（存储层无法复用，冲突检查会漏掉直接写入）；写在存储层里（界面拿不到同一套校验来即时提示）。

## ADR-003: 新增 application 通知，计算入口忽略它

- **Context**：现有通知除 settings 外都会让计算缓存失效（代码知识库 D9）。NFR3 要求改申请不触发重新计算。
- **Decision**：`DATA_CHANGE_KINDS` 新增 `application`；存储写入申请成功后发出它；`CalculationProvider` 和 settings 一样不因它清缓存。申请界面订阅它刷新。登陆询问新增 PR 身份走现有 `saveStatusPeriod`，发出现有的 status 通知，计算照常更新。
- **Consequences**：改申请不影响计算性能；需要一个测试证明 application 通知后计算没有重跑。`usePersonSnapshot` 也会收到这个通知并重读快照，这是一次本地读取，可以接受。
- **Alternatives Rejected**：复用 special 通知（Q2 B），不满足 NFR3；让总览卡片经过计算入口缓存（申请不是计算结果）。

## ADR-004: 数据格式升到第 5 版，旧恢复点先升级再检查

- **Context**：新表意味着数据格式从 4 升到 5。代码知识库指出：表清单散在多处（D1）、升级有两个落点（D2）、旧备份缺表的放行写死在版本 3（D3）、旧恢复点会在升级前被判为损坏（D4）、版本 5 目前被测试当作"更新的版本"（D5）。
- **Decision**：
  - 数据库新增第 5 版，只多一张申请表，升级时把版本号改为 5；
  - 备份和恢复点新增 4 到 5 的升级步骤，补一张空表；
  - 第 2 到 4 版备份允许缺少申请表，第 5 版必须有；
  - 恢复点先按升级步骤升到第 5 版再检查表是否齐全，不放宽检查；
  - 现有表示"更新版本"的测试改用第 6 版。
- **Consequences**：旧数据、旧备份、旧恢复点都能用（FR6.1、FR6.3、FR6.4）；需要按 NFR1、NFR2 写专门测试。回滚检查脚本里写死的版本号不在 CI 里，记为后续事项。
- **Alternatives Rejected**：不升版本、把申请塞进现有表（违反 ADR-001）；放宽恢复点的表检查（会掩盖真正损坏的恢复点）。

## ADR-005: 两个新界面组件：详情里编辑，总览里只读

- **Context**：界面稿要求总览只显示进行中的申请，详情里编辑全部申请（FR3、FR4）。
- **Decision**：`ApplicationsSection` 负责编辑和登陆询问；`ApplicationProgressCard` 只读，直接从存储读这个人的申请，用 `ApplicationRecords` 派生显示内容。总览卡片排在 OAS 之后、占满一行。"其他"类型的卡片只显示最近一步，不显示"还没有记录提交日期"（界面审阅 R-01）。
- **Consequences**：两个组件变化频率不同，分开测试；总览每人多一次本地读取，性能按 NFR8 测量。
- **Alternatives Rejected**：一个组件同时负责展示和编辑（总览不需要编辑能力，会加重总览）。
