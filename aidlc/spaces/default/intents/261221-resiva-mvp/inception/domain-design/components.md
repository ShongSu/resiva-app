# Resiva — 组件目录（Components）

依据：
- 需求：`inception/requirements-analysis/requirements.md`（FR1 至 FR21、NFR1 至 NFR14）
- 用户故事：`inception/user-stories/stories.md`（US1.1 至 US8.4）
- 团队实践：`inception/practices-discovery/team-practices.md`（计算规则模块不能引用界面、存储或浏览器 API）
- PRD 第 7、8 节
- 本阶段 `domain-design-questions.md` Q1 至 Q4

本文只确定逻辑组件和数据归属，不涉及部署方式和技术选型。数据库、浏览器存储、文件系统都是组件的外部依赖，不算组件。界面是调用这些组件的一层，不算业务组件（Q1）。

## Part A：组件目录（机器可读）

```yaml
components:
  - name: HouseholdFacts
    summary: 保存家庭里每个人的全部事实记录：档案、身份、记录覆盖、特殊情况、证件和实际出行
    behaviour: >
      负责事实数据的增删改和校验。身份区间不能重叠，结束日期不能早于开始日期，允许留空档（FR3）。
      同一个人的实际出行不能重叠或重复（FR5.3）。一次共享出行的保存、修改、删除要么全部成功，要么全部不生效（FR6.3）。
      编辑共享出行时只改用户选定的参与人（FR6.2）。删除人员时删除其全部事实和参与记录，共享出行中其他人的记录保留（FR2.3）。
      只保存日期（ISO 8601，不含时间），不保存任何计算出的总数。不保存证件号、真实姓名或照片（FR2.1、FR14.1）。
      所有写操作通过存储接口完成，便于以后换成原生 SQLite（PRD 8.1）。
    responsibilities:
      - 人员档案的新建、编辑、归档、删除
      - 身份状态时间线及其校验
      - 记录覆盖区间与完整性声明
      - PR 境外例外与入籍排除期（用户录入的事实）
      - 证件类型与到期日
      - 实际出行及每人的参与记录、冲突检查、原子化共享编辑
      - 事实变化时通知订阅者（例如界面和规则计算）重新计算
    depends_on: []
    dependents:
      - component: ResidencyEngine
        interaction: 读取某人的身份、覆盖、出行、例外、排除期；计划转实际时新建一条实际出行
      - component: DataPortability
        interaction: 备份时读取全部事实；恢复和 CSV 导入时在一个事务里写入
    external_dependencies:
      - name: 浏览器本地数据库（IndexedDB）
        kind: database
        purpose: 在本设备上持久保存事实数据
    entities:
      - name: Household
        identifier: id
        attributes: [id, displayName, schemaVersion, createdAt, updatedAt]
      - name: PersonProfile
        identifier: id
        attributes: [id, householdId, nickname, homeCountry, trackingStartDate, birthDate, displayColor, nationality, notes, archived, createdAt, updatedAt]
      - name: StatusPeriod
        identifier: id
        attributes: [id, profileId, country, statusType, startDate, endDate, certainty, notes]
      - name: CoveragePeriod
        identifier: id
        attributes: [id, profileId, startDate, endDate, initialLocation, completenessAttested, notes]
      - name: RuleException
        identifier: id
        attributes: [id, profileId, ruleId, category, startDate, endDate, reviewState, evidenceNote]
        references:
          - entity: RuleDefinition
            owned_by: ResidencyEngine
            relationship: 每条例外针对一条规则（PR 居住义务）
      - name: ExclusionPeriod
        identifier: id
        attributes: [id, profileId, ruleId, exclusionType, startDate, endDate, reviewState, notes]
        references:
          - entity: RuleDefinition
            owned_by: ResidencyEngine
            relationship: 每个排除期针对一条规则（入籍实际居住）
      - name: DocumentMetadata
        identifier: id
        attributes: [id, profileId, documentType, expiryDate, nickname]
      - name: Trip
        identifier: id
        attributes: [id, purpose, destinations, notes, createdAt, updatedAt]
      - name: TripParticipation
        identifier: id
        attributes: [id, tripId, profileId, departureDate, returnDate, ongoing, source, confidence]

  - name: ResidencyEngine
    summary: 把事实整理成每天的状态，按版本化的规则计算 PR 居住义务和入籍实际居住，并负责规划情景
    behaviour: >
      核心计算是纯函数：输入事实、评估日期和规则版本，输出确定的结果；不读写浏览器 API、存储或界面（团队实践 Code Style）。
      先把每人每天归为在加拿大、整天在外、未知、计划中四种状态，出入境当天在持有合格身份时算在加拿大（FR10.1、FR9.4）。
      PR 规则：已满五年的看五个日历年窗口内是否满 730 天；不满五年的判断首五年能否达到；评估日当天不计入，边界规则核实前标"待核实"（FR8）。
      入籍规则：以半天为单位用整数计算，PR 之前的半天合计最多 365 天，签字日不计入，门槛 1,095 天，扣除排除期（FR9）。
      完整性判断按影响来定：把未知日子都当作不在加拿大仍然达标，就显示"已达标（含未确认日期）"，否则标"需要确认"（FR10.2）。
      例外只作为"若例外成立"的有条件估算，不并入主结果（FR8.4）。结果里不出现暗示全面资格的字段（FR10.5）。
      规划：计划行程与实际出行分开存放；对比在选定评估日上重新计算滚动窗口；最早达标日期和最晚返回日期在最多五年的范围内逐日搜索，算不出来时返回"未知"（FR13）。
      计划转实际时，调用 HouseholdFacts 新建实际出行，成功后才删除计划（FR7.3）。
      结果不保存，只在内存里缓存；事实、设置或规则版本变化时缓存失效（Q4）。
    responsibilities:
      - 每日状态归一（日历视图的数据来源）
      - PR 居住义务计算（CA_PR_RESIDENCY）
      - 成人入籍实际居住计算（CA_CITIZENSHIP_PRESENCE）
      - 结果状态判断、缺失信息清单、计算说明
      - 规则版本、官方来源和核对日期的登记
      - 计划行程、规划情景、出行与不出行的对比、最早达标日期和最晚返回日期
    depends_on:
      - component: HouseholdFacts
        interaction: 读取事实作为计算输入；计划转实际时新建实际出行
        style: sync
      - component: AppSettings
        interaction: 读取入籍安全余量
        style: sync
    dependents:
      - component: DataPortability
        interaction: 报告导出时取得计算结果和说明；备份恢复时读写计划行程和情景
    external_dependencies:
      - name: 浏览器本地数据库（IndexedDB）
        kind: database
        purpose: 保存计划行程和规划情景（规则定义随应用一起打包，不存数据库）
    entities:
      - name: RuleDefinition
        identifier: ruleId
        attributes: [ruleId, jurisdiction, version, effectiveFrom, effectiveTo, sourceLinks, reviewedOn, boundaryStatus]
      - name: PlannedParticipation
        identifier: id
        attributes: [id, scenarioId, profileId, plannedDepartureDate, plannedReturnDate, destinations, purpose, notes]
        references:
          - entity: PersonProfile
            owned_by: HouseholdFacts
            relationship: 每条计划参与记录属于一个人
      - name: Scenario
        identifier: id
        attributes: [id, name, evaluationDates, assumptions, createdAt, updatedAt]

  - name: DataPortability
    summary: 负责数据进出：JSON 备份和恢复、CSV 导入、CSV 和打印报告导出、数据格式版本升级
    behaviour: >
      备份导出完整 JSON，带版本号，导出前提示文件未加密（FR16.1）。
      恢复前先校验结构和版本并预览，可以取消；恢复是一个整体事务，开始前自动生成恢复点；拒绝格式不对或来自更新版本的文件（FR16.2）。
      旧版本备份先按迁移步骤升级再恢复（PRD 第 7 节）。
      CSV 导入逐行校验、预览、确认后一次性写入，不保存原始文件（FR17）。
      CSV 导出用 UTF-8，以 =、+、-、@ 开头的单元格做防公式处理（FR15.4）。
      报告分开列出事实清单和规则结果，每页注明不是官方表格、不是法律意见；结果需要确认时每页标"未完成"（FR15.2、FR15.3）。
      导入导出都在本地完成，不经过网络（NFR1）。限制导入文件大小，不执行导入内容（NFR2）。
    responsibilities:
      - JSON 完整备份导出
      - 备份恢复（预览、事务、恢复点、版本迁移）
      - CSV 出行导入（模板、校验、预览、事务）
      - CSV 出行清单导出
      - 打印版计算报告
      - 记录上次备份时间
    depends_on:
      - component: HouseholdFacts
        interaction: 备份时读取全部事实；恢复和导入时写入事实
        style: sync
      - component: ResidencyEngine
        interaction: 报告中取得结果和说明；备份恢复时读写计划行程和情景
        style: sync
      - component: AppSettings
        interaction: 备份和恢复设置；更新上次备份时间
        style: sync
    dependents: []
    external_dependencies:
      - name: 浏览器文件下载与文件选择
        kind: other
        purpose: 让用户保存备份和报告、选择要恢复或导入的文件
      - name: 浏览器打印
        kind: other
        purpose: 打印报告或存为 PDF
      - name: 浏览器本地数据库（IndexedDB）
        kind: database
        purpose: 保存恢复点和导入记录
    entities:
      - name: ImportBatch
        identifier: id
        attributes: [id, fileFormat, importedAt, rowCount, validRowCount, errorSummary]
      - name: RestorePoint
        identifier: id
        attributes: [id, createdAt, reason, snapshot]

  - name: AppSettings
    summary: 保存用户偏好：语言、外观、入籍安全余量、备份提醒和上次备份时间、引导是否完成
    behaviour: >
      语言只有 en-CA 和 zh-Hans，切换后立即生效，不影响已存的日期（FR19）。
      外观可选跟随系统、浅色、深色。入籍安全余量默认 30 天（FR9.7）。
      备份提醒默认关闭，开启后按设定频率提醒；从未备份时上次备份时间为空，界面显示"从未备份"（FR18.2）。
      首次引导完成后记录下来，下次不再显示（FR1.2）。
    responsibilities:
      - 语言、外观等显示偏好
      - 计算偏好（入籍安全余量）
      - 备份提醒开关、频率和上次备份时间
      - 引导完成标记和数据格式版本
    depends_on: []
    dependents:
      - component: ResidencyEngine
        interaction: 读取入籍安全余量
      - component: DataPortability
        interaction: 备份和恢复设置；更新上次备份时间
    external_dependencies:
      - name: 浏览器本地数据库（IndexedDB）
        kind: database
        purpose: 保存设置
    entities:
      - name: LocalSettings
        identifier: id
        attributes: [id, language, theme, citizenshipSafetyMarginDays, backupReminderEnabled, backupReminderFrequencyDays, lastBackupAt, onboardingCompleted, schemaVersion]
```

## Part B：人类可读视图

### 组件关系图

```mermaid
flowchart LR
  DP["DataPortability"] -->|"读写事实"| HF["HouseholdFacts"]
  DP -->|"取结果、读写计划"| RE["ResidencyEngine"]
  DP -->|"读写设置"| AS["AppSettings"]
  RE -->|"读事实、计划转实际"| HF
  RE -->|"读安全余量"| AS
```

<!-- Text fallback: 四个组件。DataPortability（数据进出）依赖其余三个：读写 HouseholdFacts（事实数据）、从 ResidencyEngine（规则计算）取结果并读写计划行程、读写 AppSettings（应用设置）。ResidencyEngine 依赖 HouseholdFacts（读事实、计划转实际时新建出行）和 AppSettings（读安全余量）。HouseholdFacts 和 AppSettings 不依赖任何组件。没有循环依赖。 -->

界面层（总览、家庭、出行、报告、设置五个区域）调用全部四个组件。它不属于业务组件，不在上图中。

### 组件概览

| 组件 | 作用 | 依赖 | 被依赖 | 拥有的实体 |
|---|---|---|---|---|
| HouseholdFacts | 事实数据：档案、身份、覆盖、特殊情况、证件、实际出行 | 无 | ResidencyEngine、DataPortability | Household、PersonProfile、StatusPeriod、CoveragePeriod、RuleException、ExclusionPeriod、DocumentMetadata、Trip、TripParticipation |
| ResidencyEngine | 规则计算：每日状态、PR、入籍、规划 | HouseholdFacts、AppSettings | DataPortability | RuleDefinition、PlannedParticipation、Scenario |
| DataPortability | 数据进出：备份、恢复、导入、报告 | HouseholdFacts、ResidencyEngine、AppSettings | 无 | ImportBatch、RestorePoint |
| AppSettings | 应用设置 | 无 | ResidencyEngine、DataPortability | LocalSettings |

### 实体归属

| 实体 | 所属组件 | 标识 | 属性 | 引用 |
|---|---|---|---|---|
| Household | HouseholdFacts | id | id、displayName、schemaVersion、createdAt、updatedAt | — |
| PersonProfile | HouseholdFacts | id | id、householdId、nickname、homeCountry、trackingStartDate、birthDate、displayColor、nationality、notes、archived、createdAt、updatedAt | — |
| StatusPeriod | HouseholdFacts | id | id、profileId、country、statusType、startDate、endDate、certainty、notes | — |
| CoveragePeriod | HouseholdFacts | id | id、profileId、startDate、endDate、initialLocation、completenessAttested、notes | — |
| RuleException | HouseholdFacts | id | id、profileId、ruleId、category、startDate、endDate、reviewState、evidenceNote | RuleDefinition（ResidencyEngine） |
| ExclusionPeriod | HouseholdFacts | id | id、profileId、ruleId、exclusionType、startDate、endDate、reviewState、notes | RuleDefinition（ResidencyEngine） |
| DocumentMetadata | HouseholdFacts | id | id、profileId、documentType、expiryDate、nickname | — |
| Trip | HouseholdFacts | id | id、purpose、destinations、notes、createdAt、updatedAt | — |
| TripParticipation | HouseholdFacts | id | id、tripId、profileId、departureDate、returnDate、ongoing、source、confidence | — |
| RuleDefinition | ResidencyEngine | ruleId | ruleId、jurisdiction、version、effectiveFrom、effectiveTo、sourceLinks、reviewedOn、boundaryStatus | — |
| PlannedParticipation | ResidencyEngine | id | id、scenarioId、profileId、plannedDepartureDate、plannedReturnDate、destinations、purpose、notes | PersonProfile（HouseholdFacts） |
| Scenario | ResidencyEngine | id | id、name、evaluationDates、assumptions、createdAt、updatedAt | — |
| ImportBatch | DataPortability | id | id、fileFormat、importedAt、rowCount、validRowCount、errorSummary | — |
| RestorePoint | DataPortability | id | id、createdAt、reason、snapshot | — |
| LocalSettings | AppSettings | id | id、language、theme、citizenshipSafetyMarginDays、backupReminderEnabled、backupReminderFrequencyDays、lastBackupAt、onboardingCompleted、schemaVersion | — |

同一组件内部的引用（例如 TripParticipation 引用 Trip 和 PersonProfile）属于组件内部关系，不在"引用"列里列出。

### 外部依赖

| 组件 | 依赖 | 类型 | 用途 |
|---|---|---|---|
| HouseholdFacts | 浏览器本地数据库（IndexedDB） | database | 持久保存事实 |
| ResidencyEngine | 浏览器本地数据库（IndexedDB） | database | 保存计划行程和情景 |
| DataPortability | 浏览器文件下载与选择 | other | 保存和选择备份、报告、导入文件 |
| DataPortability | 浏览器打印 | other | 打印报告或存为 PDF |
| DataPortability | 浏览器本地数据库（IndexedDB） | database | 恢复点、导入记录 |
| AppSettings | 浏览器本地数据库（IndexedDB） | database | 保存设置 |

### 拆分理由

| 组件 | 为什么单独成为一个组件 |
|---|---|
| HouseholdFacts | 它是唯一的事实来源。事实的变化节奏由用户录入决定，校验规则（不能重叠、原子化共享编辑）也都围绕事实本身 |
| ResidencyEngine | 计算规则必须是纯函数，可以单独测试，并按规则版本发布（PRD 8.1、NFR10）。规则变化来自政策更新，和事实变化节奏不同。规划需要复用同一套计算，所以放在一起（Q1、Q3） |
| DataPortability | 涉及文件格式、版本迁移、事务和安全处理（导入限制、防公式注入）。这些关注点和业务规则无关，变化原因也不同（格式升级） |
| AppSettings | 用户偏好的生命周期独立于家庭数据，其他组件只读取其中少数几项 |

### 放弃的拆分方案

- **8 个细组件**：家庭档案、出行记录、日历归一、规则、规划、报告、备份、设置各自独立。边界更细，但对一人开发的第一版来说，组件之间的调用和接口太多。产品负责人选择了粗拆（Q1）。以后需要时，可以把 HouseholdFacts 拆成档案和出行两部分，也可以把规划从 ResidencyEngine 中拆出去。
- **PR 和入籍各自成为独立组件**：两条规则共用每日状态归一和窗口计算，分开会造成重复。
- 详细的取舍分析见 `decisions.md` ADR-001。
