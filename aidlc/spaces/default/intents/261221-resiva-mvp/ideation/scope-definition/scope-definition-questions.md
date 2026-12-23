# Scope Definition — 澄清问题

输入：`ideation/intent-capture/intent-statement.md`、`ideation/feasibility/feasibility-assessment.md`、`ideation/feasibility/constraint-register.md`，以及原始 PRD。已经确定的不再问：第一版包含全部 P0、不含 P1/P2；没有硬性截止日期；零预算。

## Q1. [产品负责人] 开发顺序更看重什么？

背景：PRD 11.2 建议的顺序是"基础框架 → 本地数据和档案 → 行程记录 → 计算规则 → 总览和规划 → 报告和恢复 → 发布"。可行性评估认为风险最大的是计算规则是否正确（R-01、R-02）。

A. 风险优先：尽早做计算规则和对照官方示例的测试，先证明算得对，再做界面
B. 按 PRD 建议的顺序，一层一层往上搭
C. 价值优先：最快做出一个家里人能用的最小版本（档案 + 行程 + PR/入籍天数），再补其他功能
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q2. [产品负责人] P0 里有没有可以"晚一点也行"的内容？

背景：P0 内容都要在第一版发布前完成。这里问的是：如果某项比预期难，哪些可以排在最后做，不影响你先自家使用。

A. 没有，所有 P0 同等重要
B. 行程规划里的高级计算（最早达标日期、最晚返回日期，FR-014、FR-015）可以排在最后
C. 日历热力图视图（FR-012）和 CSV 导入（FR-019 的导入部分）可以排在最后
D. B 和 C 都可以排在最后
X. Other (please specify)

[Answer]: C

## Q3. [产品负责人] 备份文件要不要加密（PRD D-09）？

背景：JSON 备份里有全家的出行和身份状态记录。PRD 的默认做法是明文备份，加醒目的"敏感数据"提示；也可以提供可选的密码加密。

A. 按 PRD 默认：明文备份，加醒目提示和安全保管说明
B. 第一版就提供可选的密码加密备份
C. 第一版明文，密码加密放到 P1
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [产品负责人] 第一版怎么发布？

背景：网站托管和域名都还没定（可行性 R-03、I-02）。先给家人用和直接公开，对网址的选择和发布前要准备的内容（隐私声明、免责条款等）要求不同。

A. 分两步：先自己和家人用（免费子域名即可）；满足 PRD 第 12 节的发布标准后再公开
B. 满足发布标准后直接公开发布
C. 只给自己和家人用，暂不计划公开
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Q1：价值优先，先尽快做出家人能用的最小版本（档案 + 行程 + PR/入籍天数），再补其他功能
- Q2：日历热力图（FR-012）和 CSV 导入可以排在 P0 的最后；其余 P0 内容优先
- Q3：备份按 PRD 默认，明文 JSON，加醒目的"敏感数据"提示和安全保管说明，不做加密
- Q4：分两步发布：先自己和家人用（免费子域名）；满足 PRD 第 12 节发布标准后再公开

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
