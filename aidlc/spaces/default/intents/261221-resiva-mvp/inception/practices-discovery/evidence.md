# Resiva — 实践发现依据

> 最终版。主导代理（发布工程）起草，访谈完成并经产品负责人汇总确认（"Looks correct"）后整合。访谈记录见 `practices-discovery-questions.md`。

## 1. 项目情况

- 新项目（greenfield）：仓库只有一个提交 `08a2ffb`（安装 AI-DLC 并加入 PRD v1.0），分支 `main`，没有应用代码、CI 配置或部署配置，因此没有可以推断现有做法的历史。
- `aidlc/spaces/default/memory/team.md` 和 `project.md` 的各节都只有 HTML 注释模板，没有已确认的内容，所以这次不是重跑，没有基准可比。
- 协作者开关关闭（`mvp` 范围 `collaborators: off`）：本阶段只有主导代理一人起草和整合，没有其他代理的独立审阅，也没有贡献文件。

## 2. 检查过的来源

| 来源 | 看到了什么 | 用在哪里 |
|---|---|---|
| `aidlc/spaces/default/memory/org.md` | 五个对应小节的框架默认值：主干开发、`main`、默认通过 pull request；按范围决定是否先做最薄版本；默认 test-after，`mvp` 加 80% 行覆盖率；合并后部署到预发、生产手动批准；以项目 lint 配置为准 | 访谈问题的建议答案 |
| `aidlc/spaces/default/memory/team.md`、`project.md` | 全部为空模板 | 确认没有重跑基准 |
| `.kiro/scopes/aidlc-mvp.md` | `skeleton: on`、`collaborators: off`、跳过整个运维阶段 | Walking Skeleton；部署安排 |
| `docs/requirements/resiva-prd-v1.0.md` 第 8 节 | 静态 PWA、无后端；技术栈建议；GitHub Actions 运行 lint、类型检查、测试、构建；8.1 模块边界 | Code Style、Testing Posture 工具 |
| 同上 第 10 节 | 只用虚构人物、日期写死、黄金测试对照官方示例和计算器 | Testing Posture |
| 同上 第 11.2、11.3 节 | U01 基础框架包含 CI；"小的 pull request、CI 检查、审阅生成的代码" | Way of Working（见第 4 节的偏离说明）；Walking Skeleton |
| 同上 第 12 节 | 发布标准：HTTPS、产品负责人批准正式域名和公开发布、git 标签和发布说明、可重复构建 | Deployment |
| `ideation/feasibility/constraint-register.md` | C-O01 一人开发和决策；C-O02 只用个人账号 Shongsu；C-O03 零预算、免费服务；C-O06 托管未定；C-R07 不放真实个人数据 | 硬性规则；Deployment |
| `ideation/feasibility/raid-log.md` | R-08 `gh` 登录的是公司账号；I-01 GitHub 仓库还没建；D-03 依赖 GitHub Actions 免费额度 | 硬性规则；尚未确定的事项 |
| `ideation/scope-definition/scope-document.md` | 三个增量；发布分两步（家人自用、公开） | Deployment |
| `.gitignore` | 已忽略 `node_modules`、`dist/`、`coverage/`、`playwright-report/`、`test-results/`、`.env*` | 印证 Node、Vitest 覆盖率、Playwright 的工具方向 |
| 仓库本地 git 配置 | `user.name=Shongsu`、`user.email=chinhouu1992@gmail.com`、`core.sshcommand` 使用 `~/.ssh/id_ed25519_personal`、`origin` 为 `git@github.com:Shongsu/resiva-app.git` | 印证个人账号规则已经落实在仓库配置里 |

## 3. 访谈决定

| 问题 | 决定 | 写进哪里 |
|---|---|---|
| Q1 改动怎么进入 `main` | C：直接推送到 `main`，CI 在推送后运行，不使用 pull request | `## Way of Working`：`- **Integration branch**: main`、`- **Changes reach main**: by direct push` |
| Q2 仓库公开还是私有 | C：先私有，公开发布时改为公开 | `## Way of Working` |
| Q3 是否先做最薄版本 | A：先做，内容为应用外壳 → 建一个人 → 录一次行程 → 显示一个天数 → 断网刷新后数据仍在 → CI 和端到端测试通过；不要求部署到线上 | `## Walking Skeleton` |
| Q4 测试顺序 | A：所有层 test-after | `## Testing Posture`：`- **Methodology**: test-after`；黄金测试仍然要写，在实现之后写 |
| Q5 覆盖率 | A：统一 80% 行覆盖率，CI 检查 | `## Testing Posture` |
| Q6 部署 | C：等托管选定时再决定 | `## Deployment`：暂不承诺自动部署；公开发布始终需产品负责人明确批准（PRD 第 12 节） |
| Q7 代码风格 | A：Prettier + ESLint + TypeScript 严格模式，加一条 lint 规则自动检查模块边界 | `## Code Style` |
| Q8 硬性规则 | B、C、D：在两条账号规则之外，加禁止 `gh` 命令行、禁止未经批准的付费服务或统计追踪或外部脚本、禁止真实个人数据 | `discovered-rules.md` |

## 4. 有意偏离 PRD 11.3

PRD 11.3 要求"小的 pull request、CI 检查、审阅生成的代码"。访谈 Q1 中，产品负责人决定直接推送到 `main`、不使用 pull request。这是产品负责人的明确决定，不是遗漏。

- 保留的部分：CI 仍在每次推送后运行 lint、类型检查、测试和构建；生成的代码仍由产品负责人在推送前审阅。
- 代价：CI 只能在推送之后报错，不能在代码进入 `main` 之前挡住它。`main` 上可能短时间存在 CI 失败的提交，靠"CI 失败先修复"的习惯弥补。
- 原来起草的 squash 合并和短期分支说法已从团队实践中删除；AI-DLC 构建阶段工作树的合并方式仍是框架自己的默认行为。

## 5. 尚未确定的事项

- **私有仓库的分支保护和 Actions 额度**：仓库在免费个人账号下先设为私有。GitHub Actions 每月分钟数有限（D-03），分支保护功能可能受限。由于改动直接推送到 `main`，本来就不依赖"合并前必须通过 CI"的分支保护；但分钟数是否够用要在建仓库后观察。仓库改为公开后，这个限制消失。
- **托管服务未定**（C-O06）：部署方式、家人自用的地址和公开发布网址都等托管选定后再决定，届时需要补上 `## Deployment`。
- **GitHub 仓库尚未建立**：`Shongsu/resiva-app` 还没有在 GitHub 上创建，本地提交还没推送（I-01）。
