# Units Generation — 澄清问题

输入：`inception/domain-design/components.md`（4 个组件）、`inception/domain-design/decisions.md`（ADR-001 至 ADR-006）、`inception/requirements-analysis/requirements.md`、`inception/user-stories/stories.md`（49 条故事）、`inception/refined-mockups/mockups.md` 和 `interaction-spec.md`。已经定下的：先做最薄的端到端版本，并作为第一个工作单元（团队实践 Walking Skeleton）；整个应用是一个静态网页应用，一起构建、一起部署（PRD 第 8 节）。本阶段只定"拆成哪些工作单元、谁依赖谁"，先做哪个由下一阶段 Delivery Planning 决定。

## Q1. [架构] 工作单元按什么拆？

背景：工作单元是构建阶段一次完整设计、编码、测试的一块工作。拆法决定每块工作能不能单独验收。

A. 按功能纵向拆：每个单元从界面一直做到存储和计算，能单独演示（接近 PRD 11.2 的 U01 至 U07）
B. 按组件横向拆：每个业务组件一个单元，界面另成一个单元
C. 混合：计算规则单独成为一个单元（纯计算库，便于用官方示例测试），其余按功能纵向拆
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [架构] 拆成多少个单元？

背景：一人开发，每个单元都要走完设计、编码、测试和你的审批。单元越多，审批次数越多，每次的范围越小。

A. 7 到 8 个，大小接近 PRD 11.2 建议的单元
B. 4 到 5 个，每个单元较大
C. 10 到 12 个，每个单元较小
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [架构] 最薄端到端版本里显示的"一个天数"用哪种计算？

背景：团队实践规定第一个单元要从头跑到尾：建一个人 → 录一次行程 → 显示一个由计算模块算出的天数 → 断网刷新后数据仍在。

A. 显示这次出行"整天在外的天数"，由计算模块里真实的"每日状态归一"代码算出；完整的 PR 和入籍规则放到后面的单元
B. 直接做完整的 PR 居住义务计算
C. 显示一个固定的示例数字，只验证各部分能连通
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q4. [开发] 代码目录怎么组织？

背景：PRD 8.1 建议了分包结构：`apps/web`、`packages/domain`（纯计算）、`packages/persistence`（存储接口和实现）、`packages/ui`、`packages/i18n`、`packages/test-fixtures`。这决定每个单元主要改哪些目录。

A. 按 PRD 8.1 的分包结构（单仓库多包）
B. 单个应用目录，在 `src/` 下按组件分文件夹（`src/domain`、`src/facts`、`src/portability`、`src/settings`、`src/ui`），用 lint 规则检查边界
C. 按 PRD 8.1，但先合并成更少的包：`apps/web` 加 `packages/domain`（纯计算），其余放在 `apps/web/src` 里
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Q1：工作单元按功能纵向拆，每个单元从界面做到存储和计算，能单独演示
- Q2：拆成 7 到 8 个单元，大小接近 PRD 11.2 的建议
- Q3：最薄端到端版本（第一个单元）就做完整的 PR 居住义务计算。为此第一个单元要包含：应用外壳、建一个人（含 PR 获批日期）、记录覆盖区间、录一次实际出行、PR 结果卡片、断网刷新后数据仍在。比团队实践里写的"显示一个天数"更大
- Q4：代码按 PRD 8.1 的分包结构组织：`apps/web`、`packages/domain`、`packages/persistence`、`packages/ui`、`packages/i18n`、`packages/test-fixtures`

初步拆分（待你在下一步批准）：U1 最薄端到端版本（含 PR 计算）、U2 家庭档案完整版、U3 出行记录与家庭共享、U4 入籍计算与结果说明、U5 规划、U6 报告与备份恢复、U7 CSV 导入与日历、U8 发布准备。

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
