## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-27T17:13:31Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261227-oas-residence/inception/domain-design/decisions.md > ADR-004; components.md > HouseholdFacts behaviour and PersonForm behaviour | 设计规定"调用方没带出生日期就保留原值，只有明确清空才删掉"，但把"未提供"和"清空"如何区分推给了功能设计。现有编辑页 `apps/web/src/features/family/ProfileSection.tsx` 第 48 行在出生日期为空时直接不带该字段（`extra.birthDate ? {...} : {}`），`updatePerson(id, input: PersonInput)` 的 `birthDate` 又是可选字符串，`validation.ts` 把空串删成缺省。按"缺省即保留"的规则，用户在编辑页清空出生日期会被静默保留，FR1.3 无法实现；PersonForm 的 behaviour 写"编辑页保持现有出生日期栏，可以清空"也没有说明要改提交方式。 | 在功能设计前先在本阶段定下语义：例如编辑页清空时显式提交空串或 null，`updatePerson` 只把"字段缺省"当作保留；并在 PersonForm 的 behaviour 里写明编辑页的提交要随之改动。 | New |
| R-02 | Minor | components.md > OasResidenceEvaluator depends_on; DayClassification summary | Evaluator 用 `sameDayYearsAfter`（在 `packages/domain/src/calendar/calendar.ts`）算 18 岁生日，但依赖里只列了 DayClassification。DayClassification 的概述把 `coverageIntervals`、`countFullDaysAbroad`、`normalizeDays` 归在一起，实际它们在 `engine/days.ts`，日历函数不在其中。 | 补一个日历计算的依赖（或在 DayClassification 的说明里写清它包含哪些函数），让开发者能看出 Evaluator 的全部输入。 | New |
| R-03 | Minor | components.md > OasResidenceEvaluator entities (OasBirthdayYear, LongAbsence) | `OasBirthdayYear` 的识别是 profileId + index，`LongAbsence` 是 participationId，但它们是某一次 OAS 结果的明细，而结果由 profileId + evaluationDate 识别。同一个人在不同评估日期会得到同一个 index 或同一次出行的不同明细，识别不唯一。 | 把明细的识别写成包含 evaluationDate，或在属性里说明它们只是结果的内嵌值、不单独识别。 | New |
| R-04 | Minor | components.md > OasResidenceEvaluator behaviour; decisions.md > ADR-002 | 一次出行跨生日年时，各年的整天在外天数怎么切分，以及"超过一半"用的年天数（365 或 366）都没有定，ADR-002 只说交给功能设计。FR3.3 的"只扣天数最多的一年、相同取前一年"依赖这个切分。 | 在功能设计里写出切分公式和闰年年份天数，并用一个跨闰年的算例核对。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| sensor-traceability | 未运行：命令被当前代理的权限规则拒绝 | 改为人工核对：traceability.json 的 20 个 FR 都有目标，目标组件和实体都存在于 components.md；components.md 的 YAML 名称唯一，引用都写了 owned_by，depends_on 与 dependents 两两对称，依赖图无环 |

### Summary

组件划分清楚，结构上没有环和断开的引用，开发者基本可以据此往下做功能设计。需要在批准前weigh的是出生日期"保留与清空"的语义：按现在的写法，编辑页清空出生日期会失效。
