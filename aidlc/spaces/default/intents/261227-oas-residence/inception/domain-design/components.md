# 组件目录：OAS 居住年限参考统计

输入：`inception/requirements-analysis/requirements.md`（FR1–FR6、NFR1–NFR7）、`domain-design-questions.md`（Q1–Q3 都选 A）、代码知识库 `architecture.md` 和 `component-inventory.md`。

这是在现有应用上的增量设计。下表只列这次新增的组件，以及这次要改动或依赖的现有组件；其余现有组件（规划、日历、报告、导入等）不变，见代码知识库。实体只写到"归谁、用什么识别、有哪些属性"，类型和校验留给功能设计。

## Part A — 组件目录

```yaml
components:
  - name: OasResidenceEvaluator
    summary: 新增。按生日年计算一个人 18 岁以后的 OAS 居住年数参考值。
    behaviour: >
      纯函数，输入一个人的快照、评估日期和 knownThrough，不读系统日期，不引用界面、存储或浏览器 API（NFR7）。
      18 岁生日 = 出生日期加 18 年同月同日，2 月 29 日在非闰年取 3 月 1 日（复用 sameDayYearsAfter，FR2.1）。
      第 k 个生日年从第 18+k-1 次生日当天到第 18+k 次生日前一天（FR2.2）。统计截止日 = min(评估日期, knownThrough)，
      只有结束日不晚于截止日的生日年参与判定（FR2.3）。
      一个已结束的生日年算 1 年，要求每天都在已确认的记录覆盖区间内（FR3.1），并且没有被长时间离境扣掉（FR3.2）。
      长时间离境 = 一次实际出行整天在外超过 183 天，整天在外用 countFullDaysAbroad 同一算法；进行中的出行算到截止日。
      一次长时间离境在某生日年内超过该年一半天数，该年不算；没有任何一年超过一半时，只扣天数最多的那一年，
      天数相同取前一年（FR3.3）。
      没有出生日期返回"缺出生日期"状态；截止日还未满 18 岁返回"未满 18 岁"状态和 18 岁生日日期（FR4.2、FR4.3）。
      其余返回已计入年数、距 10/20/40 年的差距（不为负）、已满整年数/40（上限 40/40）、当前生日年已确认在加拿大的天数、
      两类未计入年数（FR4.4、FR4.5）。结果带统计版本号和来源链接（S7、S8），不进现有规则列表（Q1）。
    responsibilities:
      - 生日年划分和截止日裁剪
      - 记录完整性判定
      - 长时间离境识别和扣年
      - 生成 OAS 结果和统计版本、来源链接
    depends_on:
      - component: DayClassification
        interaction: 逐日取"是否在已确认的记录覆盖区间内"，以及每次出行的整天在外天数
        style: sync
    dependents:
      - component: CalculationProvider
        interaction: 和 PR、入籍结果一起计算 OAS 结果
    external_dependencies: []
    entities:
      - name: OasResidenceResult
        identifier: profileId + evaluationDate
        attributes: [profileId, evaluationDate, cutoffDate, state, eighteenthBirthday, countedYears, yearsToTen, yearsToTwenty, yearsToForty, partialFortieths, currentYearConfirmedDays, incompleteRecordYears, longAbsenceYears, statVersion, sourceLinks]
        references:
          - entity: PersonProfile
            owned_by: HouseholdFacts
            relationship: 每个 OAS 结果属于一个人
      - name: OasBirthdayYear
        identifier: profileId + index
        attributes: [index, startDate, endDate, outcome]
        references:
          - entity: OasResidenceResult
            owned_by: OasResidenceEvaluator
            relationship: 生日年是某次 OAS 结果的计算明细
      - name: LongAbsence
        identifier: participationId
        attributes: [participationId, departureDate, returnDate, fullDaysAbroad, chargedYearIndexes]
        references:
          - entity: Participation
            owned_by: HouseholdFacts
            relationship: 每次长时间离境对应一条实际出行参与记录

  - name: DayClassification
    summary: 现有。计算模块里的逐日分类和整天在外计数（DayClassifier、normalizeDays、coverageIntervals、countFullDaysAbroad）。
    behaviour: >
      只把已确认（completenessAttested）的记录覆盖区间里、且没有被整天在外盖住的日子判为在加拿大。
      整天在外 = 返回日 − 离开日 − 1，不小于 0。这次不改它的行为，只被 OAS 统计复用。
    responsibilities:
      - 逐日判定在加拿大、在境外或未知
      - 合并记录覆盖区间和出行区间
      - 整天在外天数
    depends_on: []
    dependents:
      - component: OasResidenceEvaluator
        interaction: 提供记录覆盖区间和整天在外天数
    external_dependencies: []
    entities:
      - name: DailyStatus
        identifier: date
        attributes: [date, presence, status]

  - name: HouseholdFacts
    summary: 现有。人员、出行参与和记录覆盖的存储（HouseholdFactsRepository，数据格式第 4 版）。
    behaviour: >
      数据格式保持第 4 版，不加字段（FR6.1）。修改人员资料时，调用方没有带出生日期就保留原值，只有明确清空才删掉（FR1.2、FR1.3）。
    responsibilities:
      - 人员资料（含选填出生日期）的读写
      - 出行参与和记录覆盖的读写
      - 给计算提供人员快照
    depends_on: []
    dependents:
      - component: CalculationProvider
        interaction: 读人员快照
      - component: PersonForm
        interaction: 新建和修改人员资料
      - component: BackupService
        interaction: 导出和恢复全部数据
    external_dependencies:
      - name: IndexedDB（Dexie）
        kind: database
        purpose: 本机存储，不发到任何地方（NFR4）
    entities:
      - name: PersonProfile
        identifier: id
        attributes: [id, nickname, homeCountry, trackingStartDate, birthDate, archived]
      - name: Participation
        identifier: id
        attributes: [id, tripId, profileId, departureDate, returnDate, ongoing]
        references:
          - entity: PersonProfile
            owned_by: HouseholdFacts
            relationship: 每条参与记录属于一个人
      - name: CoveragePeriod
        identifier: id
        attributes: [id, profileId, startDate, endDate, initialLocation, completenessAttested]
        references:
          - entity: PersonProfile
            owned_by: HouseholdFacts
            relationship: 每个记录覆盖区间属于一个人

  - name: BackupService
    summary: 现有。备份导出、恢复检查、恢复点和旧版本升级步骤。
    behaviour: >
      这次不改代码。补测试证明含和不含出生日期的人导出再恢复后出生日期和 OAS 结果不变（FR6.2），
      第 4 版以前的旧备份按现有升级步骤恢复后出生日期保留（FR6.3）。
    responsibilities:
      - 备份导出和恢复
      - 旧版本备份升级
    depends_on:
      - component: HouseholdFacts
        interaction: 读出和写回全部数据
        style: sync
    dependents: []
    external_dependencies: []
    entities:
      - name: BackupFile
        identifier: exportedAt
        attributes: [schemaVersion, exportedAt, tables]

  - name: CalculationProvider
    summary: 现有，要改。界面里唯一调用计算模块的地方，缓存结果并在数据变化时失效。
    behaviour: >
      在算 PR、入籍结果的同一个时机算 OAS 结果，使用同一个评估日期和 knownThrough；出生日期、出行、记录覆盖或评估日期变化时，
      三种结果一起失效、一起更新（FR5.1）。OAS 结果用自己的缓存键。
    responsibilities:
      - 调用 OAS 统计并缓存结果
      - 数据变化时让 OAS 结果失效
    depends_on:
      - component: OasResidenceEvaluator
        interaction: 计算 OAS 结果
        style: sync
      - component: HouseholdFacts
        interaction: 读人员快照
        style: sync
    dependents:
      - component: OasResultCard
        interaction: 读某人的 OAS 结果
    external_dependencies: []
    entities: []

  - name: OasResultCard
    summary: 新增。总览上每人一张 OAS 卡片（Q2）。
    behaviour: >
      用 @resiva/ui 的基础卡片，现有 RuleResultCard 不动。排在 PR 和入籍卡片之后，跟随总览的人员筛选（FR4.1）。
      按结果状态显示：缺出生日期时给打开编辑页的链接（FR4.2）；未满 18 岁时显示 18 岁生日（FR4.3）；
      其他情况显示年数、三个门槛的差距（已达到时显示"已达到"）、n/40 参考比例、当前生日年已确认天数（FR4.4），
      两类未计入年数（FR4.5），以及固定说明（FR4.6）。文字中英文俱全，不用"有资格""合格""保证"（FR4.7、NFR5），
      通过 axe 检查，360 像素宽无横向滚动（NFR6）。
    responsibilities:
      - 展示 OAS 结果和说明
      - 缺出生日期时引导去编辑页
    depends_on:
      - component: CalculationProvider
        interaction: 取这个人的 OAS 结果
        style: sync
    dependents: []
    external_dependencies: []
    entities: []

  - name: PersonForm
    summary: 现有，要改。新建人员、首次引导共用的字段（PersonFields）和编辑页（ProfileSection）。
    behaviour: >
      出生日期加进共用字段 PersonFields，但只在新建人员页显示，首次引导页不显示（Q3、FR1.1）。和编辑页同一个字段、同一个校验。
      编辑页保持现有出生日期栏，可以清空（FR1.3）。
    responsibilities:
      - 新建人员时录入选填出生日期
      - 编辑和清空出生日期
    depends_on:
      - component: HouseholdFacts
        interaction: 保存人员资料
        style: sync
    dependents: []
    external_dependencies: []
    entities: []
```

## Part B — 便于阅读的视图

### Component Diagram

```mermaid
graph LR
  OasResultCard -->|取 OAS 结果| CalculationProvider
  CalculationProvider -->|计算 OAS 结果| OasResidenceEvaluator
  CalculationProvider -->|读人员快照| HouseholdFacts
  OasResidenceEvaluator -->|覆盖区间和整天在外| DayClassification
  PersonForm -->|保存人员资料| HouseholdFacts
  BackupService -->|导出和恢复| HouseholdFacts
```

文字说明：OAS 卡片从 CalculationProvider 取结果；CalculationProvider 读人员快照，交给新的 OAS 统计计算；OAS 统计复用现有的逐日分类。人员表单和备份都只和存储打交道。图里没有环。

### Component Summary

| Component | Purpose | Depends On | Dependents | Entities Owned |
|---|---|---|---|---|
| OasResidenceEvaluator | 新增：按生日年算 OAS 年数参考值 | DayClassification | CalculationProvider | OasResidenceResult、OasBirthdayYear、LongAbsence |
| DayClassification | 现有：逐日分类和整天在外计数 | — | OasResidenceEvaluator | DailyStatus |
| HouseholdFacts | 现有：人员、出行、记录覆盖存储 | — | CalculationProvider、PersonForm、BackupService | PersonProfile、Participation、CoveragePeriod |
| BackupService | 现有：备份和旧版本升级，这次只补测试 | HouseholdFacts | — | BackupFile |
| CalculationProvider | 现有要改：计算并缓存 OAS 结果 | OasResidenceEvaluator、HouseholdFacts | OasResultCard | — |
| OasResultCard | 新增：总览上的 OAS 卡片 | CalculationProvider | — | — |
| PersonForm | 现有要改：新建页加出生日期 | HouseholdFacts | — | — |

### Entity Ownership

| Entity | Owning Component | Identifier | Attributes | References |
|---|---|---|---|---|
| OasResidenceResult | OasResidenceEvaluator | profileId + evaluationDate | profileId、evaluationDate、cutoffDate、state、eighteenthBirthday、countedYears、yearsToTen、yearsToTwenty、yearsToForty、partialFortieths、currentYearConfirmedDays、incompleteRecordYears、longAbsenceYears、statVersion、sourceLinks | PersonProfile |
| OasBirthdayYear | OasResidenceEvaluator | profileId + index | index、startDate、endDate、outcome | OasResidenceResult |
| LongAbsence | OasResidenceEvaluator | participationId | participationId、departureDate、returnDate、fullDaysAbroad、chargedYearIndexes | Participation |
| DailyStatus | DayClassification | date | date、presence、status | — |
| PersonProfile | HouseholdFacts | id | id、nickname、homeCountry、trackingStartDate、birthDate、archived | — |
| Participation | HouseholdFacts | id | id、tripId、profileId、departureDate、returnDate、ongoing | PersonProfile |
| CoveragePeriod | HouseholdFacts | id | id、profileId、startDate、endDate、initialLocation、completenessAttested | PersonProfile |
| BackupFile | BackupService | exportedAt | schemaVersion、exportedAt、tables | — |

### External Dependencies

| Component | Dependency | Kind | Purpose |
|---|---|---|---|
| HouseholdFacts | IndexedDB（Dexie） | database | 本机存储，不外发（NFR4） |

### Rationale

| Component | 为什么单独成块 |
|---|---|
| OasResidenceEvaluator | 关注点不同：OAS 结果的形状（年数、生日年、两类未计入）和 PR、入籍的"天数 / 目标 / 状态"不同；规则来源和版本也不同（ADR-001） |
| DayClassification | 现有组件，被 PR、入籍和 OAS 共用；不改它，避免影响已经核对过的两条规则（ADR-002） |
| HouseholdFacts | 唯一的数据拥有者；这次只修正修改资料时出生日期被清掉的问题（ADR-004） |
| BackupService | 生命周期独立（备份格式），这次没有格式变化（ADR-005） |
| CalculationProvider | 现有的唯一调用点（ESLint 限定），OAS 也走它，保持"一处计算、一处失效"（ADR-003） |
| OasResultCard | 展示内容和现有结果卡片不同，单独组件避免改动 PR、入籍卡片（ADR-006） |
| PersonForm | 现有组件，只加一个选填栏（ADR-007） |

**Alternatives Rejected**（详见 `decisions.md`）：
- 把 OAS 作为第三条规则加进规则框架（Q1 B）：要改规则结果形状，报告、规划、说明页都要检查，改动面大。
- 扩展现有结果卡片加第三种类型（Q2 B）：现有卡片按"天数 / 目标"设计，硬塞会让三种卡片互相牵连。
- 只在新建页单独加出生日期栏（Q3 B）：会和共用字段的校验、布局分叉。
