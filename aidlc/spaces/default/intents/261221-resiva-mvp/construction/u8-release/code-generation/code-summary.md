# U8 u8-release — 代码总结

## 做了什么
- **设置里的三节（US8.2、US8.4）**：
  - "规则来源"：每条规则的名称、版本、核对日期、边界规则状态，官方来源链接用 `OfficialLink`，链接旁写核对日期。
  - "安装"：有 `beforeinstallprompt` 时显示安装按钮，已安装时显示"已安装"，否则按浏览器（iOS Safari、Firefox 电脑版、其他）给文字说明，并写明不安装也能正常使用。
  - "关于"：版本号、免责整句、隐私声明三句、开源许可列表。
- **文案（FR21.1、FR21.2）**：统一的 `common.disclaimer`，出现在引导页、总览"这是怎么算的"面板、报告预览和打印；改写 `planner.notGuaranteed`；文案白名单测试和中英文案完整性测试。
- **构建（US8.2、NFR9.8）**：构建时注入版本号；PNG 安装图标（192、512、maskable 512、apple-touch 180）；无源码映射。
- **构建产物和供应链检查（NFR2.23、NFR2.24、NFR6.34）**：`check:dist`（无源码映射、无测试数据、清单图标齐全并在预缓存里、首屏 JS gzip 不超过 300 kB）、依赖许可证检查和生成的许可列表、全仓敏感模式扫描。
- **发布前实测**：性能实测（NFR6.33）、真实浏览器回滚核对（NFR8.22）、两次构建比较（NFR10.9）。
- **修复（Step 16a，产品负责人在回滚核对后要求）**：没有对应人员的计划参与记录，读取时跳过并计入"无法读取"条数；全部参与记录被跳过的计划也计入，不出现在列表里；不改数据格式，不删记录。
- **发布文档**：`docs/release/` 下的发布说明、构建说明、发布清单、托管清单、无障碍走查、兼容走查、性能报告、回滚核对记录。

## 如何运行
| 目的 | 命令 |
|---|---|
| 全部检查（格式、lint、类型、覆盖率、审计、许可证、构建、构建产物检查、端到端） | `npm run verify` |
| 性能实测，写 `docs/release/performance.md` 和 `.tmp/perf/results.json`（只 Chromium，约数分钟） | `npm run perf` |
| 真实浏览器回滚核对，写 `docs/release/rollback-check.md` | `npm run rollback-check` |
| 两次构建比较 | `npm run compare-builds` |
| 全仓敏感内容扫描 | `node scripts/scan-repo.mjs` |
| 依赖许可证检查；重新生成许可列表 | `npm run licenses:check`；`node scripts/licenses.mjs --write` |
| 重画安装图标 | `node scripts/render-icons.mjs` |
| 构建产物检查（先 `npm run build`） | `npm run check:dist` |

`perf`、`rollback-check`、`compare-builds` 开始时检查工作区是否干净，忽略 `docs/release/`、`.tmp/` 和 `aidlc/`；有其他未提交改动时拒绝运行，除非加 `--allow-dirty`。

## 验证结果
| 检查 | 结果 |
|---|---|
| 单元、规则和组件测试（`npx vitest run`，本步重跑） | 106 个文件、1,623 个测试通过，用时约 14 秒 |
| 其中 `scripts` 项目 | 8 个文件、81 个测试 |
| `npm run verify`（Step 19） | 已在 Step 19 运行并通过；本摘要不重复记录覆盖率和端到端的总数，以 Step 19 的输出为准 |

## 新增和修改的文件
`source-manifest.json` 由主持流程在构建结束后写。按区域归纳：
- **脚本（`scripts/`）**：
  - 新增：`render-icons.mjs`、`licenses.mjs`、`scan-repo.mjs`、`rollback-check.mjs`、`compare-builds.mjs`；`lib/` 下 `distChecks.mjs`、`fixtureSentinels.mjs`、`spdx.mjs`、`sensitivePatterns.mjs`、`rollbackRecord.mjs`、`compareDirs.mjs`；`test/` 下对应的单元测试，含 `release-docs.test.ts`、`compareDirs.test.ts`；`tsconfig.json`。
  - 修改：`check-dist.mjs`（图标、体积、测试数据、源码映射检查）。
- **网页应用（`apps/web/`）**：
  - 新增：`src/components/OfficialLink.tsx`；`src/features/settings/` 下 `RuleSourcesSection.tsx`、`InstallSection.tsx`、`useInstallPrompt.ts`、`about/AboutSection.tsx`、`about/licenses.generated.json`；`src/lib/appVersion.ts`、`perfMarks.ts`、`PerfMark.tsx`；`public/icons/` 下四个 PNG；`e2e/release-a11y.spec.ts`、`e2e/install-offline.spec.ts`；`perf/`（配置、夹具、辅助函数、自检、场景、报告、回滚用例）。
  - 修改：`vite.config.ts`、`index.html`、`SettingsPage.tsx`、引导页、总览说明面板、报告预览和打印、`PlannerProvider`、`ruleParts.tsx`（改为重新导出）。
- **文案**：`packages/i18n/src/` 新增 `common.disclaimer`、`settings.ruleSources.*`、`settings.install.*`、`settings.about.*`；删引导旧免责键；改写 `planner.notGuaranteed`。
- **存储**：`packages/persistence/src/plannerRepository.ts`（Step 16a）和 `test/planner-u5.test.ts`。
- **规则文档**：`docs/rules/rules-verification.md`（规则列、规则状态表）；`packages/domain/test/rules-verification.test.ts`、`fixtureSentinels.test.ts`。
- **根配置**：`package.json`（`perf`、`rollback-check`、`compare-builds`、`licenses:check`、`verify`、`typecheck`）、`vitest.config.ts`、`eslint.config.js`、`.prettierignore`、`.github/workflows/ci.yml`（许可证检查步骤）。
- **发布文档**：`docs/release/` 全部文件。
- **当前未提交**：`package.json`（`compare-builds` 脚本）、`scripts/compare-builds.mjs`、`scripts/lib/compareDirs.mjs`、`scripts/test/compareDirs.test.ts`、`docs/release/` 下除 `performance.md`、`rollback-check.md` 外的六个文件，以及 `aidlc/` 记录。最近提交：`6d2a827`（计划进度）、`9d484f6`（回滚核对脚本和实测记录）、`9828aaf`（孤立参与记录修复）、`50e326a`（`aidlc/` 不计入干净检查）、`2ab64e6`（设计记录和计划）、`f435d19`（步骤 1 至 14）、`166f8ba`（CI 超时修复）。

## 关键决定
- 夹具检查用虚构名字，不改夹具（见偏离）。
- 性能判定项删掉 `window.Worker`，走主线程退回路径并 4 倍降速；Worker 路径只作参考；每个样本读 `resiva:planner-path` 标记，路径不对记为"测量无效"。
- 回滚核对用持久化上下文和 `serviceWorkers: 'block'`，每步先核对页面入口文件名与目标构建一致；升级失败靠包装 `createObjectStore` 注入，不改生产代码。
- 两次构建比较不设例外，包括 `.vite/manifest.json`。
- 已按需加载计划标签、日历标签、导入对话框和中文词表；之后主块仍超过 Vite 的 500 kB 提示，这个提示被接受，不再拆分依赖库。

## 与计划和设计的偏离
- **`FIXTURE_MARKER` 改为夹具专用名字**：不给夹具加标记，`check:dist` 搜索 `scripts/lib/fixtureSentinels.mjs` 里的虚构名字和路径片段 `test-fixtures`；`fixtureSentinels.test.ts` 断言这些名字确实在夹具里。
- **`.gitignore` 没有改**（它是项目原有的文件）：脚本创建 `.tmp/` 时在里面写一个内容为 `*` 的 `.tmp/.gitignore`；原始性能结果写到 `.tmp/perf/results.json`。
- **干净工作区检查忽略 `aidlc/`**（提交 `50e326a`）：计划只写了忽略 `docs/release/` 和 `.tmp/`；`aidlc/` 记录在工作流中持续变化，不忽略则脚本无法运行。
- **`--allow-dirty`**：第一次回滚核对和两次构建比较运行时工作区有未提交改动，用了这个选项。回滚记录列出了多出的路径，应用代码没有变化；构建比较的两个工作树检出的是已提交内容，不受影响。
- **多了一个 npm 脚本 `compare-builds`**：计划只写了脚本文件。
- **多了两个小辅助**：`PerfMark.tsx`（在组件渲染完成时打性能标记）、`installHelpFor`（按 `userAgent` 选安装说明文字）。
- **端到端发现并修了两处界面问题**：设置里 `ProfileSection` 的复选框触摸目标小于 44 px；默认按钮悬停时的文字对比度不足。
- **CI 超时修复（`166f8ba`）**：U5 的带种子随机比较测试在 CI 覆盖率运行下超时，给了 30 秒的超时。
- **多了 Step 16a**：产品负责人在回滚核对发现步骤 3 的 U5 说法不成立后要求修复（见上）。

## 体积
- 首屏 JS gzip 合计 249.5 kB（上限 300 kB）。
- 主块约 814 kB 未压缩（按需加载前 853 kB），超过 Vite 的 500 kB 提示；这个提示已接受，依赖库没有再拆分。

## 性能结果（Step 15，`docs/release/performance.md`）
Chromium 161，Playwright 1.66.1，4 倍降速，每项 5 次取中位数，共 27 个测量项（另有 2 个参考项和 NFR7.1 的正确性核对，结果一致）：达到 19，已知偏离 2，需要优化 6，测量无效 0。

- **需要优化**：NFR6.10 筛选（1030 ms，目标 300 ms）；NFR6.10 搜索（167 ms，目标 100 ms）；NFR6.17 证件提醒（252 ms，目标 100 ms）；NFR6.18 对比全部更新（1184 ms，目标 1000 ms）；NFR6.20 最长长任务（68 ms，目标 50 ms）；NFR6.22 计划标签首屏（1545 ms，目标 1000 ms）。
- **已知偏离**：NFR6.18 第一个人的结果（341 ms，目标 300 ms）；NFR6.29 恢复写入事务（4631 ms，目标 4000 ms，最坏情况）。
- NFR6.23 导入预览达到目标但余量很小（1876 ms，目标 2000 ms，最大样本约 2001 ms）。

**产品负责人的决定**：上面 6 项需要优化和 2 项已知偏离记为已知问题，本版本不修改，以后再优化；写进发布说明。NFR6.13（出行列表分页或虚拟滚动）推迟，和优化一起处理。本步没有为达标改任何代码。

## 测试
- **单元、规则和组件测试**：106 个文件、1,623 个测试通过（本步重跑）。U8 新增的部分按区域：
  - 脚本单元测试（`scripts` 项目）：8 个文件、81 个，涵盖 SPDX 和许可证、构建产物检查函数、敏感模式和发布文档扫描、回滚记录、构建比较函数。
  - 文案和规则状态：`wording-release`、`rules-verification`、`fixtureSentinels`。
  - 组件：规则来源、安装、关于三节，`OfficialLink`，免责句位置，`i18nCompleteness`，`perfMarks`，ESLint 守卫。
  - 存储：Step 16a 的孤立参与记录用例。
  - 各区域的精确新增数量没有单独统计，计划里的约数仅作参考。
- **端到端（Chromium，两种视口）**：`release-a11y.spec.ts`（全部路由和对话框的 axe、360 px、触摸目标）、`install-offline.spec.ts`（离线使用、安装提示、清单、无跨源请求），已在 Step 13 和 Step 19 运行。
- **本机脚本各跑一次**：`perf`、`rollback-check`（Chromium，三步全部通过）、`compare-builds`（两次构建 32 个文件完全相同）。

### 写了但没运行
- Firefox 和 WebKit 的端到端：由每周的 `.github/workflows/cross-browser.yml` 运行，本机没有运行。
- 回滚核对只在 Chromium 上运行；Firefox 和 WebKit 本机没有安装对应浏览器，其回滚行为只有 fake-indexeddb 上的结论，在装有这些浏览器的机器上运行 `npm run rollback-check` 才能补上。
- 性能实测只在 Chromium 上做，Worker 路径没有降速，只作参考。

### 已知不稳定用例（只重跑，不修改）
- U4 `OverviewPage.test.tsx`："follows today by default"（1 秒 `findBy` 超时，整套高负载下偶发）。
- U4 `SettingsAnalysis` 的"sets the margin and the reminder range without a pointer"。

## `scan-repo` 结果（Step 19）
5 处命中，都判断为无害，发布到公开仓库前由产品负责人确认：
1. `package-lock.json`：某个依赖的弃用提示里带了作者邮箱。
2. 虚构邮箱 `x@y.com`。
3. `engine-u4.test.ts` 第 84 行：虚构的带用户信息的网址。
4. `engine-u4.test.ts` 第 85 行：同上。
5. `OfficialLink.test.tsx` 第 36 行：虚构的带用户信息的网址（用来断言这类链接不渲染）。

## 留给发布流程的人工事项
清单见 `docs/release/release-checklist.md`。
- **规则核实**：两条规则都是"待核实"，产品负责人对照官方来源核实后，在 `docs/rules/rules-verification.md` 填写并把 `boundaryStatus` 改为已核实。核实前界面上"边界规则待核实"提示保留。
- **无障碍走查**：`accessibility-walkthrough.md`，由产品负责人填写结果表。
- **兼容走查**：`compatibility-walkthrough.md`，同上；含在 Chromium、Firefox、Safari 各打印一次多页报告，确认每页有免责声明和"未完成"（U6 留下）。
- **选定免费托管**：家人自用要等它（需要 HTTPS 网址）；在那之前只能由产品负责人在自己的设备上用本地生产构建试用。
- **托管清单**：`hosting-checklist.md`，托管选定后执行（HTTPS、响应头）；托管不能设置响应头时补写点击劫持风险说明。
- **签字**：发布清单和回滚核对记录里的产品负责人确认、`scan-repo` 5 处命中的确认、0.1.0 的发布批准。

## 回滚
- U8 不改数据格式（仍是版本 4）；Step 16a 只改读取，不改数据，不删记录。
- 回滚到 U8 之前的构建：设置的三节、`common.disclaimer`、新图标和版本号注入消失；数据不受影响。回滚到 U8 之前的构建后，孤立的计划参与记录又会不被过滤，所以回滚到版本 2 期间删除人员的情况只在包含 Step 16a 的构建里才有提示。
- 真实浏览器回滚核对（Chromium）：版本 4 用版本 3 打开再回来、版本 4 升级失败再用版本 3 打开、版本 3 的库用版本 2 删除有计划的人，三步都通过。
- 线上回滚时，用户要等新的 Service Worker 生效才拿到旧构建；`registerType: 'prompt'` 的行为不变，核对不覆盖这一点。
- 脚本的清理：`.tmp/` 被忽略，里面的旧构建工作树由脚本结束时删除；`git worktree list` 只应剩主工作树。
