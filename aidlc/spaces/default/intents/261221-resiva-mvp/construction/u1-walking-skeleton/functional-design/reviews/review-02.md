## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明里没有 `Date for this review:` 一行，因此不填写日期
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 5. 工作流程 > WF4 第 2 步 | "计算到"可以改成今天或以后的任意日期，这时今天和将来尚未结束的日子会按"在加拿大"计入 PR 天数。这与 FR8.3 的保守口径"只计已经结束的日子"直接冲突，Q1 只定了名称和默认值，没有放开这一条。而且这一行提示"今天及以后的日子按'都在加拿大'假设计算"只在覆盖区间结束日期留空时才成立；覆盖区间有明确结束日期时，这些日子会变成"未知"，结果反而是"信息不完整"。计算函数不读系统日期（NFR13），所以这个假设也不会出现在 `assumptions` 里 | 二选一并写明：(a) "计算到"最晚只能选昨天，校验规则写进第 6 节；或 (b) 允许选今天及以后，但把它定义为对 FR8.3 的明确偏离，由界面把"今天"作为参数传入，写明今天及以后的日子在每日状态归一里怎么处理（不论覆盖区间是否留空），并在 `assumptions` 中加一个假设代码，卡片上显示。同时补一条黄金测试 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 4.1 判断步骤 第 3、4、7 步 | (1) 首五年截止日按"PR 获批日期的五年后同一天再减一天"计算，但 PR 获批日期是 2 月 29 日时（例如 2024-02-29），五年后同一天 2029-02-29 不存在，文档没有规定取哪天。Q2 只规定了"五年前同一天"。(2) 第 3 步（截止日）和第 4 步（用窗口起点判断是否已满五年）在 2 月 29 日附近会得出相反结论：PR 获批 2023-03-01、评估日 2028-02-29 时，窗口起点按 Q2 是 2023-03-01，不早于 PR 获批日期，第 4 步判为"已满五年"；但截止日 2028-03-01 减一天是 2028-02-29，评估日就是截止日，按截止日应该还在首五年内（剩余 1 天）。(3) 第 7 步的"从评估日到首五年截止日的天数"没写首尾是否都计入。FR8.3 要求设计阶段把"五周年和 2 月 29 日"定下来写成回归测试，这里没有做到 | 写明 2 月 29 日获批时"五年后同一天"取哪天（与 Q2 一样取偏保守的口径，并标"边界规则待核实"）；用同一个判断决定"已满五年还是首五年"，不要用两个可能矛盾的条件（例如统一为"评估日晚于首五年截止日即已满五年"），并写明它和窗口起点的关系；写明剩余天数首尾都计入。第 10 节补三条黄金测试，写明具体日期：评估日正好是 PR 获批五周年、评估日是首五年截止日、PR 获批日期是 2 月 29 日 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 4.1 判断步骤 第 1 至 4、7 步；10. 黄金测试"两段 PR 区间之间空 30 天" | 判断步骤处处用"PR 获批日期"，但快照（C1 `PersonFactsSnapshot.statusPeriods`）可以有多段 PR 区间，也可以有带结束日期的 PR 区间。第 10 节的 AC2.5.1 黄金测试就要求两段 PR 区间，U2 之后用户也能录入这类数据，而这时 PR 计算仍由 U1 的函数完成。有多段 PR 区间时，"PR 获批日期"指哪一段的开始日期、首五年截止日从哪天算、第 2 步"不适用"和第 4 步"已满五年"按哪一段判断，文档都没有定义。这个 30 天空档的测试也没有给出期望的结果状态和天数 | 在第 2 节定义"PR 获批日期"：例如取最早一段 PR 区间的开始日期，并说明以后各段的开始日期是否重新起算首五年。写明多段 PR 区间和 PR 区间有结束日期时第 2、4、7 步怎么判断。第 10 节的空档测试写明具体区间、评估日、期望状态和合格天数 | Resolved (reviewer) |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 4.2 结果状态（U1 版本） | 没有写清每种状态下契约 C2 `RuleEvaluation` 各字段填什么，而 U4、U5、U6 都会读这个结果。(1) 首五年状态下，`window` 是 PR 获批日期至首五年截止日，还是五年窗口，没有说；卡片要显示的首五年截止日和剩余天数，C2 里没有对应字段，文档也没说界面从哪里取。(2) `counts.confirmedDays` 在已满五年时是窗口内合格天数，在首五年时是否就是已累积天数，没有说。(3) `not-applicable` 时 C2 要求 `counts` 不为 null，填什么值没有说。(4) "信息不完整"要"列出未知的日期区间"，"暂时无法计算"要列出缺失项，但没写用 `missingInfo` 的哪个代码（`COVERAGE_GAP`、`PR_START_DATE_MISSING`）、`section`、`range`，也没说是否同时写入 `explanation.unknownRanges`。(5) `ruleVersion`，以及 `listRuleDefinitions` 返回的 `CA_PR_RESIDENCY` 的版本号和来源，都没有给出 | 在 4.2 加一张表：每种状态下 `window`、`counts` 各字段、`missingInfo`（代码、section、range）、`explanation`（countedRanges、unknownRanges、assumptions）分别怎么填。首五年截止日放在哪里要写明：用 `window.to`，或者在 C2 里加一个可选字段并同步更新 contract-summary.md。写明 U1 的 `CA_PR_RESIDENCY` 规则定义（版本号、boundaryStatus、sourceLinks） | Unresolved |
| R-05 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 3. 每日状态归一 第 2 步；5. WF1 第 6 步；5. WF2 第 3 步 | 覆盖区间有"开始时所在国家"字段（components.md `CoveragePeriod.initialLocation`），WF2 也让用户填写，但每日状态归一完全不用它。如果覆盖区间开始时人在境外，从开始日期到第一次返回加拿大之间的日子会按第 2 步算成"在加拿大"，天数多算，不符合"宁可少算"的保守口径（FR4.2、Q2 的口径）。引导第 3 步自动建立的覆盖区间，这个字段填什么也没有说 | 写明 `initialLocation` 的作用：例如不是加拿大时，从覆盖开始日期到这个人第一次出行的返回日期之间的日子怎么归类（整天在外或未知），并说明没有对应出行时怎么办；或者明确 U1 只允许"加拿大"，并写进第 6 节校验规则。写明引导自动建立的覆盖区间这个字段的值。补一条黄金测试 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 10. 黄金测试 | 多数场景没有写具体日期和完整的期望结果（例如"首五年剩余天数已不够"没有 PR 日期、评估日和天数；"评估日 2028-02-29"没有写窗口终点 2028-02-28）。缺几条直接对应验收标准的测试：PR 获批之前在加拿大的天数不计入（AC4.1.4）；评估日当天在加拿大不计入（AC4.1.3、FR8.3）；完整性声明未勾选的覆盖区间不算覆盖；同一天回来又出发的两次出行不算重叠 | 每条场景都写成固定的输入（PR 区间、覆盖区间、出行、"计算到"）和期望输出（状态、合格天数、未知天数、窗口），并补上面缺的几条 | Unresolved |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 6. 校验规则 | 有几处校验没写或没有来源：(1) 实际出行的日期能不能晚于今天；(2) 覆盖区间日期能不能早于开始记录日期、能不能晚于今天，"开始时所在国家"是否必填；(3) 编辑出行时做重叠检查要排除这条出行本身；(4) 在编辑人员页清空或修改 PR 获批日期时，是更新原来那段 PR 区间还是新建一段（新建会触发 `STATUS_OVERLAP`），清空时要用 `deleteStatusPeriod`，但第 7 节 U1 的接口清单里没有它；(5) 昵称"最多 40 个字"写的来源是 FR1.2、AC1.3.2，可这两处都没有这个限制 | 逐条补上规则和违反时的提示；把 `deleteStatusPeriod` 加进第 7 节的接口清单，或者写明 U1 不允许清空 PR 日期；昵称长度限制要么改写成本阶段新定的规则（写明理由），要么去掉 | Unresolved |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 7. 存储接口的使用 | 新增的 `createPersonWithInitialFacts` 不在契约 C1 的 `HouseholdFactsRepository` 里，C6 `DataTransaction` 也没有这个方法，但 WF1 第 6 步引用"C1、C6"作为依据。它的输入结构、返回的错误（出错字段的路径怎么标出是哪一部分出错）、发出的 `DataChanged` 的 `kind` 都没写 | 写明这个方法的输入、返回值、错误路径和发出的通知，并同步更新 contract-summary.md 的 C1 | Resolved (reviewer) |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/frontend-components.md > 2. 组件说明 > TripForm | TripForm 用 C2 `normalizeDays` 计算还没保存的出行的整天在外天数，可 `normalizeDays` 的输入是一个人的完整快照和日期范围，表单得先拼一个假快照才能调用 | 改为调用一个只按离开和返回日期计算整天在外天数的纯函数（与第 3 节的公式相同），写明它的位置和签名，并让 `normalizeDays` 复用它 | Resolved (reviewer) |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 3. 每日状态归一 | U1 的计算函数读的快照以后会有 U2、U3 写入的数据：其他类型的身份区间，以及返回日期为 null 的进行中出行。第 3 节只定义了 PR 和"无"两种身份，与 C2 `DailyStatus.qualifyingStatus` 的枚举不一致；遇到返回日期为 null 的出行怎么处理也没写 | 写明 U1 的 `normalizeDays` 怎么把各种 `statusType` 对应到 `qualifyingStatus`，以及遇到进行中出行时的处理（例如从离开日期的后一天到"计算到"都算整天在外，或者返回 `VALIDATION_FAILED`） | Resolved (reviewer) |
| R-11 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 5. WF5 第 2 步；frontend-components.md > CalcToDateControl | 只写了"显示的日期格式跟随语言"（AC8.1.2），没有写两种语言各用什么格式；CalcToDateControl 又固定显示"YYYY-MM-DD"，两处不一致 | 写明 en-CA 和 zh-Hans 各自的显示格式（或说明统一用 YYYY-MM-DD 怎样满足 AC8.1.2），两个文件保持一致 | Resolved (reviewer) |
| R-12 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 5. WF4 | 按 unit-of-work.md"屏幕和控件"表，总览上的"计算日期"控件归 U4，U1 的 PR 卡片清单里也没有它；这里由 U1 建 CalcToDateControl，与单元分工不一致 | 写明 U1 先建这个控件的原因（Q1 的决定），以及 U4 在这个基础上扩充，免得 U4 重做一遍 | Resolved (reviewer) |
| R-13 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 4.3 状态变化 | 状态图漏了几种可能的变化，例如补上 PR 日期时覆盖已经完整，从"暂时无法计算"直接变成已达标或首五年的状态；从"不适用"改"计算到"日期后变成其他状态；从首五年状态满五年后变成已达标或低于目标 | 补上这些变化，或者在图下注明它只列出典型路径，规则以 4.1 为准 | Resolved (reviewer) |
| R-14 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 2. 关键定义 > "五年后同一天"、"首五年截止日"；10. G10 | PR 获批日期是 2 月 29 日时，"五年后同一天"取 3 月 1 日，截止日成为 2029-02-28；来源写的是 Q2，但 Q2 只决定了"五年前同一天"，理由是"窗口宁短勿长，不会把人算得比实际好"。用在截止日上方向正好相反：取 3 月 1 日让首五年多出一天，剩余天数也多一天，更容易得到"首五年内仍可达到"。这个选择本身可以成立（它保证已满五年时窗口起点不早于 PR 获批日期），但文档没有说明为什么不按 Q2 的保守方向取，也没注明这是本设计的决定 | 在第 2 节写明这个选择的理由（例如为了和窗口起点保持一致），把来源改为"本设计决定，依照 Q2 的同一日期换算规则"，并注明它属于"边界规则待核实"的范围，待对照 IRCC 资料核实（FR8.3） | New |
| R-15 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/functional-spec.md > 10. 黄金测试 > G13 | G13 是"同 G4，但在评估日 2026-01-01 离开出境"，没写返回日期，输入不固定。而且离开当天本来就按"在加拿大"处理（第 3 节第 2 步），所以无论评估日是否计入，这个测试的结果都不变，测不出 AC4.1.3"评估日当天不计入"。真正能测出这一条的是 G4 和 G5 本身（窗口终点是"计算到"，730 和 729 的边界） | 删去 G13 或改写：例如以 G5 为基础（729/730），说明如果错误地把评估日 2026-01-01 也计入，会得到 730 并误判为已达标，期望仍为低于目标、729/730；如果保留出境场景，补上返回日期 | New |
| R-16 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/functional-design/frontend-components.md > 3.2 录入出行 第 3 步 | 出行重叠的提示写成"与 YYYY-MM-DD 至 YYYY-MM-DD 的出行重叠"，与 functional-spec.md WF5 第 2 步"显示的日期格式跟随语言"（英文 "Dec 21, 2026"、中文"2026年12月21日"）不一致；这是显示文字，不是输入框 | 改为"与 {开始日期} 至 {结束日期} 的出行重叠"，并注明日期按所选语言的显示格式显示 | New |

> R-01 Reviewer note: 第 2 节和 WF4 第 2 步写明"计算到"最晚只能选昨天，未来日期交给 U4；CalcToDateControl 与此一致

> R-02 Reviewer note: 第 2 节定义了"五年后同一天"和"首五年截止日"；4.1 第 3 步只用"评估日晚于首五年截止日"一个条件；剩余天数首尾都计入；G8 至 G10 覆盖三种边界。已核对：按这套定义，已满五年时窗口起点总是不早于 PR 获批日期，两个条件不会再矛盾

> R-03 Reviewer note: 第 2 节把"PR 获批日期"定为最早一段 PR 区间的开始日期；第 3 节按每天是否落在 PR 区间里标身份；G11 给出两段区间、30 天空档和期望值 1,796 天

> R-04 Reviewer note: 4.1a 已补上大部分字段，但"暂时无法计算 / 不适用"一列把两种状态的 `counts` 和 `window` 都填为 `null`。契约 C2（contract-summary.md `RuleEvaluation`）规定 `counts` 始终给出、"只有 cannot-calculate 时为 null"，`window` 是必填的 `{ from, to }`；契约第 5 节只允许新增可选字段，把必填字段改为可空不在其内。本文 4.2 第二条又写"`counts` 照常算出（契约 C2 要求始终给出）"，与 4.1a 自相矛盾，按 zod 结构写的契约测试会直接失败，U6 报告也会读到空的 `counts`。`explanation.countedRanges` 和 `unknownRanges` 在各状态下怎么填仍未写。必须修改：把两种状态拆成两列；"不适用"时给出 `counts`（例如 0、0、730）和具体的 `window` 取值；"暂时无法计算"时写明 `window` 填什么，或者把 `window` 改为可空并作为对 C2 的改动写明要同步改的调用方；补一行 `countedRanges` 和 `unknownRanges` 的填法（例如 `unknownRanges` 与 `missingInfo` 的 `range` 一一对应）；让 4.2 与表格一致

> R-05 Reviewer note: "开始时所在国家"在 U1 固定为加拿大，开始时在境外用出行记录表达，离开日期可以早于覆盖开始日期；引导自动建立的覆盖区间也写明了加拿大

> R-06 Reviewer note: G1 至 G7、G11、G14、G15 已有完整输入和期望值，经核对全部正确；G8、G9、G10、G12 没写期望状态和天数，G17、G18、G19 没有具体日期或年份，G13 的输入不完整（见新发现）

> R-07 Reviewer note: 出行日期、覆盖日期不晚于今天、编辑时排除自身、清空 PR 日期、昵称上限都已补上；只剩"覆盖区间开始日期能不能早于开始记录日期"没有写（G12 恰好用了覆盖 2020-01-01 起、开始记录日期没写的输入）

> R-08 Reviewer note: 第 7 节写明了 `createPersonWithInitialFacts` 的输入、输出、错误、事务、通知和覆盖区间默认值

> R-09 Reviewer note: 新增纯函数 `countFullDaysAbroad`，TripForm 改为调用它

> R-10 Reviewer note: 第 3 节写明 `qualifyingStatus` 四个取值和 U1 不产生的两种；进行中的出行明确归 U3

> R-11 Reviewer note: WF5 写明英文 "Dec 21, 2026"、中文"2026年12月21日"，输入框用 YYYY-MM-DD；CalcToDateControl 改为按语言显示。另有一处遗漏见新发现

> R-12 Reviewer note: WF4 第 2 步写明控件归 U4、U1 先建基础版本的原因和 U4 的扩充内容

> R-13 Reviewer note: 状态图下注明只画常见变化，每次按 4.1 从头判断，并举了例子

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 本阶段审阅没有指定校验工具 | 未运行 | 阶段文件只列出写文件时触发的传感器，没有要审阅人运行的工具。G1 至 G19 的期望值逐条手算核对：G1 13 天、G2 0 天、G3 1 天正确；G4 窗口 2021-01-01 至 2025-12-31 共 1,826 天、整天在外 1,096 天、合格 730 天正确；G5 整天在外 1,097 天、合格 729 天正确；G6 1 月 1 日至 4 月 10 日共 100 天正确；G7 已累积 1 + 181 = 182 天、剩余 2026-07-01 至 2026-12-31 共 184 天、合计 366 天正确；G8 窗口起点 2023-03-01 正确（窗口共 1,826 天，期望状态未写）；G9 截止日 2028-02-29、剩余 1 天正确（已累积 1,826 天，应为已达标，未写）；G10 截止日 2029-02-28 与定义一致；G11 已满五年、空档 30 天、合格 1,796 天正确；G12 6 月 1 日至 30 日共 30 天正确；G14 未知 1 + 364 + 365 = 730 天正确；G15 未知只有 2021-01-01 一天正确；G18 按第 6 节公式判为重叠、G19 判为不重叠，与期望一致。traceability.json 30 行与上一轮相同，AC8.3.2 标 N/A 并写明原因 |

### Summary

第 1 轮的 5 条 Major 中 4 条已解决，PR 计算的边界、多段 PR 区间、"计算到"上限和覆盖开始地点都已写清，G1 至 G19 中写了期望值的全部算对。剩下 1 条 Major（R-04）：4.1a 把"不适用"结果的 `counts` 和两种无结论状态的 `window` 填为空，违反契约 C2，并与本文 4.2 矛盾，进入代码生成前应改正；其余是测试用例和提示文字的小问题，不影响开发者照此实现。
