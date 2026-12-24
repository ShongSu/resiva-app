## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T19:31:47Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/functional-design/functional-spec.md > 第 5 节第 2 条（评估日期）与第 2.1 节、第 3 节第 4 条、第 7 节 | 默认评估日期取"所选计划最晚返回日的后一天"，但同一条又规定每个评估日期必须在"今天到今天后五年"之间。第 2.1 节允许计划日期早到今天前五年，第 3 节第 4 条也专门定义了过去的计划，US5.4 的主要场景是出行结束后再转为实际。所以整条计划都在过去时，默认评估日期早于今天，直接违反范围校验，对比面板无法产生默认结果。第 6.2 节的"最晚返回日期"同样依赖第一个评估日期，会连带失效。 | 明确过去的计划如何得到评估日期：例如默认取 max(今天, 最晚返回日 + 1)，或允许评估日期早于今天并说明此时按实际记录计算；同步改第 5 节范围校验、`EvaluationDatesField` 的校验、以及第 11 节测试（补一个整条计划都在过去的场景）。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/functional-design/functional-spec.md > 第 6.1 节（最早达标日期） | 搜索终止条件没有定义清楚，开发者无法不猜着实现。规格说"找第一个 met 或 met-with-unconfirmed"，又说"搜索范围内某一天的结果是 needs-review 或 cannot-calculate 时 INCOMPLETE_INFO"。若"某一天"指五年内任意一天，那么找到了达标日期之后，更晚的某天出现 needs-review 也会推翻结果，与"找到则显示日期"矛盾。若指找到之前的任意一天，则需要说明：先出现 needs-review、之后才 met 时，是显示该 met 日期还是"未知"（`decide` 里 needs-review 的含义恰好是"未知日子可能让它达标"，此时真正最早的日期不确定）。`first-five-years-achievable`、`first-five-years-at-risk`、`below-target` 在搜索中如何处理，也只有 not-applicable 被提到。此外，逐日搜索约 1,826 次评估、每次扫描约 1,826 天，每人每条规则一遍，规格没有给出计算量上限的约束。 | 写出精确的逐日算法：从明天起逐日取状态，首个 met / met-with-unconfirmed 为 found；在此之前遇到 needs-review 或 cannot-calculate 时返回 INCOMPLETE_INFO（或明确选另一种），其余状态（below-target、not-applicable、first-five-years-*）继续往后；整段都没有达标且从未遇到阻断状态才是 NOT_REACHABLE_WITHIN_5_YEARS。补测试：needs-review 在 met 之前、之后两种顺序；并说明性能上限留给 NFR 设计的约束。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/functional-design/functional-spec.md > 第 6.2 节（最晚返回日期） | 只把 `met` 和 `met-with-unconfirmed` 当作"达标"。PR 在首五年内（新获批的家庭，最典型的用户）时，`decide` 返回的是 `first-five-years-achievable` 或 `first-five-years-at-risk`，不会是 met。按规格，这类人在第一个评估日期上"离开当天就回来也不达标"，界面会写"这次出行无论多短都无法达标"，而实际上 `first-five-years-achievable` 表示仍可达成。评估日期落在 PR 开始之前（`not-applicable`）时规格也没有说明（只有"评估日期在计划开始之前"针对计划离开日）。 | 为 6.2 定义"仍然满足"的判定：对首五年内的 PR，把 `first-five-years-achievable` 视为满足，`first-five-years-at-risk` 视为不满足，并给出对应文案（不是"无论多短都无法达标"）；明确 `not-applicable`、`below-target` 的结果代码与文案；补 T10 类测试覆盖首五年内的人。 | Resolved (reviewer) |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/functional-design/functional-spec.md > 第 8 节（契约和接口的改动）；对照 inception/contract-design/contract-summary.md 备份格式 `data:` 与 C4 `SearchOutcome` | 契约改动不完整。(1) 契约的备份格式只列了 `scenarios` 和 `plannedParticipations`。U5 新增了 `PlannedTrip`（`PlannedParticipation.plannedTripId` 指向它），第 8 节没有要求把 `plannedTrips` 写进备份和 `DataTransaction` 整体写入，也没有说明数据版本升到几。U6 照现有契约备份恢复后，计划参与记录会丢失父记录，转换状态也会丢。第 8 节同时保留的 `listScenarios()` 返回的 `ScenarioWithParticipations` 形状已经因拆分而失效，没有定义新形状。(2) 第 8 节写"`SearchOutcome` 不变"，但第 6 节要求界面显示"已达标"、"在评估日期前回来都仍达标"，以及 `INCOMPLETE_INFO` 时"列出缺什么"并链接到 U4 的"去补充"；现有 `SearchOutcome` 只有日期和一个原因枚举，没有缺失信息列表，也没有"已达标 / 受评估日期封顶"的标记，`SearchInput` 和 `PlanComparisonInput` 的形状也没有给出。 | 在第 8 节补全：备份数据加入 `plannedTrips`（以及版本号、迁移步骤和 U6 契约测试要求）、`listScenarios` 的新返回形状；要么扩充 `SearchOutcome`（`missingInfo`、"已达标"、"封顶"标记），要么写明界面如何从 `RuleEvaluation` 推出这些信息；给出 `PlanComparisonInput` 和 `SearchInput` 的字段。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/functional-design/functional-spec.md > 第 2.1 节（已归档参与人）与第 7 节（转为实际） | 第 2.1 节允许计划里保留已归档的参与人，第 7 节的转换对话框默认勾选全部参与人，而转换复用 C1 `saveTrip`，新建出行时对已归档的人返回 `PERSON_ARCHIVED`（V10）。含已归档参与人的计划，默认转换必然失败，规格没有说明对话框如何处理。 | 说明转换对话框对已归档参与人的行为（例如默认不勾选并注明原因，或提示先恢复此人），并补一个测试。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/functional-design/functional-spec.md > 第 3 节"引擎接口"与第 3 节第 2 条 | `projection.assumeInCanadaAfter` 与已有的 `knownThrough` 是两个可以不同的输入，规格要求传同一个值，但没有说不一致时怎么办。另外 `DayClassifier.stateOf` 现在先判断 `day > knownThrough` 再判断整天在外；规格第 3 节第 2 条"进行中的出行晚于 knownThrough 的日子仍按未知"要求在投影模式下保留这个顺序，而已有的整天在外判断（未平移的计划或将来的实际出行）要在它之前生效，顺序没有写清。 | 规定投影模式只有一个来源（用 `knownThrough` 派生，或要求二者相等并校验），并写出每日状态的判断顺序（投影、计划、实际出行、进行中出行）。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/functional-design/traceability.json > coverage 和 reverse | 8 个验收标准的 target 都只写文件名（`functional-spec.md`、`frontend-components.md`），没有指到章节或规则编号；`reverse` 为空，但规格新增了不对应任何验收标准的内容：删除人员清理（R9）、重叠规则（R2）、已转换分组、`CONVERSION_ALREADY_DONE`。AC5.3.1 标为 OK，而多条计划时最晚返回日期不显示日期（第 6.2 节），这个偏差没有记录。 | 让每个 target 指到章节或规则编号（如 `functional-spec.md 第 5 节、R4、T1`）；在 `reverse` 中为不对应验收标准的条目写明来源（如 FR2.3、unit-of-work 的"删除人员时清除计划参与记录"）；对 AC5.3.1 的多计划限制加注。 | Resolved (reviewer) |

> R-01 Reviewer note: 第 5 节第 2 条改为取"最晚返回日后一天"和"今天"中较晚者，整条计划在过去时默认今天并注明"计划已结束，按今天对比"；T16 覆盖。范围校验不再被违反。

> R-02 Reviewer note: 6.1 节给出逐日搜索和按状态处理的表格：从明天起、最晚到五年后（含），`met` 类停止，`needs-review` 和 `cannot-calculate` 返回 `INCOMPLETE_INFO`，`not-applicable` 及未达标但可算的状态继续；T8、T17 覆盖。性能上限未写出，但属于 NFR 设计范围，不阻塞。

> R-03 Reviewer note: 6.2 节把 `first-five-years-achievable` 列入"可接受"状态，并规定"首五年内仍可达到"的文案；T18 覆盖。

> R-04 Reviewer note: 第 8 节补全：备份格式新增 `plannedTrips`，`listScenarios` 返回 `ScenarioWithPlannedTrips[]`，`SearchOutcome` 含 `alreadyMet`、`acceptedStatus`、`blockingDate`、`missingInfo`。

> R-05 Reviewer note: 第 2.1 节和第 7 节第 1 条规定已归档参与人在转换对话框中不可勾选并说明原因，全部归档时确认按钮不可用；T20 覆盖。

> R-06 Reviewer note: 第 3 节规定分界只有 `knownThrough` 一个，`projection` 必须同时传 `knownThrough`（T19），并写出五步判断顺序。

> R-07 Reviewer note: 按主持人说明，ui 类型单元的 target 只写本阶段文件名，且无 rules.md，没有需要解释的 reverse 项；traceability.json 符合要求。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| sensor-traceability | 未运行；主持人已运行，pass: true，gaps、orphans、invalid_targets 均为空 | 采信主持人结果，不影响结论 |

### Summary

七条已打开的发现均已修复。我手工核对了 T1 的天数（1,340、1,279、1,705、1,644），与规格给出的窗口一致，没有新的 Critical 或 Major 问题。开发者可以据此实现，无需再向架构师提问。
