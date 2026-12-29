import { z } from 'zod';
import { DateTimeSchema, IdSchema, type Id, type Result } from './common';
import {
  ApplicationSchema,
  CoveragePeriodSchema,
  DocumentMetadataSchema,
  ExclusionPeriodSchema,
  HouseholdSchema,
  LocalSettingsSchema,
  PersonProfileSchema,
  PlannedParticipationSchema,
  PlannedTripSchema,
  RuleExceptionSchema,
  ScenarioSchema,
  StatusPeriodSchema,
  TripParticipationSchema,
  TripSchema,
  type Application,
  type CoveragePeriod,
  type DocumentMetadata,
  type ExclusionPeriod,
  type Household,
  type Language,
  type LocalSettings,
  type PersonProfile,
  type PlannedParticipation,
  type PlannedTrip,
  type RuleException,
  type Scenario,
  type StatusPeriod,
  type Trip,
  type TripParticipation,
} from './entities';
import type { ImportSummary, ValidatedImportGroup } from './importCalendar';

/**
 * U6：备份、恢复点和 `DataTransaction` 的契约（functional-spec 第 2 至 4、6 节；C6、C7）。
 * 全是类型、常量和 zod 结构，不依赖浏览器接口。
 *
 * strict 结构：现有结构加 `.strict()` 派生，不改现有结构本身。多余字段（包括 `__proto__`、
 * `constructor`）一律拒绝；读出时的宽松处理和写入时的校验不受影响。
 */

/** 备份文件的 `format` 值。 */
export const BACKUP_FORMAT = 'resiva-backup';

/** 恢复和导出文件的大小上限：50 MB（52,428,800 字节）。 */
export const BACKUP_MAX_FILE_BYTES = 52_428_800;

/** 计划数量上限（U5 写回）；备份里超过它按格式错误拒绝。 */
export const BACKUP_MAX_PLANNED_TRIPS = 200;

/** 只保留最近这么多个恢复点。 */
export const RESTORE_POINT_LIMIT = 3;

/** 恢复检查问题列表的最大条数。 */
export const BACKUP_MAX_PROBLEMS = 20;

/** 13 张数据表，名称与本地数据库的表名相同；备份文件的 `data` 里 `households`、`settings` 是单个对象。 */
export const BACKUP_TABLE_NAMES = [
  'households',
  'people',
  'statusPeriods',
  'coveragePeriods',
  'ruleExceptions',
  'exclusionPeriods',
  'documents',
  'trips',
  'tripParticipations',
  'scenarios',
  'plannedTrips',
  'plannedParticipations',
  'settings',
  'applications',
] as const;
export type BackupTableName = (typeof BACKUP_TABLE_NAMES)[number];

// ── 13 张表的 strict 结构 ──────────────────────────────────────────────────────

export const HouseholdStrictSchema = HouseholdSchema.strict();
export const PersonProfileStrictSchema = PersonProfileSchema.strict();
export const StatusPeriodStrictSchema = StatusPeriodSchema.strict();
export const CoveragePeriodStrictSchema = CoveragePeriodSchema.strict();
export const RuleExceptionStrictSchema = RuleExceptionSchema.strict();
export const ExclusionPeriodStrictSchema = ExclusionPeriodSchema.strict();
export const DocumentMetadataStrictSchema = DocumentMetadataSchema.strict();
export const TripStrictSchema = TripSchema.strict();
export const TripParticipationStrictSchema = TripParticipationSchema.strict();
export const ScenarioStrictSchema = ScenarioSchema.strict();
export const PlannedTripStrictSchema = PlannedTripSchema.strict();
export const PlannedParticipationStrictSchema = PlannedParticipationSchema.strict();
export const LocalSettingsStrictSchema = LocalSettingsSchema.strict();
/** 第 5 版新增；ApplicationSchema 本身已是 strict，这里只是同一个结构的别名。 */
export const ApplicationStrictSchema = ApplicationSchema;

/** 按表名取 strict 行结构（逐行校验用）。 */
export const BACKUP_ROW_SCHEMAS = {
  households: HouseholdStrictSchema,
  people: PersonProfileStrictSchema,
  statusPeriods: StatusPeriodStrictSchema,
  coveragePeriods: CoveragePeriodStrictSchema,
  ruleExceptions: RuleExceptionStrictSchema,
  exclusionPeriods: ExclusionPeriodStrictSchema,
  documents: DocumentMetadataStrictSchema,
  trips: TripStrictSchema,
  tripParticipations: TripParticipationStrictSchema,
  scenarios: ScenarioStrictSchema,
  plannedTrips: PlannedTripStrictSchema,
  plannedParticipations: PlannedParticipationStrictSchema,
  settings: LocalSettingsStrictSchema,
  applications: ApplicationStrictSchema,
} as const satisfies Record<BackupTableName, z.ZodType>;

/** 表形状：13 个键，每个是行数组（`households` 和 `settings` 也是数组）。迁移和检查都作用在它上面。 */
export interface BackupTables {
  readonly households: ReadonlyArray<Household>;
  readonly people: ReadonlyArray<PersonProfile>;
  readonly statusPeriods: ReadonlyArray<StatusPeriod>;
  readonly coveragePeriods: ReadonlyArray<CoveragePeriod>;
  readonly ruleExceptions: ReadonlyArray<RuleException>;
  readonly exclusionPeriods: ReadonlyArray<ExclusionPeriod>;
  readonly documents: ReadonlyArray<DocumentMetadata>;
  readonly trips: ReadonlyArray<Trip>;
  readonly tripParticipations: ReadonlyArray<TripParticipation>;
  readonly scenarios: ReadonlyArray<Scenario>;
  readonly plannedTrips: ReadonlyArray<PlannedTrip>;
  readonly plannedParticipations: ReadonlyArray<PlannedParticipation>;
  readonly settings: ReadonlyArray<LocalSettings>;
  readonly applications: ReadonlyArray<Application>;
}

/** 库里读出的原样行：还没校验，可能有损坏的行。恢复点保存的就是这个形状。 */
export type RawBackupTables = { readonly [K in BackupTableName]: ReadonlyArray<unknown> };

// ── 备份文件 ─────────────────────────────────────────────────────────────────

/** 备份文件 `data`：`household` 和 `settings` 是单个对象，其余是数组。 */
export const BackupDataSchema = z
  .object({
    household: HouseholdStrictSchema,
    people: z.array(PersonProfileStrictSchema),
    statusPeriods: z.array(StatusPeriodStrictSchema),
    coveragePeriods: z.array(CoveragePeriodStrictSchema),
    ruleExceptions: z.array(RuleExceptionStrictSchema),
    exclusionPeriods: z.array(ExclusionPeriodStrictSchema),
    documents: z.array(DocumentMetadataStrictSchema),
    trips: z.array(TripStrictSchema),
    tripParticipations: z.array(TripParticipationStrictSchema),
    scenarios: z.array(ScenarioStrictSchema),
    plannedTrips: z.array(PlannedTripStrictSchema),
    plannedParticipations: z.array(PlannedParticipationStrictSchema),
    settings: LocalSettingsStrictSchema,
    applications: z.array(ApplicationStrictSchema),
  })
  .strict();
export type BackupData = z.infer<typeof BackupDataSchema>;

const backupEnvelopeShape = {
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.number().int().min(1),
  exportedAt: DateTimeSchema,
  appVersion: z.string().max(64),
  encrypted: z.literal(false),
} as const;

/**
 * 外层结构：`data` 只要求是对象，逐行校验、升级和关联检查在后面分段进行（performance-design 第 3 节）。
 * 版本比较在它之前或之后由调用方做；这里只要求 `schemaVersion` 是正整数。
 */
export const BackupFileSchema = z
  .object({ ...backupEnvelopeShape, data: z.record(z.string(), z.unknown()) })
  .strict();
export type BackupFile = z.infer<typeof BackupFileSchema>;

/** 完整的备份对象（外层加 strict 的 `data`）：写出和写入前再校验用。 */
export const BackupPayloadSchema = z
  .object({ ...backupEnvelopeShape, data: BackupDataSchema })
  .strict();
export type BackupPayload = z.infer<typeof BackupPayloadSchema>;

// ── 恢复点 ───────────────────────────────────────────────────────────────────

export const RESTORE_POINT_REASONS = ['before-restore', 'before-reset', 'before-import'] as const;
export const RestorePointReasonSchema = z.enum(RESTORE_POINT_REASONS);
export type RestorePointReason = z.infer<typeof RestorePointReasonSchema>;

const CountSchema = z.number().int().min(0);

/** 恢复点元数据（`restorePoints` 表）：列表只读这张表。 */
export const RestorePointSchema = z
  .object({
    id: IdSchema,
    createdAt: DateTimeSchema,
    reason: RestorePointReasonSchema,
    counts: z
      .object({ people: CountSchema, trips: CountSchema, plannedTrips: CountSchema })
      .strict(),
    /** 内容建立时的数据格式版本，恢复前据此先升级。 */
    schemaVersion: z.number().int().min(1),
  })
  .strict();
export type RestorePointSummary = z.infer<typeof RestorePointSchema>;

const RawRowsSchema = z.array(z.record(z.string(), z.unknown()));

/** 恢复点内容（`restorePointData` 表）：只校验外层，行原样保存（NFR8.19）。 */
export const RestorePointDataSchema = z
  .object({
    id: IdSchema,
    tables: z
      .object({
        households: RawRowsSchema,
        people: RawRowsSchema,
        statusPeriods: RawRowsSchema,
        coveragePeriods: RawRowsSchema,
        ruleExceptions: RawRowsSchema,
        exclusionPeriods: RawRowsSchema,
        documents: RawRowsSchema,
        trips: RawRowsSchema,
        tripParticipations: RawRowsSchema,
        scenarios: RawRowsSchema,
        plannedTrips: RawRowsSchema,
        plannedParticipations: RawRowsSchema,
        settings: RawRowsSchema,
        /** 第 4 版及更早建立的恢复点没有这张表；读出时先升级再补上（Step 6）。 */
        applications: RawRowsSchema.optional(),
      })
      .strict(),
  })
  .strict();
export type RestorePointData = z.infer<typeof RestorePointDataSchema>;

/** `getRestorePoint` 的结果：元数据加原样的行。 */
export interface RestorePointContent {
  readonly summary: RestorePointSummary;
  readonly tables: RawBackupTables;
}

// ── 检查结果 ─────────────────────────────────────────────────────────────────

/** 问题原因代码；只给界面翻译用，不含任何字段值。 */
export const BACKUP_PROBLEM_CODES = [
  'INVALID',
  'EXTRA_FIELD',
  'DUPLICATE_ID',
  'MISSING_REFERENCE',
  'NO_PARTICIPATION',
  'LIMIT_EXCEEDED',
  'COUNT_MISMATCH',
] as const;
export type BackupProblemCode = (typeof BACKUP_PROBLEM_CODES)[number];

/** 一处问题：哪张表、第几条（从 0 起）、哪个字段、什么原因；不含值。 */
export interface BackupProblem {
  readonly table: BackupTableName;
  readonly index: number;
  readonly field: string;
  readonly code: BackupProblemCode;
}

export interface BackupCounts {
  readonly people: number;
  readonly trips: number;
  readonly plannedTrips: number;
}

/** 同一个人的两次实际出行互相重叠：只报告，不阻止恢复。 */
export interface BackupConflict {
  readonly profileId: Id;
  readonly tripIds: readonly [Id, Id];
}

export type BackupRejectReason = 'FILE_TOO_LARGE' | 'INVALID_FILE' | 'NEWER_BACKUP_VERSION';

export type BackupCheckResult =
  | {
      readonly ok: true;
      readonly payload: BackupPayload;
      readonly counts: BackupCounts;
      readonly conflicts: ReadonlyArray<BackupConflict>;
    }
  | {
      readonly ok: false;
      readonly reason: BackupRejectReason;
      /** 最多 BACKUP_MAX_PROBLEMS 条。 */
      readonly problems: ReadonlyArray<BackupProblem>;
      /** 问题总数（可能大于 problems 的长度）。 */
      readonly problemCount: number;
    };

/** 恢复成功后的摘要："已恢复 N 个人、M 条出行"。 */
export interface RestoreSummary {
  readonly people: number;
  readonly trips: number;
  readonly plannedTrips: number;
}

// ── DataTransaction（C6） ────────────────────────────────────────────────────

export type ReplaceAllInput =
  | { readonly source: 'file'; readonly payload: BackupPayload }
  | { readonly source: 'restorePoint'; readonly id: Id };

export interface ResetAllOptions {
  /** 真：重置前建 `before-reset` 恢复点；假：删除全部恢复点，不建新的。 */
  readonly keepRestorePoint: boolean;
  /** 重置后设置里的语言（调用方传当前界面语言）。 */
  readonly language: Language;
}

export interface ExportBackupResult {
  readonly payload: BackupPayload;
  /** 因库里的行已损坏而没有放进备份的记录数。 */
  readonly droppedCount: number;
}

/**
 * C6 `DataTransaction`：U7 建立 `importTrips`，U6 加其余五个方法。
 * 恢复点的建立只在 `replaceAll`、`resetAll`、`importTrips` 的事务里，不对外公开。
 */
export interface DataTransaction {
  importTrips(
    groups: ReadonlyArray<ValidatedImportGroup>,
    options?: { readonly markerFactory?: () => string },
  ): Promise<Result<ImportSummary>>;
  /** 只读事务读出全部 13 张表，剔除损坏行和依赖它们的行，生成能通过恢复检查的备份对象。 */
  exportBackup(): Promise<Result<ExportBackupResult>>;
  /** 只读事务读出全部 13 张表，数出应用读不出来的记录数（与 `exportBackup` 的 `droppedCount` 同一套规则）。 */
  countUnreadableRows(): Promise<Result<number>>;
  /** 恢复：先建 `before-restore` 恢复点，再整体替换；失败整体回滚。 */
  replaceAll(input: ReplaceAllInput): Promise<Result<RestoreSummary>>;
  /** 重置：清空 13 张数据表，写入新的 Household 和默认设置；失败整体回滚。 */
  resetAll(options: ResetAllOptions): Promise<Result<void>>;
  /** 只读 `restorePoints` 元数据，最新的在最前。 */
  listRestorePoints(): Promise<Result<ReadonlyArray<RestorePointSummary>>>;
  getRestorePoint(id: Id): Promise<Result<RestorePointContent>>;
}
