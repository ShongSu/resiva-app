# User Stories — 故事计划与问题

输入：`inception/requirements-analysis/requirements.md`（已批准，FR1 至 FR21、NFR1 至 NFR14）、`inception/practices-discovery/team-practices.md`、`ideation/intent-capture/intent-statement.md`、`ideation/scope-definition/scope-document.md`。

## 故事计划（草案）

- **用户画像**：以 Q1 的答案为准。
- **故事格式**：作为 [用户]，我想 [做什么]，以便 [得到什么]；每条故事符合 INVEST（独立、可协商、有价值、可估算、小、可测试），验收标准用 Given/When/Then。
- **编号**：故事 `US{组}.{序号}`，验收标准 `AC{组}.{序号}.{条}`。
- **优先级**：MoSCoW，以 Q4 的答案为准；正式的 MVP 边界在交付规划阶段确定。
- **拆分方式**：以 Q2 的答案为准。

## Q1. [产品负责人] 用户画像写哪几类？

背景：PRD 第 2 节列了 6 类用户；意图阶段确定首要用户是"替自己和父母管理记录的成年子女"。画像越少，故事越聚焦。

A. 3 类：首要——替家人管理记录的成年子女；次要——自己管理记录的 PR / 入籍申请人；另加"被记录的家人"（不使用应用，只作为数据对象，帮助写清授权和隐私相关的故事）
B. 按 PRD 列全 6 类
C. 只写 1 类：替家人管理记录的成年子女
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [产品负责人] 故事按什么拆分成组？

背景：分组方式决定故事怎么对应到后面的工作单元。

A. 按用户旅程和功能区域：首次使用、家庭档案、出行记录、计算结果、规划、报告、备份与隐私、语言与安装
B. 按交付增量：增量 1、增量 2、增量 3（scope-document）
C. 按意图待办条目 IB-01 至 IB-13（intent-backlog）
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [开发] 每条故事多大？

背景：故事越小越容易单独验收，但条数越多。

A. 小：每条 1 到 3 天的工作量，大约 35 到 45 条
B. 中：每条 3 到 5 天，大约 20 到 25 条
C. 大：按功能块写，大约 10 到 12 条，验收标准写得更多
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [产品负责人] 优先级怎么定？

背景：第一版包含全部 P0；日历热力图和 CSV 导入排在最后（范围定义 Q2）。

A. 增量 1 和增量 2 的故事为 Must；日历热力图和 CSV 导入为 Should；P1、P2 内容列为 Won't（只写一行说明，不写故事）
B. 全部 P0 都是 Must，不列 Won't
C. 增量 1 为 Must，增量 2 为 Should，增量 3 为 Could
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Q1：3 类用户画像：首要——替家人管理记录的成年子女；次要——自己管理记录的 PR / 入籍申请人；"被记录的家人"作为数据对象，用于授权和隐私相关故事
- Q2：故事按用户旅程和功能区域分组：首次使用、家庭档案、出行记录、计算结果、规划、报告、备份与隐私、语言与安装
- Q3：故事偏小，每条 1 到 3 天工作量，大约 35 到 45 条
- Q4：增量 1 和增量 2 的故事为 Must；日历热力图和 CSV 导入为 Should；P1、P2 内容列为 Won't，只写一行说明

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
