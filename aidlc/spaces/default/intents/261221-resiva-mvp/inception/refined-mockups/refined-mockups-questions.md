# Refined Mockups — 澄清问题

输入：`ideation/rough-mockups/wireframes.md`、`ideation/rough-mockups/user-flow.md`、`inception/user-stories/stories.md`、`inception/requirements-analysis/requirements.md`、`inception/practices-discovery/team-practices.md`。已经定下的不再问：五个区域、底部导航、三步引导、无障碍目标 WCAG 2.2 AA、360 px 到桌面。

## Q1. [设计] 用什么界面组件库？

背景：PRD 第 8 节建议 Tailwind CSS 加可访问的组件（如 shadcn/ui）。组件库决定按钮、对话框、下拉框等的现成样式和键盘支持。

A. shadcn/ui（基于 Radix 的开源组件，代码直接放进仓库，配合 Tailwind，键盘和屏幕阅读器支持较好）
B. 直接用 Radix 的无样式组件，样式全部自己写
C. 不用组件库，全部自己写
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [设计] 要不要支持深色模式？

背景：第一版先用简洁中性的默认风格，品牌视觉以后再定（草图 Q6）。

A. 只做浅色
B. 浅色和深色都做，默认跟随系统设置
C. 先只做浅色，但配色用变量写好，以后加深色不用大改
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q3. [设计] 日期怎么输入？

背景：要录入大量出入境日期，常常是对照护照盖章逐个填写，输入速度和准确性都重要。

A. 用浏览器自带的日期选择器
B. 可以直接键入 YYYY-MM-DD，旁边有日历按钮可点选；键入时即时校验
C. 只能用日历点选
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q4. [设计] 不同屏幕宽度下导航怎么摆？

背景：手机用底部导航、桌面用侧栏已经定了，平板宽度还没定。

A. 宽度小于 1024 px（手机和平板竖屏）用底部导航；1024 px 及以上用左侧栏
B. 小于 768 px 用底部导航；768 到 1023 px 用只显示图标的窄侧栏；1024 px 及以上用完整侧栏
C. 小于 768 px 用底部导航；768 px 及以上都用完整侧栏
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q5. [产品负责人] 结果"需要确认"时，说明面板、规划对比和日历上显示天数吗？

背景：需求阶段定了"需要确认"时结果卡片不显示天数，但没说"这是怎么算的"说明面板、规划对比和日历月汇总怎么办（需求审阅 R-01、故事审阅 R-05，你批准时作为风险保留）。界面设计需要定下来。

A. 屏幕上全部一致：卡片、说明面板、规划对比、日历月汇总都不显示天数合计，只显示缺失信息；日历上仍按天显示每天的状态（在加拿大、在外、未知），但不显示月合计
B. 卡片和规划对比不显示天数；说明面板是用户主动展开的详细信息，显示已确认天数、未知天数和日期区间，并标"未完成"；日历照常显示
C. 只有卡片不显示天数，其他地方照常显示
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q6. [产品负责人] 总览默认按哪一天计算？能不能改？

背景：PR 规则核实前用保守口径，只计已结束的日子；入籍按签字日计算（不含签字日）。需求阶段没定总览用哪天、签字日在哪里填（需求审阅 R-03，作为风险保留）。

A. 默认以"今天"为评估日和签字日（只计到昨天）；总览顶部显示计算日期，用户可以改成任意日期，比如打算签字的日子
B. 固定以今天计算，不能改；想看其他日期去"规划"
C. PR 固定以今天计算；入籍让用户另外填一个"计划签字日"，没填时用今天
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Q1：组件库用 shadcn/ui（基于 Radix，代码放进仓库，配合 Tailwind）
- Q2：浅色和深色都做，默认跟随系统设置
- Q3：日期可以直接键入 YYYY-MM-DD，旁边有日历按钮可点选；键入时即时校验
- Q4：宽度小于 1024 px 用底部导航；1024 px 及以上用左侧栏
- Q5：结果"需要确认"时，结果卡片和规划对比不显示天数；"这是怎么算的"说明面板显示已确认天数、未知天数和日期区间，并标"未完成"；日历照常显示每天状态和月汇总
- Q6：总览默认以今天为评估日和签字日（只计到昨天），顶部显示计算日期，用户可以改成任意日期

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
