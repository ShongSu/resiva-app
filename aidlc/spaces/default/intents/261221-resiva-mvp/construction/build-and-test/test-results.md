# 构建和测试结果（Test Results）

运行日期：2026-12-27（本机，macOS，Node v22.24.0，npm 10.9.9，Playwright 1.66.1，Chromium 161）。所有命令在仓库根目录执行，没有修改应用代码、测试或配置，没有执行回环（loop-back），没有做任何阶段内修复。

## 1. 构建状态

| 项 | 结果 |
|---|---|
| 构建 | **成功**。`npm run build` 退出码 0（本阶段共运行 9 次，全部成功） |
| 构建输出 | Vite 构建完成；PWA `generateSW` 预缓存 34 个条目（1,165.66 KiB）；生成 `dist/sw.js`、`dist/workbox-*.js` |
| 已知构建提示 | 主块 814.56 kB（gzip 251.50 kB）超过 Vite 的 500 kB 提示；已知并接受，gzip 预算 300 kB 由 `check:dist` 判定（通过） |
| 失败 | 无 |

## 2. 运行的命令

每条不同的命令只运行一次（相同的命令在各单元说明里合并）。"环境"一列说明测试在哪里运行。

| 编号 | 命令 | 来源 | 退出码 | 文件数 / 测试数 | 环境 |
|---|---|---|---|---|---|
| C01 | `npm run build` | U1 至 U8（构建步骤） | 0 | 无 | Node |
| C02 | `npx vitest run --coverage` | U2 至 U7，全项目覆盖率 | 0 | 106 个文件，1,623 个测试通过，0 失败（18.68 秒） | Node、fake-indexeddb、jsdom |
| C03 | `npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src` | U1、U5、U6、U7 | 0 | 98 个文件，1,542 个测试通过 | Node、fake-indexeddb、jsdom |
| C04 | `npx vitest run --coverage packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src` | U1（单元范围覆盖率） | 0 | 98 个文件，1,542 个测试通过 | 同上 |
| C05 | `npx vitest run packages/domain/test/intervals.test.ts packages/domain/test/contracts-u2.test.ts packages/persistence/test/householdFacts-u2.test.ts packages/persistence/test/migrations.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/family apps/web/src/lib/today.test.ts apps/web/src/app/CalculationProvider.test.tsx` | U2 | 0 | 9 个文件，165 个测试通过 | 同上 |
| C06 | `npx vitest run packages/domain/test/trips-plan.test.ts packages/domain/test/countries.test.ts packages/persistence/test/trips-u3.test.ts packages/i18n/test/i18n.test.ts packages/ui/test apps/web/src/features/trips` | U3 | 0 | 10 个文件，198 个测试通过 | 同上 |
| C07 | `npx vitest run packages/domain/test packages/persistence/test/settings-u4.test.ts packages/i18n/test/i18n.test.ts packages/test-fixtures apps/web/src/features/overview apps/web/src/features/settings apps/web/src/app apps/web/src/lib` | U4 | 0 | 54 个文件，809 个测试通过 | 同上 |
| C08 | `npx vitest run packages/domain/test/planner-u5.test.ts packages/domain/test/golden/planner-golden.test.ts packages/domain/test/fixtures-u5.test.ts packages/persistence/test/planner-u5.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/planner apps/web/src/lib/eslintGuards.test.ts` | U5 | 0 | 11 个文件，283 个测试通过 | 同上 |
| C09 | `npx vitest run packages/domain/test/backup-u6.test.ts packages/domain/test/import packages/domain/test/fixtures-u6.test.ts packages/persistence/test/backup-check.test.ts packages/persistence/test/backup-u6.test.ts packages/persistence/test/backup-roundtrip.test.ts packages/persistence/test/import-u7.test.ts packages/persistence/test/migrations.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/reports apps/web/src/features/backup apps/web/src/features/privacy apps/web/src/features/overview apps/web/src/app apps/web/src/lib/eslintGuards.test.ts` | U6 | 0 | 36 个文件，679 个测试通过 | 同上 |
| C10 | `npx vitest run packages/domain/test/import packages/domain/test/calendar-u7.test.ts packages/domain/test/fixtures-u7.test.ts packages/persistence/test/import-u7.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/import apps/web/src/features/calendar` | U7 | 0 | 15 个文件，298 个测试通过 | 同上 |
| C11 | `npx vitest run --project domain --project persistence --project i18n --project ui --project web` | U8（起点命令） | 0 | 98 个文件，1,542 个测试通过 | 同上 |
| C12 | `npx vitest run packages/domain/test/rules-verification.test.ts` | U8 | 0 | 1 个文件，10 个测试通过 | Node |
| C13 | `npx vitest run packages/i18n/test/wording-release.test.ts` | U8 | 0 | 1 个文件，7 个测试通过 | Node |
| C14 | `npx vitest run packages/domain/test/fixtureSentinels.test.ts` | U8 | 0 | 1 个文件，8 个测试通过 | Node |
| C15 | `npx vitest run --project scripts` | U8 | 0 | 8 个文件，81 个测试通过 | Node |
| C16 | `npx vitest run apps/web/src/components/OfficialLink.test.tsx apps/web/src/features/settings apps/web/src/app/i18nCompleteness.test.tsx apps/web/src/lib/perfMarks.test.ts apps/web/src/lib/eslintGuards.test.ts` | U8 | 0 | 8 个文件，81 个测试通过 | jsdom |
| C17 | `npm run check:dist` | U8 | 0 | 通过：CSP meta 是 `<head>` 首个子元素；预缓存 29 个文件，无跨源；首屏 JS gzip 249,551 字节（原始 815,159），上限 307,200 | Node |
| C18 | `npm run licenses:check` | U8 | 0 | 通过：43 个生产依赖，许可证都在允许清单内 | Node |
| C19 | `npm run build && npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop`（全部规格文件） | U1 | 0 | 80 个通过，0 失败，0 偶发（5.3 分钟） | 真实 Chromium（Playwright），`vite preview` 生产构建 |
| C20 | `npm run build && npx playwright test … --project=chromium-mobile --project=chromium-desktop apps/web/e2e/household.spec.ts` | U2 | 0 | 6 个通过（21.9 秒） | 真实 Chromium |
| C21 | 同上，`apps/web/e2e/trips.spec.ts` | U3 | 0 | 6 个通过（30.0 秒） | 真实 Chromium |
| C22 | 同上，`apps/web/e2e/overview.spec.ts` | U4 | 0 | 8 个通过（20.4 秒） | 真实 Chromium |
| C23 | 同上，`apps/web/e2e/planner.spec.ts` | U5 | 0 | 4 个通过（22.1 秒） | 真实 Chromium |
| C24 | 同上，`apps/web/e2e/backup-reports.spec.ts` | U6 | 0 | 16 个通过（1.5 分钟） | 真实 Chromium |
| C25 | 同上，`apps/web/e2e/import-calendar.spec.ts` | U7 | 0 | 8 个通过（45.8 秒） | 真实 Chromium |
| C26 | `npx playwright test --config apps/web/playwright.config.ts apps/web/e2e/release-a11y.spec.ts apps/web/e2e/install-offline.spec.ts --project=chromium-mobile --project=chromium-desktop` | U8 | 0 | 16 个通过（1.1 分钟） | 真实 Chromium |
| C27 | `npm run verify`（产品负责人批准的验证命令） | `verification-command.txt` | 0 | 见第 6 节 | Node、jsdom、真实 Chromium |

不重复计数：全项目 Vitest 共 106 个文件、1,623 个测试（C02）；其中 `--project scripts` 的 81 个（C15）加上其余项目的 1,542 个（C03、C11）正好是 1,623。端到端全部规格共 80 个（40 个用例乘两个视口，C19）；C20 至 C26 是同一批用例按文件分别运行，合计 64 个，不另计。

## 3. 失败详情

无。全部 27 条命令退出码都是 0。

已知偶发测试：U4 `OverviewPage.test.tsx` "follows today by default"、U4 `SettingsAnalysis.test.tsx` "sets the margin and the reminder range without a pointer"。C02、C03、C07、C27 里都通过，没有重跑，没有修改它们。

## 4. 覆盖率

命令 C02（完整套件，使用项目自己的覆盖率配置 `vitest.config.ts`）。`npm run verify` 里的同一命令（C27）结果相同：行 96.65%。

| 范围 | 语句 | 分支 | 函数 | 行 | 阈值 | 结果 |
|---|---|---|---|---|---|---|
| 全项目（`packages/*/src/**`、`apps/web/src/**`） | 94.93% | 87.65% | 95.41% | **96.65%**（5,896 / 6,100） | 行不低于 80% | 达到，命令退出码 0 |
| `packages/domain/src`（1,389 / 1,399 行，由 `coverage/coverage-summary.json` 按文件汇总） | 见按目录表 | 见按目录表 | 见按目录表 | **99.29%** | 行不低于 95%（`vitest.config.ts` 的 `coverage.thresholds`） | 达到，阈值检查在 C02 里通过（命令退出码 0） |

`packages/domain/src` 按目录的行覆盖率：`contracts` 98.45%，`engine` 99.85%，`import` 98.73%。其余各包：`packages/persistence/src` 97.86%，`packages/i18n/src` 98.38%，`packages/ui/src/components` 99.27%，`apps/web/src` 各目录 90.61% 至 100%（最低是 `features/family` 90.61%）。覆盖率不包含 `scripts/`（由 `--project scripts` 的单元测试保证）、测试文件、`packages/test-fixtures` 和 `apps/web/src/main.tsx`。

## 5. 浏览器证据说明

- 真实浏览器：Chromium 161，通过 Playwright，在两个视口（`chromium-mobile`、`chromium-desktop`）运行端到端、axe、离线、安装、网络请求、CSP 和报告 `page.pdf()` 检查（C19 至 C26）。
- DOM 模拟器：组件和页面测试在 jsdom 里运行（C02 至 C16）。它们是集成证据，不算浏览器证据；原生浏览器行为（例如 `fetch` 的 `window` 接收者、真实打印）只由 Chromium 端到端覆盖。
- Node：规则、存储（fake-indexeddb）和脚本测试。
- Firefox 和 WebKit：本机没有运行，由每周跨浏览器工作流（`.github/workflows/cross-browser.yml`）负责；需要这两种引擎的目标记为 `Unverified`。`docs/release/rollback-check.md` 也只有 Chromium 的结果。

## 6. 产品负责人批准的验证命令（`npm run verify`）

退出码 0。依次运行并全部通过：

1. `format:check`（Prettier）
2. `lint`（ESLint，含模块边界规则）
3. `typecheck`（`@resiva/web`、`domain`、`i18n`、`persistence`、`test-fixtures`、`ui` 六个工作区和 `scripts/tsconfig.json`）
4. `test:coverage`：106 个文件，1,623 个测试通过（16.83 秒）；全项目行 96.65%
5. `audit:check`：无未例外的高危或严重漏洞（0 个，任何级别），0 个有效例外
6. `licenses:check`：43 个生产依赖，许可证都在允许清单内
7. `build`
8. `check:dist`：首屏 JS gzip 249,551 字节，上限 307,200
9. `test:e2e`（`chromium-mobile`、`chromium-desktop`）：80 个通过（5.3 分钟）

## 7. 最终的目标验证矩阵

完整的 195 行矩阵（实际值、证据、拥有阶段、裁决）在 `build-and-test-summary.md` 的 `## Target Verification Matrix` 一节。没有任何一行的裁决是 `Pending`。裁决汇总：

| 裁决 | 行数 |
|---|---|
| Met | 169 |
| Not Met | 10（9 个实际目标加汇总行 NFR6.33） |
| Unverified | 13 |
| N/A | 3（CI 义务，拥有阶段 `ci-pipeline`） |

### 7.1 `Not Met`

产品负责人在 Code Generation 选择把下面这些性能项记为已知问题、以后优化（NFR6.13 的分页或虚拟滚动随它们一起推迟）。本阶段只记录这个决定，裁决保持 `Not Met`，没有放宽任何目标。数字来自 `docs/release/performance.md`（Chromium，4 倍降速，5 次取中位数，U8 实测，本阶段没有重跑）。

| 目标 | 目标值 | 实测 |
|---|---|---|
| NFR6.10 筛选（改一个筛选条件到列表更新，1,500 行） | 少于 300 ms | 1030 ms |
| NFR6.10 搜索（输入一个字符到列表更新，1,500 行） | 少于 100 ms | 167 ms |
| NFR6.13 出行列表分页或虚拟滚动 | NFR6.9 或 NFR6.10 未达标时加分页或虚拟滚动后重测 | 没有做，推迟 |
| NFR6.17 证件提醒区域出现 | 少于 100 ms | 252 ms |
| NFR6.18 全部（对比表全部更新） | 少于 1 秒 | 1184 ms |
| NFR6.18 第一个人的结果出现 | 少于 300 ms | 341 ms |
| NFR6.20 搜索期间最长长任务 | 不超过 50 ms | 68 ms |
| NFR6.22 "计划"标签首屏渲染 | 少于 1 秒 | 1545 ms |
| NFR6.29 恢复写入事务 | 少于 4 秒 | 4631 ms |
| NFR6.33（汇总行） | 逐项达到各自目标 | 27 项中 19 达到，2 已知偏离，6 需要优化；按上面的裁决 8 项 `Not Met` |

### 7.2 `Unverified`

| 目标 | 原因 |
|---|---|
| NFR2.7、NFR2.25 | 依赖托管（HTTPS、HTTP 跳转、五个响应头、点击劫持风险说明）。托管还没选定，没有网址可检查；Operation 阶段 4.1 至 4.7 全部 SKIP，`ci-pipeline` 只负责 CI 配置，计划里没有后续阶段负责 |
| NFR4.8b | 纯键盘、VoiceOver、200% 缩放人工走查和产品负责人签字没有做（`accessibility-walkthrough.md` 是空表）；计划里没有后续阶段负责 |
| NFR8.22 | 回滚核对只在 Chromium 运行（三个步骤通过）；Firefox 和 WebKit 本机没有这两种引擎；产品负责人签字栏为空 |
| NFR9.1、NFR9.2、NFR9.4、NFR9.5、NFR9.6、NFR9.7a | 需要 Firefox 和 WebKit；由每周跨浏览器工作流运行，本阶段没有它的结果。Chromium 部分已通过（E2E） |
| NFR9.7b | Firefox 和 Safari 打印多页报告的人工走查没有做（`compatibility-walkthrough.md` 是空表） |
| NFR9.8b | iOS 主屏幕图标人工确认没有做 |
| NFR13.9b | 两条规则的 `boundaryStatus` 保持 `pending`，是设计如此（发布前由产品负责人核对官方来源，发布清单项），不是测试失败；核实没有做 |

## 8. 阶段结论和失败梯度

- 所有构建和测试命令都成功，没有执行回环，没有阶段内修复，没有触碰失败梯度。
- 按阶段文件的失败判定，存在 `Not Met` 和 `Unverified` 目标，所以本阶段不是成功结果。仅因为没有真实浏览器引擎而 `Unverified` 的浏览器目标，按阶段文件应在审批关口（Step 12）说明，不按失败处理；本次这类目标有 NFR9.1、NFR9.2、NFR9.4、NFR9.5、NFR9.6、NFR9.7a 和 NFR8.22 的 Firefox 和 WebKit 部分。其余 `Unverified` 来自托管、人工走查、签字和规则核实。
- 因为有 `Not Met` 目标，`## Loop-Back Log` 不适用：没有可行的未估算修复被选中，产品负责人已决定记录并推迟（见第 7.1 节）。
- 失败处理（2026-12-27）：主持流程的一方运行了跨单元覆盖传感器，未覆盖 FR9.5、AC2.8.1、NFR2、NFR4、NFR5、NFR6、NFR14（见 `cross-unit-traceability.md`）。产品负责人在失败询问中选择 **Accept failure**：`Not Met`、`Unverified` 目标和追溯缺口都作为已知问题记录，不回到代码生成，进入本阶段的审批。

## Sources

- `.kiro/aidlc-common/stages/construction/build-and-test.md`（Step 9）
- 各单元 `construction/<unit>/code-generation/unit-test-instructions.md`（命令来源）
- `package.json`、`vitest.config.ts`、`aidlc/spaces/default/intents/261221-resiva-mvp/verification-command.txt`
- `docs/release/performance.md`、`docs/release/rollback-check.md`、`docs/release/build.md`
- 本次运行的命令输出：`npm run build`、`npx vitest run …`、`npm run check:dist`、`npm run licenses:check`、`npx playwright test …`、`npm run verify`；覆盖率汇总来自 `coverage/coverage-summary.json`

## Assumptions & Open Questions

- [assumption] "全项目行覆盖率"取 Vitest 报告的 `All files` 行覆盖率 96.65%（`apps/web/src` 加 `packages/*/src`，不含 `scripts/`）。`npm run verify` 里的语句和分支百分比与单独运行相差不超过 0.04 个百分点（94.95% 对 94.93%，87.69% 对 87.65%），行覆盖率相同。
- [assumption] `packages/domain/src` 的 99.29% 由 `coverage/coverage-summary.json` 里 `packages/domain/src/` 下各文件的行数相加得到；覆盖率阈值检查本身在 C02 和 C27 里通过。
