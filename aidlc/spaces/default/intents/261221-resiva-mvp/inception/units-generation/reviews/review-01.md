## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-22T03:50:33Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/units-generation/unit-of-work-story-map.md > 对照表 US8.3 行 | US8.3 整条归给 U1，但它的 AC8.3.2 要求"飞行模式下导出 CSV 或报告成功"。CSV 导出和打印报告是 U6 的职责，而 U1 不依赖任何单元。按"每条故事由一个单元完整实现全部验收标准"的写法，U1 的代码和测试无法单独满足这条验收标准。另外 U8 的职责里也列了 T-23（即 AC8.3.1 的离线端到端测试），同一条验收标准出现在两个单元里。 | 把 US8.3 的 Units 改为 U1;U6（U1 做 AC8.3.1，U6 在自己的导出功能里验证 AC8.3.2），或把 AC8.3.2 明确交给 U6 或 U8 并写进它的职责；同时说明 T-23 由 U1 还是 U8 负责，只留一个。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/refined-mockups/mockups.md > 3.4 其他状态；aidlc/spaces/default/intents/261221-resiva-mvp/inception/units-generation/unit-of-work.md > 界面元素归属 | 总览的四种其他状态（还没有人、有人但没有身份或出行、计算中的骨架占位、"本地存储打不开"整页提示）不在"界面元素归属"表里，也没有写进任何单元的职责。其中"本地存储打不开"页面上的"导出现有数据"要用到 U6 的备份导出，而这个页面看起来属于 U1 的存储和外壳，归属和依赖都没说清。"覆盖检查"里"每个屏幕和控件都有负责的单元"的说法因此不成立。 | 在"界面元素归属"表和对应单元的职责里加上这四种状态：前三种可归 U1；"导出现有数据"要么归 U6（由 U6 把按钮接到这个页面上），要么写明 U1 只提供"重试"，导出按钮由 U6 补上。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/refined-mockups/mockups.md > 3.1 第 1 项 人员切换器；aidlc/spaces/default/intents/261221-resiva-mvp/inception/refined-mockups/interaction-spec.md > 2.3 PersonSwitcher | 总览顶部的人员切换器（PersonSwitcher）没有出现在任何单元的职责或"界面元素归属"表里。U1 已经支持多人（AC2.1.3 要求改 Mom 不影响 Dad 的结果），U2 的 AC2.2.1 还要求归档的人不出现在切换器里，所以切换器实际上是 U1 要做的。 | 在 U1 的职责和"界面元素归属"表里写明 U1 建人员切换器，U2 加上隐藏已归档人员的逻辑。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/units-generation/unit-of-work-dependency.md > 依赖边 u2-household-profiles；unit-of-work.md > U2 负责 永久删除人员 | US2.3（归 U2）的 AC2.3.2 要求删除三人共享出行里的 Dad 后，Mom 和 Me 的参与记录不变。"从共享出行里去掉一个人的参与"这一规则的主人是 U3（US3.7"只删这一个人"），但 U2 不依赖 U3，两者还被列为可以同时开发。U2 的测试可以用 U1 的 Trip 加 TripParticipation 结构直接准备数据，所以能通过；风险是两个并行单元各写一套去掉参与记录的逻辑，合并时冲突或行为不一致。 | 二选一：在 U1 的存储接口里写明提供"去掉某人的参与记录、无人参与时删除出行"这一基础操作，U2 和 U3 都调用它；或者给 U2 加上对 U3 的依赖。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/units-generation/unit-of-work-story-map.md > US8.2、US8.4 的 Reached through 栏；unit-of-work.md > U8 负责 | US8.2 和 US8.4 的 Reached through 写的是"existing: U1 建立的设置页中的安装、关于和规则来源分组"，但 unit-of-work.md 的"界面元素归属"表把"设置：规则来源、安装、关于"归给 U8，U1 并不建这些分组。两处说法互相矛盾。另外 U8 的类型是 `packaging`，却要新建三个设置分组的界面，按类型它不会拿到界面相关的设计产物。 | 让两处一致：如果 U8 自己建这三个分组，就把 Reached through 改成 U8 自己建的位置（或去掉这一栏，并考虑把 U8 的类型改为 `ui`）；如果由 U1 建空分组、U8 填内容，就在 U1 的职责里写明。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/units-generation/unit-of-work.md > U1 负责 计算核心与总览、U1 实现说明 | U1 和 U4 在 PR 结果卡片上的分界不清楚。U1 的职责里有"低于目标时的说明"和"暂时无法计算"，但对应的 US4.3（AC4.3.1）和 US4.7（AC4.7.3）都归 U4；实现说明里 U1 要处理的"信息不完整"在 mockups 3.2 的六种状态里没有对应名字。在 U4 完成之前，U1 遇到未知天数时卡片显示什么也没写（mockups 规定"需要确认"时不显示天数）。同样，U1 职责里的"申请持久存储"对应的 AC7.3.2 归 U6。 | 在 U1 的实现说明里写清：U1 的 PR 卡片支持哪几种 mockups 3.2 里的状态、有未知天数时临时怎么显示；并把 AC4.3.1、AC4.7.3、AC7.3.2 中由 U1 实际完成的部分在故事对照表里标为 U1;U4 或 U1;U6，避免两个单元都以为自己负责。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 无（本阶段定义没有列出验证工具） | 未运行 | 手工核对：依赖边 yaml 块格式正确，8 个单元各出现一次，所有 depends_on 名称都已声明，没有自依赖，也没有循环；U1 是唯一没有依赖的单元，是第一个起点；traceability.json 中 49 条故事全部为 OK，目标与故事对照表一致；文中没有给出开发顺序或关键路径。 |

### Summary

依赖图无循环，最薄端到端版本 U1 是唯一起点，49 条故事都有归属，也没有越界去定开发顺序，整体可以批准。批准前值得处理的是两处 Major：US8.3 的离线导出验收标准落在了做不到它的 U1 上；总览的几种其他状态（包括需要 U6 导出功能的"本地存储打不开"页面）没有负责的单元。另外，domain-design 阶段作为风险接受的三项在单元里的落点如下：删除人员时清理计划参与记录放在 U5（U2 依赖链之外，由 U5 补上），恢复的跨组件原子性放在 U6，没有计划出行聚合实体的问题由 U5 承担。
