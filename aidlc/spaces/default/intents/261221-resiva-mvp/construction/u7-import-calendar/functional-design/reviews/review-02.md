## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T22:09:24Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Critical | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/functional-design/functional-spec.md > 第 5 节 写入（`source` 写为 `import:<批次 id>`） | 现有 `TripParticipationSchema.source` 是 `z.string().max(32)`（packages/domain/src/contracts/entities.ts），而批次 id 由 `crypto.randomUUID()` 生成（packages/persistence/src/db.ts 的 `defaultNewId`，36 个字符）。`import:` 加 UUID 共 43 个字符，写进去的记录在读出时会被 zod 解析拒绝，读取参与记录的地方（出行列表、`loadPlanContext`、快照）会整体失败。规格写了"不新增数据字段"，没有发现这个长度冲突。 | 改规格：要么把批次标记缩短到 32 个字符以内（例如 `import:` 加 8 位短码，并说明同批次内的唯一性和碰撞处理），要么明确放宽 `source` 的上限并写进契约、迁移和读写测试。T3 增加一条断言：写入的 `source` 能通过 `TripParticipationSchema` 解析。 | Resolved (reviewer) |
| R-02 | Major | functional-spec.md > 第 3.3 节 `departure_date` 一行及其下"与 U3 手动录入出行完全相同" | 规格说日期规则与 U3 完全相同，并把"不早于此人的开始记录日期"（`BEFORE_TRACKING_START`）算进去。现有 U3 校验（`tripDateIssues`、`validateTripInput`、`findTripParticipantIssues`）里没有这条规则，只检查日期有效、不晚于今天、返回不早于离开、人员存在且未归档、不重叠。这是 U7 新增的规则，而且会让 CSV 比手动录入更严（手动可以录开始记录之前的出行）。 | 二选一并写明：（a）去掉 `BEFORE_TRACKING_START`，与 U3 一致；（b）保留，但明确它是 CSV 独有的新规则，说明理由、与手动录入不一致的后果，并在规格第 7 节列为新增校验。同时改掉"完全相同"的说法。 | Resolved (reviewer) |
| R-03 | Major | functional-spec.md > 第 3.5 节 表格"与已有记录冲突""进行中" | 规格把冲突定义成"整天在外的日子相交"。现有规则（packages/domain/src/engine/overlap.ts `tripsOverlap`）是按区间比较：A.离开 < B.返回 且 B.离开 < A.返回，离开和返回都相同也算重叠。两者在整天在外为 0 天的出行（返回日 = 离开日 + 1）上结果不同：例如 5/10 至 5/11 与 5/10 至 5/20，按规格不冲突，按 U3 冲突，而 `writeTripInTx` 会在事务里拒绝它，导致预览显示有效、确认时变成"数据已变化"。 | 把冲突定义改成直接引用 `tripsOverlap`/`findTripOverlap` 的语义（并复用同一个函数），删除"整天在外日子相交"的说法；加一条 0 个整天在外的出行的测试。 | Resolved (reviewer) |
| R-04 | Major | functional-spec.md > 第 3.4、3.5 节（合并、重复、冲突的判断顺序） | 判断不完整、有歧义：（1）没有写各检查的先后。被 `PERSON_*`、`DUPLICATE_ROW`、`DUPLICATE_EXISTING`、`TRIP_OVERLAP` 跳过的行，还要不要参与文件内的 `ROW_OVERLAP` 比较？A 与 B 重叠、B 与 C 重叠而 A 与 C 不重叠时，C 是否因 B 被跳过？（2）两行日期完全相同、但目的或备注不同（不同组）时，按规格是 `ROW_OVERLAP` 两行都丢，而 `DUPLICATE_EXISTING` 对已有数据只比较日期，两处对"同日期"的处理不一致。（3）合并键里"备注去掉首尾空格后相同"没有说明存储的是去空格后的值还是原值，目的地存的是排序后还是原顺序；也没说 `purpose` 大小写、`destinations` 大小写是否先规范化再比较。（4）同一人的两行"进行中"：后者 `TRIP_OVERLAP`，但文件内两行进行中应是 `ROW_OVERLAP`，规格两处说法不同。 | 补一张有顺序的判断流程：每行先做字段检查，再做人员解析，再与已有数据比较，最后做文件内比较（写明只让通过前一步的行参与，或所有行都参与，二选一）；规定合并键使用规范化后的值（trim、大写国家代码、排序）并写明存储的是哪个值；统一进行中行的原因代码；为每种组合补测试。 | Resolved (reviewer) |
| R-05 | Major | functional-spec.md > 第 4 节最后一条、第 5 节 `importTrips`、第 7 节 C6 一行 | 确认时事务内重新检查的做法不可直接实现：（1）仓库里没有 `DataTransaction` 或 `importTrips`（packages 和 apps 的源码中无任何匹配），规格没有说它放在哪个仓库、由谁建立；C6 草案签名是 `importTrips(rows: ValidatedTripRow[])`，规格改成 `ValidatedImportGroup[]` 但没有给出类型。（2）`writeTripInTx` 的入参 `TripInput` 和 `TripParticipation` 构造里都没有 `source`，规格要求写入 `source`，却没有说怎样把批次标记传进去，改动会影响 U3、U5 共用的核心。（3）`writeTripInTx` 校验失败时返回 `err` 而不是抛出，Dexie 事务不会因此回滚；规格只说"任何一步失败就整体回滚"，没有写清必须抛出。（4）"结果与预览不同"没有定义：是只要有任何一组现在不通过就报 `STALE`，还是还要比较人员昵称、归档状态的变化。（5）每条出行都在事务里调用一次 `loadPlanContext`（两次查询），5,000 行时的事务耗时没有预算。 | 在规格里写明：`importTrips` 由哪个仓库提供、参数和返回类型；`writeTripInTx` 增加可选的 `source` 参数（并说明对 U3、U5 现有调用无影响）；失败时抛出以回滚；`STALE` 的精确判定（建议：任何组的任何参与人在重检时出现 `TRIP_OVERLAP`、`PERSON_ARCHIVED`、`NOT_FOUND` 即 `STALE`，不写任何东西）；批量加载一次 `loadPlanContext` 并在内存里累加，或给出可接受的耗时上限。 | Resolved (reviewer) |
| R-06 | Major | functional-spec.md > 第 6.1 节"每一天的状态来自 C2 的 `normalizeDays`"和第 6.2 节 | 规格把此人所有 `planned` 计划都传给 `normalizeDays`，同时说"不晚于 `knownThrough` 的日子照实际记录"。但 `DayClassifier.stateOf`（packages/domain/src/engine/days.ts）在 `day <= knownThrough` 时，先判整天在外，再判 `isPlanned`，再判覆盖区间，所以落在过去的日期、仍是 `planned` 状态的计划（还没转成实际）会把过去的日子显示为"计划中"，与规格的文字相反，也使这些日子从月汇总和 PR 结果里消失（PR 规则不传 planned）。规格没有写这种过期计划怎么处理。 | 二选一并写进规格和测试：调用时只传晚于 `knownThrough` 的计划部分（或把计划区间裁剪到 `knownThrough` 之后），或者改 `DayClassifier` 在 `day <= knownThrough` 时忽略 `planned`；两种做法都要写明对 U5 现有行为的影响，并加一条"过期计划不改变过去日子状态"的测试。 | Resolved (reviewer) |
| R-07 | Major | functional-spec.md > 第 6.2 节"一致性"和测试 T10；summarizeMonth 签名（第 7 节） | "与 PR 规则一致"不严格可测，按现有代码也不成立：（1）`scan.ts` 把晚于 `knownThrough` 的未知日子也计入 `prUnknownDays`（只有 `isFillable` 受 `knownThrough` 限制），而月汇总排除 `knownThrough` 之后的日子。T10 的评估日期是 2026-06-01，窗口末日 6/1 在规则里是未知、在日历汇总里不计，"未知之和相等"差 1 天。（2）PR 窗口从评估日往前推，起点多半在月中，而 `summarizeMonth(days, knownThrough, trackingStart)` 按整月统计，没有窗口参数，"把窗口内各月汇总加起来"无法得到窗口内的数。（3）汇总只给出"在加拿大、整天在外、未知、无身份"，没有按 PR 身份拆分，而 T10 要"在加拿大且有 PR 身份"的天数，规则里的身份空档、例外期也没有说明如何对应。（4）"可比范围"没有定义。 | 把一致性写成可测的定义：比较的日期集合 = PR 窗口 ∩ [开始记录日期, `knownThrough`]，规则一侧的未知也同样截到 `knownThrough`（或明确 T10 的预期差异）；给 `summarizeMonth` 增加日期范围和按 `qualifyingStatus` 拆分的输出，或另给一个窗口汇总函数；T10 写出具体数字，并覆盖窗口起点在月中、有身份空档、有进行中出行的情形。 | Resolved (reviewer) |
| R-08 | Minor | functional-spec.md > 第 9 节 T9 | 数字本身成立：5 月出行 5/10 至 5/20，整天在外 5/11 至 5/19 共 9 天，在加拿大 31 − 9 = 22 天。但前提没写：Mom 要有已声明完整的覆盖区间覆盖整个 5 月，否则"在"会变成"?"。6 月的汇总在 6/1 之后全部是 `knownThrough` 之后，"本月在加拿大 0 天、整天在外 0 天、未知 0 天"加"统计到 2026-05-31"的措辞没有定义（该月没有可统计的日子时显示什么）。 | 在 T9 写出覆盖区间前提；规定某月没有可统计日子时的文案（例如"本月尚无已记录的日子"）并加测试。 | Resolved (reviewer) |
| R-09 | Minor | functional-spec.md > 第 3.3 节 `purpose` 一行、第 2 节模板 | C8 的 `purpose` 枚举 `vacation/work/family/study/other` 与 U3 现状不一致：U3 的 `purpose` 是最长 200 字符的自由文本，表单选项来自 i18n 键（`trips.purposeVisit`、`purposeTravel` 等），存储里不是这五个枚举值。导入后 `purpose` 里会混有 `vacation` 这种英文枚举和用户界面上的自由文本。规格没有说导入存入什么、界面怎样显示它。 | 写明导入的 `purpose` 存什么（枚举原值，还是按语言映射成文字），列表和详情怎样显示；或让 CSV 接受 U3 的自由文本。 | Resolved (reviewer) |
| R-10 | Minor | functional-spec.md > 第 3.3 节错误列、第 7 节"错误代码" | 行级代码有缺口：`INVALID_RANGE` 出现在 3.3 的表里但不在第 7 节的新增原因代码清单中，现有代码里对应的是 `RETURN_BEFORE_DEPARTURE`；`REQUIRED`、`INVALID`、`INVALID_DATE`、`FUTURE_DATE`、`TOO_LONG` 与 `common.ts` 里的 `IssueCode` 是否同名没有对照。 | 对照 `IssueCode`，复用 `RETURN_BEFORE_DEPARTURE`，并把真正新增的代码在第 7 节列全。 | Resolved (reviewer) |
| R-11 | Minor | functional-spec.md > 第 5 节最后一条（ImportBatch 不存储）；inception/domain-design/components.md DataPortability；contract-summary.md C6 | `components.md` 里 DataPortability 的用途写着"保存恢复点和导入记录"，C6 草案还有 `createRestorePoint('before-import')`，C7 的 `notIncluded` 写明 ImportBatch 留在本设备。U7 把 ImportBatch 只作为返回值、不建恢复点，是对上游设计的缩减。规格已把后续决定交给 U6，但没有写进上游文档，也没有写清除批次标记外导入的记录事后如何找出来。该点不阻塞 U7，但与 AC3.9.3 的"导错需要逐条删除"一起，应让人在门口知道。 | 在规格和写回契约的说明里明确这是对 components.md 与 C6 `before-import` 的有意偏离，并写出 U6 交接说明的位置；说明按 `source` 前缀能否列出和删除一次导入的记录。 | Resolved (reviewer) |
| R-12 | Minor | functional-spec.md > 第 7 节 C2 `normalizeDays` 一行；第 6.1 节 | 新增可选参数 `knownThrough` 不会改变不传时的行为，U4、U5 不受影响（T12 覆盖），这一点成立。但规格写 `options?: { knownThrough?: IsoDate }`，而现有函数的第三个位置参数 `planned` 保持不变，当前实现里 `DayClassifier` 已有 `knownThrough` 构造参数，只是 `normalizeDays` 写死传 `Infinity`。没有写 `knownThrough` 传入时，`planned` 之外的"计划之外"日子是否永远是 `unknown`（不使用 `projection`）。 | 在契约写回里写明：传 `knownThrough` 不传 `projection` 时，晚于它的日子只有 `planned` 或 `unknown`，与规格 6.1 一致；T12 增加"只传 knownThrough"的用例。 | Resolved (reviewer) |
| R-13 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/functional-design/functional-spec.md > 第 5 节 写入（"先用一次 `loadPlanContext`"与"用 U5 的 `writeTripInTx` 写入"） | 规格说先一次 `loadPlanContext`，再把已写入的出行放进内存里和后面的组比较。但现有 `writeTripInTx`（`packages/persistence/src/tripWrite.ts`）每次调用都自己重新执行 `loadPlanContext`（读人员并按 `profileId` 取并解析全部参与记录），不接受预先加载的上下文。5,000 个组就要重复读取解析 5,000 次，规格里"3 秒内"的目标按这个写法不可能达到；"内存里的已有出行"也没有地方传入。 | 写明批量写入怎么做：例如 `writeTripInTx` 增加可选的已加载上下文参数，或从中拆出一个只做校验和写入、不重新加载的内部函数，由 `importTrips` 传入同一份上下文并在每组写入后更新它；说明现有调用不受影响；加一个 5,000 行规模的耗时测试（U8 实测前给出数量级上限）。 | New |
| R-14 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/functional-design/functional-spec.md > 第 7 节 原因代码（新增的六个代码"不进 `DOMAIN_ERROR_CODES`"） | 预览行的原因代码 `PERSON_NOT_FOUND`、`PERSON_AMBIGUOUS`、`MUST_BE_EMPTY`、`DUPLICATE_ROW`、`DUPLICATE_EXISTING`、`ROW_OVERLAP` 既不属于 `IssueCode` 也不属于 `DomainErrorCode`，没有写它们属于哪个类型，实现者要自己猜。 | 写明新的类型（例如 `ImportRowReason`，包含新增代码加已复用的 `IssueCode` 子集）及其所在文件。 | New |

> R-01 Reviewer note: 批次标记改为 `import:` 加 12 位十六进制共 19 个字符，在 `source` 的 32 字符上限内（`entities.ts` 的 `z.string().max(32)`）；写入前查重；T3 断言能通过 `TripParticipationSchema` 解析。

> R-02 Reviewer note: 已删除"不早于开始记录日期"，明确与 U3 一致；"完全相同"的说法已按现状改写。

> R-03 Reviewer note: 第 3.6 节直接复用 `tripsOverlap`，语义与 `overlap.ts` 一致（含"离开和返回都相同算重叠"）；T14 覆盖。

> R-04 Reviewer note: 第 3.3 节给出五步有序流程，被跳过的行不参与后面的比较，A-B-C 链结果与顺序无关（T15），合并键存规范化值，进行中两行统一为 `ROW_OVERLAP`。

> R-05 Reviewer note: `importTrips` 的位置、参数、返回类型、`writeTripInTx` 的可选 `source`、失败时抛出回滚、`STALE` 的判定都已写明。批量写入的耗时问题见下面的新发现。

> R-06 Reviewer note: 日历先用 `clipPlannedToFuture` 裁剪计划再传入 `normalizeDays`；`DayClassifier` 不改；T16 覆盖。

> R-07 Reviewer note: 一致性改为可测定义（窗口 ∩ [开始记录, `knownThrough`]，按 PR 身份拆分的 `summarizeDays`）；T10 给出 1,817 与 1,821 两组具体数字（与 5 年窗口 1,826 天减去整天在外天数核对无误），覆盖窗口起点在月中。

> R-08 Reviewer note: T9 写明覆盖区间前提，空月文案"本月尚无已记录的日子"已定义并在 T9 的 6 月验证。

> R-09 Reviewer note: 导入的 `purpose` 按 U3 接受自由文字，C8 写回改为最长 200 字符。

> R-10 Reviewer note: `INVALID_RANGE` 已去掉，复用 `RETURN_BEFORE_DEPARTURE`；第 7 节列出新增代码，已有代码与 `common.ts` 对照一致。

> R-11 Reviewer note: 第 5 节明确是有意偏离，说明按 `source` 批次标记可找出一次导入的全部参与记录，并写入 C6 契约写回和 `code-summary.md` 的"留给 U6"。

> R-12 Reviewer note: 第 7 节写明只传 `knownThrough` 时晚于它的日子只有"计划中"或"未知"，T12 加了对应用例。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| sensor-traceability（`aidlc engine sensor-traceability --stage functional-design`） | 未运行：本评审环境的权限规则拒绝执行该命令 | 按评审说明记为说明，不作为 NOT-READY 理由；已人工对照源码核对：`source` 上限、`tripsOverlap`、`IssueCode`、`DayClassifier` 的 `knownThrough` 与 `planned` 行为。 |

### Summary

上一轮的 12 条发现均已修复，没有未解决的 Critical 或 Major 发现。新增一条 Major（批量写入时 `writeTripInTx` 每次重新加载上下文，与 3 秒目标和"内存里更新已有出行"的写法不符）和一条 Minor（新增原因代码没有类型归属），总数在 READY 的范围内，实现前建议先补上。
