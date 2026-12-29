# Requirements Analysis — 澄清问题

输入：原始请求（`project-description.json`），代码知识库 `aidlc/spaces/default/codekb/resiva-app/` 的 `business-overview.md`（"与 application-timeline 意图相关的业务事实"和"开放业务问题"）、`architecture.md`、`code-structure.md`。

已经清楚、不再问的：要有一张卡片记录"申请中"的状态（例如 PR 申请中、入籍申请中），每个申请有一条带日期的时间线（例如提交、体检、PPR）。申请记录不进身份时间线，也不影响 PR、入籍、OAS 的计算（代码知识库：身份区间不能重叠，且是计算输入）。

## Q1. 申请类型有哪些？

A. 固定几种：PR 申请、入籍申请，再加一个"其他"（自己填名称，例如工签延期）
B. 只有 PR 申请和入籍申请两种
C. 完全自己填名称
X. Other (please specify)

[Answer]: A

## Q2. 时间线上的步骤（里程碑）怎么填？

A. 每种申请有一组预设步骤可选，也能自己加步骤。PR 预设：提交（AOR）、生物信息、体检、背景调查、PPR（护照请求）、COPR、登陆；入籍预设：提交（AOR）、考试、面试、宣誓；"其他"类型没有预设
B. 全部自己填步骤名称和日期
C. 只能从预设步骤里选
X. Other (please specify)

[Answer]: A

## Q3. 卡片放在哪里？

A. 总览：有申请的人多一张"申请进度"卡片（没有申请就不显示）；在人员详情里新增"申请"分组用来录入和编辑
B. 只放在人员详情里，总览不显示
C. 单独做一个"申请"页面
X. Other (please specify)

[Answer]: A

## Q4. 一个申请的状态怎么记？

A. "进行中"或"已结束"；结束时自己选结果：获批、未获批、撤回
B. 只有"进行中"和"已结束"，不记结果
X. Other (please specify)

[Answer]: B

## Q5. 时间线只记已经发生的日期，还是也记预计日期？

A. 只记已经发生的日期
B. 也可以给还没发生的步骤填"预计日期"，卡片上分开显示
X. Other (please specify)

[Answer]: A

## Q6. PR 申请记录了"登陆"日期后，要不要联动身份时间线？

A. 提示一次："要不要从这一天起新增一段 PR 身份？"，你确认后才新增
B. 自动新增，不提示
C. 不联动
X. Other (please specify)

[Answer]: A

## Q7. 一个人可以有几个申请？

A. 可以有多个（不同类型同时进行，也可以保留已结束的旧申请）
B. 每种类型同时只能有一个进行中的申请，已结束的可以保留
X. Other (please specify)

[Answer]: B

## Q8. 申请记录要放进哪些导出？

A. 只进备份（导出、恢复都带上），不进出行 CSV 和计算报告
B. 备份之外，计算报告里也附上一节"申请进度"
X. Other (please specify)

[Answer]: A

## Q9. 每个申请还要记什么？

背景：PRD 规定不收集护照号、SIN 一类敏感号码。申请号、UCI 也属于这一类。

A. 只加一个备注栏，不记申请号或 UCI
B. 备注栏，加上选填的申请号
X. Other (please specify)

[Answer]: A

## Q10. 卡片上要不要显示"已经等了多久"？

A. 显示：从提交日期到今天（或到结束日期）共多少天，以及最近一个步骤是什么、哪天
B. 只显示状态和时间线，不算天数
X. Other (please specify)

[Answer]: A
