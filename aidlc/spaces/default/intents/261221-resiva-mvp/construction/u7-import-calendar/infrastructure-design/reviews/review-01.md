## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T22:32:04Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/infrastructure-design/cicd-pipeline.md > 第 2 节 "检查" 一行和 "新测试文件" 段落；monitoring-design.md > Metrics & KPIs 第一行 | 性能检查的数字和需求对不上。（1）性能需求 NFR6.23 的 CI 基准是"5,000 行、已有 20 人每人 1,000 次出行"的纯检查少于 1 秒，这个规模正是为了盖住"与已有出行比较"的索引路径。两份文档里的测试只写"5,000 行同一人"，没有已有出行，这条路径没有任何耗时或复杂度守卫。（2）文档同时写"少于 1 秒"和"覆盖率插桩下放宽到 3 秒"，没有说明测试怎样知道自己在不在插桩下。CI 里单元测试只有 `npm run test:coverage` 一步，所以实际生效的只会是 3 秒，需求写的 1 秒在 CI 里永远不会被检查。现有测试（`engine-u4.test.ts`、`planner-u5.test.ts`）的做法是一个固定的 3 秒粗上限，没有双阈值。 | 把 CI 里的纯检查基准改成 NFR6.23 的规模（5,000 行、20 人每人 1,000 次已有出行），并只写一个确定的上限数字（沿用现有做法写 3 秒，并说明相对 NFR 的 1 秒是有意放宽，由 U8 实测补精确值），去掉没有触发机制的"1 秒 / 3 秒"双阈值写法；monitoring-design 的 SLI 和阈值同步修改。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/infrastructure-design/monitoring-design.md > Metrics & KPIs 第二行 | "1 MB 全是换行的文件解析耗时不超过 100 KB 同类文件的 15 倍"是毫秒甚至亚毫秒级耗时的比值。100 KB 的耗时可能小到被计时精度和首次运行的编译预热主导，比值会随机抖动，CI 失败后按团队实践要停下新功能去修。 | 改成不依赖比值的断言：例如断言解析器读取的字符数与输入长度成正比（计数而不是计时），或比较较大的输入并多次取中位数，再加一个宽松的绝对上限。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/infrastructure-design/infrastructure-specification.md > 仓库级代码和配置改动 | 这张表被写成这个 Unit 全部仓库级改动，但漏了让界面拿到 `importTrips` 所必需的几处：`packages/domain` 里 C6 `DataTransaction` 接口和 `ValidatedImportGroup`、`ImportSummary` 类型（现有 `contracts/repositories.ts` 里没有 DataTransaction），`packages/persistence/src/index.ts` 的 `StorageServices.dataTransaction` 接线和导出，以及 `apps/web` 创建存储服务的位置和测试用的存储夹具。`dataTransaction.ts` 目前在仓库里不存在，表里写"新增"没错，但接口和接线没有出现。 | 在表里补上这几处改动和各自的原因，让代码生成计划有完整的步骤清单。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/infrastructure-design/infrastructure-specification.md > 仓库级代码和配置改动 > `eslint.config.js` 一行 | 文档说 `packages/domain` 的边界规则"禁止浏览器接口"。实际的规则只禁止导入 react、dexie、persistence、ui、i18n、Capacitor 等包，并禁止 `Date.now()`、无参数 `new Date()`、`Math.random`，不禁止 `File`、`TextDecoder`、`Blob` 这类全局名（ESLint 的全局变量配置同时包含 browser 和 node）。NFR10.7 的验证方式写"CI lint"，这一项实际由 lint 之外的手段兜底：domain 的 `tsconfig` 只用 `lib: ES2023`，加上代码审阅，而 Node 类型声明里也有 `TextDecoder`、`Blob`、`URL`，所以类型检查也不一定拦得住。另外域测试里的"随机数据、固定种子"不能用 `Math.random`（lint 对 `packages/domain/**` 含 test 目录也生效），要用手写的伪随机数。 | 把这一行的说法改成准确的：lint 只拦导入和时间、随机数；浏览器全局名靠类型检查和审阅。需要自动拦截时，说明是否加一条 `no-restricted-globals` 规则（这会改 `eslint.config.js`，要同时改"不改"的说法），并在测试说明里写明用手写的固定种子伪随机数。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/infrastructure-design/cicd-pipeline.md > 第 2 节 端到端一行 | 端到端测试用的 CSV 里的虚构昵称、日期、目的地没有加入 `apps/web/e2e/fixtures.ts` 的 `SENSITIVE_VALUES`。夹具自动检查"请求里不含测试数据"只会检查列表里的值，所以这条自动检查对导入流程等于没有覆盖，文档写的"网络请求记录无跨源请求"只覆盖了其中一半。另外 `e2e/fixtures/` 目录和现有的 `e2e/fixtures.ts` 同名，`import './fixtures'` 的解析要靠加载器先试文件后试目录，容易引起困惑。 | 在文档里写明把导入用的 CSV 里的人名、日期、目的地加入 `SENSITIVE_VALUES`；把测试 CSV 目录改成不与 `fixtures.ts` 同名（例如 `e2e/csv/`）。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability（主机已运行） | pass: true，gaps 为空 | 我逐行核对了 `traceability.json` 的 21 行：每个目标在 `infrastructure-specification.md`、`cicd-pipeline.md`、`monitoring-design.md` 里都有对应的段落或表格行；NFR6.23 一行的"CI 的 Node 耗时上限"存在，但规模问题见上面的 Major。 |

核对过、没有发现问题的说法：`vitest.config.ts` 的 `include` 会自动发现 `packages/domain/test/**`、`packages/persistence/test/**`、`packages/i18n/test/**` 和 `apps/web/src/**/*.test.{ts,tsx}`；Playwright 的 `testDir` 是 `./e2e`，新的 `import-calendar.spec.ts` 会被发现，而且四个项目都会在每周的跨浏览器工作流里运行；CSP 没有 `navigate-to`，`Blob` 加锚点 `download` 不经过 `connect-src`，夹具的请求检查也只统计 http、https、ws、wss，所以模板下载在现有 CSP 下可行；`TripParticipation.source` 已经是 `z.string().max(32).optional()`，`import:` 加 12 位十六进制共 19 字符，数据库版本和表名集合不变，回滚说法成立；`eslintGuards.test.ts` 只扫描引擎和规划函数的调用点，日历用的 `normalizeDays`、`summarizeDays`、`clipPlannedToFuture` 不在限制名单里，不会被误拦；`errors.ts` 已经把 `QuotaExceededError` 换算为 `QUOTA_EXCEEDED`，配额失败的处理有现成的出口。

### Summary

没有 Critical 问题，只有一个 Major（CI 性能基准的规模和阈值与 NFR6.23 对不上），其余是 Minor。设计的基础设施说法（不改版本、不改 CSP、不改工作流、回滚方式）与现有仓库相符，开发者可以据此实现；Major 和 Minor 建议在审批时作为修改意见处理。
