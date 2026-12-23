# NFR Design — U1 u1-walking-skeleton — 澄清问题

输入：`construction/u1-walking-skeleton/nfr-requirements/`（performance-requirements.md、security-requirements.md、tech-stack-decisions.md，以及审阅 review-01.md 中留下的两条 Major）、`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`、`inception/domain-design/components.md`。

U1 是 ui 类型，本阶段产出性能设计、安全设计和逻辑组件三份文档。已经定下的不再问：meta 标签 CSP、lockfile、`npm audit` 高危失败、Dependabot（NFR 需求 Q4）；性能目标在 U8 前实测（Q5）；计算结果只缓存在内存里（ADR）。

## Q1. [安全] CSP 的样式规则怎么放宽？

背景：上一阶段审阅发现，shadcn/ui 底下的 Radix 组件和提示组件会在运行时插入 `<style>` 元素，严格的 `style-src 'self'` 会拦截它们，界面会出问题。样式不能执行脚本，风险比脚本低，但仍需要决定放宽到什么程度。

A. `style-src 'self' 'unsafe-inline'`：允许内联样式，脚本规则保持严格（`script-src 'self'`，不允许内联脚本）。这是 shadcn/ui 应用常见的做法
B. 拆开写：`style-src-elem 'self' 'unsafe-inline'` 和 `style-src-attr 'unsafe-inline'`，效果和 A 基本相同，只是写得更细；老一些的 Safari 版本支持较晚
C. 保持 `style-src 'self'`，并替换或改造会插入样式的组件
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [安全] CSP 的 meta 标签在开发时也加吗？

背景：Vite 开发服务器需要内联脚本做热更新，严格的 CSP 会让开发服务器跑不起来。

A. 只在生产构建时由 Vite 插件把 meta 标签插到 `<head>` 最前面；开发服务器不加。端到端测试跑在生产构建上（`vite preview`），检查控制台没有 CSP 违规
B. 开发时也加，但开发版放宽脚本规则
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Q3. [界面] 深色主题怎么避免打开时先闪一下浅色？

背景：常见做法是在 `<head>` 里放一段内联脚本，在页面画出来之前读取主题设置。但 CSP 不允许内联脚本。主题设置保存在 IndexedDB 里，读取是异步的，无法在第一帧前读到。

A. 默认跟随系统：用 CSS 的 `prefers-color-scheme` 决定第一帧的颜色，不需要脚本；用户手动选了浅色或深色时，另外在 localStorage 里存一份主题值（只存主题，不存任何个人数据），由入口脚本（外部文件，不是内联）在 React 渲染前读取并设置。偶尔可能闪一下，可以接受
B. 不处理，接受手动选了与系统不同的主题时打开会闪一下
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [可靠性] 应用更新时怎么处理？

背景：vite-plugin-pwa 会在有新版本时下载新的应用文件。新版本可能带新的数据格式版本，需要升级本地数据。

A. 发现新版本时，在页面底部提示"有新版本，点击更新"，用户点了才刷新；不自动刷新，避免打断正在填的表单。新版本启动时先按迁移步骤升级本地数据，升级失败就不写入，并提示"无法升级本地数据"
B. 后台自动更新，下次打开时生效
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Consolidated Summary Confirmation

- Q1：样式规则为 `style-src 'self' 'unsafe-inline'`；脚本规则保持严格，`script-src 'self'`，不允许内联脚本和 eval。
- Q2：开发和生产都加 CSP。生产构建用严格版本；开发服务器用放宽版本，只为热更新额外允许内联脚本和连接本机开发服务器（`ws:` 到 localhost），其余规则相同。两个版本由同一个 Vite 插件按模式生成，插在 `<head>` 最前面。端到端测试跑在生产构建上，检查控制台没有 CSP 违规。
- Q3：第一帧颜色先跟随系统（`prefers-color-scheme`）；手动选过主题时，在 localStorage 里另存一份主题值（只存主题），由外部脚本文件在页面渲染前读出。
- Q4：新版本在后台自动下载，下次打开应用时生效，不弹提示。新版本启动时先按迁移步骤升级本地数据；升级失败时不写入任何数据，整页提示"无法升级本地数据"，原有数据保持不变（我的补充，沿用契约 C7 的迁移规则和 WF7 的存储失败处理）。

Does this all look correct before I generate the artifact?

Looks correct
Request changes

[Answer]: Looks correct
