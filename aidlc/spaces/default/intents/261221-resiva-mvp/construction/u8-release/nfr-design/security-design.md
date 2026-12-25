# U8 u8-release — 安全设计（Security Design）

依据：本单元 `nfr-requirements/security-requirements.md`（NFR1.9、NFR2.23、NFR2.24、NFR2.25、NFR3.11、NFR12.10、NFR13.8、NFR13.9）和 `nfr-requirements/tech-stack-decisions.md`（NFR4.8、NFR5.8、NFR6.33、NFR6.34、NFR8.22、NFR9.7、NFR9.8、NFR10.9、NFR11.10、NFR14.8），`inception/contract-design/contract-summary.md`（C2 `listRuleDefinitions`、C7 备份格式）。U8 是 `packaging` 类型，没有 `functional-spec.md`、`performance-requirements.md`、`scalability-requirements.md`、`reliability-requirements.md`、`observability-requirements.md`，按 `produces_kinds` 本阶段只产出本文件和 `traceability.json`；技术栈一节的要求（性能实测、体积、图标、回滚核对、构建比较）也在本文件里设计，因为它们都是发布检查的一部分。U1 至 U7 的安全设计照常适用。

现状（已核对源码）：

- 路由已经按需加载：`apps/web/src/app/AppShell.tsx` 里除总览外的五个页面都用 `React.lazy`。规划、导入、日历是出行页里的标签或对话框，和出行页在同一个块里。
- `apps/web/vite.config.ts` 的清单只有 `/icons/icon.svg`（`any` 和 `maskable` 各一项）。
- `scripts/check-dist.mjs` 已检查 CSP 标签、内联脚本、预缓存清单和规划 Worker。
- `packages/domain/src/engine/rules.ts` 里两条规则（`CA_PR_RESIDENCY` 和入籍规则 `CITIZENSHIP_RULE_ID`）的 `boundaryStatus` 都是 `pending`；`docs/rules/rules-verification.md` 有 V1 至 V16 的边界规则表，"核对结果"和"核对日期"两栏为空。
- 根 `vitest.config.ts` 按包分项目，没有覆盖 `scripts/` 的项目。
- 已有官方链接机制：`isOfficialUrl`（`rules.ts`）和 `OfficialLink`（`apps/web/src/features/overview/ruleParts.tsx`）。
- `.github/workflows/ci.yml` 逐步列出每个检查，不调用 `npm run verify`。
- 引导免责句（`zh-Hans.json` 第 86 行）不是 FR21.1 的整句；`planner.notGuaranteed` 含"保证"和 `guarantee`。
- 各功能的文案词语检查分散在 `packages/i18n/test/i18n.test.ts` 和各组件测试里，只检查部分键。

## 1. 外部链接和不从外部加载（NFR1.9）

- 复用现有机制，不另建一套：`packages/domain/src/engine/rules.ts` 的 `isOfficialUrl`（https、无用户名密码、无端口、主机名在内置白名单里）和 `apps/web/src/features/overview/ruleParts.tsx` 的 `OfficialLink`（已固定 `target="_blank"` 和 `rel="noopener noreferrer"`，不在白名单里时返回 `null`）。
- `OfficialLink` 从 `ruleParts.tsx` 移到 `apps/web/src/components/OfficialLink.tsx`，`ruleParts.tsx` 改为从新位置重新导出，现有调用点不改。规则来源、关于两节的外部链接只用它。不新增错误代码：不在白名单里的网址按现有行为不渲染。
- 规则来源一节的链接来自 `listRuleDefinitions()` 的 `sourceLinks` 和 `guidanceLinks`，不另外手写网址。
- ESLint：在 `apps/web/src/**` 里禁止直接写 `target="_blank"`（`no-restricted-syntax` 匹配 JSX 属性 `target` 值为 `_blank`），`apps/web/src/components/OfficialLink.tsx` 本身除外。`eslint.config.js` 里后面的配置块会整体替换前面的 `no-restricted-syntax` 数组，所以这条选择器要并入 `apps/web/src/**` 已有的那个数组，不另起一块；例外文件的配置块要把已有的选择器原样带上，只去掉这一条。现有代码里直接写 `target="_blank"` 的地方（如果有）改用 `OfficialLink`。
- 图标、字体、安装说明全部在 `apps/web/public/` 或源码里；CSP 已限制 `default-src 'self'`，不需要改。
- 测试：组件测试渲染设置页三节，遍历全部 `a[target="_blank"]`，断言 `rel` 是 `noopener noreferrer` 且 `isOfficialUrl(href)` 为真；Playwright 在 Chromium 上打开设置页三节，记录全部请求，断言没有跨源请求；断网后刷新，三节照常显示。

## 2. 文案检查：不误导、不仿冒官方（NFR13.8、NFR11.10）

先改现有文案（已核对 `packages/i18n/src/zh-Hans.json` 和 `en-CA.json`）：

- **FR21.1 整句只有一个键**：新增 `common.disclaimer`。
  - 中文："Resiva 是独立的规划工具，不是政府服务，也不提供法律意见；结果仅供参考。"（需求原文）
  - 英文："Resiva is an independent planning tool. It is not a government service and does not give legal advice. Results are for reference only."
- 引导：现有的引导免责键（中文"独立规划工具，不是政府服务，不提供法律意见。"）删除，引导页改用 `common.disclaimer`。
- 结果说明：总览的"这是怎么算的"面板底部显示 `common.disclaimer`（现有的 `result.notOfficial` 保留）。
- 报告：保留 U6 的 `reports.disclaimer`（"本报告不是 IRCC 官方表格，也不是法律意见。"），并在它前面加 `common.disclaimer`；打印时两句都在每页的 `thead`/`tfoot` 里（U6 的做法不变，只多一句）。
- "关于"页：显示 `common.disclaimer`。
- `planner.notGuaranteed` 改写，去掉"保证"和 `guarantee`：
  - 中文："这些结果只用于规划，不能说明出行一定安全，也不是官方结论。"
  - 英文："These results are for planning only. They do not mean a trip is safe, and they are not an official decision."
  - 现有断言这段文字的测试按新文本更新。

然后新增 `packages/i18n/test/wording-release.test.ts`，覆盖全部文案键（不再按单元分范围），步骤：

1. 展开中英两份文案为"键 → 文字"。
2. 从每条文字里去掉白名单片段（按"文字里包含该片段"匹配，去掉的是片段本身，不是整条文字）。白名单写在测试文件顶部的常量 `ALLOWED_PHRASES` 里，每一项带一行注释写来源和理由，只有三类：
   - `reports.disclaimer` 的中英全文（含 `IRCC`，U6 报告的免责句）；
   - 官方资料名称：`IRCC`、`Immigration, Refugees and Citizenship Canada`、`移民、难民和公民部`、表格编号 `IMM 5444`、`CIT 0407`、指南编号 `5445`。只允许出现在 `settings.ruleSources.*` 和 `reports.*` 的键里，其他键里出现仍报错；
   - 没有第三类以外的例外。`common.disclaimer` 本身不含禁用词，不需要白名单。
3. 对剩下的文字检查：
   - 中文不含"合格""官方认证""官方应用""保证"；
   - 英文按整词、不区分大小写，不含 `eligible`、`qualified`、`guaranteed`、`guarantee`、`officially`，不含短语 `official app`、`government app`；
   - 中英都不含 `IRCC`。
4. 断言 `common.disclaimer` 的中文等于需求原文；组件测试分别断言引导、结果说明面板、报告预览、"关于"页里出现 `common.disclaimer` 的文字。
5. 文案完整性（NFR11.10）：组件测试 `apps/web/src/app/i18nCompleteness.test.tsx` 在两种语言下依次渲染每个路由（总览、家庭、人员表单、出行、报告、设置），断言 `textContent` 里没有形如 `^[a-z]+(\.[a-zA-Z0-9]+)+$` 的文案键原样；中文界面下没有英文固定词表（`Settings`、`Trips`、`Overview` 等导航词），英文界面下没有中文字符（`/[\u4e00-\u9fff]/`，人名和白名单除外，测试数据只用英文虚构名）。

已有的分散检查保留，不删除。

## 3. 规则核实的发布检查（NFR13.9）

- `docs/rules/rules-verification.md` 改两处：
  - V1 至 V16 表加一列"规则"，由产品负责人按每条边界规则实际适用的规则填写 `PR`、`入籍` 或 `两者`（不从"官方来源"一列推导：V11 的来源是产品决定，V1、V12 等行横跨两条规则）。U8 先按当前口径填好初值，核对时可改。
  - 新增一节"规则状态"，一张表，每条规则一行：`| 规则 id | 状态 | 核对人 | 核对日期 | 来源网址 | 下次核对日期 |`。规则 id 写 `rules.ts` 里的值；状态只能是 `通过`、`不通过`、`待核实`；核对人只写角色"产品负责人"，不写真实姓名（NFR12.10）；来源网址列出这条规则依据的全部网址，用 `<br>` 分隔；下次核对日期默认是核对日期之后 6 个月。
- 新增 `packages/domain/test/rules-verification.test.ts`（node 环境，用 `node:fs` 读仓库里的这个文件，路径从测试文件位置算出）：
  - 解析"规则状态"表，规则 id 的集合必须与 `listRuleDefinitions()` 完全相同；来源网址的集合等于这条规则的 `sourceLinks`。
  - V 表"规则"一列的每个值都是 `PR`、`入籍`、`两者` 之一（只校验取值合法）。
  - 状态是 `通过` 时：`boundaryStatus` 必须是 `verified`；V 表里"规则"一列是这条规则或 `两者` 的每一行，"核对结果"是"一致"或"官方未说明"，"核对日期"是有效的 `YYYY-MM-DD`；状态表的核对日期不早于这些行里最晚的核对日期；下次核对日期晚于核对日期；`reviewedOn` 等于状态表里的核对日期。
  - 状态不是 `通过` 时：`boundaryStatus` 必须是 `pending`。
  - 所以不能只改代码不填清单，也不能填了"不一致"还标 `verified`。
- 界面不改：`pending` 时卡片上的"边界规则待核实"已存在（U4）。组件测试补一条：把规则定义换成 `verified` 时提示消失，`pending` 时出现。
- 发布说明模板（第 9 节）有"规则核实"一节，列出每条规则的状态；`待核实` 的规则写明原因。发布可以进行，提示保留。

## 4. 发布产物干净（NFR2.23）

`scripts/check-dist.mjs` 新增检查，问题都加入同一个 `problems` 列表：

- `dist` 里没有 `.map` 文件，JS 文件末尾没有 `//# sourceMappingURL=`。Vite 生产构建默认不出源码映射，`vite.config.ts` 显式写 `build.sourcemap: false` 防止以后被改。
- `dist` 里没有路径含 `e2e/`、`test-fixtures`、`__tests__` 或文件名含 `.test.` 的文件；JS 文本里没有测试夹具里的固定标记（`packages/test-fixtures` 导出一个常量 `FIXTURE_MARKER`，夹具数据的备注字段都带它，检查 `dist` 里不出现这个字符串）。
- 公开仓库前的全仓扫描：新增 `scripts/scan-repo.mjs`，对 `git ls-files` 列出的全部文件按 `scripts/lib/sensitivePatterns.mjs` 里的模式扫描（与第 8 节共用同一份模式，另加私钥头 `BEGIN` 加 `PRIVATE KEY`），列出命中的文件和行号。发布清单里只写"运行 `node scripts/scan-repo.mjs`，结果为 0 处或逐条说明"，不写模式的字面量，所以第 8 节的测试不会对清单报错。这一步由产品负责人在公开仓库前执行并记录结果，不进 `verify`（`aidlc/` 下的工作记录会有命中，脚本默认跳过 `aidlc/`、`.kiro/`，以及写有模式字面量的 `scripts/lib/sensitivePatterns.mjs` 和 `scripts/test/release-docs.test.ts`，在结果里写明跳过了哪些目录和文件）。

## 5. 依赖许可证（NFR2.24）

- 新增 `scripts/licenses.mjs`，两种用法：
  - `node scripts/licenses.mjs --write`：生成 `apps/web/src/features/settings/about/licenses.generated.json`（提交到仓库），内容是生产依赖的 `{ name, version, license }` 数组，按名称排序。
  - `node scripts/licenses.mjs --check`（加入 `npm run verify`，在 `audit:check` 之后）：重新计算，与提交的文件逐项比较，不同则失败并提示运行 `--write`；同时检查每个许可证。
- 生产依赖的判定：读 `package-lock.json`（lockfileVersion 3）的 `packages`，取路径以 `node_modules/` 开头、没有 `dev: true` 的条目；`devOptional: true` 也算开发依赖；`link: true` 的工作区条目跳过。包名取路径最后一个 `node_modules/` 之后的部分（处理作用域包）。
- 许可证判定是一个小的纯函数 `evaluateLicense(expression)`，放在 `scripts/lib/spdx.mjs`：
  - 词法：标识符、`AND`、`OR`、`WITH`、括号。`AND` 优先级高于 `OR`。
  - `OR`：任一分支通过即通过；`AND`：每个分支都通过才通过。
  - `X WITH 例外`：按 `X` 判定（例外只放宽条件）。
  - 允许清单：MIT、ISC、BSD-2-Clause、BSD-3-Clause、Apache-2.0、0BSD、MPL-2.0。
  - 失败（返回原因）：字段缺失或不是字符串、`UNLICENSED`、以 `SEE LICENSE IN` 开头、不能解析、不在清单内。
- 失败时列出包名、版本和原值，以非零状态退出。
- "关于"页读这个 JSON 渲染列表（只是数据，用 React 文本节点）。
- 测试：根 `vitest.config.ts` 新增项目 `scripts`（node 环境，`include: ['scripts/test/**/*.test.ts']`）；`scripts/test/spdx.test.ts` 覆盖要求里列出的八种输入；`scripts/test/licenses.test.ts` 用一个小的假锁文件覆盖开发依赖、`devOptional`、工作区链接和作用域包。
- CI：`.github/workflows/ci.yml` 是逐步列出每个检查的，不调用 `verify`，所以在"Audit production dependencies"之后新增一步"License check"，运行 `npm run licenses:check`（根 `package.json` 新增脚本 `licenses:check` = `node scripts/licenses.mjs --check`，`verify` 里也用这个脚本名）。
- 类型检查和 lint 覆盖 `scripts/`：
  - 新增 `scripts/tsconfig.json`（`allowJs`、`checkJs`、`noEmit`、`strict`，`include` 为 `scripts/**/*.mjs` 和 `scripts/**/*.ts`，类型用 `@types/node`）；根 `package.json` 的 `typecheck` 改为先跑各工作区，再跑 `tsc -p scripts/tsconfig.json`。`.mjs` 文件用 JSDoc 写类型。
  - `eslint.config.js` 的 `ignores` 不含 `scripts/`（已核对，现有的 `check-dist.mjs` 已在 `eslint .` 的范围内），新文件自动被检查；如果 TypeScript 规则需要类型信息，把 `scripts/tsconfig.json` 加进 `parserOptions.project` 的列表。

## 6. 托管：HTTPS 和响应头（NFR2.25）

托管还没选定，这一项只设计发布清单和说明，不写任何托管配置。

- `docs/release/hosting-checklist.md`：
  1. 网址是 `https://`；用 `curl -sI http://<网址>/` 确认返回 301 或 308 跳到 HTTPS。
  2. 托管能设响应头时，设置下面五个，用 `curl -sI https://<网址>/` 记录结果：`Content-Security-Policy: frame-ancestors 'none'`、`X-Frame-Options: DENY`、`Strict-Transport-Security: max-age=31536000`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`。响应头里的 CSP 只放 `frame-ancestors`，其余指令仍由 `index.html` 的 `meta` 标签给出，两者同时生效，互不放宽。
  3. 托管不能设响应头时（例如 GitHub Pages），发布说明写"点击劫持风险"一节：风险是什么、为什么接受（没有登录和跨站操作，数据只在本机，重置要输入确认词，恢复有确认步骤），以后换托管时再补。
- 不加 JavaScript 的防嵌入代码：`meta` 标签不支持 `frame-ancestors`，脚本方式可以被绕过，也会让 CSP 变复杂；以响应头为准。
- 选定托管之前，构建说明写明本清单暂不执行。

## 7. 隐私声明（NFR3.11）

- "关于"一节的隐私声明复用 U1 的 `privacy.*` 文案（浏览器存储不等于加密、建议开启锁屏），新增一句"备份文件包含全部记录，请当作敏感文件保管"（中英）。
- 组件测试断言三句都在。

## 8. 发布文档不写敏感信息（NFR12.10）

- 模式只写在一处：`scripts/lib/sensitivePatterns.mjs`，第 4 节的 `scan-repo.mjs` 和这里的测试共用。`docs/` 下的文件不写这些模式的字面量（发布清单只写"运行 `node scripts/scan-repo.mjs`"），所以扫描不会对文档本身报错，也不需要例外。
- 新增 `scripts/test/release-docs.test.ts`（第 5 节的 `scripts` 项目），扫描 `docs/release/` 和 `docs/rules/` 下全部文件（包括 `npm run perf` 生成的 `performance.md`），按下面的模式报错并给出文件和行号：
  - 邮箱：`[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}`；
  - `~/.ssh`、`id_ed25519`、`id_rsa`；
  - `/Users/`、`/home/`、`C:\Users\`。
- 测试里带一组不报错的例子（`@axe-core/playwright`、`playwright@1.66.1`）和一组报错的例子，先断言模式本身正确。
- `apps/web/perf/` 生成报告时只写相对路径和浏览器版本，不写机器名和用户目录。

## 9. 发布文档

`docs/release/` 下的文件：

| 文件 | 内容 | 对应 |
|---|---|---|
| `release-notes.md` | 版本号、变更、平台安装限制表、规则核实状态、性能结论和已知偏离、回滚核对结论、托管风险说明（如适用）、首屏体积 | NFR6.33、NFR6.34、NFR8.22、NFR9.7、NFR13.9、NFR2.25 |
| `build.md` | Node 版本（`.nvmrc`）、`npm ci`、`npm run build`、输出目录、两次构建比较的结果、"使用项目指定的个人 GitHub 账号" | NFR10.9、NFR12.10 |
| `release-checklist.md` | 发布前逐项打勾：`verify` 通过、跨浏览器工作流通过、性能实测、无障碍走查、兼容走查、回滚核对、规则核实、两次构建比较、公开仓库前扫描、托管清单 | 全部 |
| `hosting-checklist.md` | 第 6 节 | NFR2.25 |
| `performance.md` | `npm run perf` 生成 | NFR6.33 |
| `accessibility-walkthrough.md` | 键盘、VoiceOver、200% 缩放的步骤和结果 | NFR4.8 |
| `compatibility-walkthrough.md` | Firefox、Safari 打印多页报告；iOS 主屏幕图标 | NFR9.7、NFR9.8 |
| `rollback-check.md` | 第 13 节 | NFR8.22 |

人工走查的记录写日期、结果和"产品负责人"角色，不写真实姓名。

## 10. 性能实测（NFR6.33）

- `apps/web/perf/`：独立的 Playwright 配置 `perf.config.ts`，只跑 Chromium，`workers: 1`，在 `vite preview` 的生产构建上运行；`npm run perf` = 构建、预览、运行、写报告。不在 `verify` 和 CI 里。
- 数据：每个场景开始前用 `page.evaluate` 调用测试构建暴露的种数据入口不可行（生产构建不带测试入口），所以改用"恢复备份文件"：用 `packages/test-fixtures` 生成五种规模夹具的备份 JSON，通过设置页的恢复流程导入。这样测的是真实的生产代码路径，也顺带测 NFR6.28 和 NFR6.29。
- 计时：在应用代码的关键点放 `performance.mark` 和 `performance.measure`（例如 `resiva:overview-ready`、`resiva:compare-done`、`resiva:first-person`），名称集中在 `apps/web/src/lib/perfMarks.ts`；生产构建也保留，它们不含个人数据、不发网络请求。脚本从 `performance.getEntriesByName` 读取。每项跑 5 次取中位数。
- 降速：`page.context().newCDPSession(page)` 后 `Emulation.setCPUThrottlingRate({ rate: 4 })`，只作用在页面主线程。
- 规划 Worker 不尝试单独降速（Playwright 的 `CDPSession.send` 不能寻址扁平模式的子会话，非扁平模式的 `Target.sendMessageToTarget` 已被标为废弃，两种做法都不可靠）。改为两条路径分开测：
  - **判定路径：主线程退回路径，4 倍降速。** 场景开始前 `page.addInitScript(() => { delete window.Worker; })`，`PlannerProvider` 创建 Worker 失败后走现有的主线程退回路径（逐人计算，每人之间让出一次）。计算和渲染都在降速的主线程上，比 Worker 路径更慢，所以是保守的结果。NFR6.18、NFR6.19、NFR6.20 的通过判定都基于这条路径。
  - **参考路径：Worker 路径，主线程 4 倍降速、Worker 不降速。** 只作参考，报告里单列并标注"Worker 未降速"，不用于判定。
  - 路径核对：`PlannerProvider` 在选定路径时打一个 `performance.mark('resiva:planner-path', { detail: 'main' | 'worker' })`；脚本每次先读这个标记，路径不对时这一项记为"测量无效"，不记为通过。
  - 验证这个做法：`apps/web/perf/` 里有一条自检，在当前的 Playwright（根 `package.json` 里的 `@playwright/test`，约 1.66）上断言删掉 `Worker` 后标记是 `main`、不删时是 `worker`，并断言 `Emulation.setCPUThrottlingRate` 生效（同一段固定计算在降速后耗时至少是不降速的 2 倍）。
- 长任务（NFR6.20）：页面里用 `PerformanceObserver({ type: 'longtask' })` 收集搜索期间的长任务，报告最长一次；判定用主线程退回路径的结果（这条路径上让出最少，最容易出长任务）。
- 输出：`apps/web/perf/results.json` 和 `docs/release/performance.md`（表格列：编号、内容、目标、实测中位数、是否达到、备注）。判定规则按 `tech-stack-decisions.md` 第 1 节，包括 U5 的 1 秒和 2.5 秒、超出 20% 的处理、NFR6.13 的分页决定。

## 11. 首屏体积（NFR6.34）

- Vite 配置加 `build.manifest: true`，输出 `dist/.vite/manifest.json`。
- `check:dist` 新增：从清单里 `isEntry: true` 的块开始，沿 `imports`（静态导入，不沿 `dynamicImports`）收集全部 JS，用 `node:zlib` 的 `gzipSync` 计算合计大小，超过 300 kB（307,200 字节）时失败；通过时输出合计值，发布说明引用。
- `.vite/` 目录不需要进预缓存：`workbox.globPatterns` 不匹配 `.json`，`check:dist` 的预缓存检查也只看那几个扩展名，所以不受影响；但为了不随站点发布，`check:dist` 读完后不删除它，托管清单写明不发布 `dist/.vite/`。（如果托管直接发布 `dist`，清单文件会被公开，内容只是文件名映射，没有敏感信息，可以接受。）
- 拆分：先测。主块超过 500 kB 时，把出行页里的规划标签、导入对话框、日历标签各自改为 `React.lazy`，并检查 `packages/i18n` 是否把两种语言都打进了主块（如果是，第二种语言改为按需加载，首次切换语言时加载）。改完仍超过 500 kB 时接受 Vite 的提示，记入发布说明；300 kB gzip 是硬性上限。

## 12. 安装图标（NFR9.8）

- `apps/web/public/icons/` 新增 `icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon.png`（180 × 180）。用一次性的手动步骤从 `icon.svg` 导出（`build.md` 写明步骤，例如用浏览器打开 SVG 后截图或用系统自带工具），提交到仓库；不加图片处理依赖。maskable 图标在中间 80% 的安全区内放图形。
- `vite.config.ts` 的清单 `icons` 改为：SVG（`any`）、192 PNG（`any`）、512 PNG（`any`）、maskable 512 PNG（`maskable`）；去掉 SVG 的 `maskable` 一项。`index.html` 加 `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">`。
- `check:dist` 新增：读 `dist/manifest.webmanifest`，每个 `icons[].src` 对应的文件存在、在预缓存清单里、PNG 文件头正确且宽高与 `sizes` 一致（读 PNG 的 IHDR 块，不加依赖）；`index.html` 的 `apple-touch-icon` 文件存在且是 180 × 180。
- 端到端（Chromium）：打开首页后用 CDP 的 `Page.getAppManifest` 断言没有错误，并请求每个图标返回 200。

## 13. 真实浏览器的回滚核对（NFR8.22）

- 核对用两份构建：当前提交的构建（版本 4）和 U7 时的构建（提交 `08b5505`，版本 3），以及一份 U4 时的构建（提交 `92fbb78`，版本 2，用于 U5 的回滚）。`docs/release/rollback-check.md` 写明用 `git worktree` 检出旧提交、分别构建、用不同端口预览。
- 同源要求：IndexedDB 按源隔离，三份构建必须用同一个源才能打开同一个库，所以依次在同一端口（4173）上停一个、起一个。
- 保留数据、避开 Service Worker：
  - 每种浏览器用 `launchPersistentContext(<用户数据目录>, { serviceWorkers: 'block' })`，用户数据目录放在 `.tmp/rollback/<浏览器>/`（`.gitignore` 忽略 `.tmp/`），整个核对过程中不关闭、不新建，所以 IndexedDB 在换构建之间保留。
  - `serviceWorkers: 'block'` 让页面不注册 Service Worker，每次导航都从当前运行的预览服务器取文件，不会拿到上一份构建的预缓存文件。换构建后先 `page.reload()`。
  - 每步开始先核对实际运行的构建：读页面里 `script[type="module"]` 的 `src`，与这份构建 `dist/index.html` 里的入口文件名（带内容哈希）比较，不同就停止并报错，不继续后面的断言。
  - 这样核对的是数据格式的回滚，不是 Service Worker 的更新过程（线上回滚时，用户要等新的 Service Worker 生效后才拿到旧构建，U1 的 `registerType: 'prompt'` 行为不变）。记录里写明这一点。
- 升级失败不改生产代码：在版本 4 的构建打开版本 3 的库之前，用 `page.addInitScript` 包装 `IDBDatabase.prototype.createObjectStore`，名称为 `restorePoints` 时抛出错误。版本 4 的升级要新建这张表，抛错让 `versionchange` 事务中止，Dexie 打开失败，应用显示存储错误页。之后去掉包装（新开一个页面，不加这个脚本）用版本 3 的构建打开，数据与之前相同。生产代码和 `check:dist` 都不需要任何开关。
- 步骤（Chromium、Firefox、WebKit 各一次，脚本 `apps/web/perf/rollback.spec.ts` 自动执行，结果写进记录）：
  1. 新构建上恢复家庭基准备份，建一个恢复点；换旧构建（版本 3）打开：页面正常，人员和出行可读写；换回新构建：恢复点列表完好。
  2. 升级失败：先用版本 3 的构建建一个新库（另一个用户数据目录），再按上面的办法让版本 4 的升级失败，断言显示存储错误页；再用版本 3 的构建打开，数据与之前相同。
  3. U5：版本 3 的库用版本 2 的构建打开，删除一个有计划的人；换回新构建，"计划"标签显示"有 N 条计划无法读取"。
- 任一步与 fake-indexeddb 上的结论不同，在记录和发布说明里写明影响和处理办法。产品负责人看过后签字（写日期和角色）。

## 14. 构建可重复（NFR10.9）

- 新增 `scripts/compare-builds.mjs`：在仓库下的 `.tmp/build-a`、`.tmp/build-b`（`.gitignore` 忽略 `.tmp/`）用 `git worktree add` 检出当前提交两次，各自 `npm ci` 和 `npm run build`，然后比较两个 `apps/web/dist` 的文件清单和每个文件的 SHA-256。完全相同时通过；不同时列出文件，退出码非零。结束时删除两个工作树。
- 发布前手动运行，结果写进 `build.md`。不放进 `verify`（太慢）。
- 已知可能的差异来源：Workbox 生成的 `sw.js` 里的 `revision` 是内容哈希，应当稳定；如果出现差异，在 `build.md` 写明原因，按要求不允许差异，修复后再发布。

## 15. 版本号、无障碍、窄屏和覆盖率（NFR4.8、NFR5.8、NFR9.7、NFR14.8）

- 版本号：`vite.config.ts` 用 `define: { __APP_VERSION__: JSON.stringify(rootPackage.version) }`（`node:fs` 读根 `package.json`）；`apps/web/src/lib/appVersion.ts` 改为导出这个值；`vite-env.d.ts` 声明类型；Vitest 配置同样 `define`，测试断言 `appVersion` 等于根 `package.json` 的版本。
- 无障碍：新增 `apps/web/e2e/release-a11y.spec.ts`，遍历全部路由和每个对话框（打开后扫描），axe 无 `serious` 和 `critical`；人工走查按第 9 节记录。
- 窄屏：同一个文件在 360 px 下遍历全部路由，复用已有的横向滚动和触摸目标助手；补 U2 人员详情的触摸目标检查。
- 安装和离线：`apps/web/e2e/install-offline.spec.ts` 覆盖 PRD T-23（断网后新建人员、录入出行、看总览）和 T-25（不支持 `beforeinstallprompt` 时显示文字说明；模拟事件时显示安装按钮，`appinstalled` 后隐藏）。
- 覆盖率阈值不变（全局 80%，`packages/domain/src` 95%）；新增的 `scripts/` 项目不纳入覆盖率统计（`coverage.include` 不变），由它自己的测试保证。

## Sources

- `construction/u8-release/nfr-requirements/security-requirements.md`
- `construction/u8-release/nfr-requirements/tech-stack-decisions.md`
- `inception/contract-design/contract-summary.md`：C2、C7
- 源码：`apps/web/vite.config.ts`、`apps/web/src/app/AppShell.tsx`、`scripts/check-dist.mjs`、`packages/domain/src/engine/rules.ts`、`docs/rules/rules-verification.md`、`vitest.config.ts`、根 `package.json`
- U4、U5、U6 的 `code-generation/code-summary.md`（规则核实、回滚、体积）

## Assumptions & Open Questions

None.
