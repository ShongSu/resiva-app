# NFR Requirements — 澄清问题

输入：已批准的 `requirements.md`（NFR1–NFR8 已有可测的通过标准）、`domain-design/components.md` 和 `decisions.md`、代码知识库 `technology-stack.md` 和 `code-quality-assessment.md`。本计划跳过了功能设计，规则见 `components.md` 各组件的 behaviour。

已定、不再问的：性能目标（NFR8：家庭基准上每人 3 个申请、每个 8 步，打开总览慢不超过 20%）、兼容（NFR1、NFR2）、计算不受影响（NFR3，含审阅 R-01 的规划器）、隐私（NFR4）、双语（NFR5）、无障碍（NFR6）、测试门槛（NFR7）。没有后端，不需要可用性 SLA、扩容或远程监控。

## Q1. 每个人、每个申请的数量要不要设上限？

背景：本地存储没有硬限制，但上限能防止误操作或损坏的备份导入超大数据；现有证件等记录的校验也有长度上限。

A. 设上限：每人最多 50 个申请，每个申请最多 40 个步骤；超过时保存被拒绝，并提示原因；备份检查同样拒绝超限的数据
B. 不设上限
X. Other (please specify)

[Answer]: A

## Q2. 申请数据在本机怎么存？

背景：现有数据都明文存在浏览器本地存储里，"证件"分组上有一行"只存在本机，没有加密"的提示（代码知识库）。

A. 和现有数据一样明文存本机；"申请"分组顶部也加同样的提示
B. 和现有数据一样明文存，不加提示
X. Other (please specify)

[Answer]: A
