# Code Generation Plan Approval

AI-DLC writes this file when it asks you to approve the plan. To answer here
instead of in chat, write your answer after `[Answer]:` and tell me in chat when you are done.

## Plan Approval

Approve the code plan for u4-citizenship-results?

- Builds: 入籍实际居住计算（半天、封顶、排除期、签字日不计入、复杂情况人工确认、安全余量）；PR 结果的完整状态判断（已达标含未确认日期、需要确认、"若例外成立"）；总览上的结果卡片、缺失清单和"去补充"、"这是怎么算的"面板、计算日期选择器（可选将来）、证件到期提醒；设置里的入籍安全余量和提醒范围
- Touches: `packages/domain/src/`（扫描、判断、入籍和 PR 规则、规则定义、契约）、`packages/persistence/src/`（设置读出规范化、批量证件读取）、`packages/i18n/src/`、`packages/test-fixtures/src/`、`apps/web/src/app/`、`apps/web/src/features/ov...
- Tests: 约 150 个：规则和黄金单元测试、设置和批量读取的存储测试、文案和用词检查、`useToday` 和缓存的测试、卡片和总览的组件测试、ESLint 自检，以及总览端到端流程（两种视口，含无横向滚动和触摸目标断言）
- Already changed before you approved: none.

Full plan: aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/code-generation/code-generation-plan.md
Test instructions: aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/code-generation/unit-test-instructions.md

[Approval Fingerprint]: sha256:v3:7e3c2f58158a5e3880d737e5fadb5ff1d14508dd1ea9ea3fefee0139436ffdf7
[Planned Source]: f274cd0be4d7c4f95691dc550fa9ef63078e60b10ac279aeae8df4f08979aa6a

- A. Approve Plan
- B. Request Changes
- C. I'll edit the files

[Answer]: A. Approve Plan
