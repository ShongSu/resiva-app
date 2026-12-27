# Code Generation Plan Approval

AI-DLC writes this file when it asks you to approve the plan. To answer here
instead of in chat, write your answer after `[Answer]:` and tell me in chat when you are done.

## Plan Approval

Approve the code plan?

- Builds: 计算模块里的 OAS 生日年统计、总览上每人一张 OAS 卡片、新建人员页的出生日期栏
- Touches: packages/domain/src/engine/oasResidence.ts（新）、CalculationProvider.tsx、features/overview/（新卡片和布局）、ProfileSection.tsx、i18n 两个词表
- Tests: 约 40 个测试：计算模块单元测试约 24 个，存储和备份 4 个，界面组件 10 个，端到端 2 个
- 输入：`requirements.md`（FR1–FR6、NFR1–NFR7）、`components.md`、`decisions.md`（ADR-001 至 ADR-007）、`construction/functional-design/` 的 `entities.md`、`rules.md`（BR1.1–BR6.2）、`functional-spec.md`（W1–W6、算例 E1–...
- 方法：按团队的 Testing Contract，先实现一层，再写这一层的测试并运行（test-after）。数据格式保持第 4 版，没有数据模型元素的增删（BR6.1），所以没有 `Adds:` 一行。

Full plan: aidlc/spaces/default/intents/261227-oas-residence/construction/code-generation/code-generation-plan.md
Test instructions: aidlc/spaces/default/intents/261227-oas-residence/construction/code-generation/unit-test-instructions.md

[Approval Fingerprint]: sha256:v3:fae89346df46c0f9450a07005f8a4b71f065a3bf9efb512f9325fad9ed58ea67
[Planned Source]: d44bc06c5319ebb44e20535135a7337a35be910c1c1a82ac8a0a8cb3a8fb92f2

- A. Approve Plan
- B. Request Changes
- C. I'll edit the files

[Answer]: A. Approve Plan
