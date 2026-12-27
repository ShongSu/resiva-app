## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-27T17:21:04Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261227-oas-residence/construction/functional-design/frontend-components.md > 1. 组件层级、4. PersonFields 出生日期栏、5. ProfileSection；functional-spec.md > W4 | 设计把新建人员页画成 "PersonFormPage → PersonFields"，并说 ProfileSection "不动"。实际源码里 `/family/new` 渲染的是 `ProfileSection profile={null}`（apps/web/src/features/family/PersonFormPage.tsx），新建和编辑共用同一个 ProfileSection。出生日期的值放在 ProfileSection 自己的 `extra.birthDate` 里，`PersonFormValues` 和 `toPersonInput` 都没有 birthDate（引导页也用它们）。编辑模式下 ProfileSection 已经渲染 id 为 `person-form-birth` 的 DateField，而 PersonFields 的栏位 id 是 `${prefix}-birth`，prefix 同为 `person-form`，开关一旦打开就会和它重复。设计没有说出生日期的值放在哪里，也没有说编辑模式如何保持关闭，开发者要猜。 | 改写第 1 节层级和第 4、5 节：写明新建页的出生日期栏由 ProfileSection 的 profile 为空分支接入 PersonFields，值存哪里（`PersonFormValues` 还是 `extra`），编辑模式开关关闭，以及栏位 id 和 FIELD_IDS 焦点如何避免重复。删掉 "ProfileSection 不动"。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261227-oas-residence/construction/functional-design/rules.md > BR1.2；functional-spec.md > W5 | 上游 `inception/domain-design/components.md` 的 HouseholdFacts 行为和 ADR-004 写的是 "调用方没带出生日期就保留原值，只有明确清空才删除"。设计按 Q1 A 改为 "整份替换，缺出生日期即清空"，只靠表单每次带上出生日期来满足 FR1.2。这是用户选定的，但上游两份文件没有同步，照 components.md 读的开发者会去改 `updatePerson`（packages/persistence/src/householdFactsRepository.ts 目前是整份替换）。 | 在 BR1.2 或 W5 里写明这是对 ADR-004 的有意改变，并说明 FR1.2 现在靠哪两条测试保证；让 components.md 的 HouseholdFacts 描述不再与之矛盾。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261227-oas-residence/construction/functional-design/rules.md > BR5.1；frontend-components.md > 2. OasResultCard 数据 | 现有 CalculationProvider 的结果缓存是 `Map<string, RuleEvaluation>`，`RULE_VERSIONS` 和 `useRuleEvaluation` 都以封闭的 `RuleId` 联合类型为键，而 ADR-001 明确不把 OAS 加进 `RuleId`。设计只写 "新增取 OAS 结果的 hook" 和缓存键，没说 OAS 结果存在哪个缓存里。现有的 knownThrough 清理（取键的最后一段）和按人员失效（取键的第一段）要求键首为人员 id、尾为 knownThrough，BR5.1 的键顺序恰好满足，但没有写出这个约束。 | 在 BR5.1 补一句：OAS 结果用独立的缓存，键仍以人员 id 开头、以 knownThrough 结尾，以便沿用现有的两种清理；并说明该 hook 不经过 `RuleId`。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261227-oas-residence/construction/functional-design/functional-spec.md > 3. 算例 E10、E7–E9 | E10 想检验 Q2 A 的 "366 天的年要 184 天"，但它的结果（扣第 3 年）在 "超过一半" 和 "没有一年超过一半则扣最多的一年" 两条路径下完全相同，测不出边界。没有任何算例让 183 与 184 在 366 天的年里得到不同结果。也没有算例覆盖：一次离境横跨 18 岁生日（BR3.2 把生日之前的日子算进 183 天，BR3.4 兜底可能因为生日之后只有几天而扣掉第 1 年）、同一年里两次离境、进行中的出行跨进当前生日年。NFR1 点名了这些情形。 | 增加一个在 366 天的年里 183 天与 184 天结果不同的算例（例如另一年没有任何离境天数），再增加一个跨 18 岁生日的算例，写明期望的 outcome 和 longAbsenceYears。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261227-oas-residence/construction/functional-design/rules.md > BR3.4 | 进行中的出行按截止日截断天数，BR3.4 的兜底 "扣天数最多的一年" 会随时间变化。例：已结束的第 5 年里 120 天，当前生日年第 6 年里 70 天，此时第 5 年被扣；离境继续到第 6 年里 130 天时，第 6 年成为最多，第 5 年变回 counted。已计入年数会随日期变化，规则里没有说明，E11 也没有覆盖。 | 在 BR3.4 补充这个行为是有意的（只用截止日前的数据，随时间重算），并加一个算例说明；或规定兜底只在离境已结束时才应用。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261227-oas-residence/construction/functional-design/entities.md > LongAbsence.chargedYearIndexes；functional-spec.md > 2. 状态图 | `chargedYearIndexes` 标为 required，约束却说 "至少一项，除非它只落在 18 岁之前"，两者矛盾（应允许空列表）。状态图缺少文字里说的 computed 到 under-eighteen 的转换（评估日期往前调）。 | 把 `chargedYearIndexes` 写成可为空的列表；在状态图补上 computed 到 under-eighteen 的箭头。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261227-oas-residence/construction/functional-design/traceability.json > upstream_ids、coverage | 上游 requirements.md 的稳定编号包含 NFR1 到 NFR7，traceability.json 只列了 FR，没有 NFR 条目。functional-spec.md 第 6 节有 NFR 落地表，但没有映射成覆盖项。校验命令 `aidlc engine sensor-traceability` 在本次审阅里被权限规则拒绝，没有跑成，以上是人工核对。 | 把 NFR1 到 NFR7 加入 upstream_ids 和 coverage，目标写 functional-spec.md 第 6 节或对应规则。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| sensor-traceability | 未运行：命令被权限规则拒绝 | 改为人工核对：FR1.1 到 FR6.3 都有目标且 BR 编号真实存在；NFR1 到 NFR7 没有条目（见 Minor 一行） |

手工核算：E1、E2（18 岁生日 2028-06-01）、E3（2026-12-26 当天，第 1 年进行中）、E4（三个生日年 365、365、366 天，起止日期正确）、E5、E6（183 天不是长时间离境）、E7（120 与 64，都不过半，扣第 3 年）、E8（并列取前一年）、E9（200 与 365 过半，165 不过半）、E11（2026-01-02 到 2026-12-26 共 359 天）、E13（12 年：0、8、28）全部与 rules.md 的公式一致。BR2.2 的年长在 2 月 29 日出生的人身上只会是 365 或 366。BR2.1、BR3.2 与 calendar.ts 的 `sameDayYearsAfter`、days.ts 的 `abroadIntervals` 和 `coverageIntervals` 的行为一致。BR5.1 的失效方式与 CalculationProvider.tsx 的现有实现兼容。`family.birthDate` 文案键在 en-CA.json 和 zh-Hans.json 里都存在。

### Summary

没有发现 Critical 问题，规则和算例经手算一致，Major 只有一条（新建人员页的接入点与源码不符），不超过 2 条，所以判定 READY。建议在进入代码生成前先修正新建页的组件说明，并补上 366 天年的边界算例。
