# Code Generation Plan Approval

AI-DLC writes this file when it asks you to approve the plan. To answer here
instead of in chat, write your answer after `[Answer]:` and tell me in chat when you are done.

## Plan Approval

Approve the code plan for u8-release?

- Builds: 设置里的"规则来源""安装""关于"三节；统一的免责整句和文案检查；PNG 安装图标和版本号注入；构建产物、许可证、首屏体积和发布文档的检查；发布前的性能实测、真实浏览器回滚核对、两次构建比较脚本；发布文档。
- Touches: `apps/web/src/`（设置三节、`components/OfficialLink.tsx`、免责句位置、性能标记）、`apps/web/vite.config.ts`、`apps/web/index.html`、`apps/web/public/icons/`、`apps/web/e2e/`、`apps/web/perf/`（新）、`packages/i18n/s...
- Tests: 约 95 个：脚本单元测试（SPDX、许可证、构建检查函数、敏感模式）约 40 个；文案和规则状态测试约 12 个；组件测试（三节、官方链接、免责句、文案完整性、版本号）约 30 个；端到端（全路由 axe 和 360 px、离线、安装、图标）约 12 个；另有性能、回滚、构建比较三个本机脚本各跑一次。

Full plan: aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/code-generation/code-generation-plan.md
Test instructions: aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/code-generation/unit-test-instructions.md

[Approval Fingerprint]: sha256:v3:48d78c8c4331673dae2c4ac9db8f6f09374c3b255c0188cf9814fe1cc7a30fa0
[Planned Source]: 9d4f1de030be8e31fc7c67fd4d5be41b956ee9f3cf5f6c3bc1513bb1e0f42b52

- A. Approve Plan
- B. Request Changes
- C. I'll edit the files

[Answer]: A. Approve Plan
