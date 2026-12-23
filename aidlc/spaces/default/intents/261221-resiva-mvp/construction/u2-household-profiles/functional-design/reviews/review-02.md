## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明没有给出 `Date for this review:` 行，按规则不推测日期
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/functional-spec.md > 第 3 节 V4、V6（以及第 2 节 RuleException、ExclusionPeriod 的 startDate / endDate） | 例外和排除期的结束日期必填，并且不能晚于今天。正在进行中的情况因此无法如实录入：例如现在仍在缓刑、到 2027 年才结束，或者现在仍在境外陪同公民配偶。用户只能把结束日期填成今天，以后的日子不会被扣除。U5 规划在估算未来入籍日期时会把这些日子算进去，结果多算天数，和 FR9.5"排除期内的天数直接从入籍天数中扣除"以及 US2.5"系统不会替我多算天数"相冲突。 | 为例外和排除期定一条明确规则，二选一：允许结束日期是将来的日期（例如已知的缓刑结束日），或者像身份区间一样允许结束日期留空、表示"至今"。写进 V4 和 V6，补上对应的测试场景，并写明 U4 和 U5 怎样处理将来的那一部分日子。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/functional-spec.md > 第 5 节最后一段（Dexie 数据格式版本从 1 升到 2）和第 2 节最后一段 | 两处说法互相矛盾：第 2 节说"U2 不新增实体、表或字段"，第 5 节又说要为例外、排除期、证件"新建表和索引"。要确认 U1 是否已经建了这三张表，只能看 U1 的代码，审阅范围内无法核实。另外，契约 C7 规定本地 IndexedDB 和 JSON 备份"使用同一套 `schemaVersion` 和迁移步骤"，迁移步骤是 `packages/persistence/src/migrations/` 里配有测试的纯函数，而 C7 第一版的备份 `schemaVersion` 固定为 1。设计没有说明这次本地版本升到 2 是否就是 C7 的 `schemaVersion`，`Household.schemaVersion` 和 `LocalSettings.schemaVersion` 会不会变，也没说明 U6 备份格式的第一版因此该是 1 还是 2。开发者只能自己猜。 | 删掉其中一种说法，写清 U2 是否新建表。写明本地数据格式版本和 C7 `schemaVersion` 的关系：是同一个数，还是 Dexie 自己的版本号与 C7 无关。如果是同一个数，就写明升级步骤放在 `packages/persistence/src/migrations/` 下、配测试，并告诉 U6 备份第一版的版本号。需要改契约的，回到 contract-summary 的 C7 一起改。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/functional-spec.md > 第 6 节 R4 和 WF1 第 4 步最后一点 | R4 规定"归档的人不能参加新出行"，但这条规则只靠界面实现（U1 表单只给当前人员录入，U3 选择器不列归档的人）。第 3 节又说"所有校验都在存储接口里执行"，契约 C1 也要求 FR2 的校验在存储接口里执行。`saveTrip` 没有对应的拒绝规则，也没有错误代码，以后的 U5 计划转实际、U7 CSV 导入（按昵称匹配人员）都可以绕过界面给归档的人写入新出行。另外，归档的人已有的出行能不能编辑，归档的人的详情页能不能改数据，都没有写。 | 二选一并写进规格：在存储接口里加一条校验（新建出行时参与人是归档的人就拒绝，写明错误代码和由哪个单元的 `saveTrip` 实现），或者把 R4 明确降为"只是界面不提供选择"，并写明 U5、U7 怎样处理归档的人。同时写明归档的人已有的出行和档案数据能否编辑。 | Unresolved |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/traceability.json > coverage 中 AC2.8.1 | AC2.8.1（40 天排除期从入籍天数中扣除）标为 `N/A`，理由是由 U4 实现。但 `N/A` 表示这条在本版本不适用，而这条是 Must 级的验收条件，会在 U4 实现。unit-of-work-story-map.md 里 US2.8 只分给 U2，U4 不在这一行上，所以既不能交给 U4，U4 也不会被要求覆盖它。照现在这样，AC2.8.1 在整个追溯链里没有任何单元负责建成。 | 让这条有人负责：回到 Units Generation 把 U4 加到 US2.8 那一行，然后这里的 target 写 `u4-citizenship-results` 交给 U4；或者在 U2 里覆盖它。如果两种都不做，就把它标成 `GAP`，让产品负责人在审批时看到，不要标成 `N/A`。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/functional-spec.md > 第 3 节 V3、V4、V6、V7、V8 和第 7 节 | 只有 V1 写了细分代码（`END_BEFORE_START`），V2、V5 写了 `conflictingId`。V3"不能是将来的日期"没有写任何错误代码；V4、V6、V8 只写了 `VALIDATION_FAILED`，没有写细分代码；V7 没写 `conflictingId`。契约规定接口只返回代码、文字由 i18n 翻译，AC2.7.2 要求"说明原因"，所以开发者要自己发明这些代码。测试场景里也没有 AC2.7.2（例外日期无效）、V3、V6 和 V8 必填项缺失的反例。 | 为每条校验写明 `issues[].code`（例如 `END_BEFORE_START`、`REQUIRED`、`FUTURE_DATE`）和出错字段，V7 写明 `conflictingId`。在第 7 节补上：例外的结束日期早于开始日期被拒绝并说明原因（AC2.7.2）、将来日期被拒绝、证件缺到期日被拒绝。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/functional-spec.md > 第 3 节 V3 来源列和 V9 来源列 | V3 和 V9 的来源写的是"U1 functional-spec 第 6 节"。这是另一个单元的设计文件，不在共享契约里，审阅时无法核实。V3 用到"今天"，但规格没有写今天从哪里来；契约要求测试里日期写死，存储接口需要一个可以注入的当前日期。V3 还让有已知将来到期日的临时身份（例如 2027 年到期的工作许可）只能把结束日期留空，留空就表示一直有效。 | 把这两条规则的依据写进本单元的规格，引用需求或契约，不引用 U1 的设计文件。写明存储接口里的"今天"来自可以注入的时钟。写明临时身份有已知将来结束日期时怎样录入。 | Unresolved |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/functional-spec.md > 第 3 节 SPECIAL_OVERLAP 说明和第 5 节 previewDeletePerson 说明 | 规格说这两项新增"属于契约允许的新增改动"。contract-summary 第 5 节允许新增方法和可选字段，没有提到给 `DomainError.code` 加新取值。这两项也没有写回 contract-summary，所以 U4、U6、U7 在共享契约里看不到。契约里 `deletePerson` 返回的 `DeletePersonSummary` 写着"用于确认框预览"，现在预览改由新方法提供，`deletePerson` 的返回值还有什么用途也没有写。 | 把 `SPECIAL_OVERLAP`、`previewDeletePerson` 和 `DeletePersonSummary` 的字段写回 contract-summary 的 C1，或者在本规格里明确列为对 C1 的改动，并写明 `deletePerson` 还返回同样的汇总。 | Unresolved |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/functional-spec.md > WF1 第 1 步（对照 inception/refined-mockups/mockups.md 4.1、4.2） | mockups 4.1 的人员列表每行有"需要确认的数量"，WF1 没有这一项，也没有说明交给 U4。mockups 4.2 要求从总览点"去补充"时滚动到对应分组、展开并移动焦点（US4.7），这个页面由 U2 建，但设计没有给每个分组定一个可以跳转的标识。 | 在 WF1 里写明"需要确认的数量"由 U4 补上，或者本单元先留出位置。在 WF6 和 frontend-components 里给六个分组各定一个稳定的跳转标识（对应契约 `missingInfo.section` 的 status、coverage、trips、special），写明 U4 用它跳转。 | Resolved (reviewer) |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/frontend-components.md > 第 2 节 ShowArchivedToggle、DeletePersonDialog | 两份文件有出入：frontend-components 写"N 为 0 时不显示开关"，functional-spec WF1 第 2 步没有这个例外。开关打开时恢复了最后一个归档的人，开关会消失，此时列表状态没有写。DeletePersonDialog 有 `error` 状态，但预览失败时能不能继续点"永久删除"也没有写。全部人员都被归档时，总览显示"先添加一位家庭成员"，但这时家里其实有人，这句提示不对。 | 统一两份文件对开关的说法，写明 N 变成 0 时开关关闭。写明预览失败时禁用"永久删除"并提供重试。全部人员都已归档时给一句不同的提示，例如"所有人都已归档"，并指向"显示已归档"。 | Unresolved |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/traceability.json > coverage 和 reverse | 没有 `reverse` 数组，但设计新增了几项不来自任何验收条件的内容：`SPECIAL_OVERLAP`、`previewDeletePerson`、V3 不能是将来日期、数据格式升级、归档的人在出行列表里的标记。AC2.3.1 的 target 只写了 frontend-components.md，而主要流程在 functional-spec.md 的 WF2。 | 加上 `reverse` 数组，列出这些新增内容和它们的来源（Q2、Q3、Q4 或契约）。AC2.3.1 的 target 同时写上 functional-spec.md。 | Unresolved |
| R-11 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/functional-spec.md > 第 3 节"细分代码和 conflictingId"一段，以及第 5 节"与备份格式版本的关系" | 规格把共享契约的修改都推迟到 U6：新增错误代码"在 U6 统一更新备份格式时一并补写"，C7"第一版为 1"也由 U6 改。可是 U3、U4、U5、U7 都在 U6 之前开发，它们读的是 contract-summary。在 U6 之前，C1 里没有 `PERSON_ARCHIVED` 和 V10 这项要求；C7 一边写"本地数据使用同一套 schemaVersion"，一边写备份 schemaVersion 固定为 1，而本地版本已经是 2。类型改动可以从代码里看到，但 V10 是行为要求，只看类型发现不了。 | 在 U2 的代码生成阶段就把 C1 的新增（错误代码、细分代码、`previewDeletePerson`、V10 对 `saveTrip` 和 `applyTripChange` 的要求）和 C7 版本号的说明写回 contract-summary，不要等到 U6。 | New |
| R-12 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/functional-design/traceability.json > coverage 中 AC2.8.1；inception/units-generation/unit-of-work-story-map.md > US2.8 一行 | AC2.8.1 交给了 U4，但故事映射里 US2.8 仍然只分给 U2。U4 的追溯文件按故事映射列上游条目，不会列出 AC2.8.1，所以没有检查保证 U4 真的做了这 40 天扣除的验收。目前只靠 unit-of-work.md 里"扣除排除期"这一句。 | 在 unit-of-work-story-map.md 的 US2.8 一行加上 U4（或在 U4 的功能设计输入中明确列出 AC2.8.1），让 U4 的追溯文件覆盖它。 | New |

> R-01 Reviewer note: 第 2 节和 V4、V6 允许结束日期留空（仍在持续，计算到评估日为止）或填将来的已知日期；V5、V7 把留空视为无限远；加了 T16、T17，并写明 U5 按已知结束日期扣除。

> R-02 Reviewer note: 第 2 节和第 5 节说法一致：实体和字段不变，U2 新建 ruleExceptions、exclusionPeriods、documents 三张表；本地版本 1 升到 2，放在 migrations 里，配 T22；写明本地版本就是 C7 的 schemaVersion，U6 备份第一版取当时的本地版本。契约文档推迟到 U6 才改的问题另列为新发现。

> R-03 Reviewer note: 加了 V10、`PERSON_ARCHIVED`、T20、T21，也写明了已归档的人已有记录可以编辑，这部分已解决。仍缺执行点：第 5 节的方法表没有 `saveTrip` 和 `applyTripChange`，没写由哪个单元在哪个方法里加 V10。U3 只依赖 U1，和 U2 并行开发，"给出行加参与人"走的是 U3 的 `applyTripChange`。编辑一条已有出行时，存储接口怎样区分"原有的归档参与人"和"新加的参与人"也没有写，T20、T21 因此无法照着实现。

> R-04 Reviewer note: AC2.8.1 改为 `Deferred`，target 是 u4-citizenship-results。unit-of-work.md 中 U4 的"负责"写了"扣除排除期"，所以有单元负责。故事映射没有同步，另列为新发现。

> R-05 Reviewer note: V4、V6、V8 写了细分代码，V7 通过"同 V5"带 `conflictingId`；T15 至 T19 补了反例。V3 表格里还缺代码，并入 R-06。

> R-06 Reviewer note: "今天"由 apps/web 传入的 `today()` 提供，这部分已解决。仍未改：V3 的来源列还是"U1 functional-spec 第 6 节"；V3 的"违反时"一栏没有 `VALIDATION_FAILED` 和 `FUTURE_DATE`，只有 T18 写了；临时身份有已知的将来结束日期（例如工作许可 2027 年到期）怎样录入，仍然没写。

> R-07 Reviewer note: 规格里列出了对 C1 的新增（`SPECIAL_OVERLAP`、`PERSON_ARCHIVED`、`FUTURE_DATE`、`TOO_LONG`、`previewDeletePerson` 和 `DeletePersonSummary` 的字段），这部分已解决。仍有两处没改：规格还说新增错误代码"属于契约允许的新增改动"，但 contract-summary 第 5 节只允许新增方法和可选字段，`DomainError.code` 是一个 enum；`deletePerson` 现在返回什么（是否仍返回同样的汇总）没有写。

> R-08 Reviewer note: 第 5 节给六个分组定了 id 和 `/family/{personId}#section-...` 地址，frontend-components 写了滚动、展开、移焦点；"需要确认的数量"写明由 U4 加上。

> R-09 Reviewer note: functional-spec 写了"所有人都已归档"的提示，删除预览失败时禁用"永久删除"，这部分已解决。frontend-components 3.3 第 2 步仍写"没有就显示'先添加一位家庭成员'"，与 WF1 第 4 步不一致；PersonList 没有"所有人都已归档"的状态；开关打开时恢复了最后一个归档的人，N 变成 0，开关的状态仍然没写。

> R-10 Reviewer note: AC2.3.1 的 target 已改为 functional-spec.md。traceability.json 仍然没有 `reverse` 数组，第 1 轮列出的新增内容（`SPECIAL_OVERLAP`、`PERSON_ARCHIVED`、`previewDeletePerson`、V3 不能是将来日期、数据格式升级、出行列表的"已归档"标记、分组锚点）还是没有登记来源。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 未运行 | 阶段文件给审阅人列的检查是传感器（required-sections、upstream-coverage、traceability 等），由引擎在写入和审批时运行；派发说明没有要求审阅人运行命令 | 以上结论来自逐条对照共享输入：contract-summary C1、C2、C7 和第 5 节，unit-of-work.md U2、U4，unit-of-work-story-map.md，stories.md US2.2 至 US2.9，requirements.md FR2、FR3.1、FR8.4、FR9.5、FR14.1，mockups.md 4.1、4.2 |

### Summary

第 1 轮的 4 条 Major 中，R-01、R-02、R-04 已解决；R-03 只解决了一部分，V10 有了规则和错误代码，但还没写由哪个单元在 `saveTrip` 和 `applyTripChange` 里执行，也没写编辑时怎样认定"新加的参与人"。现在没有 Critical，只有 1 条 Major，所以结论是 READY。其余都是 Minor，大多与契约写回和文件之间的说法统一有关，建议在代码生成前一并处理。
