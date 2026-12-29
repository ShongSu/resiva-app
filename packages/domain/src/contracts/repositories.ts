import type { Id, Result } from './common';
import type {
  Application,
  CoveragePeriod,
  DocumentMetadata,
  ExclusionPeriod,
  LocalSettings,
  LocalSettingsInput,
  PersonProfile,
  RuleException,
  StatusPeriod,
  TripListItem,
  TripWithParticipations,
} from './entities';
import type {
  ApplicationInput,
  CoveragePeriodInput,
  CreatePersonWithInitialFactsInput,
  DeletePersonSummary,
  DocumentInput,
  ExclusionPeriodInput,
  PersonFactsSnapshot,
  PersonInput,
  RuleExceptionInput,
  SpecialRecordKind,
  StatusPeriodInput,
  TripChange,
  TripChangePreview,
  TripFilter,
  TripInput,
} from './inputs';

/**
 * 契约 C1 事实存储接口（U1 子集）。U2、U3 在这里加入归档、删除人员、
 * 特殊情况、共享出行和改动预览。
 *
 * 能预料的错误作为 Result 返回；意外错误抛出 StorageFailure（契约第 1 节）。
 */
export interface HouseholdFactsRepository {
  createPerson(input: PersonInput): Promise<Result<PersonProfile>>;
  /** 对 C1 的新增方法：人员、PR 身份区间、覆盖区间在一个事务里写入（functional-spec 第 7 节）。 */
  createPersonWithInitialFacts(
    input: CreatePersonWithInitialFactsInput,
  ): Promise<Result<PersonProfile>>;
  /** 整份替换：必须提交完整资料，没带的选填字段（包括出生日期）会被删除（BR1.2）。 */
  updatePerson(id: Id, input: PersonInput): Promise<Result<PersonProfile>>;
  listPeople(options?: { includeArchived?: boolean }): Promise<PersonProfile[]>;

  saveStatusPeriod(input: StatusPeriodInput): Promise<Result<StatusPeriod>>;
  deleteStatusPeriod(id: Id): Promise<Result<void>>;

  saveCoveragePeriod(input: CoveragePeriodInput): Promise<Result<CoveragePeriod>>;
  deleteCoveragePeriod(id: Id): Promise<Result<void>>;

  /** U2：归档和恢复；归档只隐藏，不删除任何记录。 */
  setArchived(id: Id, archived: boolean): Promise<Result<PersonProfile>>;
  /** U2：只读，返回永久删除时会删除的各类数量。 */
  previewDeletePerson(id: Id): Promise<Result<DeletePersonSummary>>;
  /** U2：一个事务里删除这个人的全部记录，返回实际删除的数量。 */
  deletePerson(id: Id): Promise<Result<DeletePersonSummary>>;
  saveRuleException(input: RuleExceptionInput): Promise<Result<RuleException>>;
  saveExclusionPeriod(input: ExclusionPeriodInput): Promise<Result<ExclusionPeriod>>;
  saveDocument(input: DocumentInput): Promise<Result<DocumentMetadata>>;
  deleteSpecialRecord(kind: SpecialRecordKind, id: Id): Promise<Result<void>>;

  /** 第 5 版：整个申请（含全部步骤）一次写入；冲突时返回错误，不写入。 */
  saveApplication(input: ApplicationInput): Promise<Result<Application>>;
  deleteApplication(id: Id): Promise<Result<void>>;
  /** 只读，一次批量读取多人的申请。无法解析的行跳过并计数。 */
  listApplicationsForProfiles(
    profileIds: ReadonlyArray<Id>,
  ): Promise<{ applications: Application[]; skipped: number }>;

  saveTrip(input: TripInput): Promise<Result<TripWithParticipations>>;
  /** U3：只读，不写入、不发通知；用与 applyTripChange 相同的计划和校验。 */
  previewTripChange(change: TripChange): Promise<Result<TripChangePreview>>;
  applyTripChange(change: TripChange): Promise<Result<TripWithParticipations | null>>;
  /** U3：每项是一次出行带全部参与记录，附满足条件的参与记录 id。 */
  listTrips(filter?: TripFilter): Promise<TripListItem[]>;

  getPersonSnapshot(profileId: Id): Promise<Result<PersonFactsSnapshot>>;

  /**
   * U4：只读，一次批量读取多人的证件（总览的证件区域用）。无法解析的行跳过并计数，
   * 由界面层记录错误代码（存储层不记录日志）。
   */
  listDocumentsForProfiles(
    profileIds: ReadonlyArray<Id>,
  ): Promise<{ documents: DocumentMetadata[]; skipped: number }>;
}

/** 契约 C5 设置存储接口。 */
export interface SettingsRepository {
  /** 不存在时返回默认值，不报错。 */
  get(): Promise<LocalSettings>;
  update(patch: Partial<LocalSettingsInput>): Promise<Result<LocalSettings>>;
}
