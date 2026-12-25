## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-24T14:19:55Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/infrastructure-design/cicd-pipeline.md > 第 2 节 端到端行（打印报告） | 文档要求用 `page.pdf()` 生成 PDF 后"逐页断言免责声明和未完成标记，以及每页第一行完整"。`page.pdf()` 只返回二进制数据，Playwright 不能读出 PDF 的分页文字。仓库的 `package.json` 里没有任何 PDF 解析库，而同一份文档（第 1 节）和 `infrastructure-specification.md` 都规定"不新增依赖"。两条要求互相冲突，开发者无法照文档实现逐页断言。`page.pdf()` 还只能在无头 Chromium 下用，文档没有写明。 | 二选一并写进文档：(a) 批准一个只用于测试的 PDF 文本解析开发依赖，并相应修改"不新增依赖"的说法和 `tech-stack-decisions` 的引用；(b) 改用不依赖 PDF 解析的检查，例如 `emulateMedia({ media: 'print' })` 后断言 `<thead>`/`<tfoot>` 结构与 `display` 属性，把真正的逐页效果交给 U8 人工走查。同时写明 `page.pdf()` 用例只在无头 Chromium 运行，Firefox 和 WebKit 项目用 `test.skip` 跳过。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/infrastructure-design/monitoring-design.md > Metrics & KPIs（导出 10 秒、恢复 15 秒、带恢复点导入 10 秒、检查 1 秒） | 文档把这些耗时作为 CI 里的固定上限，同时说明不改 `vitest.config.ts`。现有 `vitest.config.ts` 没有设置 `testTimeout`，`packages/persistence/test/` 下也没有任何用例设置过超时，所以每个用例默认 5 秒就会超时，10 秒和 15 秒的上限永远到不了。CI 还带 v8 覆盖率插桩（`npm run test:coverage`），在共享的 GitHub 运行器上比本地慢，1 秒上限没有任何实测依据，文档也没有写出现抖动时怎么办。 | 在两个文档里写明：这些用例各自用 `{ timeout: ... }` 单独设置超时，并说明取值依据（规模夹具在带覆盖率的运行器上的实测，或留足余量）；写明上限只拦复杂度退化，不作为精确数值。把耗时上限与"不改 `vitest.config.ts`"这两条说法对齐。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/infrastructure-design/cicd-pipeline.md > 第 2 节 末段、第 1 节"超时" | 文档说 `ci.yml` 的 20 分钟超时沿用 U1，但没有估算新增内容的耗时。`playwright.config.ts` 是单个 worker、不并行、CI 里失败重试 1 次；新的端到端文件要跑两个 Chromium 视口，里面有导出、恢复、重置、打印、断网、axe、两种视口的触摸目标检查。再加上规模夹具的单元和存储测试，没有给出余量判断。 | 在代码生成时记录最近一次 CI 的总耗时，写进 `code-summary.md`；明确一个触发动作，例如总耗时超过 15 分钟就把规模夹具类用例拆出或调整超时，而不是等 20 分钟超时失败。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/infrastructure-design/cicd-pipeline.md > 第 4 节 发布和回滚 | "Dexie 4 用版本 3 的表定义打开版本 4 的数据库时……不报错（U5 已实测同类情况）"写成了确定的结论。`rollback-u5.test.ts` 是在 fake-indexeddb 里用版本 2 的定义打开版本 3 的库，它自己的注释写明真实浏览器另由发布前人工核对。文档同一节又说代码生成时再实测一次，前后口气不一致。 | 把这句改成"U5 在 fake-indexeddb 中实测过同类情况；真实浏览器的行为在推送前的人工步骤里核对"，并把真实浏览器核对加入"推送前"清单。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/infrastructure-design/traceability.json > NFR3.10 | 这一行的目标写"恢复点只在本地 IndexedDB，不进备份文件（infrastructure-specification Shared Infrastructure）"，但该表只写了恢复点表的访问边界，没有写"不进备份文件"。`Deployment` 里只隐含地说导出读 13 张数据表。 | 在 `infrastructure-specification.md` 的存储一行或 Shared Infrastructure 表里加一句：备份文件只含 13 张数据表，不含两张恢复点表。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability（主机已运行） | pass: true，gaps 为空 | 结构通过；上表 NFR3.10 指的是目标文字与正文不完全对应，不是结构错误 |

### 已核实且成立的说法

- `print.css`：`vite.config.ts` 的 `globPatterns` 含 `**/*.css`，`check-dist.mjs` 的 `shouldBePrecached` 也含 `css`，所以放在 `assets/` 下的样式文件会被预缓存和检查覆盖。
- CSP：`csp-plugin.ts` 的生产 `style-src` 是 `'self' 'unsafe-inline'`，外部样式文件和 `@media print` 都不需要改 CSP。
- ESLint 守卫：`eslint.config.js` 里 `apps/web/src/**` 已经按函数名禁止 `evaluatePrResidency`，只放行 `CalculationProvider.tsx` 和测试，报告页文件会报错，只加测试用例即可，不必改配置。
- 每周工作流：`cross-browser.yml` 跑全部四个 Playwright 项目，用 `test.skip` 跳过 Firefox 和 WebKit 上的 Chromium 专用用例可行。
- 版本 4 升级和回滚：`migrations/index.ts` 的升级模式（只建表、改 `schemaVersion`）与 U3 之前的做法一致，两张恢复点表留在库里、旧代码不读，与 U5 的回滚测试结论同类。

### Summary

文档整体与现有仓库一致，没有发现会阻断实现的结构问题。两处需要在进入代码生成前改清楚：PDF 逐页断言与"不新增依赖"相冲突，以及 10 至 15 秒的耗时上限被 Vitest 默认的 5 秒超时挡住。其余是说法上的收紧，不阻断，所以判定 READY。
