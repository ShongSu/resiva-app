# Practices Discovery — 访谈问题

输入：发布工程师起草的 `team-practices.md`、`discovered-rules.md`、`evidence.md`（同目录）。新项目，没有既有团队约定，建议答案来自 AI-DLC 的默认约定和你已确认的约束。

## Q1. [发布工程] 代码改动怎么进入 main 分支？

背景：PRD 11.3 要求"小的 pull request、CI 检查、审阅生成的代码"。你一个人开发，直接推送更快，pull request 能留下审阅记录并让 CI 先跑。不会用 `gh` 命令行（它登录的是公司账号），pull request 在 GitHub 网页上处理。

A. 通过 pull request，CI 通过后 squash 合并（每个 PR 在 main 上只留一个提交）
B. 通过 pull request，保留分支上的每个提交（普通 merge）
C. 直接推送到 main，CI 在推送后运行
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q2. [发布工程] GitHub 仓库公开还是私有？

背景：仓库在你的个人账号 Shongsu 下。公开仓库的 GitHub Actions 免费且不限分钟数，也能设置"合并前必须通过 CI"的分支保护；私有仓库在免费账号下 Actions 有每月分钟数限制，分支保护功能可能受限（需在建仓库时核实）。仓库里不会放真实个人数据。

A. 公开
B. 私有
C. 先私有，公开发布时再改为公开
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q3. [开发] 先做一个最薄的端到端版本吗？

最薄的端到端版本（walking skeleton）是一个能从头跑到尾的最小版本，先做出来，证明各部分能连起来，再往里加真正的功能。草稿建议它包括：可安装的应用外壳 → 建一个人 → 录一次行程 → 显示一个天数 → 数据存在本地、断网刷新后仍在 → CI 和端到端测试通过。

A. 先做，内容按草稿建议，不要求部署到线上（托管还没定）
B. 先做，而且要部署到一个免费子域名上，在真实手机上打开验证
C. 不做，直接按工作单元顺序开发
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [质量] 测试按什么顺序写？

背景：PRD 要求计算规则用官方示例（CIT 0407、IRCC 计算器）做"黄金测试"。默认做法是先写代码再写测试（test-after）。

A. 先写代码再写测试（test-after），所有层都一样
B. 混合：计算规则先写测试再写代码（按官方示例先定期望结果），界面和存储层先写代码再写测试
C. 所有层都先写测试再写代码（TDD）
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q5. [质量] 测试覆盖率要求多少？

背景：mvp 计划默认要求 80% 行覆盖率，并在合并前由 CI 检查。计算规则是风险最高的部分。

A. 统一 80%
B. 整体 80%，计算规则模块要求 95% 以上
C. 整体 70%，计算规则模块 90%
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q6. [发布工程] 部署怎么安排？

背景：托管服务还没选定。发布分两步：先给家人用，再公开。

A. 托管选定后，合并到 main 自动部署到家人自用的地址；公开发布由你手动触发
B. 每次部署都由你手动触发
C. 现在不定，等托管选定时再决定
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q7. [开发] 代码风格和检查用什么？

背景：PRD 要求严格的 TypeScript 和 lint、类型检查、测试、构建四道 CI 检查，并要求计算规则模块不能依赖浏览器、数据库或界面代码。

A. Prettier 格式化 + ESLint + TypeScript 严格模式；再加一条 lint 规则自动检查模块依赖边界（计算规则不能引用界面或存储）
B. Prettier + ESLint + TypeScript 严格模式，模块边界靠代码审阅保证
C. 用 Biome 一个工具同时做格式化和 lint，加 TypeScript 严格模式
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q8. [产品负责人] 哪些要写成"必须 / 禁止"的硬性规则？

背景：已经确定的两条：必须用个人 GitHub 账号 Shongsu；禁止用公司 GitHub 账号。硬性规则会写进项目记忆，之后每个阶段都会遵守。(select all that apply)

A. 只保留已有的两条账号规则
B. 加一条：禁止使用 `gh` 命令行操作本项目（它登录的是公司账号）
C. 加一条：禁止引入付费服务、统计、追踪或外部脚本，除非你明确批准
D. 加一条：禁止在仓库或测试数据里放真实个人数据
X. Other (please specify)

[Answer]: B, C, D

## Consolidated Summary Confirmation

- Q1：直接推送到 main，CI 在推送后运行（不走 pull request）
- Q2：GitHub 仓库先设为私有，公开发布时再改为公开
- Q3：先做最薄的端到端版本：应用外壳 → 建一个人 → 录一次行程 → 显示一个天数 → 断网刷新后数据仍在 → CI 和端到端测试通过；不要求部署到线上
- Q4：所有层都先写代码再写测试（test-after）
- Q5：统一 80% 行覆盖率，CI 检查
- Q6：部署方式等托管选定时再决定
- Q7：Prettier + ESLint + TypeScript 严格模式，并加一条 lint 规则自动检查计算规则不能引用界面或存储代码
- Q8：硬性规则在两条账号规则之外再加三条：禁止用 `gh` 命令行操作本项目；禁止引入付费服务、统计、追踪或外部脚本（除非你明确批准）；禁止在仓库或测试数据里放真实个人数据

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
