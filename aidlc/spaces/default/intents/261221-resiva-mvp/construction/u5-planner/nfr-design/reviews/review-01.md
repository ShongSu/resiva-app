## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T19:41:57Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-design/performance-design.md > 第 4 节"请求、逐人出结果和作废" 与第 3 节退回路径 | 设计写"旧请求在 Worker 里每算完一个人检查一次是否已作废，作废就停止"，但 Worker 是单线程，每个人的计算是同步循环。循环不让出事件循环时，主线程后发来的新请求或作废消息要等整个旧请求算完才会被处理，Worker 里的"是否作废"变量也不会更新。连续快速改动五次，五个请求会各自算完整个家庭（20 人约 1 至 2.5 秒），最新结果要排在前四个之后才出现，与 NFR6.21"旧搜索不继续占用计算"和"连续五次改动只显示最后一次"（NFR6.21 的目标是显示，但占用计算的要求也写了）不符。主线程退回路径用 `setTimeout(0)` 让出，这个问题只出现在 Worker 路径。 | 写明作废的做法：要么每算完一个人就让出一次事件循环（例如 `await` 一个 `MessageChannel` 或 `setTimeout(0)`）再检查最新请求号；要么新请求到来时主线程直接 `terminate()` 当前 Worker 并重建。组件测试加一条：连续发出五个请求，旧请求不再产生消息，且只有最后一个请求的结果被接受。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-design/performance-design.md > 第 2 节第 1、5 点与第 4 节"调整后的目标" | 调整后的目标（20 人 2.5 秒）只按"每人两次分类约 50 至 80 ms"推出，没有算入三项成本。其一，第 5 点规定某一格是 `needs-review` 或 `cannot-calculate` 时对这一格再做一次完整计算以取 `missingInfo`。覆盖区间不完整的家庭恰好大量出现 `needs-review`，最坏情况是 20 人 × 3 个评估日期 × 2 列 × 2 条规则共 240 次完整扫描，又回到 U4 的约 20 ms 一次（4 倍降速约 5 秒），快速路径失效。其二，第 1 点让规划入口对每个人的快照做一次 zod 校验，而 U4 的 40 ms 基准里就包含这部分校验，每次请求 20 份快照的校验成本没有单独计入，而快照读出时已经过校验。其三，快照的结构化克隆成本没有计入。这样 2.5 秒和"第一个人 300 ms"没有依据，也就谈不上诚实记录偏离。 | 把 `missingInfo` 的生成也放进前缀和路径：缺失信息只取决于"不出行"一列的未知区间，每人每条规则每列最多算一次，不按评估日期重复。写明 zod 校验放在哪里（主线程读出时已校验的快照不再在 Worker 里校验，或只校验计划），并把校验和克隆成本加进估算。目标改成包含最坏情况（全部为 `needs-review`）的数字，并加一个对应的 CI 规模夹具。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-design/performance-design.md > 第 2 节第 3、4 点 | 设计说取出的数量"交给现有的 decide，不复制规则"，但 `prResidency.ts` 和 `citizenshipResidency.ts` 里 `decide` 之前还有三步：没有 PR 区间返回 `cannot-calculate`；评估日不晚于 PR 获批日返回 `not-applicable`；入籍规则下类别为"其他"的排除期与窗口相交返回 `needs-review`（`COMPLEX_CASE`）。PR 在首五年内的窗口还是从 PR 获批日起，不是滚动五年。最早达标搜索表（functional-spec 6.1）依赖 `not-applicable` 和 `needs-review`，这些步骤文中没有出现，开发者要自己从代码里推。快速路径实际上复制了两条规则的外壳。 | 在设计里列出快速路径必须复现的外壳步骤，包括首五年的窗口起点、复杂排除期的判断（按评估日逐日取，需要 O(1) 或按排除期条数取），或者把两个 `evaluateValidated` 改成接收"数量来源"，让慢路径和快路径共用同一个外壳。随机对照测试的生成器要覆盖无 PR、PR 之前、`other` 类排除期。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-design/traceability.json > NFR6.18 与 performance-design.md > 第 4 节偏离说明 | 需求侧 Q1 的选择是对比 1 秒内，设计把 20 人的目标放宽到 2.5 秒，这是对人已确认目标的改动。设计正文写了偏离，但追溯文件把 NFR6.18 标为 `OK`，"Assumptions & Open Questions"写 `None.`，需求文件没有改，人在批准时看不到这是一个需要他决定的偏离。另外，目标按"4 倍降速的 Chromium"测，而 Playwright 经 CDP 设置的 CPU 降速作用在页面主线程，不一定作用到专用 Worker，Worker 里的计算可能没有被降速，测出的数字会偏乐观。 | 把 NFR6.18 在追溯文件里标为带偏离说明的状态，并把"20 人放宽到 2.5 秒"写进 Assumptions & Open Questions，供人在评审点确认。写明 Worker 内计算的降速测量方式（例如对 Worker 目标单独设置降速，或在测量里按倍数换算）。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-design/security-design.md > 第 1 节"只有一个规划入口"与"总览不碰计划" | ESLint 守卫的写法有三处不明。其一，三个规划文件的例外块"保留 Dexie、时钟和 `NO_INNER_HTML`"，没有提到保留对 `evaluatePrResidency`、`evaluateCitizenshipResidency` 的限制；flat config 里同名规则整体替换，漏掉就等于允许规划文件调用总览引擎。其二，"规划提供者不导入 evaluatePrResidency、evaluateCitizenshipResidency 以外的总览函数"读起来是允许导入这两个函数，与 `eslintGuards.test.ts` 的调用点扫描（引擎调用点只能是 `CalculationProvider.tsx`）矛盾。其三，现有测试读取 `no-restricted-imports` 的 `paths[0].importNames` 并要求它恰好等于两个引擎函数名，新增 `PLANNER_FUNCTIONS` 若放进 `paths[0]` 会让这个测试失败，且该测试要求契约文档里有 `export function <name>(` 的原文，规划函数要写回 contract-summary 才能通过。 | 写明例外块保留引擎函数限制；改写那句话为"规划文件不得调用 `evaluate*`"并加对应断言；规定 `PLANNER_FUNCTIONS` 放在 `paths` 的第二项，同时更新现有测试和 contract-summary 里的函数声明。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-design/security-design.md > 第 2 节"转为实际"与 performance-design.md > 第 3 节"退回路径" | 两处与现有代码不符。事务范围写的是 `persons`，实际的表是 `people`。退回路径只在"创建 Worker 失败时"触发，但模块 Worker 加载失败（预缓存缺失、不支持）通常不是构造函数抛错，而是异步的 `onerror`；设计里 `onerror` 只转成 `PLANNER_FAILED`，没有说明首条消息之前的错误要切到退回路径。 | 表名改为 `people`。规定：在 Worker 发出第一条消息之前收到 `onerror`，就改用主线程退回路径并重发当前请求，之后的错误才显示 `PLANNER_FAILED`。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| aidlc engine sensor-traceability --stage nfr-design | 未在本评审中运行；主持人报告 pass: true | 说明：沿用主持人的结果。我另外核对了编号与上游性能和安全要求一致，但追溯状态没有反映 NFR6.18 的目标偏离，见 Minor 发现。 |

核对结论（没有发现问题的部分）：
- 前缀和能复现 `decide` 需要的数量：PR 的计入和未知天数、首五年剩余天数（只取决于日期）、入籍的 PR 期间半天和 PR 之前半天（封顶在取窗口和之后再做）、最好情况、排除天数、身份空档。首五年的窗口起点不早于今天前五年，分类范围（今天前五年到今天后五年）覆盖全部评估日期和最早达标的候选日期。
- 最晚返回日期：从"不出行"一列扣除新增整天在外日子，计入和未知都只减不增，PR 的可接受状态（计入达标，或计入加剩余达标）和入籍的计入半天都随返回日单调不增，二分成立。
- 事务和提交后通知：现有 `write` 辅助函数已经是"事务成功后才发布"，`writeTripInTx` 拆分和 `convertToActual` 发两条通知在现有结构下可行；`LIMIT_REACHED` 在 `DOMAIN_ERROR_CODES` 中确实还没有，设计要新增。
- Worker、CSP、预缓存：`worker-src 'self'` 已在 `csp-plugin.ts` 和 `check-dist.mjs` 中，Worker 脚本输出为 `assets/*.js`，被现有的 `globPatterns` 和 `check-dist` 的预缓存检查覆盖，无需改 `vite.config.ts`。
- 迁移：`MIGRATION_V3` 与 `MIGRATION_V2` 的写法一致，表数量 10 加 3 为 13。

### Summary

没有 Critical，两条 Major（Worker 里的作废在同步循环下不起作用；调整后的性能目标没有覆盖 `needs-review` 的完整计算、校验和克隆成本）都有明确的改法，且在 READY 条件之内（不超过 2 条 Major）。前缀和、二分、事务拆分、CSP 与预缓存的核对都成立；进入代码生成前应先按两条 Major 补上作废方式和最坏情况的目标。
