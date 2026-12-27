# Domain Design — 澄清问题

输入：已批准的 `inception/requirements-analysis/requirements.md`（FR1–FR6、NFR1–NFR7），代码知识库 `architecture.md` 和 `component-inventory.md`。

已确定、不再问的：
- OAS 计算放在计算模块 `@resiva/domain` 里，不读系统日期，界面只通过 `CalculationProvider` 拿结果（NFR7）。
- 计算模块里已经有 `countFullDaysAbroad`（`engine/days.ts`），"整天在外 = 返回 − 离开 − 1"，和出行列表的合计用同一个算法，所以 FR3.3 直接用它，不用从界面挪代码（审阅 R-03）。
- 数据格式不变（FR6.1）。

## Q1. OAS 统计在计算模块里怎么放？

A. 单独一个组件：新的 OAS 统计（自己的结果类型、版本号和来源链接），不进现有"规则"列表。PR、入籍、报告、日历、规划都不受影响（推荐：改动面小，OAS 结果的形状——年数、生日年、两类未计入——和规则结果的"天数 / 目标 / 状态"不一样）
B. 作为第三条规则加进现有规则框架（`RuleId`、`listRuleDefinitions`、`RuleResult`）。以后报告、规则说明页可以自动带上它，但要改规则结果的形状，现有用到规则列表的地方都得检查
X. Other (please specify)

[Answer]: A

## Q2. 总览上的 OAS 卡片怎么做？

A. 新写一个 OAS 卡片组件，用 `@resiva/ui` 的基础卡片；现有的 `RuleResultCard` 不动（推荐：它写死了 PR 和入籍两种）
B. 扩展 `RuleResultCard`，加第三种 `kind`
X. Other (please specify)

[Answer]: A

## Q3. 新建人员表单里的出生日期栏放在哪？

A. 加进新建人员和首次引导共用的 `PersonFields`，但只在新建人员页显示（引导页不在范围内，FR1.1 和第 7 节）
B. 只在新建人员页单独加，不碰 `PersonFields`
X. Other (please specify)

[Answer]: A
