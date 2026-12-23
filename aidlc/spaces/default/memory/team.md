# Team-Level Rules

> This team's affirmed practices and corrections. Loaded after `org.md` as
> strict-additive guidance.
> Populated by the practices-discovery affirmation gate. Edit at the gate,
> not directly.

## Way of Working

我们是一个人的团队：产品负责人既是唯一的开发者，也是唯一的决策人。我们采用主干开发，所有改动直接进入 `main`。

- **Integration branch**: main
- **Changes reach main**: by direct push
- 我们直接把提交推送到 `main`，不使用 pull request。CI 在每次推送到 `main` 之后运行；CI 失败时，下一件事就是修复它，修好之前不在上面继续加新功能（访谈 Q1）。
- 这一点有意偏离 PRD 11.3 的"小的 pull request"，是产品负责人的决定；PRD 里"CI 检查"和"审阅生成的代码"仍然保留：代码在推送前由产品负责人在本地审阅。
- 提交保持小而单一，每个提交只做一件事。
- 所有提交、推送和 CI 只在个人 GitHub 账号 Shongsu 下进行，不使用 `gh` 命令行（见 `discovered-rules.md`）。
- GitHub 仓库 `Shongsu/resiva-app` 先设为私有，公开发布时再改为公开（访谈 Q2）。
- AI-DLC 在构建阶段自己创建的工作树（worktree）仍按框架默认方式合并回 `main`；这是框架的行为，不是我们的团队实践。

## Walking Skeleton

我们先做一个最薄的端到端版本，再往里加真正的功能（访谈 Q3）。

- 内容：可安装的应用外壳 → 新建一个人 → 录入一次行程 → 显示一个由计算模块算出的天数 → 数据存在本地存储里，断网后刷新仍在 → CI 和端到端测试通过。
- 它是第一个工作单元，要走完所有适用的构建阶段，包括代码生成。
- 用一条由产品负责人认可的验证命令证明它能从头跑到尾；产品负责人确认它可用之后，后面的工作单元才开始。
- 不要求部署到线上：托管服务还没选定，在本地构建产物上跑通即可。

## Testing Posture

- **Methodology**: test-after
- **Ordering**: 每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。
- **Methodology evidence**: 访谈 Q4 选择 A：所有层都先写代码再写测试，计算规则也一样。
- 覆盖率：统一要求代码行覆盖率不低于 80%，由 CI 检查；低于 80% 时 CI 失败（访谈 Q5）。
- 计算规则必须有黄金测试，对照 IRCC 官方示例（CIT 0407）和 IRCC 在线计算器的结果核对（PRD 第 10 节、第 12 节）。这些测试照样要写，只是在实现之后写。
- 测试只用虚构人物；评估日期、记录覆盖区间和身份日期在测试里写死，不依赖系统当天日期（PRD 第 10 节）。
- 工具：Vitest 做单元和规则测试，React Testing Library 做组件测试，Playwright 做端到端和离线测试（PRD 第 8 节）。
- 测试的数量和种类另由工作流的测试策略设定；上面的要求只增不减。

## Guard Policy

<!-- Affirmed by the team. Mode: strict, relaxed, or off. Strict here holds for every intent, whatever one person asks in chat; relaxed or off here applies to every intent whose policy came from its scope, unless project.md or the person sets another; changing this line changes it. A section under the retired Change Control heading, written by an earlier release, is still read. -->

## Deployment

- 部署方式暂不决定，等托管服务选定时再定（访谈 Q6）。在那之前，我们不承诺合并后自动部署，也不配置任何部署流水线。
- 不论最后选哪种方式，公开发布都必须由产品负责人明确批准，并满足 PRD 第 12 节的发布标准。
- 发布分两步：先给家人自用，再公开（scope-document）。
- 托管只能用免费服务（约束 C-O03）。

## Code Style

我们以项目里的工具配置为准，工具已经覆盖的规则不再另行约定（访谈 Q7）。

- 格式化：Prettier，配置放在仓库根目录。
- 检查：ESLint，在 CI 里运行，有错误时 CI 失败。
- TypeScript 使用严格模式（PRD NFR-10）。
- 模块边界由一条 lint 规则自动检查：计算规则模块不能引用界面代码、存储代码、浏览器 API 或 Capacitor（PRD 8.1）。
- 命名按语言习惯：变量和函数用 camelCase，组件和类型用 PascalCase。
- 日期只用不带时间的 ISO 8601 日期，按日历日计算（PRD 6.1）。
## Forbidden

<!-- Team-specific forbidden patterns -->

## Mandated

<!-- Team-specific mandates -->

## Corrections

<!-- Self-learning loop appends here. -->
