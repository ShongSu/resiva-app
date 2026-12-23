# U1 u1-walking-skeleton — 安全设计（Security Design）

依据：`construction/u1-walking-skeleton/nfr-requirements/security-requirements.md`（NFR1.x、NFR2.x、NFR3.x、NFR10.x、NFR12.x）及其审阅 review-01.md、`tech-stack-decisions.md`、`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`、本阶段 `nfr-design-questions.md` Q1 至 Q4。

没有账号、服务器和网络 API，所以没有认证、授权和传输加密的设计；安全设计集中在：数据不离开设备、不执行注入内容、依赖可信、数据校验和敏感数据不外泄。

## 1. 内容安全策略（CSP）

由一个 Vite 插件在 `transformIndexHtml` 阶段把 `<meta http-equiv="Content-Security-Policy">` 插到 `<head>` 的第一个位置，按构建模式生成两个版本（Q2）。源码 `index.html` 里不手写这个标签。

| 指令 | 生产构建 | 开发服务器 | 原因 |
|---|---|---|---|
| `default-src` | `'self'` | `'self'` | 默认只允许本站 |
| `script-src` | `'self'` | `'self' 'unsafe-inline'` | 生产不允许内联脚本和 eval；开发时热更新需要内联脚本（Q2） |
| `style-src` | `'self' 'unsafe-inline'` | `'self' 'unsafe-inline'` | Radix 和提示组件会在运行时插入 `<style>`；样式不能执行脚本，风险可接受（Q1） |
| `connect-src` | `'self'` | `'self' ws://localhost:* ws://127.0.0.1:*` | 生产不连接任何外部地址；开发时连接本机热更新服务 |
| `img-src` | `'self' data:` | `'self' data:` | 允许内嵌的小图标 |
| `font-src` | `'self'` | `'self'` | 只用系统字体和打包进应用的字体 |
| `worker-src` | `'self'` | `'self'` | Service Worker 只能来自本站 |
| `manifest-src` | `'self'` | `'self'` | 安装清单来自本站 |
| `object-src` | `'none'` | `'none'` | 不允许插件 |
| `base-uri` | `'self'` | `'self'` | 防止修改基准网址 |
| `form-action` | `'self'` | `'self'` | 表单不提交到外部 |

配套做法：
- Vite 的 `build.assetsInlineLimit` 设为 0，字体和图片都作为独立文件输出，不变成 `data:` 字体（字体只允许 `'self'`）。
- vite-plugin-pwa 用外部文件注册 Service Worker（`injectRegister: 'script'`，生成独立的注册脚本文件），不用内联注册。
- 使用 zod 时开启它不使用 eval 的模式（zod 4 的 `jitless` 配置），避免触发 CSP 违规。
- meta 标签设不了 `frame-ancestors`，点击劫持防护等选定托管后用响应头补上（`frame-ancestors 'none'`）；U1 之前的风险较低，因为应用没有一键执行的危险操作，删除都要二次确认。
- 端到端测试在生产构建上（`vite preview`）运行，监听 `securitypolicyviolation` 事件和控制台，出现任何 CSP 违规就失败。

## 2. 防止注入（NFR2.2）

- 所有用户文字只经 React 的文本渲染输出；ESLint 禁止 `dangerouslySetInnerHTML`、`eval`、`new Function`。
- 翻译文案里的变量用 i18next 插值，开启转义（默认行为）。
- 用户输入的昵称和备注不进入网址；路由参数只用人员的随机 id（NFR12.3）。

## 3. 数据校验（NFR2.3）

- `packages/domain` 为每个实体和接口输入定义 zod 结构；存储接口的每个写方法先校验输入，不通过就返回 `VALIDATION_FAILED`，不写入（契约 C1）。
- 从 IndexedDB 读出的记录也用同一套结构校验。校验失败说明数据损坏或迁移有缺漏：抛出 `StorageFailure`，`reason` 为新增的 `CORRUPT_DATA`（对契约 C1 的新增枚举值），界面显示"无法读取本地数据"整页提示（functional-spec WF7），不显示可能错误的结果，也不自动删除数据。
- 单元测试覆盖：非法输入被拒绝；写入一条故意损坏的记录后读取，得到 `CORRUPT_DATA`。

## 4. 数据不离开设备（NFR1.1、NFR1.2）

- 应用只连接本站：CSP 的 `connect-src 'self'` 从浏览器层面阻止外部连接。
- 唯一的网络活动是 Service Worker 检查和下载应用的新版本文件（Q4），请求的都是本站静态文件，不带任何个人数据。
- Playwright 检查：记录页面发出的全部请求，并通过 `context.on('request')` 一并记录 Service Worker 发出的请求（Playwright 在 Chromium 上可以捕获 Service Worker 请求），断言请求地址都在本站，且请求网址和请求体中都不含测试人员的昵称和日期。

## 5. 依赖和供应链（NFR2.4、NFR2.5）

- 依赖由 `package-lock.json` 锁定；CI 只用 `npm ci`。
- CI 运行 `npm audit --audit-level=high --omit=dev`，生产依赖有高危或严重漏洞时失败；开发依赖另跑一次只提示不失败的检查。漏洞没有修复版本时，在 `docs/security/audit-exceptions.md` 里写明原因和复查日期，再用 npm 的 `overrides` 或临时忽略，由产品负责人批准。
- GitHub Actions 的工作流设置最小权限（`permissions: contents: read`），引用的第三方 Action 固定到具体版本。
- 开启 GitHub 免费的 Dependabot 漏洞提醒。

## 6. 本地数据和隐私说明（NFR3.1、NFR3.2）

- 引导第 2 步的隐私说明里加一句"浏览器存储没有加密，建议开启设备锁屏"（对应 functional-spec WF1 第 3 步的说明内容，在代码生成时加入文案）。
- 首次保存数据后调用 `navigator.storage.persist()`；结果只在设置里显示（"浏览器已同意保留数据" / "浏览器可能会清除数据"），不承诺一定保留。
- localStorage 里只存主题值（Q3），不存任何个人数据。

## 7. 日志和测试数据（NFR12.1、NFR12.2）

- ESLint 禁止 `console.log`、`console.info`、`console.debug`；只允许 `console.error`，而且只能传入错误代码字符串（由一个 `logErrorCode(code)` 小函数统一调用，参数类型限定为错误代码枚举），代码审阅时检查。
- 不做远程错误上报。
- 测试数据只用虚构人物，放在 `packages/test-fixtures`。

## 7a. 密钥和 HTTPS（NFR2.6、NFR2.7）

- 应用没有任何后端接口，因此不需要也不存放任何密钥或令牌；仓库里不放 `.env` 文件。CI 只用 GitHub 自动提供的 `GITHUB_TOKEN`，权限为只读（第 5 节）。
- HTTPS 由选定的免费静态托管提供（U8 发布前选定）。Service Worker 和持久存储本身只在 HTTPS 或 localhost 下可用，所以本地测试用 `vite preview` 的 localhost。U8 发布检查表中列入"网址必须为 HTTPS，并补上 `frame-ancestors` 响应头"。

## 8. 账号和提交（NFR10.2）

- 仓库本地 git 配置为 Shongsu <chinhouu1992@gmail.com>，SSH 密钥 `~/.ssh/id_ed25519_personal`；每次提交前确认 `git config user.email`。
- 不使用 `gh` 命令行。

## 9. 边界规则（NFR10.1）

- ESLint 的 `no-restricted-imports` 规则限制 `packages/domain` 不能引用 `react`、`dexie`、`packages/persistence`、`packages/ui`、`apps/web`、`@capacitor/*`。
- `packages/domain` 的 TypeScript 配置不包含 DOM 类型库（`lib` 只有 ES 部分），引用浏览器 API 会编译失败。
- `no-restricted-syntax` 禁止 `packages/domain` 里出现 `Date.now()` 和不带参数的 `new Date()`（NFR13.1）。

## Sources

- `construction/u1-walking-skeleton/nfr-requirements/security-requirements.md` 和审阅 review-01.md
- `construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`
- `construction/u1-walking-skeleton/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
- [Q1] 样式允许内联；[Q2] 开发和生产都加 CSP，开发版放宽；[Q3] localStorage 只存主题；[Q4] 后台自动更新

## Assumptions & Open Questions

None.
