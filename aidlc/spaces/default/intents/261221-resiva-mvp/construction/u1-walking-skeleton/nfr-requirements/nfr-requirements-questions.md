# NFR Requirements — U1 u1-walking-skeleton — 澄清问题

输入：`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`frontend-components.md`、`inception/requirements-analysis/requirements.md`（NFR1 至 NFR14）、`inception/contract-design/contract-summary.md`、PRD 第 8 节（技术栈建议）、团队实践。

已经定下、不再问的：React + TypeScript（严格模式）、Vite、Tailwind CSS、shadcn/ui、IndexedDB 经 Dexie.js、vite-plugin-pwa、i18next、zod（契约 Q2）、Vitest、React Testing Library、Playwright、GitHub Actions、Prettier、ESLint（PRD 第 8 节、团队实践）。性能目标按 NFR6：一个人五年数据重新计算少于 250 ms，数据已加载时打开总览少于 2 秒。不引入任何外部脚本、统计或追踪（project.md）。U1 是 ui 类型，本阶段产出性能、安全和技术栈三份文档。

## Q1. [技术栈] 用哪个包管理器？

背景：PRD 8.1 是多包结构（apps/web 加 5 个 packages）。包管理器决定多包的组织方式和 CI 里的安装命令，也决定以后验证命令的写法。

A. pnpm（workspaces，安装快、磁盘占用小，多包项目常用）
B. npm workspaces（Node 自带，不需要另装工具）
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Q2. [技术栈] 日期计算用什么？

背景：所有日期都是不带时间的日历日。计算要求同一组输入永远得到同一结果，不受时区和夏令时影响（NFR13）。计算包不能引用浏览器 API。

A. 自己写一个很小的日历日工具（把 YYYY-MM-DD 换成"第几天"的整数再计算），不引入日期库；配合充分的单元测试
B. 用 date-fns 等日期库
C. 用 Temporal 的 polyfill（`PlainDate`）
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [技术栈] 页面路由和界面状态怎么管？

A. React Router 管页面；界面状态用 React 自带的 Context 和 hooks，不引入额外的状态库；本地数据通过存储接口读取，订阅改动通知刷新
B. React Router，加 Zustand 管界面状态
C. TanStack Router 和 TanStack Query
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [安全] 内容安全策略（CSP）和依赖扫描怎么做？

背景：NFR2 要求在可行范围内设置 CSP、锁定依赖版本并扫描。托管服务还没选定，所以暂时不能依赖托管方的响应头。只能用免费服务。

A. 在 HTML 里用 meta 标签设置严格的 CSP（只允许本站资源，不允许内联脚本和外部连接）；锁定依赖版本（lockfile）；CI 里运行包管理器自带的漏洞检查，有高危漏洞时 CI 失败；开启 GitHub 免费的 Dependabot 提醒
B. 同 A，但漏洞检查只提示，不让 CI 失败
C. 暂时不设 CSP，等选定托管后用响应头设置；其余同 A
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q5. [性能] U1 的性能目标要不要在 CI 里自动检查？

背景：NFR6 写明数值以实测为准。U1 已经包含完整的 PR 计算，可以用测试数据实测。

A. 在 CI 里加一个计算性能测试：一个人、十年历史、1,000 次出行，PR 计算少于 250 ms（CI 机器上放宽到 500 ms，避免偶发失败）；打开总览的 2 秒目标只在本地用 Playwright 手动检查
B. 不在 CI 里检查，只在 U8 发布前统一实测
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Q6. [技术栈] Node.js 用哪个版本？

背景：本地开发和 CI 要用同一个版本，构建才能重复（NFR10）。

A. Node.js 22 LTS，版本写进 `.nvmrc` 和 package.json 的 `engines`，CI 读同一个文件
B. Node.js 24
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Q1：包管理器用 npm workspaces；CI 用 `npm ci` 安装，lockfile 为 `package-lock.json`。以后的验证命令会是 `npm run verify` 这一类形式（到第一个检查点再定）。
- Q2：不引入日期库，在 `packages/domain` 里自己写一个日历日小工具：把 YYYY-MM-DD 换成整数天数再计算，处理闰年、"五年前/后同一天"和 2 月 29 日，并配充分的单元测试。
- Q3：页面用 React Router；界面状态用 React Context 和 hooks，不加状态库；本地数据经存储接口读取，收到改动通知时刷新。
- Q4：HTML 里用 meta 标签设严格的 CSP（只允许本站资源，不允许内联脚本和外部连接）；lockfile 锁定版本；CI 运行 `npm audit`，有高危漏洞时失败；开启 GitHub 免费的 Dependabot 提醒。
- Q5：性能目标不放进 CI，在 U8 发布前统一实测；U1 只要求计算函数的写法不妨碍达到 NFR6（例如每次计算只遍历一次计算范围）。
- Q6：Node.js 22 LTS，写进 `.nvmrc` 和 package.json 的 `engines`，CI 读同一个文件。

Does this all look correct before I generate the artifact?

Looks correct
Request changes

[Answer]: Looks correct
