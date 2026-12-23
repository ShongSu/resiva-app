## Review

**Verdict:** NOT-READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-22T01:19:27Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/domain-design/components.md > Part A 实体 PlannedParticipation 与 Scenario | 需求里有"一条计划行程"这个对象：FR13.1 说一条计划行程可以涉及多位家庭成员，AC5.1.1 是勾选 Mom 和 Dad 保存一条计划行程，AC5.2.1 和 FR13.2 是"选中一条或几条计划行程"做对比，AC5.4.1 是把"一条计划行程"转为实际行程。目录里只有每人一条的 PlannedParticipation（只带 scenarioId）和 Scenario，没有计划行程本身。实际出行有 Trip 加 TripParticipation 两层（ADR-006），计划这边没有对应的 Trip。这样无法确定哪几条参与记录属于同一次计划出行，选中一条计划做对比、把多人计划转成一个共享 Trip，都没有可依据的标识 | 在 ResidencyEngine 下增加计划行程实体（例如 PlannedTrip，带 id、scenarioId、目的地、目的、备注），让 PlannedParticipation 引用它；或者明确写出 Scenario 就是一条计划行程，并相应修改 FR13.2"选几条"的处理方式。同时说明转为实际时如何对应到一个 Trip 和多条 TripParticipation | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/domain-design/components.md > HouseholdFacts behaviour（删除人员）以及全部组件的 responsibilities（重置所有数据） | 删除人员（FR2.3、US2.3）只写了由 HouseholdFacts 删除事实和参与记录。但 PlannedParticipation 归 ResidencyEngine，并且引用 PersonProfile；HouseholdFacts 的 depends_on 是空的，不会调用 ResidencyEngine，删除后此人的计划参与记录会留下，指向一个已不存在的人。"重置所有数据"（FR18.3、US7.5，AC7.5.2 要求中途取消时数据不变）在四个组件的 responsibilities 里都没有出现；traceability.json 把 US7.5 指向 HouseholdFacts、AppSettings、DataPortability，却没有包含持有计划和情景的 ResidencyEngine，也没有说明由谁协调 | 写明删除人员时由谁同时删除此人在 ResidencyEngine 中的计划参与记录（例如由界面层或某个组件按顺序调用两个组件，或由 ResidencyEngine 订阅删除事件），并在 depends_on/dependents 中体现这条调用。把"重置所有数据"明确分给一个组件，列出它要清空的全部组件数据（包括计划行程、情景、恢复点、导入记录、设置），并修正 US7.5 的追溯目标 | New |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/domain-design/components.md > DataPortability behaviour（恢复是一个整体事务）与 depends_on | FR16.2 要求恢复整体成功或整体不生效，FR16.3 要求恢复后事实、语言等与备份前一致。恢复要写入三个组件：HouseholdFacts 的事实、ResidencyEngine 的计划和情景、AppSettings 的设置，三者各自拥有自己的存储。目录只写了"恢复和 CSV 导入时在一个事务里写入"HouseholdFacts，对 ResidencyEngine 和 AppSettings 是各自独立的读写调用，没有说明三处写入怎样做到要么都成功、要么都不生效；ADR 中也没有对应的决定。RestorePoint 的 snapshot 又保存了其他组件数据的整份副本，归属规则（每份数据只有一个负责组件）对这份副本没有说明 | 在 components.md 和 decisions.md 中补一条决定：跨组件恢复如何保持原子性（例如各组件提供"整体替换"接口并共用同一个存储事务，或以恢复点为回滚手段，失败时整体还原），以及 RestorePoint 中的快照是 DataPortability 自己的派生数据、不作为事实来源 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/domain-design/components.md > HouseholdFacts responsibilities（事实变化时通知订阅者）与 ResidencyEngine behaviour（缓存失效） | HouseholdFacts 要在事实变化时通知 ResidencyEngine 重新计算，ResidencyEngine 也要在事实或设置变化时让缓存失效（Q4、FR2.4、FR3.3）。这是一条从 HouseholdFacts 和 AppSettings 发往 ResidencyEngine 的事件关系，但目录中没有记录：HouseholdFacts 和 AppSettings 的 depends_on 为空，也没有任何 style: event 的边。只看目录会以为 ResidencyEngine 每次都主动拉取，缓存失效的触发来源不清楚 | 在目录里把这条通知关系写出来（例如在 ResidencyEngine 的 depends_on 中增加 style: event 的订阅说明，或在 Rationale 中说明由界面层转发变化通知），并写明 AppSettings 变化也会触发失效 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/domain-design/decisions.md > ADR-003 Consequences | ADR-003 已经指出"计划转实际"是跨组件的两步操作，第二步失败会出现计划和实际并存，并把补救方式推到功能设计。这是一个已知的一致性风险，目前没有记录由谁负责和最低要求（例如重复转换时不能生成第二条实际出行） | 保持推迟也可以，但在 ADR-003 中写明最低要求：重复执行转换不得产生重复的实际出行，并说明在功能设计中由 ResidencyEngine 负责 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 无（阶段定义未列出校验工具） | 人工核对 YAML 结构 | 组件名唯一；所有 component 和 owned_by 都已声明；没有自依赖；depends_on 与 dependents 对称（HouseholdFacts、ResidencyEngine、DataPortability、AppSettings 四组关系逐一核对一致）；依赖图无环（DataPortability 到 ResidencyEngine 到 HouseholdFacts 和 AppSettings）；每个实体只有一个所属组件且都有标识；RuleDefinition、PersonProfile 的引用都在所属组件中声明。Part B 的图和表与 Part A 一致 |
| 人工核对 ADR | 六条 ADR 都有 Context、Decision、Consequences、Alternatives Rejected | 符合 Inception 阶段规则；Q1 至 Q4 的决定都有对应 ADR |
| 人工核对 traceability.json | 49 个 US 全部有行，45 条 OK、4 条 N/A 且有理由 | 结构完整；US7.5 的目标缺少 ResidencyEngine，见上面第二条 Major |

### Summary

目录本身结构规范，四个组件的划分忠实落实了产品负责人在 Q1 至 Q4 的选择，ADR 完整。主要问题都出在跨组件的数据操作上：计划行程缺少"一条计划行程"这个实体，删除人员和重置数据没有覆盖 ResidencyEngine 持有的计划数据，恢复的整体原子性在三个各自存储的组件之间没有设计。这三点会直接影响功能设计和代码实现，建议审批前处理。
