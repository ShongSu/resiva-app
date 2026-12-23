## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明中没有 `Date for this review:` 一行，未自行推断
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 3 节 V1、V2、V3、V8、V10 与第 5 节末段 | 规格使用的错误代码与现有代码和契约 C1 不一致。`INVALID_RANGE`、`NO_PARTICIPANTS`、`INVALID_VALUE` 在 `packages/domain/src/contracts/common.ts` 的 `DOMAIN_ERROR_CODES` 和 `ISSUE_CODES` 中都不存在。现有做法是顶层 `VALIDATION_FAILED` 加细分代码（`RETURN_BEFORE_DEPARTURE`、`INVALID`、`TOO_LONG`），没有出行的 `PARTICIPANT_REQUIRED`（契约 C1 第 166 行已定义，且已在代码里）也被规格改叫 `NO_PARTICIPANTS` 并说要"写回"契约。V10 写"代码带第一个冲突的人员 id"也没说顶层代码是什么。开发者无法判断该沿用哪套代码，界面翻译表也会分叉。 | 把 V1 至 V10 的错误全部改写成现有的"顶层代码 + 细分代码"：无参与人用 `PARTICIPANT_REQUIRED`；V1 用 `VALIDATION_FAILED` + `RETURN_BEFORE_DEPARTURE`；V2、V8 需要新细分代码时，在规格里列出确切的新增名字及所属顶层代码；删去"新增 `NO_PARTICIPANTS`"一句。V10 写明失败时返回的顶层代码（`TRIP_OVERLAP` 或 `PERSON_ARCHIVED`）和 `issues[].path` 里的参与人下标。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > WF2 第 3 至 4 步（Q3、Q4）与第 5 节 `applyTripChange`；packages/domain/src/contracts/inputs.ts > `TripChange`、`TripInput`、`TripParticipantInputSchema` | Q3 规则在现有输入结构上无法实现，也有歧义。（1）`TripChange.update` 只带一份 `TripInput`，里面每个参与人都有自己的完整日期。仓储收到后分不清"用户在表单里改了共用日期"和"用户给某人手动填了单独日期"，也就无法判断哪些人该按 Q3 保持不变。（2）WF2 第 1 步说编辑表单里不同日期的人"单独设置日期"默认展开，用户在 `all-participants` 下改了某个人的单独日期时，是按他填的改，还是按 Q3 视为"已单独设置"保持不变，没有写。（3）"原日期"取"出现次数最多的一组"，次数相同取离开日期最早；离开日期相同、返回日期不同时仍未决定，进行中（返回日期为空）是否算一组也没写。（4）新加入的人用共用日期，但共用日期在输入里没有字段。（5）已归档的现有参与人在 `all-participants` 下日期是否随之改动，未说明。 | 在规格里定义 `all-participants` 的输入形状：增加"共用新日期"和"每人是否单独设置"的字段，或让预览和提交都由界面传入"原日期组"。逐条写清上述 5 点，包括并列时的最终取舍和进行中的比较方式，并补对应测试（并列、已归档参与人、用户在表单里手改了单独日期）。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > WF4 第 2 至 4 步与第 5 节 `listTrips`；frontend-components.md > `TripFilters`、`TripTable` | 出行列表的行含义和筛选口径没有定义。一次共享出行里每个人有自己的日期，但表格列"人员、离开日期、返回日期、天数"没说一行是一条出行还是一条参与记录。"全部家人"时同一出行是显示一行还是每人一行也没说。"天数"列没有定义：是否含首尾、进行中算到哪一天、用不用 `ResidencyEngine`，而 U3 的范围声明不做计算。年份、"进行中"状态、国家筛选按出行还是按某个人的参与记录匹配也未说明（出行里 Mom 已回来、Dad 仍在境外时，"进行中"如何算）。`listTrips` 的 `TripFilter` 现在只有 `profileId`，"全部家人"是否等于不传、是否包含已归档的人，也没有写。AC3.8.2（Mom 在 2024 年只显示 Mom 的出行）无法据此做到唯一实现。 | 规定：列表一行对应一条参与记录还是一条出行，以及两种情况下日期列显示谁的日期；"天数"列给出公式（或删除该列）；筛选条件以哪条参与记录为准；写出 `TripFilter` 的完整字段名、类型和"全部家人"、已归档人员的取值。T20、T21 补一个共享出行日期不同的用例。 | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 5 节、"契约文档要写回"一段 | 规格说 `previewTripChange` 是"新增"并需要写回契约，但 `contract-summary.md` 第 131 行已经定义了 `previewTripChange` 和返回类型 `TripChangePreview`；`packages/domain` 里至今没有 `TripChangePreview` 的类型。规格也没有给出该类型的字段（将改动、不变及原因、新增、移除、冲突）。 | 改成"在 `packages/domain` 实现已有的 `previewTripChange`"，并在规格里列出 `TripChangePreview` 的字段结构。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 2 节 returnDate/ongoing、V2、V4、V5 | 进行中的表示方式没落到输入上。`TripParticipantInputSchema.returnDate` 现在是必填 `string`，也没有 `ongoing` 字段；仓储写入时写死 `ongoing: false`。规格只说"`returnDate` 可为空"，没说是用 `returnDate: null` 推出 `ongoing`，还是新增 `ongoing` 字段（同时给两个会出现不一致的组合）。现有的 `findTripOverlap` 也需要把空结束日期当作无限远。V5 与 V4 重复，没有额外规则。进行中的离开日期晚于"计算到"日期、实际出行的将来日期是否允许（`FUTURE_DATE`），也没有写。 | 写明输入契约：用 `returnDate: null` 并由存储层推出 `ongoing`，或新增字段并说明冲突组合的拒绝方式。明确 `findTripOverlap` 对空结束日期的处理，合并 V5 到 V4，说明将来日期的规则。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 3 节 V6、V10 | 编号 V10 在 `contract-summary.md` 里指"只检查新加入的参与人是否已归档"，本规格用 V10 指"共享保存原子性"，同一个编号两个含义，V6 的来源列又写"V10"，容易读错。V6 对 `update` 只检查新加入的人这一点，规格没有明说。 | 把原子性规则改用 U3 自己的编号，或在 V6 写明"只检查本次新加入的参与人，已在出行里的已归档参与人保留"。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > WF2 第 2 步 | "只改这一个人"同时会改目的、备注、目的地，这些是整次出行共有的，等于也改了其他同行人看到的内容，但预览清单里没有这一项，用户看到的选项名称"只改这一个人"也与此不符。同行人只有一人时直接保存，那么这时添加同行人（Q4）走哪个接口、是否有预览，也没有写。 | 在预览里增加"共同内容将变化"一组，或把共同内容的修改限定在 `all-participants`；写明单参与人出行添加同行人的流程。 | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 7 节测试场景 | 场景缺少：V5、V8、V9 的拒绝；进行中出行与此后日期的出行重叠（无限远结束）；`save` 时勾选已归档的人（`PERSON_ARCHIVED`）；编辑时新加入已归档的人，而已在出行里的已归档人保留；Q3 的并列取舍。T3 只覆盖写入失败，AC3.5.3 的"重新打开后要么都有要么都没有"没有对应的重新加载检查。 | 补上述场景，并在 T3 增加"重新打开数据库后检查两人都没有记录"。 | Resolved (reviewer) |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/traceability.json | 覆盖目标只写到文件名（`functional-spec.md`），没有指向具体的 WF、V 或 T 编号，核对时无法定位；各项在文件内确实有对应内容，所以标 OK 属实，但 AC3.2.1（多目的地保存为一次连续离境）只有 T5 一个测试。`reverse` 为空，但 R1 至 R9、V8 的国家代码规则没有上游来源。 | 把 `target` 改成 `functional-spec.md#WF1`、`T5` 这类可定位的写法；`reverse` 里列出没有上游验收标准的规则或标注原因。 | Unresolved |
| R-10 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 5 节 `listTrips`、WF2 第 1 步和第 3 步 | 编辑共享出行需要这次出行全部参与记录的日期：表单要显示每人自己的日期，还要算 `originalShared`（WF2 第 3 步写明"全部参与记录"）。但 `listTrips` 在筛选时"只保留满足条件的参与记录"，默认筛选又是当前这一个人，所以编辑表单从列表行拿到的往往只有这一条参与记录。同一段还写"保留出行里所有参与人的昵称供同行栏显示"，与"只保留满足条件的参与记录"自相矛盾，返回形状（沿用 `TripWithParticipations`）没有位置放"被过滤掉的同行人"。契约 `repositories.ts` 里也没有按 id 读取整次出行的方法。开发者只能猜：用不完整的数据算 `originalShared` 会得出错误的共用日期，导致 Q3 的逐人规则作用错对象。 | 二选一并写明：（a）`listTrips` 返回每次出行的全部参与记录，另带一个标记指出哪些满足筛选，界面再按标记展开成行；或（b）新增只读的 `getTrip(id)`，编辑和预览打开时用它取全部参与记录。同时说明"同行"栏的数据从哪里来，并补一个测试：按单人筛选后编辑三人共享出行，`originalShared` 仍按三人算。 | New |
| R-11 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 3 节开头的编号说明、V5、V6，第 7 节 T9、T23 | 合并 V5 后编号对不上：开头说契约里的 V10（已归档）改称 V6，但表里已归档规则是 V5，V6 是"参与人必须存在"（`NOT_FOUND`）。T9 的来源写 V5（应为 V4，重叠规则），T23 的来源写 V6（应为 V5）。`contract-summary.md` 第 174 行的 V10 也还没有对应的写回说明。 | 统一说法：开头改为"V10 在本文件里改称 V5"，并把 T9 来源改为 V4、T23 来源改为 V5；写回清单里加一句 V10 与 V5 的对应关系。 | New |
| R-12 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 5 节 `TripChangePreview.unchanged` | `unchanged` 的原因取值有 `individually-set` 和 `not-affected`，但 WF2 只说明了 `individually-set`，没有写 `not-affected` 在什么情况下出现（例如日期恰好等于 `newShared`，或"只改这一个人"时的其他同行人），界面分组"保持不变"也只给了一种原因。 | 写明 `not-affected` 的出现条件和预览里的显示，或删去这个取值。 | New |
| R-13 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/functional-design/functional-spec.md > 第 7 节 T28 | 场景描述写"三人中人数最多的日期组出现并列"，括号里却是"四人出行"，两处不一致。 | 改成四人出行，或写出具体日期，让期望结果可直接核对。 | New |

> R-01 Reviewer note: 第 3 节开头改用现有的两层代码：`VALIDATION_FAILED`、`PARTICIPANT_REQUIRED`、`TRIP_OVERLAP`、`PERSON_ARCHIVED`、`NOT_FOUND`，细分代码 `REQUIRED`、`INVALID`、`INVALID_DATE`、`FUTURE_DATE`、`TOO_LONG`、`RETURN_BEFORE_DEPARTURE` 都在 `packages/domain/src/contracts/common.ts` 的 `ISSUE_CODES` 里。只新增 `DUPLICATE`，并列入写回契约的清单。V9 写明返回第一个冲突的顶层代码并在 `issues` 列出全部。

> R-02 Reviewer note: `TripChange` 拆成 `this-person` 和 `all-participants`，带 `originalShared`、`newShared`、`overrides`、`participantIds`。三条逐人规则确定；并列取舍写到返回日期，进行中排在有返回日期之后；已归档的原有参与人按同样三条处理。T28、T29 覆盖。

> R-03 Reviewer note: 列表一行为一条参与记录，不显示天数，筛选和状态按参与记录定义，`TripFilter` 字段完整，"全部家人"包含已归档的人，T33 补了日期不同的共享出行。这次拆分带来的新问题见下面新发现。

> R-04 Reviewer note: 改为实现契约 C1 里已有的 `previewTripChange`，并给出 `TripChangePreview` 字段。

> R-05 Reviewer note: 用 `returnDate: null` 表示进行中，由存储层写 `ongoing`；V4 写明进行中视为无限远，V5 已并入 V4；将来日期沿用 U1 的 `FUTURE_DATE`。

> R-06 Reviewer note: 原子性规则的编号已改为 V9，V10 不再使用。但改名时引入了新的编号矛盾，见新发现 N-02。

> R-07 Reviewer note: "只改这一个人"只改日期，共同内容只读；预览有 `commonChanged`；单人出行直接按"所有同行人"处理（WF2 第 2 步，T30）。

> R-08 Reviewer note: 新增 T25 至 T33，覆盖进行中无限远、`INVALID`、`DUPLICATE`、`TOO_LONG`、归档、并列、重新读取验证。

> R-09 Reviewer note: `traceability.json` 没有改：14 项的 `target` 仍只是 `functional-spec.md` 或 `frontend-components.md`，`reverse` 仍没有列出没有上游验收标准的规则（如 V7 的国家代码规则）。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 无 | 派发说明未列出验证工具，未运行 | 本次靠人工对照 `packages/domain/src/contracts/`（`common.ts`、`inputs.ts`、`repositories.ts`、`validation.ts`）和 `inception/contract-design/contract-summary.md` 完成。错误代码、`TripFilter`、`TripChange` 与现有类型的差异都已列入写回清单；`previewTripChange` 在契约里已存在，`TripChangePreview` 类型尚未在代码中。 |

### Summary

第一轮的 3 条 Major 和 5 条 Minor 都已解决，仅 R-09（追溯文件的目标粒度）仍然成立。修改引入一条 Major（列表按筛选裁剪参与记录，编辑时拿不到全部参与记录，无法算 `originalShared`）和三条 Minor（编号矛盾、`not-affected` 未定义、T28 描述）。没有 Critical，Major 为 1 条，按规则给 READY；建议在批准前先把这条 Major 补上，否则代码生成时需要猜测。
