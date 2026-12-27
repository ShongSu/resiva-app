# U8 u8-release — 代码生成计划

## Summary
- Builds: 设置里的"规则来源""安装""关于"三节；统一的免责整句和文案检查；PNG 安装图标和版本号注入；构建产物、许可证、首屏体积和发布文档的检查；发布前的性能实测、真实浏览器回滚核对、两次构建比较脚本；发布文档。
- Touches: `apps/web/src/`（设置三节、`components/OfficialLink.tsx`、免责句位置、性能标记）、`apps/web/vite.config.ts`、`apps/web/index.html`、`apps/web/public/icons/`、`apps/web/e2e/`、`apps/web/perf/`（新）、`packages/i18n/src/`、`scripts/`（新脚本、`lib/`、`test/`、`tsconfig.json`）、`vitest.config.ts`、`eslint.config.js`、根 `package.json`、`.github/workflows/ci.yml`、`docs/rules/rules-verification.md`、`docs/release/`（新）。
- Tests: 约 95 个：脚本单元测试（SPDX、许可证、构建检查函数、敏感模式）约 40 个；文案和规则状态测试约 12 个；组件测试（三节、官方链接、免责句、文案完整性、版本号）约 30 个；端到端（全路由 axe 和 360 px、离线、安装、图标）约 12 个；另有性能、回滚、构建比较三个本机脚本各跑一次。

## 依据
- 单元定义：`inception/units-generation/unit-of-work.md` 的 U8；故事 US8.2、US8.3、US8.4（AC8.2.1、AC8.2.2、AC8.3.1、AC8.4.1、AC8.4.2）；需求 FR20.1、FR21.1、FR21.2，PRD T-23、T-25。
- 非功能需求：`construction/u8-release/nfr-requirements/security-requirements.md`、`tech-stack-decisions.md`（性能实测清单第 1 节）。
- 非功能设计：`construction/u8-release/nfr-design/security-design.md` 第 1 至 15 节。
- 基础设施设计：`construction/u8-release/infrastructure-design/`（CI 新步骤、本机脚本、临时目录、发布流程）。
- 契约：`inception/contract-design/contract-summary.md`（C2 `listRuleDefinitions`、C7 备份格式）。本单元不改契约。
- Testing Contract：test-after，标准策略，80% 行覆盖率（`packages/domain/src` 95%），CI 中运行。

## 前几个阶段审阅留下、在本计划中定下的做法
| 来源 | 问题 | 本计划的做法 |
|---|---|---|
| NFR 需求审阅（Major） | 性能清单不全，U5 目标不明 | Step 15 按 `tech-stack-decisions.md` 第 1 节的 26 项逐项测；U5 以 1 秒为准，1 至 2.5 秒记为已知偏离 |
| NFR 需求审阅（Major） | 回滚、图标、体积 | Step 16（回滚）、Step 2（PNG 图标）、Step 5 和 Step 6（体积检查和拆分） |
| NFR 需求审阅（Major） | HTTPS 和响应头 | Step 18 的 `hosting-checklist.md`，托管选定后执行 |
| NFR 需求审阅（Major） | 规则核实 | Step 11：规则状态表和一致性测试；`boundaryStatus` 保持 `pending`，由产品负责人核实后改 |
| NFR 设计审阅（Major） | 回滚时 Service Worker 和 IndexedDB | 持久化上下文、`serviceWorkers: 'block'`、每步核对入口文件名 |
| NFR 设计审阅（Major） | Worker 无法降速 | 删掉 `window.Worker` 走主线程退回路径作判定；Worker 路径只作参考；`resiva:planner-path` 标记核对路径 |
| NFR 设计审阅（Major） | 白名单与现有文案不符 | Step 8：新增 `common.disclaimer`，删引导旧免责键，改写 `planner.notGuaranteed` |
| NFR 设计审阅（Minor） | 升级失败开关、链接机制、ESLint 数组、扫描自命中 | 包装 `createObjectStore` 注入失败，不改生产代码；复用 `isOfficialUrl` 和 `OfficialLink`；选择器并入已有数组；`scan-repo.mjs` 跳过模式文件 |
| 基础设施审阅（Major） | 干净工作区检查与写文档冲突 | 本机脚本的检查忽略 `docs/release/` 和 `.tmp/` |
| 基础设施审阅（Major） | 家人自用要等托管 | 发布清单单列"选定免费托管"，写明在那之前只能本机试用 |
| 基础设施审阅（Minor） | `.tmp/` 被 lint 和格式检查扫到 | `eslint.config.js` 的 `ignores` 和 `.prettierignore` 加 `.tmp/**` |

## 与设计的两处小差异
| 设计 | 本计划 | 原因 |
|---|---|---|
| security-design 第 4 节：`packages/test-fixtures` 导出 `FIXTURE_MARKER`，夹具备注都带它 | `check:dist` 在 JS 里搜索夹具专用的虚构名字（`Test Mom`、`Test Dad` 等，列在 `scripts/lib/fixtureSentinels.mjs`）和路径片段 `test-fixtures` | 给夹具加标记要改 U1 至 U7 的夹具和断言备注的测试；虚构名字在应用代码里不会出现，效果相同。`packages/domain/test/fixtureSentinels.test.ts` 断言这些名字确实在夹具里 |
| infrastructure-specification 第 4 节：`.gitignore` 新增 `.tmp/` 和 `apps/web/perf/results.json` | 不改 `.gitignore`（它是这个项目原有的文件）。脚本创建 `.tmp/` 时在里面写一个内容为 `*` 的 `.gitignore`；性能原始结果写到 `.tmp/perf/results.json` | 效果相同，不碰原有文件 |

## 实施步骤
每一层先实现，再写这一层的测试并运行，通过后进入下一层（Testing Contract：test-after）。

- [x] **Step 1 — 测试运行环境确认**
  - 运行 `unit-test-instructions.md` 的起点命令，确认现有测试全部通过，作为起点。记下现有的已知不稳定用例（U4 `OverviewPage.test.tsx` 的"follows today by default"），只重跑，不修改。

- [x] **Step 2 — 构建配置：版本号和安装图标（实现）**（US8.2、FR20.1、NFR9.8）
  - `apps/web/vite.config.ts`：
    - `define: { __APP_VERSION__: JSON.stringify(<根 package.json 的 version>) }`，用 `node:fs` 读取；
    - `build.sourcemap: false`、`build.manifest: true`；
    - 清单 `icons` 改为：`/icons/icon.svg`（`any`）、`/icons/icon-192.png`（192x192，`any`）、`/icons/icon-512.png`（512x512，`any`）、`/icons/icon-maskable-512.png`（512x512，`maskable`）；去掉 SVG 的 `maskable` 项。CSP 插件和 Workbox 设置不改。
  - `apps/web/index.html`：加 `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">`。
  - `apps/web/src/lib/appVersion.ts`：导出 `__APP_VERSION__`；`apps/web/src/vite-env.d.ts` 声明 `declare const __APP_VERSION__: string`；根 `vitest.config.ts` 同样 `define`。
  - 新增 `scripts/render-icons.mjs`：用已有的开发依赖 Playwright 的 Chromium 打开 `apps/web/public/icons/icon.svg`，按 192、512、180 截图为 PNG；maskable 版本在主题色 `#0f766e` 背景上把图形缩到中间 80%。运行一次，生成的四个 PNG 提交到 `apps/web/public/icons/`。`docs/release/build.md` 写明需要重画图标时运行它。

- [x] **Step 3 — 脚本的测试和检查环境（配置）**
  - 根 `vitest.config.ts` 新增项目 `scripts`：node 环境，`include: ['scripts/test/**/*.test.ts']`。`coverage.include` 和阈值不改。
  - 新增 `scripts/tsconfig.json`：`allowJs`、`checkJs`、`noEmit`、`strict`，`include` 为 `scripts/**/*.mjs`、`scripts/**/*.ts`，类型 `node`。根 `package.json` 的 `typecheck` 改为各工作区之后再跑 `tsc -p scripts/tsconfig.json`。现有 `check-dist.mjs`、`audit-check.mjs` 按需补 JSDoc，使类型检查通过。
  - `eslint.config.js`：`ignores` 加 `.tmp/**`；如果 TypeScript 规则需要类型信息，把 `scripts/tsconfig.json` 加进 `parserOptions.project`。`.prettierignore` 加 `.tmp/`。

- [x] **Step 4 — 构建产物检查函数（实现）**（NFR2.23、NFR6.34、NFR9.8）
  - 新增 `scripts/lib/distChecks.mjs`，纯函数，输入是文件列表和文件内容，输出问题列表：
    - `findSourceMaps(files, readText)`：`.map` 文件和 JS 末尾的 `//# sourceMappingURL=`；
    - `findTestData(files, readText, sentinels)`：路径含 `e2e/`、`test-fixtures`、`__tests__`、`.test.` 的文件，JS 里出现夹具虚构名字；
    - `readPngSize(buffer)`：校验 PNG 签名，读 IHDR 的宽高；
    - `checkManifestIcons(manifest, files, precached, readBuffer)`：每个图标文件存在、在预缓存清单里、PNG 宽高与 `sizes` 一致；`apple-touch-icon` 是 180x180；
    - `entryJsGzipBytes(viteManifest, readBuffer)`：从 `isEntry: true` 的块沿 `imports` 收集 JS（不沿 `dynamicImports`），`gzipSync` 后合计。
  - `scripts/lib/fixtureSentinels.mjs`：夹具专用的虚构名字列表。
  - `scripts/check-dist.mjs`：调用上面的函数；首屏 JS gzip 超过 307,200 字节时失败；通过时输出合计值。已有检查不改。

- [x] **Step 5 — 构建产物检查（测试）**
  - `scripts/test/distChecks.test.ts`：每个函数的通过和失败情况（有 `.map`、有 `sourceMappingURL`、路径含 `e2e/`、JS 含虚构名字、PNG 签名错误、宽高不符、图标不在预缓存里、缺 `apple-touch-icon`、入口只沿静态导入、gzip 合计超限和不超限）。约 14 个。
  - `packages/domain/test/fixtureSentinels.test.ts`（`packages/test-fixtures` 没有自己的 Vitest 项目）：`fixtureSentinels.mjs` 里的每个名字至少在一个夹具里出现。
  - 运行 `npm run build` 和 `npm run check:dist`，记下首屏 gzip 合计和主块未压缩大小。

- [x] **Step 6 — 首屏体积（按 Step 5 的结果执行）**（NFR6.34）
  - 主块超过 500 kB 时：把出行页里的规划标签、CSV 导入对话框、日历标签各自改为 `React.lazy`（加 `Suspense` 和现有的加载提示）；检查 `packages/i18n` 是否把两种语言都打进主块，是的话第二种语言改为首次切换时按需加载（启动时只加载当前语言）。
  - 改完重跑构建和 `check:dist`。仍超过 500 kB 时接受 Vite 的提示，数值写进 `code-summary.md` 和发布说明；首屏 gzip 超过 300 kB 时本步不算完成，停止并报告。
  - 有改动时，补对应的组件测试（标签懒加载后仍能打开，语言切换后文字正确）。

- [x] **Step 7 — 依赖许可证（实现和测试）**（NFR2.24）
  - `scripts/lib/spdx.mjs`：`evaluateLicense(expression, allowList)`，词法（标识符、`AND`、`OR`、`WITH`、括号），`AND` 优先于 `OR`，`X WITH 例外` 按 `X` 判定；返回通过或失败原因（缺失、不是字符串、`UNLICENSED`、`SEE LICENSE IN`、不能解析、不在清单内）。
  - `scripts/licenses.mjs`：`--write` 生成 `apps/web/src/features/settings/about/licenses.generated.json`（生产依赖的 `{ name, version, license }`，按名称排序）；`--check` 重新计算并与提交的文件比较，检查每个许可证。生产依赖：`packages` 里路径以 `node_modules/` 开头、没有 `dev` 和 `devOptional` 的条目，跳过 `link: true`，包名取最后一个 `node_modules/` 之后的部分。
  - 根 `package.json` 新增 `licenses:check`；`verify` 在 `audit:check` 之后加 `npm run licenses:check`。`.github/workflows/ci.yml` 在"Audit production dependencies"之后加一步"License check"。
  - 运行 `--write` 生成 JSON 并提交。
  - 测试：`scripts/test/spdx.test.ts`（单个许可、`MIT OR CC0-1.0`、`MIT AND CC-BY-4.0`、带括号、`WITH`、缺字段、`UNLICENSED`、`SEE LICENSE IN LICENSE`、不能解析的字符串）约 10 个；`scripts/test/licenses.test.ts`（假锁文件：开发依赖、`devOptional`、工作区链接、作用域包、生成和比较）约 6 个。

- [x] **Step 8 — 中英文案（实现和测试）**（FR21.1、FR21.2、US8.4、NFR13.8、NFR11.10、NFR3.11）
  - 新增 `common.disclaimer`：中文"Resiva 是独立的规划工具，不是政府服务，也不提供法律意见；结果仅供参考。"，英文"Resiva is an independent planning tool. It is not a government service and does not give legal advice. Results are for reference only."
  - 删除引导页的旧免责键（中文"独立规划工具，不是政府服务，不提供法律意见。"）。
  - 改写 `planner.notGuaranteed`：中文"这些结果只用于规划，不能说明出行一定安全，也不是官方结论。"，英文"These results are for planning only. They do not mean a trip is safe, and they are not an official decision."
  - 新增 `settings.ruleSources.*`（标题、规则名称、版本、核对日期、边界规则状态、官方来源）、`settings.install.*`（标题、安装按钮、已安装、iOS Safari 说明、Firefox 电脑版说明、其他浏览器说明、"不安装也能正常使用"）、`settings.about.*`（标题、版本、隐私声明第三句"备份文件包含全部记录，请当作敏感文件保管"、开源许可标题和说明）。
  - 测试：
    - `packages/i18n/test/wording-release.test.ts`：按 security-design 第 2 节的四步，白名单只有 `reports.disclaimer` 全文和官方资料名称（只允许在 `settings.ruleSources.*` 和 `reports.*`）；断言 `common.disclaimer` 中文等于需求原文。约 6 个。
    - 现有断言旧文本的测试按新文本更新（引导免责、`notGuaranteed`），在 `code-summary.md` 列出。
    - 键一致性测试（已有）照常通过。

- [x] **Step 9 — 网页应用：链接、三节设置、免责句位置、性能标记（实现）**（US8.2、US8.4、FR20.1、FR21.1、FR21.2、NFR1.9）
  - `OfficialLink` 移到 `apps/web/src/components/OfficialLink.tsx`；`features/overview/ruleParts.tsx` 改为重新导出，现有调用点不改。
  - `eslint.config.js`：把匹配 JSX `target="_blank"` 的选择器并入 `apps/web/src/**` 已有的 `no-restricted-syntax` 数组；`OfficialLink.tsx` 的例外块原样带上已有选择器，只去掉这一条。
  - `features/settings/RuleSourcesSection.tsx`（新）：`listRuleDefinitions()` 的每条规则显示名称、版本、`reviewedOn`、`boundaryStatus`（"边界规则待核实"或"已核实"），每个来源链接用 `OfficialLink`，链接旁写核对日期（AC8.4.2）。
  - `features/settings/useInstallPrompt.ts`（新）：监听 `beforeinstallprompt`（`preventDefault` 后保存事件）和 `appinstalled`；`display-mode: standalone` 时视为已安装。`features/settings/InstallSection.tsx`（新）：有事件时显示安装按钮，点击调用 `prompt()`；已安装时显示"已安装"；否则按浏览器显示文字说明（iOS Safari 用分享菜单、Firefox 电脑版不支持、其他浏览器的菜单），并写"不安装也能正常使用"（AC8.2.2）。浏览器判断只读 `navigator.userAgent` 和 `matchMedia`，不发请求。
  - `features/settings/about/AboutSection.tsx`（新）：版本号（`appVersion`）、`common.disclaimer`、隐私声明三句（复用 U1 的 `privacy.*` 两句加新的第三句）、开源许可列表（读 `licenses.generated.json`，React 文本节点）。
  - `SettingsPage.tsx`：在 `PrivacySection` 之后依次加三节。
  - 免责句位置：引导页改用 `common.disclaimer`；总览"这是怎么算的"面板底部显示 `common.disclaimer`；报告预览和打印的 `thead`/`tfoot` 在 `reports.disclaimer` 前加 `common.disclaimer`。
  - `lib/perfMarks.ts`（新）：标记名常量和 `mark(name, detail?)`（`performance.mark` 不可用时什么都不做）。打点：总览结果出现（`resiva:overview-ready`）、出行列表出现、人员详情出现、对比第一个人和全部结果、规划路径（`resiva:planner-path`，`detail` 为 `main` 或 `worker`，在 `PlannerProvider` 选定路径时）、导入预览出现、恢复预览出现、报告预览出现、日历网格更新。标记不含个人数据。

- [x] **Step 10 — 网页应用（测试）**
  - `components/OfficialLink.test.tsx`：白名单网址渲染并带 `rel`；非白名单、非 https、带端口时不渲染。约 4 个。
  - 三节的组件测试：
    - 规则来源：两条规则、版本、核对日期、待核实状态、每个链接 `rel` 且 `isOfficialUrl` 为真、链接旁有核对日期；
    - 安装：模拟 `beforeinstallprompt` 时显示按钮、点击调用 `prompt`、`appinstalled` 后显示已安装；iOS Safari、Firefox 电脑版、其他浏览器各自的说明；
    - 关于：版本号等于根 `package.json`、免责整句、隐私三句、许可列表来自 JSON；
    - 两种语言各渲染一次，无文案键原样，axe 无问题。约 14 个。
  - ESLint 守卫测试（`lib/eslintGuards.test.ts` 增加）：普通组件里写 `target="_blank"` 报错，`OfficialLink.tsx` 不报错。约 2 个。
  - 免责句位置：引导、结果说明面板、报告预览各断言出现 `common.disclaimer`。约 3 个。
  - `app/i18nCompleteness.test.tsx`（新）：两种语言下渲染总览、家庭、人员表单、出行、报告、设置，断言无 `^[a-z]+(\.[a-zA-Z0-9]+)+$` 形状的文字；中文界面无英文导航词，英文界面无中文字符（测试数据只用英文虚构名）。约 4 个。
  - `lib/perfMarks.test.ts`：没有 `performance.mark` 时不报错；`PlannerProvider` 在主线程退回时打 `main` 标记。约 3 个。
  - 运行 web 项目的测试，全部通过。

- [x] **Step 11 — 规则核实清单和一致性测试**（NFR13.9）
  - `docs/rules/rules-verification.md`：
    - V1 至 V16 表加"规则"列，按当前口径填初值（`PR`、`入籍` 或 `两者`）；
    - 新增"规则状态"表：`| 规则 id | 状态 | 核对人 | 核对日期 | 来源网址 | 下次核对日期 |`，两行，状态都是 `待核实`，来源网址等于各自的 `sourceLinks`，核对人、日期留空。
  - `packages/domain/test/rules-verification.test.ts`（新）：按 security-design 第 3 节的规则：id 集合、来源网址集合、"规则"列取值、`通过` 时的全部条件、非 `通过` 时为 `pending`。另用内存里的几份假表格测试解析和每条失败条件。约 8 个。

- [x] **Step 12 — 敏感模式和全仓扫描（实现和测试）**（NFR12.10、NFR2.23）
  - `scripts/lib/sensitivePatterns.mjs`：邮箱 `[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}`、`~/.ssh`、`id_ed25519`、`id_rsa`、`/Users/`、`/home/`、`C:\Users\`、私钥头。
  - `scripts/scan-repo.mjs`：对 `git ls-files` 的文件扫描，跳过 `aidlc/`、`.kiro/`、`scripts/lib/sensitivePatterns.mjs`、`scripts/test/release-docs.test.ts`，输出命中和跳过列表。
  - `scripts/test/release-docs.test.ts`：先断言模式本身（`@axe-core/playwright`、`playwright@1.66.1` 不命中；邮箱、`/Users/x` 命中），再扫描 `docs/release/` 和 `docs/rules/` 下全部文件。约 5 个。

- [x] **Step 13 — 端到端（实现和运行）**（US8.2、US8.3、NFR4.8、NFR5.8、NFR14.8，PRD T-23、T-25）
  - `apps/web/e2e/release-a11y.spec.ts`：遍历全部路由，并依次打开每个对话框（出行表单、"改谁"、删除确认、导入、恢复、重置、计划表单、转为实际），axe 无 `serious` 和 `critical`；360 px 下每个路由无横向滚动、交互元素不小于 44 × 44 px；U2 人员详情的触摸目标。
  - `apps/web/e2e/install-offline.spec.ts`：
    - T-23：首次加载后断网，新建人员、录入出行、刷新，数据仍在，总览重新计算；断网下导出 CSV 和打开报告（AC8.3.2）；
    - T-25：没有 `beforeinstallprompt` 时显示文字说明；注入事件时显示安装按钮，派发 `appinstalled` 后隐藏；
    - 清单：用 CDP 的 `Page.getAppManifest` 断言没有错误，每个图标请求返回 200；
    - 设置三节的请求记录里没有跨源请求。
  - 运行 `npm run build`、`npm run check:dist` 和这两个文件（Chromium 两种视口）。

- [x] **Step 14 — 性能实测工具（实现）**（NFR6.33）
  - `apps/web/perf/perf.config.ts`：只 Chromium，`workers: 1`，`webServer` 运行 `vite preview`；`playwright.config.ts` 的 `testDir` 不变，所以不进 CI。
  - `apps/web/perf/fixtures.ts`：用 `packages/test-fixtures` 和备份格式（C7）生成五种规模的备份 JSON（单人、出行页基准、家庭基准、计划基准，导入基准另有 5,000 行 CSV），写到 `.tmp/perf/`。
  - `apps/web/perf/helpers.ts`：CDP 4 倍降速；`addInitScript` 删除 `window.Worker`；通过设置页的恢复流程导入夹具；读 `performance` 标记和 `longtask`；5 次取中位数。
  - `apps/web/perf/selfcheck.spec.ts`：降速生效（同一段计算降速后至少 2 倍耗时）；删掉 `Worker` 时路径标记是 `main`，不删时是 `worker`。
  - `apps/web/perf/scenarios.spec.ts`：第 1 节的 26 项，判定项用主线程退回路径，NFR6.18 另测 Worker 参考路径。
  - `apps/web/perf/report.ts`：写 `.tmp/perf/results.json` 和 `docs/release/performance.md`（编号、内容、目标、中位数、是否达到、备注；U5 的三档判定；超出 20% 的标记；NFR6.13 的分页结论）。只写相对路径、浏览器和 Playwright 版本。
  - 根 `package.json` 新增 `perf`：构建后运行 `playwright test --config apps/web/perf/perf.config.ts`。脚本开始时检查 `git status --porcelain`，忽略 `docs/release/` 和 `.tmp/`。

- [x] **Step 15 — 性能实测（运行一次）**
  - 运行 `npm run perf`，生成 `docs/release/performance.md`。
  - 结果写进 `code-summary.md`。本步不为达标改代码：没达到的项按 `monitoring-design.md` 第 2 节分类（已知偏离、需要优化、NFR6.13 是否要分页），交给产品负责人决定；需要改代码的作为后续工作列出。

- [x] **Step 16 — 真实浏览器回滚核对（实现和运行）**（NFR8.22）
  - `apps/web/perf/rollback.spec.ts`：按 security-design 第 13 节：`launchPersistentContext(.tmp/rollback/<浏览器>, { serviceWorkers: 'block' })`；每步先比较页面入口脚本文件名与目标构建的 `dist/index.html`；三步（版本 4 用版本 3 打开再回来；`createObjectStore('restorePoints')` 抛错让版本 4 升级失败，再用版本 3 打开；版本 3 用版本 2 打开删人，再用新构建看"无法读取"计数）。
  - `scripts/rollback-check.mjs`：检查工作区（同上忽略规则）；`git worktree add` 检出 `92fbb78` 和 `08b5505` 到 `.tmp/rollback-builds/`，各自 `npm ci` 加 `npm run build`；构建当前提交；依次在端口 4173 上起停 `vite preview`，按浏览器运行 `rollback.spec.ts`；结束时删除工作树。根 `package.json` 新增 `rollback-check`。
  - 在本机已安装的浏览器上运行一次（至少 Chromium；Firefox 和 WebKit 已安装时一起），结果写进 `docs/release/rollback-check.md`；没有运行的浏览器在记录和 `code-summary.md` 里写明。

- [x] **Step 16a — 孤立的计划参与记录（修复，产品负责人在 Step 16 后要求）**（NFR8.22、U5 回滚说明）
  - 起因：Step 16 第 3 步实测，回滚到版本 2 期间删除人员后，新构建不提示，只属于被删人员的计划谁都看不到。
  - `packages/persistence` 的计划读取（`listPlannedTrips` 及其调用的读取）：没有对应人员的参与记录跳过，计入现有的"无法读取"计数；参与记录全部被跳过的计划也计入，不在列表里出现。不改数据格式，不删除任何记录。
  - 存储测试：库里有一条指向不存在人员的参与记录（共享计划和只属于这个人的计划各一条），列表跳过并计数，其他数据不变。
  - 重跑 `rollback-check`（Chromium），第 3 步通过，更新 `docs/release/rollback-check.md`。

- [x] **Step 17 — 两次构建比较（实现和运行）**（NFR10.9）
  - `scripts/compare-builds.mjs`：在 `.tmp/build-a`、`.tmp/build-b` 用 `git worktree add` 检出当前提交，各自 `npm ci` 和 `npm run build`，比较 `apps/web/dist` 全部文件（包括 `.vite/manifest.json`）的清单和 SHA-256，不设例外；结束时删除工作树。
  - `scripts/lib/compareDirs.mjs` 的比较函数有单元测试（相同、多文件、少文件、内容不同）。约 4 个。
  - 运行一次，结果写进 `docs/release/build.md`；有差异时找出原因写明，本步不算完成，停止并报告。

- [x] **Step 18 — 发布文档**（unit-of-work U8、NFR2.25、NFR9.7）
  - `docs/release/`：`release-notes.md`（版本 0.1.0 草稿：功能清单、平台安装限制表、规则核实状态"两条都待核实"、性能结论和已知偏离、回滚结论、首屏体积、托管风险说明的占位）、`build.md`、`release-checklist.md`（含"选定免费托管"一项和家人自用的前提）、`hosting-checklist.md`、`accessibility-walkthrough.md` 和 `compatibility-walkthrough.md`（步骤和空的结果表，由产品负责人填写）、`rollback-check.md`、`performance.md`。
  - 文档里不写邮箱、密钥文件名和个人路径；发布清单只写"运行 `node scripts/scan-repo.mjs`"。运行 `release-docs.test.ts` 确认通过。

- [x] **Step 19 — 全部检查**
  - 运行 `npm run verify`（格式、lint、类型、覆盖率、漏洞、许可证、构建、构建产物检查、端到端），全部通过；记下总耗时。已知不稳定用例失败时只重跑。
  - 运行 `node scripts/scan-repo.mjs`，结果写进 `code-summary.md`。

- [x] **Step 20 — 代码摘要**
  - `code-summary.md`：如何运行、新增和修改的文件、与设计的差异、写了但没运行的测试（Firefox 和 WebKit 的端到端由每周工作流运行；没装的浏览器上的回滚核对）、性能结果和待决定项、首屏体积、`scan-repo` 结果、留给发布流程的人工事项（规则核实、无障碍和兼容走查、选定托管）。
  - `source-manifest.json` 和 `traceability.json` 由主持流程的一方在构建结束后写。

## 故事和需求对应
| 步骤 | 故事和需求 |
|---|---|
| Step 2 | US8.2（AC8.2.1）、FR20.1、NFR9.8 |
| Step 4 至 6 | NFR2.23、NFR6.34、NFR9.8 |
| Step 7 | NFR2.24 |
| Step 8 | US8.4（AC8.4.1）、FR21.1、NFR13.8、NFR11.10、NFR3.11 |
| Step 9、10 | US8.2（AC8.2.1、AC8.2.2）、US8.4（AC8.4.1、AC8.4.2）、FR20.1、FR21.1、FR21.2、NFR1.9、NFR3.11、NFR11.10 |
| Step 11 | NFR13.9 |
| Step 12 | NFR12.10、NFR2.23 |
| Step 13 | US8.2、US8.3（AC8.3.1、AC8.3.2）、NFR4.8、NFR5.8、NFR14.8，PRD T-23、T-25 |
| Step 14、15 | NFR6.33（含 NFR6.1、6.2、6.6、6.7、6.9、6.10、6.13 至 6.20、6.22 至 6.32、NFR7.1） |
| Step 16 | NFR8.22 |
| Step 17 | NFR10.9 |
| Step 18 | unit-of-work U8 的发布说明、构建说明、规则核对清单；NFR2.25、NFR9.7 |

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "team",
  "ordering": "每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。",
  "scope": "mvp",
  "test_strategy": "standard",
  "project_type": "greenfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    },
    {
      "layer": "team",
      "text": "- **Methodology**: test-after\n- **Ordering**: 每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。\n- **Methodology evidence**: 访谈 Q4 选择 A：所有层都先写代码再写测试，计算规则也一样。\n- 覆盖率：统一要求代码行覆盖率不低于 80%，由 CI 检查；低于 80% 时 CI 失败（访谈 Q5）。\n- 计算规则必须有黄金测试，对照 IRCC 官方示例（CIT 0407）和 IRCC 在线计算器的结果核对（PRD 第 10 节、第 12 节）。这些测试照样要写，只是在实现之后写。\n- 测试只用虚构人物；评估日期、记录覆盖区间和身份日期在测试里写死，不依赖系统当天日期（PRD 第 10 节）。\n- 工具：Vitest 做单元和规则测试，React Testing Library 做组件测试，Playwright 做端到端和离线测试（PRD 第 8 节）。\n- 测试的数量和种类另由工作流的测试策略设定；上面的要求只增不减。"
    }
  ],
  "obligations": {
    "strategy": "standard",
    "strategy_volume": [
      "Five to eight tests per component.",
      "Unit tests plus integration tests for key boundaries.",
      "Add E2E, performance, or security tests when requirements demand them."
    ],
    "scope_floor": [
      "Meet an 80% line-coverage floor.",
      "Run the selected tests in CI before merge."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:5260bb9d6185c90daf9b19c849457f6ae9d3db84f5a97ab7823ea81e6cff0283",
  "contract_sha256": "sha256:3b4de8881d096eab37a2e76430dc7a68fee20be17e0fe8cb074f7754e3f550a8"
}
```
