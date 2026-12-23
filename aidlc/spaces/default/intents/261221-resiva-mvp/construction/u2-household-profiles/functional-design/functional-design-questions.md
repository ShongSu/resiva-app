# Functional Design — U2 u2-household-profiles — 澄清问题

输入：`inception/units-generation/unit-of-work.md`（U2）、`unit-of-work-story-map.md`（U2 的 6 条故事：US2.2、US2.3、US2.4、US2.7、US2.8、US2.9）、`inception/user-stories/stories.md`、`inception/requirements-analysis/requirements.md`（FR2.2、FR2.3、FR3、FR8.4、FR9.5、FR14.1）、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`（C1）、`inception/refined-mockups/mockups.md` 4.1、4.2，以及 U1 已建成的代码（人员表单、覆盖区间、PR 计算）。

已经定下、不再问的：身份区间不能重叠、结束日期不能早于开始日期、允许空档（FR3.1、FR3.2）；删除人员时删除其全部事实和参与记录，共享出行中其他人保留，出行没有参与人时删除出行（FR2.3、契约 C1）；例外只作"若例外成立"估算，计算在 U4（FR8.4）；排除期从入籍天数扣除，计算在 U4（FR9.5）；证件不填证件号（FR14.1）；人员详情分六个分组（mockups 4.2）。U1 审阅留下的"编辑人员要在一个事务里写完"会在 U2 的代码计划里修。

## Q1. [流程] U1 编辑页上的"PR 获批日期"字段怎么处理？

背景：U1 的编辑人员页有一个"PR 获批日期"字段，背后是一段 PR 身份区间。U2 要做完整的身份时间线（多段、多种身份）。

A. 编辑页去掉这个字段，改为"身份时间线"分组，所有身份区间（包括 PR）都在这里增删改；引导第 3 步仍保留"PR 获批日期"选填项，它只是建立第一段 PR 区间的快捷方式
B. 编辑页保留这个字段，同时增加身份时间线分组，两处都能改 PR 区间
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [规则] PR 境外例外之间、入籍排除期之间可以重叠吗？

背景：重叠的日子在 U4 计算时只算一次。

A. 可以重叠，保存时不拒绝；计算时按合并后的区间算，同一天不重复扣除或加回。界面上重叠的区间旁边提示"与另一段重叠，只算一次"
B. 不能重叠，像身份区间一样拒绝保存
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Q3. [流程] 归档的人在其他地方怎么显示？

背景：AC2.2.1 要求归档后在人员列表和切换器中默认不显示。但他可能参加过共享出行，也可能正好是总览当前查看的人。

A. 人员列表和切换器默认隐藏（列表底部"显示已归档（N）"可以打开）；出行记录里仍显示他的名字并标"已归档"；如果当前查看的人被归档，总览自动切到第一个未归档的人，没有就显示"先添加一位家庭成员"；归档的人不能被选为新出行的参与人
B. 归档后在所有地方都隐藏，包括出行记录
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [流程] 永久删除前的确认要多严格？

背景：FR2.3 要求二次确认并提示先备份。删除无法撤销，而备份功能在 U6 才有。

A. 确认框列出将删除的数据数量（身份区间、覆盖区间、特殊情况、证件、出行参与记录各多少条，以及会因此被整条删除的出行数），提示"删除后无法恢复，建议先备份（备份功能即将推出）"；用户还要输入这个人的昵称才能点"永久删除"
B. 同 A，但不需要输入昵称，点"永久删除"即可
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Q5. [规则] 身份区间的"可信度"有哪些取值？U2 里它影响什么？

背景：实体里有 `certainty` 字段，用来区分"有证件证明的日期"和"凭记忆估计的日期"。对计算的影响在 U4 才决定。

A. 两个取值："已确认"（默认）和"估计"。U2 只录入和显示（"估计"的区间旁标一个图标加文字"估计"），不影响计算；U4 决定"估计"是否触发"需要确认"
B. 不做可信度，字段留空
C. Not yet defined
X. Other (please specify)

[Answer]: A
