# 组件目录：申请进度卡片和时间线

输入：`requirements.md`（FR1–FR6、NFR1–NFR8）、`refined-mockups/` 的 `mockups.md` 和 `interaction-spec.md`、`domain-design-questions.md`（Q1 A、Q2 A）、代码知识库 `architecture.md`、`component-inventory.md`、`code-quality-assessment.md`（D1–D9）。

这是在现有应用上的增量设计。下面只列新增组件，以及这次要改或要依赖的现有组件；其他现有组件不变（见代码知识库）。本计划跳过了功能设计，业务规则写在各组件的 `behaviour` 里，并在 `decisions.md` 记录。实体只写到"归谁、怎么识别、有哪些属性"。

## Part A — 组件目录

```yaml
components:
  - name: ApplicationRecords
    summary: 新增。申请和时间线步骤的契约、校验和派生信息，放在计算模块 @resiva/domain。
    behaviour: >
      定义申请类型 pr、citizenship、other；"其他"必须有 1 到 60 字的名称（FR1.1）。状态只有 in-progress 和 ended，
      ended 必须有结束日期，结束日期不晚于今天、不早于最晚的步骤日期；改回 in-progress 时清掉结束日期（FR1.2）。
      同一个人同一类型（other 按名称，忽略大小写和首尾空格）只能有一个 in-progress，添加、改类型、改名称、改回进行中时都检查（FR1.3）。
      备注最多 500 字，不提供任何证件号码栏位（FR1.4）。步骤放在申请里的列表中（Q1 A）：每步是一个预设标识或一个 1 到 60 字的自定义名称，
      加一个日期；日期不晚于今天（FR2.3）；同一个预设标识在一个申请里最多一次（FR2.5）；预设标识必须属于这种类型的预设清单（FR2.2）。
      派生信息都是纯函数、不读系统日期，今天由调用方传入：时间线排序（日期升序，同日按加入顺序，FR2.4）、
      已等待天数（从预设 submitted 步骤到今天或结束日期，按预设标识识别，没有就不算，FR3.2、FR4.3）、最近一步、
      列表排序（进行中在前，组内按提交日期从新到旧，FR4.1）、是否需要询问新增 PR 身份（PR 申请的 landing 步骤新增或日期变化，
      且没有同一天开始的 PR 身份，FR5.1、FR5.2）。
    responsibilities:
      - 申请和步骤的数据形状和校验
      - 预设步骤清单
      - 排序、已等待天数、最近一步等派生信息
      - 登陆询问的判定
    depends_on: []
    dependents:
      - component: HouseholdFacts
        interaction: 保存前校验申请，判定冲突
      - component: ApplicationsSection
        interaction: 表单校验、排序和天数显示、登陆询问判定
      - component: ApplicationProgressCard
        interaction: 筛出进行中的申请，算天数和最近一步
    external_dependencies: []
    entities:
      - name: Application
        identifier: id
        attributes: [id, profileId, kind, otherName, status, endDate, steps, notes, createdAt, updatedAt]
        references:
          - entity: PersonProfile
            owned_by: HouseholdFacts
            relationship: 每个申请属于一个人
      - name: ApplicationStep
        identifier: application id + position
        attributes: [presetKey, customName, date, position]
        references:
          - entity: Application
            owned_by: ApplicationRecords
            relationship: 步骤是申请里的内嵌值，不单独存，不单独识别

  - name: HouseholdFacts
    summary: 现有，要改。人员和按人记录的存储（HouseholdFactsRepository、Dexie）。
    behaviour: >
      新增按人的申请表。saveApplication 在一个事务里校验并写入一整个申请（含全部步骤），冲突时返回错误，不写入；
      deleteApplication 删除一个申请；listApplicationsForProfiles 按人员列出申请。写入成功后发出 application 通知（Q2 A）。
      deletePerson、countPersonRecords、previewDeletePerson 和 resetAll 都包括申请表（FR6.5、FR6.7，代码知识库 D7）。
      登陆询问选"新增"时，用现有 saveStatusPeriod 新增 PR 身份，沿用它的冲突检查（FR5.1）。申请不进入 getPersonSnapshot（NFR3）。
    responsibilities:
      - 申请表的读写和删除
      - 删除人员和清空数据时包括申请
      - 写入成功后发出改动通知
    depends_on:
      - component: ApplicationRecords
        interaction: 保存前校验申请
        style: sync
      - component: SchemaMigration
        interaction: 打开数据库时登记第 5 版表结构
        style: sync
      - component: DataChangeBus
        interaction: 写入成功后发出 application 通知
        style: event
    dependents:
      - component: ApplicationsSection
        interaction: 读写申请，新增 PR 身份
      - component: ApplicationProgressCard
        interaction: 读这个人的申请
      - component: BackupService
        interaction: 导出和恢复全部表
    external_dependencies:
      - name: IndexedDB（Dexie）
        kind: database
        purpose: 本机存储（NFR4）
    entities:
      - name: PersonProfile
        identifier: id
        attributes: [id, nickname, archived]
      - name: StatusPeriod
        identifier: id
        attributes: [id, profileId, statusType, startDate, endDate]
        references:
          - entity: PersonProfile
            owned_by: HouseholdFacts
            relationship: 每段身份属于一个人

  - name: SchemaMigration
    summary: 现有，要改。数据库升级和备份、恢复点的版本升级步骤（migrations/index.ts、migrations/backup.ts）。
    behaviour: >
      新增第 5 版：数据库多一张申请表，升级时其他表不动，并把版本号改成 5（FR6.1、NFR1）。备份和恢复点的升级步骤新增 4 到 5：
      补一张空的申请表并改版本号（FR6.3）。第 4 版及更早的恢复点先升级再检查表是否齐全（FR6.4，代码知识库 D4）。
    responsibilities:
      - 数据库从第 4 版升到第 5 版
      - 备份文件和恢复点从旧版本升到第 5 版
    depends_on: []
    dependents:
      - component: HouseholdFacts
        interaction: 打开数据库时用第 5 版表结构
      - component: BackupService
        interaction: 恢复旧备份和旧恢复点时升级
    external_dependencies: []
    entities: []

  - name: BackupService
    summary: 现有，要改。备份导出、检查、恢复和恢复点。
    behaviour: >
      备份的表清单、校验和转换都加上申请表（代码知识库 D1）。第 2 到 4 版备份允许没有申请表，第 5 版必须有（D3）。
      导出后再恢复，申请和步骤不变（FR6.2）。比第 5 版新的备份被拒绝（NFR2）。恢复预览的计数保持现有三项（界面稿第 7 节）。
    responsibilities:
      - 备份包含申请
      - 旧备份和新备份的版本检查
    depends_on:
      - component: HouseholdFacts
        interaction: 读出和写回全部表
        style: sync
      - component: SchemaMigration
        interaction: 升级旧备份和旧恢复点
        style: sync
    dependents: []
    external_dependencies: []
    entities:
      - name: BackupFile
        identifier: exportedAt
        attributes: [schemaVersion, exportedAt, data]

  - name: DataChangeBus
    summary: 现有，要改。应用内的数据改动通知。
    behaviour: >
      通知种类新增 application，只在申请写入成功后发出，带受影响人员（Q2 A）。
    responsibilities:
      - 传递 application 通知
    depends_on: []
    dependents:
      - component: HouseholdFacts
        interaction: 发出 application 通知
      - component: CalculationProvider
        interaction: 订阅通知
      - component: ApplicationsSection
        interaction: 订阅 application 通知后刷新
      - component: ApplicationProgressCard
        interaction: 订阅 application 通知后刷新
    external_dependencies: []
    entities: []

  - name: CalculationProvider
    summary: 现有，要改。计算结果缓存。
    behaviour: >
      收到 application 通知时和 settings 一样不清缓存，PR、入籍、OAS 不重新计算（NFR3）。新增 PR 身份时发出的是现有的 status 通知，照常清缓存。
    responsibilities:
      - application 通知不让计算缓存失效
    depends_on:
      - component: DataChangeBus
        interaction: 订阅通知
        style: event
    dependents: []
    external_dependencies: []
    entities: []

  - name: ApplicationsSection
    summary: 新增。人员详情里的"申请"分组和它的弹窗（申请弹窗、结束弹窗、登陆询问）。
    behaviour: >
      列出这个人的全部申请（进行中在前），显示竖向时间线、已等待天数或共计天数（FR4）。申请弹窗一次编辑申请和全部步骤，一次保存（界面稿 Q1 B）；
      预设步骤全部列出，已有的不可选（Q4 B）。"添加一步"栏有未加入的内容时，保存先校验并加入它，校验不过就提示并不保存（界面审阅 R-02）。
      结束弹窗、改回进行中、删除确认按 interaction-spec。保存 PR 申请后按 ApplicationRecords 的判定弹出登陆询问（FR5）。
      写入失败时沿用现有的保存失败提示（界面审阅 R-06）。分组 id section-applications，供总览链接跳转。
    responsibilities:
      - 申请的添加、编辑、结束、改回、删除
      - 时间线显示
      - 登陆询问
    depends_on:
      - component: HouseholdFacts
        interaction: 读写申请，新增 PR 身份
        style: sync
      - component: ApplicationRecords
        interaction: 校验、排序、天数、登陆判定
        style: sync
      - component: DataChangeBus
        interaction: 订阅 application 通知后刷新
        style: event
    dependents: []
    external_dependencies: []
    entities: []

  - name: ApplicationProgressCard
    summary: 新增。总览上的"申请进度"卡片。
    behaviour: >
      只在这个人有进行中申请时出现，排在 OAS 卡片之后、占满一行；每个进行中申请一行：类型、已等待天数、最近一步（FR3.1、FR3.2）。
      "其他"类型没有预设提交步骤，不显示天数那一行的提示语，只显示最近一步（界面审阅 R-01 的处理）。
      链接到 section-applications（FR3.3）。说明文字和用词按 FR3.4。不经过计算入口，直接读申请（ADR-003）。
    responsibilities:
      - 总览上显示进行中的申请
    depends_on:
      - component: HouseholdFacts
        interaction: 读这个人的申请
        style: sync
      - component: ApplicationRecords
        interaction: 筛选、天数、最近一步
        style: sync
      - component: DataChangeBus
        interaction: 订阅 application 通知后刷新
        style: event
    dependents: []
    external_dependencies: []
    entities: []
```

## Part B — 便于阅读的视图

### Component Diagram

```mermaid
graph LR
  ApplicationsSection -->|读写申请, 新增 PR 身份| HouseholdFacts
  ApplicationsSection -->|校验和派生| ApplicationRecords
  ApplicationsSection -->|订阅 application| DataChangeBus
  ApplicationProgressCard -->|读申请| HouseholdFacts
  ApplicationProgressCard -->|筛选和天数| ApplicationRecords
  ApplicationProgressCard -->|订阅 application| DataChangeBus
  HouseholdFacts -->|保存前校验| ApplicationRecords
  HouseholdFacts -->|第 5 版表结构| SchemaMigration
  HouseholdFacts -->|发出 application| DataChangeBus
  BackupService -->|读写全部表| HouseholdFacts
  BackupService -->|升级旧备份| SchemaMigration
  CalculationProvider -->|订阅, 忽略 application| DataChangeBus
```

文字说明：两个新界面组件都通过存储读写申请，用计算模块里的申请规则做校验和显示。存储在写入成功后发出 application 通知，界面据此刷新，计算入口忽略它。备份和存储都用升级组件处理第 5 版。图里没有环。

### Component Summary

| Component | Purpose | Depends On | Dependents | Entities Owned |
|---|---|---|---|---|
| ApplicationRecords | 新增：申请规则和派生信息 | — | HouseholdFacts、ApplicationsSection、ApplicationProgressCard | Application、ApplicationStep |
| HouseholdFacts | 现有要改：申请表读写、删除连带 | ApplicationRecords、SchemaMigration、DataChangeBus | ApplicationsSection、ApplicationProgressCard、BackupService | PersonProfile、StatusPeriod |
| SchemaMigration | 现有要改：4 升 5 | — | HouseholdFacts、BackupService | — |
| BackupService | 现有要改：备份含申请 | HouseholdFacts、SchemaMigration | — | BackupFile |
| DataChangeBus | 现有要改：新通知种类 | — | HouseholdFacts、CalculationProvider、ApplicationsSection、ApplicationProgressCard | — |
| CalculationProvider | 现有要改：忽略 application | DataChangeBus | — | — |
| ApplicationsSection | 新增：人员详情"申请"分组 | HouseholdFacts、ApplicationRecords、DataChangeBus | — | — |
| ApplicationProgressCard | 新增：总览卡片 | HouseholdFacts、ApplicationRecords、DataChangeBus | — | — |

### Entity Ownership

| Entity | Owning Component | Identifier | Attributes | References |
|---|---|---|---|---|
| Application | ApplicationRecords | id | id、profileId、kind、otherName、status、endDate、steps、notes、createdAt、updatedAt | PersonProfile |
| ApplicationStep | ApplicationRecords | application id + position | presetKey、customName、date、position | Application |
| PersonProfile | HouseholdFacts | id | id、nickname、archived | — |
| StatusPeriod | HouseholdFacts | id | id、profileId、statusType、startDate、endDate | PersonProfile |
| BackupFile | BackupService | exportedAt | schemaVersion、exportedAt、data | — |

### External Dependencies

| Component | Dependency | Kind | Purpose |
|---|---|---|---|
| HouseholdFacts | IndexedDB（Dexie） | database | 本机存储，不外发（NFR4） |

### Rationale

| Component | 为什么单独成块 |
|---|---|
| ApplicationRecords | 规则和派生信息不依赖界面和存储，可以单独测试；放在计算模块里与证件校验同一处，但不进计算输入（ADR-001、ADR-002） |
| HouseholdFacts | 唯一的数据拥有者，申请和证件一样按人存（ADR-001） |
| SchemaMigration | 升级逻辑的生命周期独立于业务，第 5 版只在这里登记（ADR-004） |
| BackupService | 备份格式独立演进（ADR-004） |
| DataChangeBus | 现有通知机制，只加一种（ADR-003） |
| CalculationProvider | 现有唯一的计算入口，需要明确忽略申请通知（ADR-003） |
| ApplicationsSection | 编辑界面，和总览展示的变化频率不同（ADR-005） |
| ApplicationProgressCard | 总览展示，只读（ADR-005） |

**Alternatives Rejected**（详见 `decisions.md`）：
- 步骤单独一张表（Q1 B）：多一张表和连带删除，而界面是一次保存整个申请。
- 复用"特殊情况"通知（Q2 B）：会让三种计算结果每次都重算，不满足 NFR3。
- 把申请放进身份时间线：身份区间不能重叠，且是计算输入。
- 让总览卡片经过计算入口：申请不是计算结果，不需要缓存。
