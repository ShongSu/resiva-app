## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发简报没有给出 `Date for this review:` 一行，这里不填日期
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 2 节 步骤 7 `npm run test:coverage` | 80% 行覆盖率门槛没有写明按哪些文件计算。技术栈决定只说"代码生成时选当时的稳定版"，当前稳定的 Vitest 4 已去掉 `coverage.all`，不设 `coverage.include` 时只统计测试中加载过的文件，没有任何测试的文件不计入分母，门槛会虚高通过。另外没写哪些目录排除在外（`packages/test-fixtures`、配置文件、生成的 Service Worker、`*.d.ts`），也没写只由 Playwright 覆盖的 `apps/web` 页面代码怎么算（端到端覆盖率不会并入 Vitest）。团队实践要求覆盖率门槛不能被削弱，这里开发者只能猜 | 在步骤 7 写明：覆盖率在根目录的 Vitest 配置里统一设置，`coverage.include` 列出 `packages/*/src` 和 `apps/web/src`，`coverage.exclude` 列出测试数据包、配置、类型声明和构建生成文件，阈值 `lines: 80` 按全部被统计文件合计计算；并写明 `apps/web` 中只靠端到端测试覆盖的代码是否计入（例如计入并要求组件测试补足，或明确排除哪些入口文件及原因） | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 2 节 步骤 4、5、6；第 4 节 `verify` | 格式检查、代码检查和类型检查的范围没写。仓库里提交了 AI-DLC 框架文件：`.kiro/` 下有 TypeScript 源文件（例如 `.kiro/tools/aidlc-orchestrate.ts`）和大量 Markdown、JSON，`aidlc/` 下有全部记录文档，`.gitignore` 没有排除它们。ESLint 9 的扁平配置默认会检查点开头的目录，`prettier --check .` 会检查这些 Markdown 和 JSON；这些文件不是按本项目的 Prettier 和 ESLint 规则写的，而且会被框架重新生成，第一次推送时步骤 4 或 5 很可能就失败。根目录如果有 `tsconfig.json` 而没有限定 `include`，类型检查也会碰到 `.kiro/tools` | 写明三项检查只覆盖 `apps/` 和 `packages/`（以及根目录的配置文件）：`.prettierignore` 和 ESLint 的 `ignores` 排除 `.kiro/`、`aidlc/`、`dist`、`coverage`、`playwright-report`、`test-results`；类型检查按各包自己的 `tsconfig.json` 运行（例如 `npm run typecheck --workspaces`），根目录不做覆盖整个仓库的 `tsc` | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/traceability.json > upstream_ids 和 coverage | 本单元 NFR 设计的 traceability.json 列有 NFR2.1（按模式生成的 CSP meta 标签），本阶段的 `upstream_ids` 和 `coverage` 都没有这一条，28 行里只少了它。CSP 恰恰是本阶段要落实的内容：cicd-pipeline.md 步骤 9 用生产 CSP 构建、步骤 10 检查 CSP 违规、monitoring-design.md 的 CSP 违规数指标都标注 NFR2.1，infrastructure-specification.md 的静态托管一行还要求能设 `frame-ancestors` 响应头。缺这一行，traceability 检查会报上游要求缺失 | 把 NFR2.1 加进 `upstream_ids` 和 `coverage`，状态 `OK`，目标写 cicd-pipeline.md 步骤 9 生产 CSP 构建和步骤 10 CSP 违规检查；`frame-ancestors` 响应头部分注明由 U8 选定托管时落实 | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 2 节 步骤 10；traceability.json > NFR5.1 | traceability 的 NFR5.1 目标写"步骤 10 Playwright 在 360 px 和 1280 px 下运行"，但 cicd-pipeline.md 步骤 10 没有提到这两种宽度。步骤 10 用 `--project=chromium` 只跑名为 chromium 的项目；如果开发者按常见写法把两种宽度做成两个 Playwright 项目（例如 chromium-mobile、chromium-desktop），这个过滤会让其中一种宽度在推送时不跑，或者一个都匹配不上 | 在步骤 10 写明两种宽度怎么跑：Playwright 只配 chromium、firefox、webkit 三个项目（与 performance-design 7 一致），每个测试在 360 px 和 1280 px 下各跑一次（例如用测试参数或 `test.describe` 循环设置视口），这样 `--project=chromium` 和每周的三个项目都覆盖两种宽度 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 2 节 步骤 10；第 3 节 | 在 npm workspaces 下运行 Playwright 的细节没写，容易出错：(1) Playwright 配置和依赖放在根目录还是 `apps/web`；如果根目录的 `test:e2e` 是 `npm -w apps/web run test:e2e`，`npm run test:e2e -- --project=chromium` 传进来的参数会被外层 npm 当作自己的选项，到不了 Playwright。(2) Playwright 的 `webServer` 应该直接用步骤 9 的构建结果启动 `vite preview`（固定端口、`--strictPort`），不能再构建一次，也要写清本地 `verify` 时是否复用已开的服务。(3) 浏览器安装要用和 lockfile 中版本一致的 `npx playwright install --with-deps`，在 Ubuntu 运行器上 Firefox 和 WebKit 需要 `--with-deps` 装系统依赖 | 写明 Playwright 配置所在的包、根目录脚本如何把 `--project` 参数传到 Playwright（例如根脚本直接调用 `playwright test -c apps/web/playwright.config.ts`）、`webServer` 的命令和端口，以及两个工作流里的浏览器安装命令 | Unresolved |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 2 节 步骤 8；traceability.json > NFR2.5 | security-design 5 要求除了 `npm audit --audit-level=high --omit=dev` 失败即阻止外，"开发依赖另跑一次只提示不失败的检查"。CI 步骤里没有这一次检查。构建工具（vite、vite-plugin-pwa、workbox）都是开发依赖，但它们生成的代码会进入应用，漏掉这一步就完全看不到它们的漏洞；traceability 的 NFR2.5 标 `OK` 也因此不完整 | 在步骤 8 后加一步：`npm audit --audit-level=high` 覆盖全部依赖，设为失败不阻止（例如 `continue-on-error: true`），结果写进运行摘要；同时写明审计例外文件 `docs/security/audit-exceptions.md` 在 CI 里如何生效 | Unresolved |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 2 节；infrastructure-specification.md > Infrastructure Services 的 Service Worker 一行 | NFR 设计审阅 R-07 要求加一个构建产物检查：读取生成的预缓存清单，确认字体、图标和清单文件都在、没有跨域网址，并且不配置 `runtimeCaching`。CI 步骤里没有这项检查，规格里也没写不配置 `runtimeCaching`；`globPatterns` 列了 woff2、svg、png、webmanifest，少了 R-07 列出的 `ico` | 在步骤 9 之后加一步构建产物检查（读取 `dist` 中的预缓存清单并按上面的条件断言），在 Service Worker 一行写明不配置 `runtimeCaching`，并确认是否有 `ico` 文件需要加入 `globPatterns` | Unresolved |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/infrastructure-specification.md > Infrastructure Services 的 Service Worker 一行 | 这一行写"后台自动更新"，又写"具体更新模式按 NFR 设计审阅的 Major 在代码生成计划里定"。R-01 要求的端到端测试"打开旧版本，部署新版本，再切换路由"会进入 CI，但 cicd-pipeline.md 没有列出，代码生成计划也不一定记得补 | 在步骤 10 的说明里列出这项更新场景的端到端测试（在 `vite preview` 上先后提供两次构建），并在 Service Worker 一行去掉"自动更新"这个可能与最后决定相反的写法，只写"更新方式按 R-01 的决定" | Resolved (reviewer) |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/traceability.json > NFR2.7 | NFR2.7（托管必须 HTTPS）标为 `OK`，目标却是"U8 选定"，本阶段没有任何资源或配置落实它，属于推迟 | 把状态改为 `Deferred`，目标写"U8 选定托管时落实，列入 U8 发布检查表" | Resolved (reviewer) |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 2 节 并发设置；monitoring-design.md > Metrics 的 CI 运行时长、SLIs 第一行 | 设为"新推送取消旧运行"后，连续推送时中间的提交不会被完整验证，与团队实践"每次推送到 main 之后运行 CI"和 SLO 的"每次推送"不一致；被取消的运行显示为取消，不是失败，也不会发通知。监控把推送工作流时长定为不超过 15 分钟，但工作流里没有对应的超时设置 | 写明 `main` 上是否取消旧运行：要么不取消，要么接受中间提交不验证并在团队实践的含义下说明原因；给两个工作流的任务设 `timeout-minutes`（推送工作流 15） | Unresolved |
| R-11 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 1 节、第 5 节 | 仓库创建（D1）之后要在网页上手动打开的设置没有列出：私有仓库需要先打开依赖关系图，Dependabot 安全提醒才能生效；Actions 的默认 `GITHUB_TOKEN` 权限也可在仓库设置里设为只读，与工作流里的 `contents: read` 互为保险 | 在第 1 节加一个仓库设置清单：打开 Dependency graph 和 Dependabot alerts，不打开 Dependabot 自动更新；Actions 默认令牌权限设为只读 | Resolved (reviewer) |
| R-12 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 2.1 检查范围 第一条；第 2 节 步骤 4、6 | 仓库根目录提交了 AI-DLC 生成的 `AGENTS.md`（`.gitignore` 没有排除它）。Prettier 3 只自动跳过 `.gitignore` 里的文件，如果 `format:check` 是常见的 `prettier --check .`，这个不按本项目格式写、还会被框架重写的文件会让步骤 4 失败。另外 2.1 说 TypeScript 也检查"根目录配置文件"，步骤 6 却只写"全部包 `tsc --noEmit`"，根目录的 `eslint.config.*`、`vitest.config.ts` 由谁做类型检查没有写，开发者容易又加一个不限定 `include` 的根 `tsconfig.json`，碰到 `.kiro/tools` | 在 `.prettierignore` 的排除列表里加上 `AGENTS.md`（或者把 `format:check` 写成只检查 `apps packages` 和列明的根目录配置文件）；写明根目录配置文件的类型检查方式，例如根目录 `tsconfig.json` 的 `include` 只列这几个配置文件 | New |
| R-13 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > 第 2 节 步骤 9a | 步骤 9a 要求"预缓存清单包含全部 js"。vite-plugin-pwa 默认不把 `sw.js` 和 `workbox-*.js` 放进预缓存（它们本来就不该在里面），照字面写的检查脚本第一次构建就会失败。另外 `generateSW` 模式下预缓存清单是写在 `sw.js` 里面的，没有单独的清单文件，脚本从哪里读也没写 | 写明 `check:dist` 不检查 `sw.js` 和 `workbox-*.js`，以及读取预缓存清单的方式（例如从 `dist/sw.js` 里解析 `precacheAndRoute` 的参数） | New |

> R-01 Reviewer note: cicd-pipeline.md 2.1 写明 `coverage.include` 为 `packages/*/src/**` 和 `apps/web/src/**`，没有测试的文件计入分母，列出排除项，按全部包合并计算 80%，并写明界面代码由组件测试覆盖、端到端不计入

> R-02 Reviewer note: 2.1 写明三项检查只覆盖 `apps/`、`packages/` 和根目录配置文件，`.prettierignore` 和 ESLint `ignores` 排除 `.kiro/`、`aidlc/` 等。根目录 `AGENTS.md` 漏排除，另列为新的 Minor

> R-03 Reviewer note: traceability.json 已有 NFR2.1，状态 `OK`，目标为步骤 9、9a、10；`upstream_ids` 与 `coverage` 现为 29 条，一一对应

> R-04 Reviewer note: 步骤 10 改为 `chromium-mobile`（360×740）和 `chromium-desktop`（1280×800）两个项目，`--project` 两个都传；traceability 的 NFR5.1 目标与之一致

> R-05 Reviewer note: 已写明配置在 `apps/web`、`webServer` 用 `vite preview` 不重新构建、`reuseExistingServer: false`、`--with-deps`。仍缺：(1) CI 在根目录执行 `npm run test:e2e -- ...`，但"`test:e2e` 脚本直接调用 `playwright test`"没说是根目录还是 `apps/web` 的脚本；如果根脚本是 `npm -w apps/web run test:e2e`，`--project` 参数仍会被外层 npm 吃掉；(2) `vite preview` 的固定端口和 `--strictPort` 没写。需写明根目录 `test:e2e` 的完整命令（例如 `playwright test -c apps/web/playwright.config.ts`）以及预览端口

> R-06 Reviewer note: 开发依赖的只提示审计已加入步骤 8。仍未写明 `docs/security/audit-exceptions.md` 中的例外在 CI 里怎么生效：`npm audit` 没有按编号忽略某条漏洞的选项，没有修复版本、`overrides` 也帮不上时，步骤 8 会一直失败，按团队实践必须先修好才能继续开发。需写明临时忽略的具体做法（例如改用支持允许列表的审计工具读取该文件，或例外期间该步骤怎么处理），并由产品负责人批准

> R-07 Reviewer note: 已加步骤 9a，`globPatterns` 加了 `ico`，写明不设 `runtimeCaching`。R-07 要求的"预缓存清单里没有跨域网址"和清单文件（webmanifest）在清单里，步骤 9a 都没有列出。需把这两项断言加进 `check:dist` 的说明

> R-08 Reviewer note: Service Worker 一行不再写"自动更新"，改为注册方式在代码生成计划里定；更新场景的端到端测试明确放到 U8。U1 到 U8 之间没有线上部署，没有用户会遇到版本更新，推迟成立

> R-09 Reviewer note: NFR2.7 改为 `Deferred`，目标 `u8-release`，与 security-design 7 的"U8 发布检查表"一致

> R-10 Reviewer note: 改为 `cancel-in-progress: false` 并写"每次推送都完整验证"，但 GitHub 的并发组在这个设置下每组只保留一个等待中的运行：一个运行在跑时又来了两次推送，较早那个等待中的运行会被取消，中间的提交仍然不验证。另外推送工作流 `timeout-minutes: 20`，monitoring-design 的阈值是 15 分钟，两处不一致。需去掉并发组（单人开发，并行运行的分钟数可以承受），或者保留并在文中如实写明中间提交可能被跳过；并把超时和监控阈值统一

> R-11 Reviewer note: 第 5 节列出依赖关系图、Dependabot 安全提醒、令牌默认只读，并写明不开安全更新的自动 pull request

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability（人工逐行核对） | traceability.json 是合法 JSON；29 条，`upstream_ids` 与 `coverage` 一一对应；新增 NFR2.1，NFR2.7 为 `Deferred`，NFR5.1、NFR6.2、NFR14.1 的目标都能在 cicd-pipeline.md 中找到对应内容 | 第 1 轮 R-03、R-09 已解决；N/A 的 6 条理由不变且成立 |
| 与 Q1 至 Q3 和团队实践核对 | 推送只跑 Chromium（两个视口项目），每周跑三种引擎加手动触发（Q1）；不上传 `dist`，只在失败时上传测试报告（Q2）；应用内不加诊断（Q3）；直接推送 `main`、不用 pull request、不用 `gh`、不建部署流水线 | 全部一致 |
| 与 security-design 1、4、5、7 核对 | CSP 放在 `<head>` 第一个位置、生产构建上跑端到端、开发依赖只提示的审计、`frame-ancestors` 和 HTTPS 推迟到 U8，均已落实或标为推迟 | 只剩审计例外在 CI 中如何生效未写（R-06） |
| sensor-traceability 等命令 | 未运行 | 该命令会写文件，本次审阅只写审阅文件；本单元还没有代码，没有测试命令可运行 |

### Summary

第 1 轮的三条 Major 都已解决：覆盖率统计范围、检查范围排除框架文件、traceability 补上 NFR2.1，没有新的 Critical 或 Major。剩下的 Minor 是实现细节：根目录 `AGENTS.md` 没排除、`check:dist` 的排除项和读法、`test:e2e` 的根脚本和端口、审计例外怎么生效，以及并发设置仍会跳过中间的等待运行。开发者可以在代码生成计划里一并补上。
