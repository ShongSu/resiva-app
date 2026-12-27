# 业务规则：OAS 居住年限参考统计

来源：`requirements.md`（FR1–FR6、NFR1–NFR7）、`components.md`、`decisions.md`（ADR-001 至 ADR-007）、`functional-design-questions.md`（Q1–Q4）。

记号：日期都是只有日期的日历日。"整天在外的日子"指离开日之后、返回日之前的日子，离开日和返回日按在加拿大算（与 `countFullDaysAbroad` 同一算法，ADR-002）。

```yaml
rules:
  - id: BR1.1
    statement: 出生日期选填，必须是有效日期且不晚于保存当天；空值按未填处理。
    category: validation
    applies_to: PersonProfile.birthDate
    trigger: 新建或修改人员资料
    logic: IF 填了出生日期 AND (不是有效 ISO 日期 OR 晚于当天) THEN 拒绝保存并在该栏显示错误；IF 为空 THEN 不保存出生日期
    violation: 表单在出生日期栏显示现有的日期错误文案，不保存
    source: [FR1.1, FR1.3]

  - id: BR1.2
    statement: 修改人员资料是整份替换；提交里没有出生日期即表示清空。
    category: policy
    applies_to: PersonProfile
    trigger: updatePerson
    logic: IF 提交里有出生日期 THEN 保存它；ELSE 删除已有出生日期。编辑页每次提交都带上表单里当前的出生日期（来自已存资料的初值）。接口说明写明调用方必须提交完整资料（Q1 A）。
    violation: 无（语义规则）；由测试保证只改名字时出生日期不变、清空后被删除
    source: [FR1.2, FR1.3]

  - id: BR1.3
    statement: 出生日期栏在新建人员页显示，在首次引导页不显示。
    category: policy
    applies_to: PersonFields
    trigger: 渲染新建人员页或引导页
    logic: IF 是新建人员页 THEN 显示出生日期栏；IF 是引导页 THEN 不显示，也不提交出生日期
    violation: 无
    source: [FR1.1]

  - id: BR2.1
    statement: 18 岁生日是出生日期加 18 年的同月同日；2 月 29 日在非闰年取 3 月 1 日。
    category: calculation
    applies_to: OasResidenceResult.eighteenthBirthday
    trigger: 计算 OAS 结果且有出生日期
    logic: eighteenthBirthday = sameDayYearsAfter(birthDate, 18)
    violation: 无
    source: [FR2.1]

  - id: BR2.2
    statement: 第 k 个生日年从第 17+k 次生日当天到第 18+k 次生日的前一天。
    category: calculation
    applies_to: OasBirthdayYear
    trigger: 计算 OAS 结果，state 为 computed
    logic: startDate(k) = sameDayYearsAfter(birthDate, 17 + k)；endDate(k) = sameDayYearsAfter(birthDate, 18 + k) 的前一天；lengthDays = endDate − startDate + 1（365 或 366）。k 从 1 开始，直到 startDate 晚于 cutoffDate 为止。
    violation: 无
    source: [FR2.2]

  - id: BR2.3
    statement: 统计截止日取评估日期和 knownThrough 中较早的一个；只有结束日不晚于截止日的生日年参与判定。
    category: calculation
    applies_to: OasResidenceResult.cutoffDate, OasBirthdayYear.outcome
    trigger: 计算 OAS 结果
    logic: cutoffDate = min(evaluationDate, knownThrough)，knownThrough 由 CalculationProvider 传入（今天的前一天）。IF endDate(k) ≤ cutoffDate THEN 第 k 年已结束；ELSE 它是当前生日年，outcome = in-progress。
    violation: 无
    source: [FR2.3]

  - id: BR2.4
    statement: 没有出生日期或截止日还未满 18 岁时，不计算年数。
    category: calculation
    applies_to: OasResidenceResult.state
    trigger: 计算 OAS 结果
    logic: IF 没有出生日期 THEN state = missing-birth-date；ELSE IF eighteenthBirthday 晚于 cutoffDate THEN state = under-eighteen；ELSE state = computed
    violation: 无
    source: [FR4.2, FR4.3]

  - id: BR3.1
    statement: 已结束的生日年里只要有一天不在已确认的记录覆盖区间内，这一年记为记录不全。
    category: calculation
    applies_to: OasBirthdayYear.outcome
    trigger: 判定一个已结束的生日年
    logic: IF [startDate, endDate] 的每一天都落在某个 completenessAttested 为真的覆盖区间里（coverageIntervals）THEN 记录完整；ELSE 记录不全
    violation: 无
    source: [FR3.1]

  - id: BR3.2
    statement: 一次实际出行整天在外超过 183 天，就是一次长时间离境。
    category: calculation
    applies_to: LongAbsence
    trigger: 计算 OAS 结果，state 为 computed
    logic: 整天在外的日子 = 离开日之后到返回日之前；进行中的出行（返回日为空）算到 cutoffDate；返回日晚于 cutoffDate 的也只算到 cutoffDate。fullDaysAbroad = 这些日子的天数。IF fullDaysAbroad > 183 THEN 是长时间离境。整段出行都计入天数，包括 18 岁生日之前的部分。
    violation: 无
    source: [FR3.3]

  - id: BR3.3
    statement: 一次长时间离境在某个生日年里的天数，按整天在外的日子落在哪一年分别计数。
    category: calculation
    applies_to: LongAbsence
    trigger: 判定扣年
    logic: daysIn(k) = 这次离境整天在外的日子里，落在 [startDate(k), endDate(k)] 的天数。18 岁生日之前的日子不属于任何生日年。
    violation: 无
    source: [FR3.3]

  - id: BR3.4
    statement: 长时间离境在某生日年里超过该年实际天数的一半，该年被扣；一年都没超过一半时，只扣天数最多的那一年，相同取前一年。
    category: calculation
    applies_to: LongAbsence.chargedYearIndexes
    trigger: 判定扣年
    logic: 对每次长时间离境：charged = { k | daysIn(k) × 2 > lengthDays(k) }（365 天的年需 183 天，366 天的年需 184 天，Q2 A）。IF charged 为空 AND 有 daysIn(k) > 0 THEN charged = { daysIn 最大的 k，相同时取最小的 k }。被扣的年如果是当前生日年，等它结束后才影响已结束年数。
    violation: 无
    source: [FR3.3]

  - id: BR3.5
    statement: 一个已结束的生日年，没有被扣并且记录完整，才算 1 年；被扣优先于记录不全。
    category: calculation
    applies_to: OasBirthdayYear.outcome
    trigger: 判定一个已结束的生日年
    logic: IF k 在任何一次长时间离境的 charged 里 THEN outcome = long-absence；ELSE IF 记录不全（BR3.1）THEN outcome = incomplete-record；ELSE outcome = counted。被扣优先，因为补记录也不会让这一年算进来。
    violation: 无
    source: [FR3.1, FR3.2]

  - id: BR4.1
    statement: 已计入年数和三个门槛的差距。
    category: calculation
    applies_to: OasResidenceResult
    trigger: state 为 computed
    logic: countedYears = outcome 为 counted 的年数；yearsToTen = max(0, 10 − countedYears)；yearsToTwenty = max(0, 20 − countedYears)；yearsToForty = max(0, 40 − countedYears)。差距为 0 时卡片显示"已达到"。
    violation: 无
    source: [FR4.4]

  - id: BR4.2
    statement: 部分养老金参考比例总是显示，为已满整年数 / 40，最多 40/40。
    category: calculation
    applies_to: OasResidenceResult.partialFortieths
    trigger: state 为 computed
    logic: partialFortieths = min(countedYears, 40)。任何年数都显示，并标"仅供参考"（Q3 B，需求 FR4.4 原样）。
    violation: 无
    source: [FR4.4]

  - id: BR4.3
    statement: 当前生日年里到截止日已确认在加拿大的天数。
    category: calculation
    applies_to: OasResidenceResult.currentYearConfirmedDays
    trigger: state 为 computed
    logic: 当前生日年 = outcome 为 in-progress 的那一年（从它的 startDate 到 cutoffDate）。currentYearConfirmedDays = 其中在已确认覆盖区间内、且不是整天在外的天数。截止日正好是某年最后一天时没有当前生日年，值为 0。
    violation: 无
    source: [FR4.4]

  - id: BR4.4
    statement: 两类未计入年数分别统计。
    category: calculation
    applies_to: OasResidenceResult
    trigger: state 为 computed
    logic: incompleteRecordYears = outcome 为 incomplete-record 的年数；longAbsenceYears = outcome 为 long-absence 的年数。
    violation: 无
    source: [FR4.5]

  - id: BR4.5
    statement: 卡片固定显示参考说明，文字不用"有资格""合格""保证"等词。
    category: policy
    applies_to: OasResultCard
    trigger: 渲染 OAS 卡片（任何状态）
    logic: 显示：仅供参考、不是官方结论；官方按居住认定，本统计是用记录到的在加拿大日子做的保守近似；如有社会保障协定，实际年数可能不同；门槛说明（住在加拿大一般 10 年，住在境外一般 20 年，全额 40 年）。中英文都要有，并通过现有的词表检查。
    violation: 词表检查或键一致性检查失败，测试不通过
    source: [FR4.6, FR4.7]

  - id: BR4.6
    statement: 卡片按状态显示不同内容。
    category: policy
    applies_to: OasResultCard
    trigger: 渲染 OAS 卡片
    logic: missing-birth-date 显示"填写出生日期后可以计算"和打开该人编辑页的链接；under-eighteen 显示"满 18 岁后开始计算"和 18 岁生日；computed 显示 BR4.1–BR4.4 的内容。M 或 L 为 0 时不显示对应一行。
    violation: 无
    source: [FR4.2, FR4.3, FR4.4, FR4.5]

  - id: BR4.7
    statement: OAS 卡片排在 PR、入籍卡片之后，跟随总览的人员筛选；宽屏时在两张卡片下方占满一行。
    category: policy
    applies_to: PersonResultSection
    trigger: 渲染总览
    logic: 每个显示的人员结果区里依次是 PR 卡、入籍卡、OAS 卡。宽屏时 PR 和入籍并排，OAS 占满下一行；窄屏三张上下排（Q4 A）。总览只显示某一人时，只有这个人的三张卡片。
    violation: 无
    source: [FR4.1]

  - id: BR5.1
    statement: OAS 结果在 CalculationProvider 里和 PR、入籍同时计算、同时失效。
    category: policy
    applies_to: CalculationProvider
    trigger: 总览请求某人某评估日期的 OAS 结果；数据变化事件；今天变化
    logic: 缓存键 = 人员 id、评估日期、"oas"、statVersion、knownThrough。快照和 PR、入籍共用；某人的数据变化（含出生日期）时删除该人的 OAS 条目；knownThrough 变化时删除旧 knownThrough 的条目。
    violation: 计算失败时卡片显示和现有卡片一样的"暂时无法计算"状态
    source: [FR5.1]

  - id: BR6.1
    statement: 数据格式保持第 4 版，没有迁移。
    category: constraint
    applies_to: HouseholdFacts, BackupService
    trigger: 打开应用、导出或恢复备份
    logic: SCHEMA_VERSION、迁移列表和备份升级步骤都不变。
    violation: 无
    source: [FR6.1]

  - id: BR6.2
    statement: 备份导出再恢复后，出生日期和 OAS 结果不变；旧版本备份恢复后出生日期保留。
    category: constraint
    applies_to: BackupService
    trigger: 导出和恢复备份
    logic: 往返后每个人的 birthDate 与导出前相同（有和无两种都测），同一评估日期的 OAS 结果相同；第 4 版以前的备份按现有升级步骤恢复，有出生日期的保留。
    violation: 测试不通过
    source: [FR6.2, FR6.3]
```

## 规则摘要

| ID | 类别 | 规则 | 来源 |
|---|---|---|---|
| BR1.1 | validation | 出生日期选填、有效、不晚于当天 | FR1.1、FR1.3 |
| BR1.2 | policy | 修改资料整份替换，缺出生日期即清空 | FR1.2、FR1.3 |
| BR1.3 | policy | 出生日期栏只在新建页显示 | FR1.1 |
| BR2.1 | calculation | 18 岁生日，2 月 29 日取 3 月 1 日 | FR2.1 |
| BR2.2 | calculation | 第 k 个生日年的起止和天数 | FR2.2 |
| BR2.3 | calculation | 截止日 = min(评估日期, knownThrough) | FR2.3 |
| BR2.4 | calculation | 三种状态 | FR4.2、FR4.3 |
| BR3.1 | calculation | 有一天不在已确认覆盖内 = 记录不全 | FR3.1 |
| BR3.2 | calculation | 整天在外 > 183 天 = 长时间离境 | FR3.3 |
| BR3.3 | calculation | 离境天数按年切分 | FR3.3 |
| BR3.4 | calculation | 超过实际年天数一半就扣；否则扣最多的一年，相同取前一年 | FR3.3 |
| BR3.5 | calculation | 算 1 年的条件；被扣优先于记录不全 | FR3.1、FR3.2 |
| BR4.1 | calculation | 已计入年数和 10/20/40 年差距 | FR4.4 |
| BR4.2 | calculation | n/40 参考比例，总是显示 | FR4.4 |
| BR4.3 | calculation | 当前生日年已确认天数 | FR4.4 |
| BR4.4 | calculation | 两类未计入年数 | FR4.5 |
| BR4.5 | policy | 固定说明和禁用词 | FR4.6、FR4.7 |
| BR4.6 | policy | 按状态显示 | FR4.2–FR4.5 |
| BR4.7 | policy | 卡片位置和排列 | FR4.1 |
| BR5.1 | policy | 计算、缓存和失效 | FR5.1 |
| BR6.1 | constraint | 数据格式保持第 4 版 | FR6.1 |
| BR6.2 | constraint | 备份往返和旧备份 | FR6.2、FR6.3 |
