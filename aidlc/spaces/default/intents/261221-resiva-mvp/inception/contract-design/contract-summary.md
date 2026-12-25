# Resiva — 契约设计（Contract Summary）

依据：
- 工作单元 `inception/units-generation/unit-of-work.md`（U1 至 U8）和依赖关系 `unit-of-work-dependency.md`（依赖边和"集成点"表）
- 组件目录 `inception/domain-design/components.md`（HouseholdFacts、ResidencyEngine、DataPortability、AppSettings 及其实体）
- 需求 `inception/requirements-analysis/requirements.md`（FR1 至 FR21、NFR1 至 NFR14）
- 团队实践（计算规则模块不能引用界面、存储、浏览器 API；TypeScript 严格模式）
- 本阶段 `contract-design-questions.md` Q1 至 Q7

## 1. 范围和总原则

Resiva 是一个静态网页应用，没有服务器，也没有对外开放的网络 API（requirements 第 4 节）。所有单元打包进同一个应用，彼此通过代码中的接口调用，不经过网络（unit-of-work-dependency"集成点"）。因此本文的契约分两类：

- **内部契约**：代码包之间的 TypeScript 接口和数据结构。接口不设版本号，随代码一起改，编译器指出所有受影响的地方（Q4）。
- **对外契约**：用户拿到和交回的文件。只有 **JSON 备份格式** 是正式约定，带格式版本号和兼容规则；**CSV 出行格式** 只写清列名和含义，不做版本管理（Q1）。

适用于所有契约的规则：

| 规则 | 内容 | 来源 |
|---|---|---|
| 类型的位置 | 实体类型、计算的输入输出类型、存储接口（仓储接口）和错误类型都定义在 `packages/domain`；`packages/persistence` 实现存储接口；`apps/web` 只调用接口，不直接访问 IndexedDB | Q3 |
| 运行时检查 | 每个包的公开接口都用 zod 结构校验检查输入，内部调用也检查；读入用户文件、从本地数据库读出数据时同样检查。zod 是纯计算库，可以放进 `packages/domain`，不违反边界 lint 规则 | Q2、NFR10 |
| 调用方式 | 进程内调用。计算接口是同步纯函数；存储接口因为 IndexedDB 本身是异步的，返回 `Promise` | Q3、components.md |
| 日期 | 只用不含时间的 ISO 8601 日期字符串 `YYYY-MM-DD`，按加拿大当地日历日理解（FR5.1、FR19.2） | requirements |
| 错误 | 能预料的错误作为返回值 `Result` 返回，带错误代码和出错字段；运行时输入检查不通过也按校验错误返回；意外错误（数据库故障等）抛出 `StorageFailure` 异常 | Q5 |
| 失败重试 | 写入失败不自动重试；整笔操作不生效，界面说明原因并保留已填内容 | Q7 |
| 改动通知 | 每次写入成功后发出应用内通知，说明哪些人的数据变了；计算缓存和界面订阅它 | Q6、FR2.4 |
| 不出现资格结论 | 任何结果类型里都没有 `isEligible` 之类暗示全面资格的字段 | FR10.5 |
| 文案 | 接口只返回错误代码和状态代码，不返回界面文字；中英文由 `packages/i18n` 翻译 | FR19、NFR11 |

## 2. 契约一览

| # | Provider Unit | Consumer | Mechanism | Owner |
|---|---|---|---|---|
| C1 | U1 u1-walking-skeleton（建立，U2、U3 扩充） | U2、U3、U4、U5、U6、U7 的界面和流程 | 进程内异步接口：事实存储接口（`HouseholdFactsRepository`） | `packages/domain` 定义，U1 负责；扩充的单元负责自己加的方法 |
| C2 | U1 u1-walking-skeleton（PR）、U4 u4-citizenship-results（入籍、完整状态判断） | 界面层、U5、U6、U7 | 进程内同步纯函数：计算接口（`ResidencyEngine`） | `packages/domain`，U1 建立，U4 扩充 |
| C3 | U1 u1-walking-skeleton | 界面层、U4、U5（计算缓存） | 应用内事件：数据改动通知（`DataChanged`） | `packages/domain` 定义事件类型，`packages/persistence` 发出，U1 负责 |
| C4 | U5 u5-planner | U6（备份和恢复）、界面层 | 进程内异步接口 + 同步纯函数：计划存储接口和规划计算 | `packages/domain`，U5 负责 |
| C5 | U1 u1-walking-skeleton（建立，U4、U6 扩充字段） | 界面层、U4、U6 | 进程内异步接口：设置存储接口（`SettingsRepository`） | `packages/domain`，U1 负责 |
| C6 | U1 u1-walking-skeleton（建立），U6 u6-reports-backup（使用） | U6、U7（整体写入） | 进程内异步接口：跨组件事务（`DataTransaction`） | `packages/domain` 定义，`packages/persistence` 实现，U1 负责 |
| C7 | U6 u6-reports-backup | External: 用户保存的备份文件；以后的 Resiva 版本；P1 原生应用 | 共享数据格式：带版本号的 JSON 备份 | U6 负责，正式约定 |
| C8 | U6 u6-reports-backup（导出）、U7 u7-import-calendar（导入） | External: 用户和表格软件 | 共享数据格式：CSV 出行清单 | U6 负责列定义，U7 遵守；非版本化 |

各单元的依赖边（unit-of-work-dependency）和契约的对应关系：

| 依赖边 | 用到的契约 |
|---|---|
| U2 → U1 | C1、C3、C5、C6 |
| U3 → U1 | C1（Trip 和 TripParticipation 两层）、C3、C6 |
| U4 → U1、U2 | C1（读取事实）、C2、C3、C5 |
| U5 → U3、U4 | C1（计划转实际时新建共享出行）、C2、C3、C4、C6 |
| U6 → U2、U3、U4、U5 | C1、C2、C4、C5、C6、C7、C8 |
| U7 → U3、U4 | C1（重叠检查）、C2（每日状态）、C6、C8 |
| U8 → U2 至 U7 | 不新增契约；走查全部契约的文案和免责说明 |

## 3. 共用类型

所有契约都使用下面的基础类型和错误模型。

```yaml
# shared-schema: packages/domain/src/contracts/common
IsoDate:
  type: string
  pattern: '^\d{4}-\d{2}-\d{2}$'
  note: 必须是真实存在的日历日；不含时间和时区
Id:
  type: string
  format: uuid
  note: 由 packages/persistence 生成（crypto.randomUUID），调用方不自己生成
Result:
  oneOf:
    - { ok: true, value: T }
    - { ok: false, error: DomainError }
DomainError:
  code:
    enum:
      - VALIDATION_FAILED        # 字段缺失、格式不对、日期顺序不对、运行时检查不通过
      - STATUS_OVERLAP           # 身份区间重叠（FR3.1）
      - TRIP_OVERLAP             # 同一个人的实际出行重叠或重复（FR5.3）
      - NOT_FOUND                # 记录不存在
      - PARTICIPANT_REQUIRED     # 共享出行至少选一人（FR6.1）
      - INVALID_FILE             # 备份或 CSV 文件结构不对
      - NEWER_BACKUP_VERSION     # 备份来自更新版本，拒绝（FR16.2）
      - FILE_TOO_LARGE           # 导入或恢复文件超过上限（NFR2）
      - CONVERSION_ALREADY_DONE  # 计划已转为实际，不再重复转换（FR7.3）
  issues:
    type: array
    items:
      path: { type: array, items: string, note: '出错字段，例如 [participations, 1, returnDate]' }
      code: { type: string, note: '细分代码，例如 END_BEFORE_START、REQUIRED' }
      conflictingId: { type: Id, optional: true, note: '冲突的那条记录，用于"与哪一条冲突"的提示' }
StorageFailure:
  kind: thrown-exception
  fields:
    reason: { enum: [QUOTA_EXCEEDED, DATABASE_UNAVAILABLE, TRANSACTION_ABORTED, UNKNOWN] }
  note: 只用于意外错误；抛出时整笔操作已经回滚。界面统一提示"保存失败，数据没有改动"，并保留表单内容（Q5、Q7）
```

## 4. 各契约的规格

### C1 事实存储接口（HouseholdFacts）

覆盖 components.md 中 HouseholdFacts 的全部实体。FR2、FR3、FR4、FR5、FR6、FR8.4、FR9.5、FR14 的校验都在这个接口里执行，界面只负责显示返回的错误。

```typescript
// packages/domain/src/contracts/householdFacts.ts（接口）；packages/persistence 实现
export interface HouseholdFactsRepository {
  // 人员（U1 建立；U2 加归档和删除）
  createPerson(input: PersonInput): Promise<Result<PersonProfile>>;
  updatePerson(id: Id, input: PersonInput): Promise<Result<PersonProfile>>;
  setArchived(id: Id, archived: boolean): Promise<Result<PersonProfile>>;      // U2，FR2.2
  deletePerson(id: Id): Promise<Result<DeletePersonSummary>>;                   // U2，FR2.3
  listPeople(options?: { includeArchived?: boolean }): Promise<PersonProfile[]>;

  // 身份区间（U1 只用 PR；U2 加全部类型和校验）
  saveStatusPeriod(input: StatusPeriodInput): Promise<Result<StatusPeriod>>;   // 重叠返回 STATUS_OVERLAP
  deleteStatusPeriod(id: Id): Promise<Result<void>>;

  // 记录覆盖区间（U1）
  saveCoveragePeriod(input: CoveragePeriodInput): Promise<Result<CoveragePeriod>>;
  deleteCoveragePeriod(id: Id): Promise<Result<void>>;

  // 特殊情况和证件（U2）
  saveRuleException(input: RuleExceptionInput): Promise<Result<RuleException>>;       // FR8.4
  saveExclusionPeriod(input: ExclusionPeriodInput): Promise<Result<ExclusionPeriod>>; // FR9.5
  saveDocument(input: DocumentInput): Promise<Result<DocumentMetadata>>;              // FR14.1，无证件号字段
  deleteSpecialRecord(kind: 'exception' | 'exclusion' | 'document', id: Id): Promise<Result<void>>;

  // 实际出行（U1 单人；U3 共享、编辑范围、预览）
  saveTrip(input: TripInput): Promise<Result<TripWithParticipations>>;          // 原子，FR6.3
  previewTripChange(change: TripChange): Promise<Result<TripChangePreview>>;   // U3，FR6.2
  applyTripChange(change: TripChange): Promise<Result<TripWithParticipations | null>>;
  listTrips(filter?: TripFilter): Promise<TripWithParticipations[]>;           // U3，FR7.2

  // 计算输入
  getPersonSnapshot(profileId: Id): Promise<Result<PersonFactsSnapshot>>;
}

export type TripChange =
  | { kind: 'update'; tripId: Id; scope: 'this-person' | 'all-participants'; profileId: Id; input: TripInput }
  | { kind: 'delete'; tripId: Id; scope: 'this-person' | 'all-participants'; profileId: Id };
```

```yaml
# shared-schema: 计算输入快照（C1 输出，C2 输入）
PersonFactsSnapshot:
  profile: PersonProfile
  statusPeriods: StatusPeriod[]       # statusType: [permanent-resident, temporary-visitor, temporary-student, temporary-worker, protected-person]
  coveragePeriods: CoveragePeriod[]
  participations:                      # 只含实际出行，不含计划（FR7.3）
    type: array
    items:
      tripId: Id
      participationId: Id
      departureDate: IsoDate
      returnDate: { type: IsoDate, nullable: true }   # 进行中时为 null，ongoing 为 true
      ongoing: boolean
  ruleExceptions: RuleException[]     # category: [accompanying-citizen, full-time-canadian-business, accompanying-pr-employee]
  exclusionPeriods: ExclusionPeriod[] # exclusionType: [incarceration, parole, probation, other]
  documents: DocumentMetadata[]       # documentType: [pr-card, passport, other]
```

行为约定：
- 所有写操作在一个 IndexedDB 事务里完成，失败时整体回滚（FR6.3、NFR8）。
- `saveTrip` 至少要有一名参与人，否则返回 `PARTICIPANT_REQUIRED`；任一参与人与自己已有的实际出行重叠，整笔拒绝，返回 `TRIP_OVERLAP`，并在 `conflictingId` 里给出冲突的那条（FR5.3）。
- `applyTripChange` 的 `this-person` 只改选定参与人；`all-participants` 改全部参与人；删除最后一名参与人时，出行本身一并删除（FR6.2）。
- `deletePerson` 删除此人的档案、身份、覆盖、特殊情况、证件和所有参与记录，共享出行中其他人的参与记录保留；出行因此没有参与人时删除出行（FR2.3）。U5 完成后，同一个事务还要删除此人的计划参与记录（见 C4），返回的 `DeletePersonSummary` 列出各类删除数量，用于确认框预览。
- 不保存任何计算出的总数（components.md HouseholdFacts）。

**U2 写回（只追加，不改上面内容的含义）**：
- 错误代码新增 `SPECIAL_OVERLAP`（同一个人的两段例外或两段排除期重叠，`conflictingId` 指向冲突的一段）和 `PERSON_ARCHIVED`（V10：新建出行或给出行加参与人时，参与人已归档）。细分代码 `FUTURE_DATE`、`TOO_LONG` 用于例外、排除期和证件的校验。
- 新增只读方法 `previewDeletePerson(id): Promise<Result<DeletePersonSummary>>`。`deletePerson` 返回的 `DeletePersonSummary` 字段为整数：`statusPeriods`、`coveragePeriods`、`ruleExceptions`、`exclusionPeriods`、`documents`、`participations`、`tripsRemoved`。
- `deleteSpecialRecord` 的 `kind` 取值实际为 `rule-exception`、`exclusion-period`、`document`。
- V10：`saveTrip` 和 `applyTripChange` 的事务加入 `people` 表，只检查本次新加入的参与人是否已归档；已有的归档参与人保留。
- `PersonFactsSnapshot` 增加 `ruleExceptions`、`exclusionPeriods`、`documents` 三个数组（U4 使用）。
- 仓储构造时接收 `today: () => IsoDate`，不读系统时间。

**U3 写回（只追加，不改上面内容的含义）**：
- **仓储构造**：除 `today` 外，`now: () => string`（ISO 时间戳）也由调用方显式传入，存储层不读系统时间；`openDatabase` 同样接收 `now`。
- **`TripParticipantInput.returnDate`**：类型改为"字符串或 `null`"。`null` 表示进行中，存储层据此写入 `ongoing`，调用方不单独传（V2）。
- **`TripChange` 拆成三种**，每种都带 `basis: string`（界面打开编辑或删除时用 `computeTripBasis` 算出的这次出行的内容指纹，`packages/domain`）：
  - `update`，`scope: 'this-person'`：`{ tripId, profileId, basis, dates: { departureDate, returnDate | null } }`；
  - `update`，`scope: 'all-participants'`：`{ tripId, profileId, basis, common: { purpose?, destinations?, notes? }, participantIds, originalShared, newShared, overrides: Array<{ profileId } & dates> }`；`originalShared` 由 `computeOriginalShared` 在打开编辑时算出；
  - `delete`：`{ tripId, profileId, basis, scope }`。
  - `applyTripChange` 在事务内重新计算 `basis`，与传入的不一致返回 `VALIDATION_FAILED`，`issues` 为 `[{ path: ['trip'], code: 'STALE' }]`；出行已不存在返回 `NOT_FOUND`。
- **`previewTripChange(change): Promise<Result<TripChangePreview>>`**：只读，不写入、不发通知，与 `applyTripChange` 用同一个 `planTripChange`。更新的预览为 `{ kind: 'update', changed: [{ profileId, from, to }], unchanged: [{ profileId, reason: 'individually-set' | 'not-affected' }], added, removed, commonChanged, conflicts }`，删除的预览为 `{ kind: 'delete', removed, kept, tripDeleted }`。`conflicts` 与 `applyTripChange` 失败时返回的 `issues` 是同一个列表。
- **`TripFilter`**：`{ profileId?: Id | 'all'; period?: { from?, to? }; country?: string; status?: 'completed' | 'ongoing' }`，每个条件都作用于参与记录这一行；`'all'` 包括已归档的人。
- **`listTrips(filter?)`**：返回 `TripListItem[]`，每项是一次出行带它的全部参与记录，并附 `matchedParticipationIds`（满足条件的参与记录 id）。没有任何参与记录满足条件的出行不返回。
- **错误代码**：新增细分代码 `DUPLICATE`（目的地或同行人重复）和 `STALE`（预览之后这次出行已被改动）。顶层代码不新增。**U3 起不再返回 `TOO_MANY_PARTICIPANTS`**（枚举值保留）；一次出行的参与人数没有上限。
- **校验**：目的地每项必须是 ISO 3166-1 两位国家代码（`INVALID`）且不重复（`DUPLICATE`）；目的最多 200 个字符、备注最多 2000 个字符（`TOO_LONG`）。读出时目的地接受旧的自由文本，最长 120 个字符。共享出行保存、编辑、删除是一个事务，任一参与人违反校验，整次都不生效（V9）。
- **`saveTrip`、`applyTripChange`**：成功后发一条 `DataChanged`（kind `trip`），`profileIds` 为所有受影响的人（改动前后参与人的并集，包括被移除的人）。

**U5 写回（只追加，不改上面内容的含义）**：
- **`DeletePersonSummary`** 新增两个整数字段：`plannedParticipations`（此人的计划参与记录数）和 `plannedTripsRemoved`（因没有参与人而一并删除的计划数）。`previewDeletePerson` 和 `deletePerson` 都返回；同一个事务里先删计划参与记录，再删空计划，默认情景保留，提交后发 `person` 和 `planned` 通知。代码里这两个字段先作为可选字段加入（计划 Step 3），存储层开始返回后改为必填。
- **错误代码**新增通用的 `LIMIT_REACHED`（顶层代码）：计划数量已达 200 条上限时，新建计划被拒绝；编辑已有计划不受限；检查和写入在同一个事务里。
- **写入核心拆分**：`saveTrip` 的事务内部写入拆为 `writeTripInTx`（只写，不发通知），公开的 `saveTrip` 行为不变；`convertToActual` 在自己的事务里复用它（见 C4）。

### C2 计算接口（ResidencyEngine）

纯函数，同步执行，不读写存储、界面或浏览器 API（NFR10）。安全余量等设置作为参数传入，计算包不读取 AppSettings。

```typescript
// packages/domain/src/engine/index.ts
export function normalizeDays(
  snapshot: PersonFactsSnapshot,
  range: { from: IsoDate; to: IsoDate },
  planned?: PlannedParticipationInput[],
): DailyStatus[];                                   // FR10.1、FR12；U7 日历使用

export function evaluatePrResidency(input: EvaluationInput): Result<RuleEvaluation>;        // U1，FR8
export function evaluateCitizenshipResidency(input: EvaluationInput): Result<RuleEvaluation>; // U4，FR9（U4 由 evaluateCitizenshipPresence 改名，与 evaluatePrResidency 对称）

export function listRuleDefinitions(): RuleDefinition[];                                    // FR11.2，随应用打包
```

```yaml
# shared-schema: 计算的输入和输出
EvaluationInput:
  snapshot: PersonFactsSnapshot
  evaluationDate: IsoDate        # PR 评估日，同时作为入籍签字日（refined-mockups 决定）
  ruleVersion: { type: string, optional: true, note: '缺省时使用评估日适用的版本' }
  options:
    citizenshipSafetyMarginDays: { type: integer, minimum: 0, default: 30 }  # FR9.7
    planned: { type: PlannedParticipationInput[], optional: true }          # U5 对比时传入
DailyStatus:
  date: IsoDate
  state: { enum: [in-canada, full-day-abroad, unknown, planned] }
  qualifyingStatus: { enum: [permanent-resident, temporary, protected-person, none] }
RuleEvaluation:
  ruleId: { enum: [CA_PR_RESIDENCY, CA_CITIZENSHIP_PRESENCE] }
  ruleVersion: string
  evaluationDate: IsoDate
  status:
    enum:
      - met                          # 已达标
      - met-with-unconfirmed         # 已达标（含未确认日期），FR10.2
      - below-target                 # 低于目标
      - first-five-years-achievable  # 首五年内仍可达到，FR8.2
      - first-five-years-at-risk     # 首五年内有风险
      - needs-review                 # 需要确认
      - not-applicable               # 不适用
      - cannot-calculate             # 暂时无法计算，FR10.6
  counts:                            # 始终给出（报告需要，FR15.3）；是否在屏幕上显示由界面按 status 决定（FR10.3）
    nullable: true                   # 只有 cannot-calculate 时为 null
    confirmedDays: integer
    unknownDays: integer
    targetDays: integer              # 730 或 1095
    preprHalfDays: { type: integer, optional: true }   # 入籍：PR 之前的半天数，封顶前
    prHalfDays: { type: integer, optional: true }      # 入籍：PR 身份的半天数
    creditedDays: { type: integer, optional: true }    # 入籍：折算后的天数
    excludedDays: { type: integer, optional: true }    # 入籍：排除期扣除
    safetyTargetDays: { type: integer, optional: true }# 入籍：1095 + 安全余量
  window: { from: IsoDate, to: IsoDate }
  missingInfo:                       # 缺失清单和"去补充"的跳转目标，FR10.3、FR10.4
    type: array
    items:
      code: { enum: [PR_START_DATE_MISSING, COVERAGE_GAP, STATUS_GAP, ONGOING_TRIP_UNRESOLVED, COMPLEX_CASE] }
      profileId: Id
      section: { enum: [status, coverage, trips, special] }
      range: { from: IsoDate, to: IsoDate, optional: true }
  conditionalWithExceptions:         # "若例外成立"估算，只用于 PR，FR8.4
    nullable: true
    creditedDays: integer
  explanation:                       # "这是怎么算的"，FR11.1
    countedRanges: [{ from: IsoDate, to: IsoDate }]
    excludedRanges: [{ from: IsoDate, to: IsoDate, reason: string }]
    unknownRanges: [{ from: IsoDate, to: IsoDate }]
    assumptions: string[]            # 假设代码，例如 BOUNDARY_RULE_PENDING（FR8.3）
    sourceRefs: string[]             # 指向 RuleDefinition.sourceLinks
  forbiddenFields: [isEligible, eligible, qualified]   # 结果里不得出现，测试检查（FR10.5）
```

行为约定：
- 同一组输入永远得到同一结果（NFR13）；函数内部不读系统当天日期。
- 入籍按半天整数计算，PR 之前封顶 730 个半天（365 天）（FR9.2）。
- 输入未通过 zod 检查时返回 `VALIDATION_FAILED`，不抛异常（Q2、Q5）。

**U4 写回**（只追加和更正名字，上面原有内容的含义不变）：
- **函数名**：`evaluateCitizenshipPresence` 更名为 `evaluateCitizenshipResidency`；ESLint 的导入限制用新名字，并有一条测试断言契约文档和代码里的名字一致。
- **`EvaluationInput.knownThrough`**（可选，`IsoDate`）：调用方告诉引擎"记录到哪天为止"（通常是今天的前一天）。大于它的每一天一律按未知处理，不管有没有开放结束日期的覆盖区间或进行中的出行；没传时不裁剪（与 U1 行为相同）。`ruleVersion` 按规则 id 分别比较：`CA_PR_RESIDENCY` 为 `0.2.0`，`CA_CITIZENSHIP_PRESENCE` 为 `0.1.0`。
- **`EvaluationCounts.citizenship`**（可选，只有入籍结果带）：`prHalfDays`、`preprHalfDays`（已封顶）、`preprRawHalfDays`（封顶前）、`bestCaseHalfDays`、`excludedDays`。入籍的 `counts.confirmedDays` 是已确认半天数除以 2，可以是 .5，`targetDays` 为 1,095。上面表中 U1 预留的 `creditedDays`、`safetyTargetDays` 等平铺字段不使用：安全余量不进结果，界面用 `targetDays` 加设置自己算。
- **`EvaluationExplanation.estimatedRanges`**（可选）：被计入的日子里，身份区间可信度为"估计"的部分。`excludedRanges` 的 `reason` 取 `exclusion-period`（入籍排除期）或 `status-gap`（身份空档）。
- **`AssumptionCode`** 新增 `FUTURE_UNKNOWN`（窗口末端晚于 `knownThrough`，将来的日子按未知）。将来的未知日子不产生 `MissingInfo`。
- **`RuleDefinition.guidanceLinks`**（可选）：`{ prStatus }`，PR 规则指向"理解 PR 身份"页。`listRuleDefinitions()` 现在返回两条规则（PR 0.2.0、入籍 0.1.0，`boundaryStatus` 都是 `pending`）；新增 `isOfficialUrl`、`sourceRefs(ruleId)`、`formatHalfDays`、`isManualReview`、`scanWindow`、`decide`。
- **规则版本和 U1 简化规则**：PR 规则版本从 `0.1.0` 升到 `0.2.0`，状态判断按完整的判断顺序（U4 功能规格第 3 节）取代 U1 的"只要有未知日子就是 `needs-review`"：已确认已达标但有未知日子时为 `met-with-unconfirmed`；身份空档既不算已确认也不算未知，列在 `excludedRanges`。`conditionalWithExceptions.creditedDays` 按 U4 功能规格第 5 节计算。

**U5 写回（只追加，不改上面内容的含义）**：
- **`EvaluationInput.options.projection`**（可选，字面量 `true`）：晚于 `knownThrough` 的日子按"计划之外在加拿大"计算；此人有进行中的实际出行（没有返回日期）时，将来的日子仍按未知。**必须同时传 `knownThrough`**，否则返回 `VALIDATION_FAILED`（路径 `['options', 'projection']`）。今天以前照实际记录。总览不传 `projection`，结果与 U4 完全相同。
- **`EvaluationInput.options.planned`**（可选）：`PlannedParticipationInput[]`，即 `{ profileId, plannedDepartureDate, plannedReturnDate }`（返回日期不早于离开日期，否则 `VALIDATION_FAILED`），只取 `profileId` 等于快照主人的那些。计划的整天在外日子（离开日和返回日按在加拿大算）按整天在外计算，每日状态为 `planned`。
- **每日状态的判断顺序**（投影口径）：实际出行的整天在外 → 计划的整天在外 → 不晚于 `knownThrough` 的日子按覆盖区间 → 晚于 `knownThrough` 且有进行中的出行则未知 → 否则在加拿大。不传 `projection` 和 `planned` 时与 U4 相同。
- **`normalizeDays` 的第三个参数 `planned`** 已实现：计划的整天在外日子标为 `planned`（U7 日历使用）。
- **U7 写回：`normalizeDays` 的第四个参数**：签名更正为 `normalizeDays(snapshot, range, planned?, options?: NormalizeDaysOptions): DailyStatus[]`，`NormalizeDaysOptions` 为 `{ knownThrough?: IsoDate }`。传了 `knownThrough`（不用投影）时，晚于它的日子只有 `planned` 或 `unknown`；不传 `options` 或不传 `knownThrough` 时，与不带第四个参数时逐项相同。`DayClassifier` 不改。
- **U7 写回：日历的两个纯函数**（`packages/domain/src/engine/calendar.ts`）：`summarizeDays(days, range)` 返回按状态乘身份交叉统计的天数（`counts`、`totals`、`withoutStatusDays`、`totalDays`）；`clipPlannedToFuture(planned, knownThrough)` 把已经过期的计划的离开日期裁到 `knownThrough`，裁剪后没有整天在外的计划去掉。
- **`AssumptionCode`** 新增 `OUTSIDE_PLAN_IN_CANADA`（投影结果里，窗口末端晚于 `knownThrough`）；有进行中的出行时同时带 `FUTURE_UNKNOWN`。
- **规划用的快路径不走 `evaluate*`**：见 C4。`evaluate*` 的公开行为和 U1 至 U4 的黄金测试不变。

### C3 数据改动通知（DataChanged）

```yaml
# AsyncAPI-style: 应用内事件，不经过网络
asyncapi: 3.0.0
info: { title: Resiva in-app change events, version: internal }
channels:
  dataChanged:
    address: in-app/data-changed
    messages:
      DataChanged:
        payload:
          kind: { enum: [person, status, coverage, special, document, trip, planned, settings, restore, reset] }
          profileIds:
            type: array
            items: Id
            note: 受影响的人；restore 和 reset 时为全部人员，计算缓存全部清空
          occurredAt: { type: string, format: date-time }
operations:
  publish: { action: send, channel: { $ref: '#/channels/dataChanged' }, note: 只由 packages/persistence 在事务提交成功后发出 }
  subscribe: { action: receive, channel: { $ref: '#/channels/dataChanged' }, note: 计算缓存和界面订阅 }
```

行为约定：
- 只在事务提交成功后发出；失败的写入不发通知（Q6、Q7）。
- 订阅方收到后，只让 `profileIds` 中这些人的计算缓存失效（FR2.4）。`settings` 变化让所有人的入籍结果失效（安全余量影响入籍）。
- 规则版本随应用打包，应用更新后重新加载，内存缓存自然清空。

**U2 写回**：U2 的写方法发出的通知类型：归档、恢复、永久删除为 `person`；身份区间为 `status`；例外和排除期为 `special`；证件为 `document`。永久删除的 `profileIds` 含被删除的人和同一出行中的其他人。

**U3 写回**：`saveTrip` 和 `applyTripChange` 成功后发一条 `trip` 通知，`profileIds` 为改动前后所有参与人的并集（包括被移除的人）；`previewTripChange` 不发通知。

**U7 写回**：CSV 导入成功后，在事务提交之后发一条 `trip` 通知，`profileIds` 为所有导入了出行的人；失败或 `STALE` 时不发。

**U5 写回**：`planned` 通知（已有类别）在事务提交成功之后发出：`savePlannedTrip`、`deletePlannedTrip`、`deleteScenario` 各发一条，`profileIds` 为改动前后参与人的并集。`convertToActual` 提交后发两条：`trip`（实际去了的人）和 `planned`（全部原参与人）。`deletePerson` 删除计划参与记录时同时发 `planned`。失败的写入不发通知。

**U6 写回（只追加）**：新增通知类别 `restore` 和 `reset`（枚举里已有，`packages/domain/src/contracts/events.ts`）。`replaceAll` 在事务提交后发 `restore`，`resetAll` 发 `reset`，`profileIds` 为恢复或重置前后全部人员的并集；`importTrips` 仍发 `trip`。失败的写入不发通知。`App` 订阅 `restore`、`reset`、`settings`，重读设置和人员，重新应用语言和主题，重新决定显示引导还是主界面。

### C4 计划存储接口和规划计算（U5）

计划行程和实际出行分开存放（ADR-003、FR13.1）。

```typescript
export interface PlannerRepository {
  saveScenario(input: ScenarioInput): Promise<Result<Scenario>>;
  savePlannedParticipations(scenarioId: Id, items: PlannedParticipationInput[]): Promise<Result<PlannedParticipation[]>>;
  deleteScenario(id: Id): Promise<Result<void>>;
  listScenarios(): Promise<ScenarioWithParticipations[]>;
  convertToActual(plannedIds: Id[], confirmed: { departureDate: IsoDate; returnDate: IsoDate | null }): Promise<Result<TripWithParticipations>>;
}

// 纯函数，packages/domain/src/engine/planner.ts
export function comparePlan(input: PlanComparisonInput): Result<PlanComparison>;          // FR13.2
export function findEarliestMetDate(input: SearchInput): Result<SearchOutcome>;          // FR13.3
export function findLatestReturnDate(input: SearchInput): Result<SearchOutcome>;         // FR13.3
```

```yaml
# shared-schema
PlanComparison:
  perPerson:
    type: array
    items:
      profileId: Id
      evaluations:
        type: array
        items:
          evaluationDate: IsoDate
          withoutPlan: RuleEvaluation
          withPlan: RuleEvaluation
          deltaDays: { type: integer, nullable: true, note: 任一方 needs-review 或 cannot-calculate 时为 null }
SearchOutcome:
  oneOf:
    - { found: true, date: IsoDate, assumptions: [OUTSIDE_PLAN_IN_CANADA] }
    - { found: false, reason: { enum: [INCOMPLETE_INFO, NOT_REACHABLE_WITHIN_5_YEARS, NOT_APPLICABLE] } }
  searchLimitYears: 5
```

行为约定：
- `convertToActual` 在一个事务里新建实际出行（复用 C1 的重叠检查和共享保存）并把计划标为已转换；已转换过的计划再转换返回 `CONVERSION_ALREADY_DONE`，不会生成第二条实际出行（FR7.3）。
- 规划计算永远不改动实际数据（FR13.4）。
- U5 把计划参与记录的清理加入 C1 `deletePerson` 的同一个事务，删除人员后不留下孤立的计划记录。

**U5 写回（只更正和追加；上面草案里的签名和形状以这里为准，其余内容的含义不变）**：

- **实体**：新增 `PlannedTrip`：`{ id, scenarioId, purpose?, destinations?, notes?, status: 'planned' | 'converted', convertedTripId?, convertedAt?, createdAt, updatedAt }`。`PlannedParticipation` 为 `{ id, plannedTripId, scenarioId, profileId, plannedDepartureDate, plannedReturnDate }`，`destinations`、`purpose`、`notes` 移到 `PlannedTrip`（与 `Trip` / `TripParticipation` 对称）。`Scenario` 为 `{ id, name, evaluationDates, assumptions, createdAt, updatedAt }`；MVP 只有一个默认情景，第一次保存计划时自动建立，界面不显示。计划的返回日期必填，没有"进行中"。
- **`PlannerRepository`**（`packages/domain/src/contracts/planner.ts`）：
  - `savePlannedTrip(input: PlannedTripInput): Promise<Result<PlannedTripWithParticipations>>`：新建或更新（输入带 `id` 为更新），内部取得默认情景；`PlannedTripInput` 为 `{ id?, purpose?, destinations?, notes?, participants: Array<{ profileId, plannedDepartureDate, plannedReturnDate }> }`。至少一名参与人（`PARTICIPANT_REQUIRED`）；已归档的人不能作为新参与人（`PERSON_ARCHIVED`）；与本人实际出行重叠返回 `TRIP_OVERLAP` 并在 `conflictingId` 给出冲突的实际参与记录（计划之间的重叠允许）；新建时在同一事务里计数，达到 200 条返回 `LIMIT_REACHED`，编辑不计数；已转换的计划再保存返回 `CONVERSION_ALREADY_DONE`。
  - `deletePlannedTrip(id)`；`deleteScenario(id)`（给 U6 备份使用）。
  - `listPlannedTrips(): Promise<{ items: PlannedTripWithParticipations[]; skipped: number }>`：读出宽松，逐行校验，无法解析的行跳过并计数（界面层记录错误代码）。
  - `listScenarios(): Promise<ScenarioWithPlannedTrips[]>`：每项为 `{ scenario, plannedTrips: PlannedTripWithParticipations[] }`；`PlannedTripWithParticipations` 为 `{ plannedTrip, participations: PlannedParticipation[] }`（取代草案的 `ScenarioWithParticipations`）。
  - `convertToActual(plannedTripId, participants: TripParticipantInput[]): Promise<Result<TripWithParticipations>>`：一个读写事务覆盖 `trips`、`tripParticipations`、`plannedTrips`、`plannedParticipations`、`people`；开始时检查状态，已转换返回 `CONVERSION_ALREADY_DONE`，计划不存在返回 `NOT_FOUND`；新建实际出行（目的地、目的、备注从计划复制，日期规则和重叠检查沿用 `saveTrip`，通过 `writeTripInTx`），把计划标为 `converted` 并记下 `convertedTripId`、`convertedAt`，删除没勾选的人的计划参与记录；提交后发 `trip` 和 `planned`。取代草案的 `saveScenario`、`savePlannedParticipations` 和按 `plannedIds` 转换的签名。
- **规划计算**（`packages/domain/src/engine/planner.ts`，纯函数，不读系统日期，不修改输入）：
  - 入口 `planScenario(input: PlanScenarioInput): Result<PersonPlanResult>`：对一个人给出对比、最早达标日期和最晚返回日期；输入只校验一次，不走公开的 `evaluate*`。`PlanScenarioInput` 为 `{ snapshot, planned: PlannedParticipationInput[], knownThrough, evaluationDates（1 至 3 个）, selectedPlanCount? }`。
  - `comparePlan(context): PlanComparison`、`findEarliestMetDate(context, ruleId): SearchOutcome`、`findLatestReturnDate(context, ruleId): SearchOutcome`，接收 `preparePlan(input)` 准备好的 `PlanContext`（一次分类、前缀和取数；状态交给 `decide`）。取代草案的 `Result<…>` 返回和 `PlanComparisonInput`、`SearchInput`。`missingInfoForCell(context, ruleId, column, date)` 在需要某一格的缺失信息时才做一次完整计算。
  - 分类口径是 C2 的 `projection` 加 `planned`；"出行"一列是同一份分类结果上屏蔽计划的整天在外日子；快路径与"逐日调用完整规则函数"的慢路径逐项相同（测试对照）。
- **`PlanComparison`**：`{ profileId, cells: PlanComparisonCell[], warnings: ('SELECTED_PLANS_OVERLAP')[], assumptions: ['OUTSIDE_PLAN_IN_CANADA'] }`；`PlanComparisonCell` 为 `{ ruleId, evaluationDate, withoutTrip: PlanColumn, withTrip: PlanColumn, deltaDays: number | null, beforePlanStart: boolean }`；`PlanColumn` 为 `{ status, counts: { confirmedDays, unknownDays, targetDays, remainingDays? } | null }`。`deltaDays` 为"出行"的已计入天数减"不出行"的已计入天数，入籍可以是 .5（取代草案里的整数）；任一列是 `needs-review` 或 `cannot-calculate` 时为 `null`，界面不显示天数。每格不带完整 `RuleEvaluation`。
- **`SearchOutcome`**：`{ ruleId, found: true, date, alreadyMet, reachesEvaluationDate, acceptedStatus, assumptions: ['OUTSIDE_PLAN_IN_CANADA'] }` 或 `{ ruleId, found: false, reason: 'INCOMPLETE_INFO' | 'NOT_REACHABLE_WITHIN_5_YEARS' | 'NOT_APPLICABLE', cause?, blockingDate?, missingInfo? }`。`alreadyMet`：明天就已达标（不显示日期）；`reachesEvaluationDate`：直到评估日期前一天回来都仍可接受；`cause`（只在 `NOT_APPLICABLE`）取 `MULTIPLE_PLANS`、`NOT_IN_PLAN`、`EVALUATION_BEFORE_DEPARTURE`、`RULE_NOT_APPLICABLE`。搜索最多五年（`PLANNER_SEARCH_YEARS`）；最晚返回日期只在正好勾选一条计划时计算，按第一个评估日期二分，`first-five-years-achievable` 算可接受。
- **常量**：`MAX_PLANNED_TRIPS` 200、`MAX_SELECTED_PLANS` 10、`MAX_EVALUATION_DATES` 3、`PLANNER_SEARCH_YEARS` 5。
- **边界**：规划函数只允许规划提供者、Worker 和执行器三个文件在 `apps/web` 里调用（ESLint 限制）；`CalculationProvider` 从不传 `planned` 或 `projection`，也不读计划表。

### C5 设置存储接口（AppSettings）

```typescript
export interface SettingsRepository {
  get(): Promise<LocalSettings>;   // 不存在时返回默认值，不报错
  update(patch: Partial<LocalSettingsInput>): Promise<Result<LocalSettings>>;
}
```

```yaml
# shared-schema
LocalSettings:
  language: { enum: [en-CA, zh-Hans] }                 # FR19，U1
  theme: { enum: [system, light, dark], default: system }
  citizenshipSafetyMarginDays: { type: integer, minimum: 0, default: 30 }   # U4，FR9.7（U4 写回：加 maximum: 365）
  documentReminderDays: { enum: [90, 180, 365], optional: true, default: 180 }  # U4 写回，FR14.2；读出时缺省按 180
  backupReminderEnabled: { type: boolean, default: false }                 # U6，FR18.2
  backupReminderFrequencyDays: { type: integer, minimum: 1, optional: true }
  lastBackupAt: { type: string, format: date-time, nullable: true }        # null 时界面显示"从未备份"
  onboardingCompleted: { type: boolean, default: false }                   # FR1.2
  schemaVersion: integer
```

**U4 写回**：`LocalSettings` 新增可选 `documentReminderDays`，`citizenshipSafetyMarginDays` 加上限 365；数据格式版本不变。读出前先规范化（余量非数字或非整数按 30，小于 0 按 0，大于 365 按 365；提醒范围缺省或不合法按 180），写入严格校验。C1 `HouseholdFactsRepository` 新增只读方法 `listDocumentsForProfiles(profileIds): Promise<{ documents: DocumentMetadata[]; skipped: number }>`，一次读取多人证件，无法解析的行跳过并计数。

**U6 写回（C5 设置）**：`LocalSettings` 新增两个可选字段 `backupReminderEnabledAt`（最近一次打开提醒开关的时间）和 `backupReminderDismissedAt`（最近一次关闭总览上那条提醒的时间），都是日期时间；关闭开关时两者都清空。`backupReminderFrequencyDays` 由"整数，至少 1"更正为只能取 7、30、90；读出前规范化：缺省或不合法按 30，两个新字段不合法时去掉。是否显示提醒由纯函数 `isBackupReminderDue(settings, today)` 判断（起点为 `lastBackupAt` 的日期，没有时用 `backupReminderEnabledAt`；今天不早于起点加频率天数，并且没有关闭过或今天不早于关闭日期加频率天数；开关关闭时不显示）。数据格式版本升到 4（见 C7）。

### C6 跨组件事务（DataTransaction）

恢复备份、重置数据和 CSV 导入要同时写多个组件的数据，必须整体成功或整体不生效（FR16.2、FR17.2、FR18.3）。

```typescript
export interface DataTransaction {
  replaceAll(data: BackupPayload): Promise<Result<RestoreSummary>>;      // 恢复：先建恢复点，再整体替换
  resetAll(): Promise<Result<void>>;                                      // 重置：清空全部组件
  importTrips(rows: ValidatedTripRow[]): Promise<Result<ImportSummary>>;  // CSV 导入：整体写入
  createRestorePoint(reason: 'before-restore' | 'before-reset' | 'before-import'): Promise<Result<Id>>;
}
```

行为约定：
- 每个方法用一个覆盖全部相关对象存储的 IndexedDB 事务，失败时整体回滚并抛出 `StorageFailure`。
- 成功后发出一条 `DataChanged`（`kind` 为 `restore`、`reset` 或 `trip`）。
- 用户在预览或确认步骤取消时，不调用这些方法，因此数据不变（FR16.2、FR18.3）。

**U7 写回（只更正和追加；其余方法由 U6 加，含义不变）**：

- **`importTrips` 签名更正**：`importTrips(groups: ReadonlyArray<ValidatedImportGroup>, options?: { markerFactory?: () => string }): Promise<Result<ImportSummary>>`，取代草案里的 `importTrips(rows: ValidatedTripRow[])`。以 NFR 设计为准（功能规格第 7 节写的 `batchMarker` 参数作废）：批次标记默认由注入的 `newId()` 取 12 位小写十六进制，前缀 `import:`，共 19 个字符；`markerFactory` 只给测试注入固定值。
- **类型**（`packages/domain/src/contracts/importCalendar.ts`）：`ValidatedImportGroup` 为 `{ departureDate, returnDate: IsoDate | null, destinations: string[], purpose?, notes?, participants: Array<{ profileId, rowNumber }> }`（规范化后的值，由 `ValidatedImportGroupSchema` 校验）；`ImportSummary` 为 `{ batchMarker, trips, participations, profileIds }`。
- **失败**：一组的任何一位参与人出现 `TRIP_OVERLAP`、`DUPLICATE_EXISTING`、`PERSON_ARCHIVED` 或人员已删除时返回 `VALIDATION_FAILED`，`issues` 为 `[{ path: ['import'], code: 'STALE' }]`，什么都不写；存储失败按现有的 `StorageFailure` 换算。
- **偏离（Q4）**：不建 `before-import` 恢复点，`ImportBatch` 不存储（只是界面上的摘要）。事后可按 `source` 等于批次标记找出一次导入的全部参与记录，留给 U6 做恢复点或按批次删除。
- **`ImportContext`（C6 的检查输入，`packages/domain/src/import/validateImport.ts`，供存储层的重新检查引用）**：`{ today: IsoDate; people: ReadonlyArray<{ id: Id; nickname: string; archived: boolean }>; existingTripsByProfile: ReadonlyMap<Id, ReadonlyArray<{ id: Id; departureDate: IsoDate; returnDate: IsoDate | null }>> }`。`existingTripsByProfile` 为每个人已有的实际出行，进行中的返回日期为 `null`。`checkGroupsAgainstContext(groups, context)` 返回 `{ ok: true }` 或 `{ ok: false, problems: Array<{ groupIndex, profileId, reason: 'NOT_FOUND' | 'PERSON_ARCHIVED' | 'DUPLICATE_EXISTING' | 'TRIP_OVERLAP' }> }`，只读，不修改输入。
- **C1 内部**：写入核心新增同步函数 `buildTripRecords(tripInput, options?: { source?: string })`，只生成 `Trip` 和 `TripParticipation` 记录；`writeTripInTx` 改为 `loadPlanContext`、`findTripParticipantIssues`、`buildTripRecords`、`add` 和 `bulkAdd`，签名和行为不变。导入不用 `findTripParticipantIssues`，用重叠索引检查。

**U6 写回（C6 的方法）**：以下取代上面草案里 `replaceAll`、`resetAll`、`createRestorePoint` 的写法；`DataTransaction` 接口从 U6 起定义在 `packages/domain/src/contracts/backup.ts`（`importCalendar.ts` 里不再有它，从 `@resiva/domain` 导入的路径不变）。

```typescript
export interface DataTransaction {
  importTrips(groups, options?): Promise<Result<ImportSummary>>;   // U7 签名不变
  exportBackup(): Promise<Result<{ payload: BackupPayload; droppedCount: number }>>;
  replaceAll(input: { source: 'file'; payload: BackupPayload } | { source: 'restorePoint'; id: Id }): Promise<Result<RestoreSummary>>;
  resetAll(options: { keepRestorePoint: boolean; language: Language }): Promise<Result<void>>;   // 草案无参数，更正
  listRestorePoints(): Promise<Result<ReadonlyArray<RestorePointSummary>>>;   // 只读元数据表，最新的在最前
  getRestorePoint(id: Id): Promise<Result<{ summary: RestorePointSummary; tables: RawBackupTables }>>;   // 原样行，不是 BackupPayload
}
```

- `createRestorePoint(reason)` 不再是公开方法：它改为内部函数 `snapshotToRestorePoint`，只在 `replaceAll`、`resetAll`、`importTrips` 的事务里调用。
- `replaceAll` 的参数：`file` 时入口再检查一次（不通过返回 `VALIDATION_FAILED`，什么都不写）；`restorePoint` 时在事务里读出内容，版本低于当前版本的先升级。成功后返回 `RestoreSummary`（`people`、`trips`、`plannedTrips` 三个数量）。
- `getRestorePoint` 返回原样的行（`tables`）而不是 `BackupPayload`：恢复点按原样保存，下载时才升级、剔除损坏行并自检。草案和功能规格第 10 节写的 `Promise<Result<BackupPayload>>` 以这里为准。
- `importTrips` 在同一个事务里先建 `before-import` 恢复点，再照 U7 的步骤写入；上面 U7 写回里"不建 `before-import` 恢复点"的偏离由此取消。
- 事务表集：`replaceAll`、`resetAll`、`importTrips` 覆盖 15 张表（13 张数据表加 `restorePoints`、`restorePointData`）；`exportBackup` 是只读事务，覆盖 13 张数据表。任何一步抛错，Dexie 回滚全部，两张恢复点表也回到原样。
- `resetAll` 清空后写入一条新的 `Household`（新 id，写法与首次打开相同）和默认设置（语言为参数 `language`，`onboardingCompleted` 为 false）；`keepRestorePoint` 为假时同一个事务里清空两张恢复点表。
- 通知见 C3 的 U6 写回：提交后才发。

### C7 JSON 备份格式（对外正式约定）

```yaml
# shared-schema: resiva-backup，正式约定（Q1）
format: { const: resiva-backup }
schemaVersion: { type: integer, const: 1, note: 第一版为 1 }
exportedAt: { type: string, format: date-time }
appVersion: string
encrypted: { const: false }                 # 导出前提示未加密（FR16.1）
data:
  household: Household
  people: PersonProfile[]
  statusPeriods: StatusPeriod[]
  coveragePeriods: CoveragePeriod[]
  ruleExceptions: RuleException[]
  exclusionPeriods: ExclusionPeriod[]
  documents: DocumentMetadata[]
  trips: Trip[]
  tripParticipations: TripParticipation[]
  scenarios: Scenario[]
  plannedParticipations: PlannedParticipation[]
  settings: LocalSettings
notIncluded: [RestorePoint, ImportBatch, 计算结果]   # 恢复点和导入记录只留在本设备；结果按需重新计算
```

兼容规则：
- 读取时先检查 `format` 和 `schemaVersion`。`schemaVersion` 大于当前应用支持的版本时返回 `NEWER_BACKUP_VERSION`，拒绝恢复（FR16.2、PRD T-22）。
- 旧版本按迁移步骤逐级升级（1 → 2 → 3 …），每一步是 `packages/persistence/src/migrations/` 中一个纯函数，并配有测试（Q4）。
- 只做新增的改动（加可选字段）也要升级 `schemaVersion`，同时写一个迁移步骤；读取方忽略不认识的字段。
- 删除或改名字段、改变字段含义，都视为破坏性改动，必须提供迁移步骤，并在发布说明里写明。
- 本地 IndexedDB 数据使用同一套 `schemaVersion` 和迁移步骤，应用启动时升级。
- 备份、清空、再恢复之后，事实、关联关系、语言和计算结果与备份前一致（FR16.3、PRD T-21），这一条作为契约测试。

**U5 写回（备份格式）**：`data` 新增 `plannedTrips: PlannedTrip[]`，与 `scenarios`、`plannedParticipations` 并列；`plannedParticipations` 的每条带 `plannedTripId`，`plannedTrips` 的每条带 `scenarioId`。本地数据格式从 U5 起为版本 3（新增 `scenarios`、`plannedTrips`、`plannedParticipations` 三张表，升级只建表，并把 households 和 settings 记录的 `schemaVersion` 改为 3）。恢复时三者一起写入：`plannedTripId` 指向不存在的计划、或 `scenarioId` 指向不存在的情景，视为格式错误（`INVALID_FILE`）；计划超过 200 条按格式错误拒绝。

**U2 写回（版本号）**：本地数据格式从 U2 起为版本 2（新增 `ruleExceptions`、`exclusionPeriods`、`documents` 三张表，升级函数只把 households 和 settings 记录的 `schemaVersion` 改为 2）。备份功能在 U6 才建，此前没有备份文件，所以"第一版为 1"改为：备份第一版的 `schemaVersion` 取 U6 建备份时的本地数据版本（至少为 2）。

**U6 写回（C7 备份格式）**：

- **版本**：U6 导出的备份 `schemaVersion` 为 4（本地数据格式版本 4：新增 `restorePoints` 和 `restorePointData` 两张表，升级只建表并把 households 和 settings 的 `schemaVersion` 改为 4）。上面 yaml 里的 `const: 1` 作废（U2 写回已说明）。
- **`data` 的完整键**：`household`、`people`、`statusPeriods`、`coveragePeriods`、`ruleExceptions`、`exclusionPeriods`、`documents`、`trips`、`tripParticipations`、`scenarios`、`plannedTrips`、`plannedParticipations`、`settings`。上面 yaml 里漏写了 `plannedTrips`（U5 写回已补）。
- **`notIncluded`**：恢复点（含 `restorePoints`、`restorePointData` 两张表）、导入摘要、计算结果都不进备份文件，也不随恢复或重置被覆盖（重置时可选同时删除）。
- **文件形式**：导出用紧凑 JSON（不缩进），UTF-8，文件名 `resiva-backup-YYYY-MM-DD.json`；恢复和导出的上限都是 50 MB（52,428,800 字节）；导出超过上限时不下载。
- **迁移链**：备份迁移是作用在"表形状"（13 个键，每个是行数组，`households` 和 `settings` 也是数组）上的纯函数，放在 `packages/persistence/src/migrations/backup.ts`：2 → 3 补三张计划表为空数组，3 → 4 只改版本号；每一步同时改 `households` 和 `settings` 行的 `schemaVersion`。备份文件的 `data` 与表形状用 `dataToTables`、`tablesToData` 互转，恢复点直接存表形状，所以两者共用同一套迁移。版本 1 的备份不存在，按 `INVALID_FILE` 拒绝（"不支持的备份版本"）。
- **校验**：恢复用写入时的 strict 结构（现有结构加 `.strict()`，多余字段包括 `__proto__` 一律拒绝，定义在 `contracts/backup.ts`），再做关联检查：各表 `id` 不重复；只有一个 `household`，每个人的 `householdId` 指向它；五类按人的记录、证件和参与记录的 `profileId` 指向存在的人；参与记录的 `tripId` 指向存在的出行，每次出行至少一条参与记录；计划参与记录的 `plannedTripId`、计划的 `scenarioId` 指向存在的记录；计划不超过 200 条；`settings.id` 为 `local`。任何一项不通过是 `INVALID_FILE`，最多列 20 条问题，每条只有表名、第几条、字段、原因代码，不含值。同一个人的实际出行互相重叠只报告为冲突，不阻止恢复。
- **导出保证**：导出时库里已损坏的行不放进备份，依赖它们的行一起剔除，再对结果跑一遍恢复检查自检，所以导出的文件一定能通过恢复检查。恢复点则原样保存损坏行。
- **往返契约**：备份、重置、再恢复之后，13 张表逐行相等，`settings` 等于备份里的 `settings`（导出时 `lastBackupAt` 同时写进文件），每个人的 PR 和入籍结果相同。

### C8 CSV 出行格式（列定义，不做版本管理）

```yaml
# shared-schema: CSV 出行清单（导出 U6，导入 U7；Q1 不做版本管理）
encoding: UTF-8 with BOM          # 让表格软件正确显示中文（FR15.4）
delimiter: ','
header: 固定英文列名，与界面语言无关
columns:
  - { name: person, note: 人员昵称；导入时按昵称匹配现有人员，匹配不到的行报错 }
  - { name: departure_date, type: IsoDate }
  - { name: return_date, type: IsoDate, note: 只有 status 为 ongoing 时可以留空 }
  - { name: destinations, note: 'ISO 3166-1 两位国家代码，多个用 ; 分隔，例如 CN;JP' }
  - { name: purpose, enum: [vacation, work, family, study, other], optional: true }  # U7 更正：自由文字，最长 200 字符，见下方 U7 写回
  - { name: notes, optional: true }
  - { name: status, enum: [actual, ongoing] }
escaping: >
  按 RFC 4180 转义引号、逗号和换行。导出时，以 =、+、-、@、制表符或回车开头的单元格前加一个单引号，
  防止被表格软件当作公式执行（FR15.4）。导入时不执行任何单元格内容（NFR2）。
```

**U7 写回（只更正和追加）**：

- **`purpose` 更正**：上面草案的五个英文枚举值作废，`purpose` 为自由文字，最长 200 字符，与 U3 实际存储一致；原样保存，U6 导出也按此写出。
- **导入规则**：表头必须包含七列，不区分大小写、去掉首尾空格，可多出别的列（忽略），顺序不限，缺列整个文件拒绝（`INVALID_FILE`，列出缺的列）；空行跳过；文件不超过 1,048,576 字节和 5,000 个数据行。
- **规范化**：`person`、`purpose`、`notes` 去掉首尾空格；`destinations` 转大写并按字母排序；`status` 转小写；`notes` 开头导出时加的一个单引号去掉。存储的是规范化后的值。
- **合并键**：离开日期、返回日期（含空）、规范化后的目的地列表、`purpose`、`notes`、`status`。合并键相同的行合并为一条共享出行，每行成为一位参与人；同一组里同一个人的第二行起为 `DUPLICATE_ROW`。
- **重叠**：判断只用 `tripsOverlap`；预览时先判 `DUPLICATE_EXISTING` 再判 `TRIP_OVERLAP`，文件内不同组的行互相重叠时都标 `ROW_OVERLAP`。行级原因代码 `PERSON_NOT_FOUND`、`PERSON_AMBIGUOUS`、`MUST_BE_EMPTY`、`DUPLICATE_ROW`、`DUPLICATE_EXISTING`、`ROW_OVERLAP` 只用在导入预览里，不进 `IssueCode` 和 `DOMAIN_ERROR_CODES`。

**U6 写回（C8 导出，并更正 U7 的导入规则）**：

- **导出**（`packages/domain/src/import/csvWriter.ts`，`buildTripCsv`、`escapeCell`）：以 `=`、`+`、`-`、`@`、制表符、回车或单引号 `'` 开头的单元格前加一个单引号（以单引号开头的也加，上面 yaml 里的列表因此多一个 `'`）；含逗号、引号、回车、换行的单元格整格加引号，引号写两遍。UTF-8 带 BOM，CRLF 行尾，固定的七个英文列名；进行中的出行 `return_date` 留空、`status` 为 `ongoing`，其余为 `actual`；目的地用 `;` 连接；每个参与人的每次出行一行，按昵称、离开日期、返回日期排序；只导出实际出行。
- **导入的对称规则**（更正 U7 写回里"`notes` 开头导出时加的一个单引号去掉"）：`person`、`purpose`、`notes` 三列，先 `trim()`，再 `unguardCell`：第一个字符是单引号、第二个字符属于 `=`、`+`、`-`、`@`、制表符、回车或单引号时，去掉第一个字符，其他情况原样保留（用户手写的 `'abc` 不再被改成 `abc`）。字段长度（`purpose` 200、`notes` 2,000）在去掉前缀之后检查。`destinations`、`status` 和两个日期列的合法值不会以这些字符开头，不受影响。`unguardCell` 与 `escapeCell` 同在 `csvWriter.ts`，用同一组字符。
- **每格上限**：解析器每格上限由 2,000 改为 2,001 字符（`IMPORT_MAX_CELL_LENGTH`），只多出防公式前缀的一位；NFR2.19 的防护意图不变。2,000 字符、以 `=` 开头的备注可以往返。
- **往返范围**：对首尾没有空白的值成立；首尾有空白的值导入时会被 `trim`。导出的文件可以原样再导入的前提是这些人都存在且未归档，已归档的人导出的行再导入时会被跳过。

## 5. 契约负责规则

- 定义在 `packages/domain` 的接口和类型，由建立它的单元负责；后面的单元可以新增方法和可选字段，不改已有方法的含义（Q3）。
- 内部接口不设版本号。改动和所有调用方在同一个提交里一起改，TypeScript 严格模式和 CI 的类型检查保证不会漏改（Q4、团队实践）。
- 新增字段对调用方安全：zod 结构默认去掉不认识的字段，读取方不依赖它们。
- 删除或改变已有字段的含义时，必须同时改所有调用方和对应测试；涉及存储的，还要加数据迁移步骤（C7 兼容规则）。
- C7 JSON 备份格式是唯一的对外正式约定，改动规则见 C7。C8 CSV 列的改动只需同步更新模板、导出和导入三处，并在发布说明里写明。
- 每个契约都配有契约测试：zod 结构的正反例、C1 的原子性和重叠拒绝、C2 的确定性和禁止字段、C7 的往返一致和新版本拒绝。

## 6. 待定的契约问题

| Contract | Question | Blocks |
|---|---|---|
| C6、C7、C8 | 恢复和导入文件的大小上限具体是多少（requirements 第 6 节，功能设计阶段确定） | U6、U7 |
| C8 | CSV 导入时，同一次共享出行的多人行怎样合并成一条共享出行（按相同日期和目的地自动合并，还是每行单独一条出行） | U7 |
| C2 | PR 评估日、五周年、2 月 29 日的边界规则核实后，`assumptions` 中的 `BOUNDARY_RULE_PENDING` 何时去掉（FR8.3） | U1（不阻塞开发，阻塞去掉"待核实"标注） |
| C5 | 开启备份提醒后的默认频率（requirements 第 6 节） | U6 |
| C2 | 证件"即将到期"的提前天数（FR14.2）是作为计算参数传入，还是界面常量 | U4 |

## Sources

- Initial description: PRD v1.0 第 5.3、6.1、7、8.1 节（`docs/requirements/resiva-prd-v1.0.md`）
- `inception/units-generation/unit-of-work.md`、`unit-of-work-dependency.md`（集成点表）
- `inception/domain-design/components.md`
- `inception/requirements-analysis/requirements.md`
- [Q1] 只有 JSON 备份是正式约定，CSV 只写列名
- [Q2] 所有公开接口在运行时检查输入
- [Q3] 类型和存储接口定义在 `packages/domain`，由 `packages/persistence` 实现
- [Q4] 内部接口不设版本号；本地数据和备份带格式版本号并逐级迁移
- [Q5] 能预料的错误作为返回值，意外错误抛异常
- [Q6] 写入成功后发应用内通知
- [Q7] 写入失败不重试；持久存储被拒只提示

## Assumptions & Open Questions

None.
