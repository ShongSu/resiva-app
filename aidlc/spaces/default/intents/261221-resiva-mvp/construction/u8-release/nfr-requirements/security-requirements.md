# U8 u8-release — 安全要求（Security Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR1、NFR2、NFR3、NFR12、NFR13，FR20、FR21，约束一节）、`inception/units-generation/unit-of-work.md`（U8）、`inception/user-stories/stories.md`（US8.2、US8.4）、`inception/contract-design/contract-summary.md`、`aidlc/spaces/default/memory/project.md`，以及 U1 `nfr-requirements/security-requirements.md`（NFR2.7）、U1 `nfr-design/security-design.md` 第 7 节、U4 `code-generation/code-summary.md`（规则核实）。U1 至 U7 的措施照常适用：CSP、无外部请求、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验、只经 `today()` 读日期、引擎和规划函数的调用点限制、导入和恢复文件的严格检查。

U8 是 `packaging` 类型的单元，不新增数据、存储或计算，没有自己的功能设计（不产出 `functional-spec.md`）。它的范围直接来自 `unit-of-work.md` 的 U8 一节和 US8.2、US8.4；各功能单元的 `functional-spec.md` 里与发布有关的约定（免责整句、不显示"合格"、报告每页的免责声明）在下面的要求里引用。它的安全重点是四件事：发布出去的东西不泄露、不误导，依赖可信，以及托管方式安全。

## 1. U8 新增的威胁

| 威胁 | 例子 | 对应要求 |
|---|---|---|
| 外部链接泄露或被利用 | 官方资料链接用 `target="_blank"` 却没有 `rel`，被打开的页面能拿到 `window.opener`；链接带上应用内的路径或参数 | NFR1.9 |
| 被误认为政府服务或结果保证 | 使用加拿大国旗、枫叶徽标、"IRCC"字样的标识；"关于"页或安装说明暗示官方身份 | NFR13.8 |
| 边界规则没核实就当作确定结论 | 发布版本把 `boundaryStatus` 改成 `verified`，但没有人对照官方来源核对过，用户看不到"边界规则待核实" | NFR13.9 |
| 发布包含不该有的东西 | 构建产物带源码映射、测试数据、开发用 CSP；仓库公开时带出真实个人数据 | NFR2.23 |
| 依赖有已知漏洞或许可证不兼容 | 生产依赖有高危漏洞；开源许可页漏列依赖 | NFR2.24 |
| 明文传输或被嵌入别的网站（点击劫持） | 站点用 HTTP 发布，内容被中途篡改，Service Worker 和持久存储也不可用；别的网站把 Resiva 放进透明的 `iframe`，诱导用户点击"重置"或"恢复" | NFR2.25 |
| 安装或离线时加载外部资源 | 安装提示、图标或字体来自外部网址 | NFR1.9 |
| 发布文档写出敏感信息 | 发布说明或构建说明写进账号、密钥、个人路径 | NFR12.10 |

## 2. 要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR1.9 | U8 不新增网络请求。官方资料链接只在用户点击时打开：`target="_blank"` 加 `rel="noopener noreferrer"`，链接是固定的官方网址，不拼接应用内的任何数据；安装说明、图标、字体全部随应用打包，不从外部加载；安装用浏览器自带的 `beforeinstallprompt`，不支持的浏览器只显示文字说明 | 组件测试断言每个外部链接都有 `rel="noopener noreferrer"`，且网址在固定清单里；Playwright 请求记录覆盖规则来源、安装、关于三节，断言没有跨源请求；断网下这三节照常显示 | NFR1、FR20.1、FR21.2 |
| NFR13.8 | 免责和不仿冒官方：引导、结果说明、报告、"关于"页都有 FR21.1 的整句（中英文）；界面和图标里不用加拿大国旗、枫叶、政府徽章或"Government of Canada"一类字样。文案检查按词表匹配，规则如下：(1) 先从被检查的文本里去掉白名单内容：FR21.1 的免责整句、U6 报告的免责句（含"不是 IRCC 官方表格"一类说法）、官方资料的名称和说明（规则来源一节里的来源名称，例如 "IRCC"、"Immigration, Refugees and Citizenship Canada"）；(2) 对剩下的文本，中文禁用"合格""官方认证""官方应用""保证"，英文禁用 `eligible`、`qualified`、`guaranteed`、`official app`、`officially`、`government app`（不区分大小写，按整词匹配）；(3) 剩下的文本里不得出现 `IRCC` | 文案检查测试：遍历全部中英文案，按上面的步骤检查，白名单写在测试里并逐条注明来源；断言四处的免责整句都存在；组件测试断言"关于"页和结果说明里有免责整句；人工走查清单里加一项"界面和图标没有仿政府标识" | FR21.1、FR21.2、NFR13、AC8.4.1、AC8.4.2 |
| NFR13.9 | 规则核实是发布前的检查项：产品负责人对照 `docs/rules/rules-verification.md` 逐条核对两条规则（PR 居住义务、入籍实际居住）的边界规则和官方来源，在清单里为每条规则记录核对人、核对日期、结果（通过或不通过）和依据的来源网址。只有结果为通过的规则，才把 `packages/domain/src/engine/rules.ts` 里的 `boundaryStatus` 从 `pending` 改为 `verified`，同时更新 `reviewedOn`。没有核实完成时：可以发布，但该规则保持 `pending`，卡片上的"边界规则待核实"照常显示，发布说明写明哪条规则未核实及原因；不允许为了发布去掉这个提示 | 单元测试读取 `docs/rules/rules-verification.md` 里的状态表（每条规则一行：规则 id、状态），断言 `rules.ts` 里每条规则的 `boundaryStatus` 与表里一致（表里不是"通过"时必须是 `pending`）；组件测试断言 `pending` 时卡片显示待核实提示；发布清单列出这一项 | NFR13、U4 code-summary |
| NFR2.23 | 发布产物干净：生产构建不输出源码映射（或不随站点发布）；不含测试夹具和 `e2e/data/` 下的文件；CSP 是生产版本（`check:dist` 已有检查）；仓库公开之前，用一次全仓扫描确认没有真实个人数据和密钥（只用虚构人物，约束一节） | `check:dist` 新增两条检查：`dist` 里没有 `.map` 文件，没有 `e2e/` 或 `test-fixtures` 的文件；发布清单里列出"公开仓库前的扫描"一项，由产品负责人执行并记录结果 | NFR2、约束 |
| NFR2.24 | 依赖可信：生产依赖保持 `npm audit` 无高危和严重漏洞（已有 `audit:check`）；"关于"页的开源许可列表由构建时脚本从 `package-lock.json` 的生产依赖生成，包含名称、版本和许可证类型。允许清单：MIT、ISC、BSD-2-Clause、BSD-3-Clause、Apache-2.0、0BSD、MPL-2.0。判定规则：许可证字段按 SPDX 表达式解析；用 `OR` 连接时只要有一项在清单内即通过；用 `AND` 连接时每一项都要在清单内；括号按 SPDX 的优先级处理。缺少许可证字段、值为 `UNLICENSED` 或 `SEE LICENSE IN …`、或表达式不能解析时，构建失败并列出包名和原值；不在清单内时同样失败 | CI 的 `audit:check`；新增 `scripts/licenses.mjs`，生成许可列表并检查允许清单，加入 `npm run verify`；单元测试覆盖：单个许可、`MIT OR CC0-1.0`（通过）、`MIT AND CC-BY-4.0`（失败）、带括号的表达式、缺字段、`UNLICENSED`、`SEE LICENSE IN LICENSE`、不能解析的字符串 | NFR2 |
| NFR2.25 | 托管的安全要求（U1 NFR2.7 留给 U8 的发布检查）：网址必须是 HTTPS，HTTP 访问跳转到 HTTPS。托管支持设置响应头时设置：`Content-Security-Policy: frame-ancestors 'none'`（`meta` 标签里的 CSP 不支持 `frame-ancestors`，只能用响应头）、`X-Frame-Options: DENY`、`Strict-Transport-Security: max-age=31536000`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`。托管不支持设置响应头时（例如 GitHub Pages），把点击劫持风险和接受理由写进发布说明：应用没有登录和跨站操作，数据只在用户自己的浏览器里，危险操作（重置、恢复）都要输入确认词或二次确认 | 选定托管后执行的发布清单项：用 `curl -sI` 分别请求 HTTP 和 HTTPS 网址，记录跳转和响应头；托管不支持时，发布说明里有风险说明一节。构建说明写明本项在选定托管前不执行 | NFR2、U1 NFR2.7、U1 security-design 第 7 节 |
| NFR3.11 | 本地敏感数据的说明：设置里的"关于"和"隐私"说明写明浏览器存储不等于加密存储，建议开启设备锁屏，备份文件是敏感文件（U6 已在导出时提示，这里在"关于"的隐私声明中再写一次） | 组件测试断言隐私声明里有这三句 | NFR3 |
| NFR12.10 | 发布说明、构建说明、规则核对清单和 `docs/release/` 下的全部文件（包括 `npm run perf` 生成的 `performance.md`）只写操作步骤和版本信息，不写账号、密钥、个人电脑路径或真实人名；构建说明里的账号要求只写"使用项目指定的个人 GitHub 账号"，不写邮箱和密钥文件名 | 发布前人工检查（清单项）；一个小测试扫描 `docs/release/` 和 `docs/rules/` 下的全部文件，按以下形态报错：邮箱（`[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}`：`@` 前必须有字母数字，所以 `@axe-core/playwright` 这类包名不匹配；测试用这个包名作为不报错的例子）、`~/.ssh`、`id_ed25519`、`id_rsa`、`/Users/`、`/home/`、`C:\Users\` | NFR12、project.md |

## Sources

- `inception/requirements-analysis/requirements.md`：NFR1、NFR2、NFR3、NFR12、NFR13，FR20、FR21，约束
- `inception/units-generation/unit-of-work.md`：U8
- `inception/user-stories/stories.md`：US8.2、US8.4
- `inception/contract-design/contract-summary.md`
- `construction/u1-walking-skeleton/nfr-requirements/security-requirements.md`：NFR2.7
- `construction/u1-walking-skeleton/nfr-design/security-design.md`：第 7 节
- `construction/u4-citizenship-results/code-generation/code-summary.md`：规则核实
- `aidlc/spaces/default/memory/project.md`

## Assumptions & Open Questions

None.
