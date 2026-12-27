# 实体模型：OAS 居住年限参考统计

来源：`requirements.md`（FR1–FR6）、`components.md`（实体归属）、`functional-design-questions.md`（Q1–Q4）。本计划没有工作单元划分，整个改动按一个整体设计。

现有实体（`PersonProfile`、`TripParticipation`、`CoveragePeriod`、备份文件）的形状不变，数据格式保持第 4 版（FR6.1、ADR-005）。下面只列这次新增的计算结果实体，以及这次依赖的现有字段。新增实体都不存储，每次现算（ADR-003）。

```yaml
entities:
  - name: PersonProfile
    owner: HouseholdFacts
    description: 现有。人员资料；本次只用到出生日期，并规定修改时的替换语义（BR1.2）。
    attributes:
      - name: id
        type: identifier
        required: true
        unique: true
      - name: birthDate
        type: calendar-date
        required: false
        constraints: 有效的 ISO 8601 日期，不晚于保存当天（现有校验）；空串按未填处理
      - name: archived
        type: boolean
        required: true
        constraints: 已归档的人不在总览上显示，因此没有 OAS 卡片
    constraints:
      - 修改资料是整份替换：提交里没有出生日期，就表示清空（BR1.2）
    relationships: []

  - name: TripParticipation
    owner: HouseholdFacts
    description: 现有。一个人在一次实际出行里的离开和返回日期；计划中的出行不在快照里，不参与 OAS。
    attributes:
      - name: id
        type: identifier
        required: true
        unique: true
      - name: departureDate
        type: calendar-date
        required: true
      - name: returnDate
        type: calendar-date
        required: false
        constraints: 为空表示进行中
      - name: ongoing
        type: boolean
        required: true
    constraints: []
    relationships:
      - entity: PersonProfile
        cardinality: many-to-one
        direction: 参与记录属于一个人

  - name: CoveragePeriod
    owner: HouseholdFacts
    description: 现有。记录覆盖区间；只有 completenessAttested 为真的区间算"已确认"。
    attributes:
      - name: startDate
        type: calendar-date
        required: true
      - name: endDate
        type: calendar-date
        required: false
        constraints: 为空表示一直延续
      - name: completenessAttested
        type: boolean
        required: true
    constraints: []
    relationships:
      - entity: PersonProfile
        cardinality: many-to-one
        direction: 覆盖区间属于一个人

  - name: OasResidenceResult
    owner: OasResidenceEvaluator
    description: 新增。某人在某个评估日期的 OAS 居住年数参考结果。不存储。
    attributes:
      - name: profileId
        type: identifier
        required: true
        references: PersonProfile.id
      - name: evaluationDate
        type: calendar-date
        required: true
      - name: cutoffDate
        type: calendar-date
        required: true
        constraints: min(evaluationDate, knownThrough)（BR2.3）
      - name: state
        type: enum
        required: true
        allowed: [missing-birth-date, under-eighteen, computed]
      - name: eighteenthBirthday
        type: calendar-date
        required: false
        constraints: state 为 under-eighteen 或 computed 时必有
      - name: countedYears
        type: integer
        required: false
        min: 0
        constraints: state 为 computed 时必有
      - name: yearsToTen
        type: integer
        required: false
        min: 0
      - name: yearsToTwenty
        type: integer
        required: false
        min: 0
      - name: yearsToForty
        type: integer
        required: false
        min: 0
      - name: partialFortieths
        type: integer
        required: false
        min: 0
        max: 40
      - name: currentYearConfirmedDays
        type: integer
        required: false
        min: 0
      - name: incompleteRecordYears
        type: integer
        required: false
        min: 0
      - name: longAbsenceYears
        type: integer
        required: false
        min: 0
      - name: years
        type: list of OasBirthdayYear
        required: false
        constraints: 只在 state 为 computed 时有；按 index 升序；最后一项可能是未结束的当前生日年
      - name: longAbsences
        type: list of LongAbsence
        required: false
      - name: statVersion
        type: text
        required: true
        defaults: "0.1.0"
      - name: sourceLinks
        type: list of url
        required: true
        constraints: PRD 资料 S7、S8 的官方链接
    constraints:
      - state 为 missing-birth-date 时，除 profileId、evaluationDate、cutoffDate、state、statVersion、sourceLinks 外都不填
      - state 为 under-eighteen 时，只多填 eighteenthBirthday
      - countedYears + incompleteRecordYears + longAbsenceYears = 已结束的生日年数
    relationships:
      - entity: PersonProfile
        cardinality: many-to-one
        direction: 结果属于一个人

  - name: OasBirthdayYear
    owner: OasResidenceEvaluator
    description: 新增。结果里的内嵌明细，不单独识别（审阅 R-03）。
    attributes:
      - name: index
        type: integer
        required: true
        min: 1
      - name: startDate
        type: calendar-date
        required: true
      - name: endDate
        type: calendar-date
        required: true
      - name: lengthDays
        type: integer
        required: true
        allowed: [365, 366]
      - name: outcome
        type: enum
        required: true
        allowed: [counted, incomplete-record, long-absence, in-progress]
    constraints:
      - 只有最后一项可以是 in-progress
    relationships:
      - entity: OasResidenceResult
        cardinality: many-to-one
        direction: 明细属于一次结果

  - name: LongAbsence
    owner: OasResidenceEvaluator
    description: 新增。结果里的内嵌明细：一次整天在外超过 183 天的实际出行。
    attributes:
      - name: participationId
        type: identifier
        required: true
        references: TripParticipation.id
      - name: departureDate
        type: calendar-date
        required: true
      - name: returnDate
        type: calendar-date
        required: false
      - name: fullDaysAbroad
        type: integer
        required: true
        min: 184
        constraints: 算到 cutoffDate 为止
      - name: chargedYearIndexes
        type: list of integer
        required: true
        constraints: 至少一项，除非它只落在 18 岁之前
    constraints: []
    relationships:
      - entity: TripParticipation
        cardinality: one-to-one
        direction: 每次长时间离境对应一条参与记录
```

## 摘要

- 存储里的实体都不变。`PersonProfile` 只多了一条明确的修改规则：整份替换（BR1.2）。
- `OasResidenceResult` 是每次现算的结果，有三种状态：缺出生日期、未满 18 岁、已计算。
- 生日年明细和长时间离境只作为结果里的内嵌值，方便测试和以后在说明里展示，不单独存储、不单独识别。
