<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
- 2026-12-22 Step 15：家庭区域"新建人员"用 `createPersonWithInitialFacts`（与引导第 3 步字段相同，含"出行都会录全"勾选框），一次事务写入；frontend-components 表格写的是 `createPerson`，两者对只填必填项的情况等价。编辑人员时先整体预检全部字段，再依次 `updatePerson` 和 `saveStatusPeriod` / `deleteStatusPeriod`（C1 没有合并方法）。
- 2026-12-22 Step 13：shadcn/ui 的 Select 采用其"原生下拉框"样式（浏览器自带 select），键盘、读屏和手机系统选择器支持最完整，也少一个 Radix 依赖。`packages/ui` 从 `packages/domain` 引入类型和日历日工具（domain 没有任何依赖，不会形成循环）。日历弹层是 DateField 内自建的月视图，没有引入额外的弹层库。
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
- 2026-12-22 Step 18：工作流中的第三方 Action 固定到具体版本标签（actions/checkout@v4.2.2、actions/setup-node@v4.4.0、actions/upload-artifact@v4.6.2），没有固定到提交 SHA，因为本次不能联网核对 SHA；推送工作流按计划不设并发组（cicd-pipeline 第 2 节原文写的是排队执行）。npm run verify 首次在 format:check 失败，用 prettier --write 只格式化了被标出的 15 个文件（其中 13 个是前几步写的），内容未改。
- 2026-12-22 Step 15：Web App Manifest 图标用 SVG（`public/icons/icon.svg`，sizes any，any 和 maskable），没有 PNG 位图：文件工具无法生成二进制图片。PNG 图标在 U8 安装说明时补上。另新增 i18n 键 `overview.calcToMax`、`trips.fullDaysCount`、`trips.editAria`、`trips.deleteAria`、`coverage.editAria`、`coverage.deleteAria`（两种语言）。
- 2026-12-22 Step 6：结果中没有 `isEligible`、`eligible`、`qualified` 的检查需要真实的计算结果，放在 Step 8 的计算规则测试里执行，而不是 Step 6 的契约测试。`PersonFactsSnapshot` 暂不包含 `ruleExceptions`、`exclusionPeriods`、`documents`：这三个实体属于 U2，计划没有点名在 U1 建立。
- 2026-12-22 Step 2：根目录 `vitest.config.ts` 不加载 `@vitejs/plugin-react`（在根目录安装它会与 workbox-build 的 Babel 版本产生对等依赖冲突）；组件测试的 JSX 由 Vite 8 内置的 oxc 按 automatic 运行时转换，测试结果不受影响。
- 2026-12-22 Step 1：`.gitignore` 原有内容已包含 `node_modules`、`dist/`、`coverage/`、`playwright-report/`、`test-results/`，追加只会产生重复行，因此没有修改 `.gitignore`。
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
- 2026-12-22 Step 16：组件测试用真实存储实现加 fake-indexeddb，"今天"写死为 2026-12-22；`apps/web/src/test/setup.ts` 加了一个空的 ResizeObserver 替身（jsdom 没有，Radix Checkbox 需要），每个测试后复原 `<html>` 的 class、lang 和 localStorage。jsdom 窗口宽 1024 px，默认走桌面布局；手机卡片布局用 matchMedia 替身单独测一次。
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
- 2026-12-22 Step 7：规则定义 `reviewedOn` 取 PRD 第 15 节记录的核对日期 2026-12-21；本次代码生成没有联网重新核对 IRCC 页面，需要产品负责人在发布前核对并更新该日期。
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
