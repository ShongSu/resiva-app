## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T21:44:22Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | eslint.config.js > `PLANNER_FUNCTIONS`; apps/web/src/lib/eslintGuards.test.ts > `PLANNER_NAMES` 与 "keeps the planner functions out of the engine paths entry" | 守卫只限制 `comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`、`planScenario` 四个名字。`engine/index.ts` 同时导出了 `missingInfoForCell` 和 `preparePlan`。`missingInfoForCell` 内部调用 `evaluatePrValidated` 或 `evaluateCitizenshipValidated`，是对一格做的完整规则计算。普通组件可以直接导入这两个名字，不会被 `no-restricted-imports` 报错，也不会被"调用点只在三个文件"的测试发现。该测试还把受限名单写死成四项，这个缺口被锁住了。 | 把 `missingInfoForCell` 和 `preparePlan` 加进 `PLANNER_FUNCTIONS` 和 `PLANNER_NAMES`，并为这两个名字各补一条"普通组件里导入会报错"的守卫测试。三个规划文件的例外块仍然放开它们。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/code-generation/code-summary.md > 第 6 节"20 人时全部结果的目标是 2.5 秒"；packages/domain/test/planner-u5.test.ts > "scale: 20 people"；traceability.json > NFR6.18、NFR6.19 | 摘要把"20 人 2.5 秒"写成"按 U4 实测基准算出的可达数字"，但本次评审里该规模测试实测约 109 ms（不降速的 Node，当时 `npm run verify` 正在同时运行）。按 4 倍降速也远低于需求写的 1 秒，这个偏离看起来不必要。测试只断言小于 3000 ms，比 NFR6.18 的 CI 基准（不降速小于 1 秒）宽 3 倍，拦不住 10 倍以内的退化。NFR6.19 的"一个人、两条规则搜满五年加最晚返回小于 500 ms"没有任何断言。traceability.json 把 NFR6.18、NFR6.19 记为 `OK`，没有标出这两处差距。 | 把规模测试的上限收紧到需求的 1000 ms，并为一个人两条规则搜满五年加最晚返回加一条 500 ms 的断言；或者在 code-summary.md 里写明保留 3 秒的理由，并把"2.5 秒偏离"改成实测数字。traceability 里 NFR6.18、NFR6.19 的 target 说明哪些部分由 U8 补测。 | New |
| R-03 | Minor | packages/persistence/test/planner-u5.test.ts > "上限：第 201 条返回 LIMIT_REACHED，编辑第 200 条不受限" | 上限检查和写入在同一个 Dexie 事务里（`plannerRepository.ts` 的 `savePlannedTrip`），实现是对的。但测试只有顺序调用，没有"在第 199 条时同时调用两次新建，只成功一条"的用例。转换有 `Promise.all` 并发测试（T11），上限没有，而"上限在事务里"是 NFR 设计专门定下的做法。 | 补一条并发测试：库里有 199 条，用 `Promise.all` 同时保存两条新计划，断言只有一条成功、另一条返回 `LIMIT_REACHED`，总数是 200。 | New |
| R-04 | Minor | apps/web/src/features/planner/PlannedTripFormDialog.tsx > "为某人单独设日期"的展开部分（覆盖报告 `PlannedTripFormDialog.tsx` 行覆盖约 77%） | 为每个人单独设日期是用户数据的写入路径，同一份数据决定对比和转换的结果。code-summary 已说明 jsdom 里点 `<summary>` 不触发 toggle，所以没有组件测试，端到端也没有走这条路径。存储层测试覆盖了按人保存不同日期，界面把输入组装成 `participants` 的这段没有测试。 | 用受控的 `open` 状态或直接渲染已展开的内容测试这条路径；或在端到端里加一个"一人单独设日期并保存"的步骤。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `npx vitest run packages/domain/test/planner-u5.test.ts packages/domain/test/golden/planner-golden.test.ts packages/domain/test/fixtures-u5.test.ts packages/persistence/test/planner-u5.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/planner apps/web/src/lib/eslintGuards.test.ts` | PASS：11 个文件、255 个测试，退出码 0 | 本单元的单元、存储、文案、组件和守卫测试全部通过。 |
| `npm run verify`（评审里重新运行） | PASS：53 个文件、833 个测试；覆盖率行 95.78%、语句 94.19%、分支 85.97%、函数 94.01%；`audit:check` 0 个漏洞；`check:dist` 通过（Worker 文件在预缓存里）；端到端 40 个通过 | 与主持人上一次的结果一致，门槛没有被改动。 |
| `aidlc engine sensor-traceability --stage code-generation --output-path <record>/construction/u5-planner/code-generation/traceability.json` | 未能运行：被子代理权限规则拒绝（`aidlc engine *` 在评审代理里被拦） | 按说明记为说明，不作为 NOT-READY 的理由。我手工核对了 traceability.json：28 个上游 ID 与 coverage 行一一对应，目标文件存在，`NFR6.13` 标 `Deferred` 并指向 u8-release，`NFR6.14`、`NFR6.15` 的 `N/A` 理由成立（总览计算路径没有改动）。主持人报告的 `pass: true` 与此一致。 |
| 快慢路径对照（`planner-u5.test.ts`） | PASS | 9 组固定夹具（人物 A、无 PR 区间、评估日不晚于获批日、首五年、入籍的住前上限加身份空档、"其他"类排除期、监禁排除期、进行中的出行、记录覆盖空档）加 200 组固定种子随机数据，逐项比较"不出行"和"出行"两列的状态和天数。覆盖了 `decide` 之前的三步、首五年窗口、封顶和身份空档，并要求随机数据至少出现 8 种状态。最早达标、最晚返回另与逐日慢路径对照。 |

### Summary

计划的 15 步都有对应实现。规划计算与功能规格第 3、5、6 节一致，PRD T-16 的四个数字（1,340、1,279、1,705、1,644）在 PR 和入籍两条规则上都对得上。存储层的迁移、事务内上限、转换事务、提交后通知、已转换保护、删除人员清理和宽松读出都有实现和测试。Worker 每次新请求都会终止并重建，退回路径和只接受最新请求号也都有实现和测试。`CalculationProvider.tsx` 不碰计划，中英文文案没有违反用词规则。

另写 `PlannedTripFormDialog` 而不改 `TripForm`、开发助手用 shell 改文件（内容已核对，测试通过）、改动旧测试（只是版本号、表数量和"计划"标签的断言，没有放宽）、共用 axe 辅助函数先等 CSS 过渡结束（没有放宽规则）、回滚说明按实测写，这些偏离可以接受。上面四条是 Minor：守卫名单漏了两个导出函数、性能偏离的说法与实测不符、上限缺并发测试、按人单独设日期的界面路径没有测试。
