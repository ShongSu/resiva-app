import { z } from 'zod';
import { DateTimeSchema, IdSchema, IsoDateSchema } from './common';

/**
 * 实体结构，字段按 inception/domain-design/components.md。
 * U2 以后才用到的字段现在定义为可选，保证数据格式从第一版起一致（代码生成计划 Step 5）。
 * 从 IndexedDB 读出时用同一套结构再校验（security-design 3）。
 */

export const COUNTRY_CODES = ['CA'] as const;
export const CountryCodeSchema = z.enum(COUNTRY_CODES);
export type CountryCode = z.infer<typeof CountryCodeSchema>;

export const STATUS_TYPES = [
  'permanent-resident',
  'temporary-visitor',
  'temporary-student',
  'temporary-worker',
  'protected-person',
] as const;
export const StatusTypeSchema = z.enum(STATUS_TYPES);
export type StatusType = z.infer<typeof StatusTypeSchema>;

export const LANGUAGES = ['en-CA', 'zh-Hans'] as const;
export const LanguageSchema = z.enum(LANGUAGES);
export type Language = z.infer<typeof LanguageSchema>;

export const THEMES = ['system', 'light', 'dark'] as const;
export const ThemeSchema = z.enum(THEMES);
export type Theme = z.infer<typeof ThemeSchema>;

const NotesSchema = z.string().max(2000);

export const HouseholdSchema = z.object({
  id: IdSchema,
  displayName: z.string().max(80),
  schemaVersion: z.number().int().min(1),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});
export type Household = z.infer<typeof HouseholdSchema>;

export const PersonProfileSchema = z.object({
  id: IdSchema,
  householdId: IdSchema,
  nickname: z.string().min(1),
  homeCountry: CountryCodeSchema,
  trackingStartDate: IsoDateSchema,
  birthDate: IsoDateSchema.optional(),
  displayColor: z.string().max(32).optional(),
  nationality: z.string().max(80).optional(),
  notes: NotesSchema.optional(),
  archived: z.boolean(),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});
export type PersonProfile = z.infer<typeof PersonProfileSchema>;

export const CERTAINTIES = ['confirmed', 'estimated'] as const;
export const CertaintySchema = z.enum(CERTAINTIES);
export type Certainty = z.infer<typeof CertaintySchema>;

/** 备注、证据备注的长度上限（functional-spec 第 2 节）。 */
export const SHORT_NOTE_MAX_LENGTH = 500;
export const DOCUMENT_NICKNAME_MAX_LENGTH = 40;

export const StatusPeriodSchema = z.object({
  id: IdSchema,
  profileId: IdSchema,
  country: CountryCodeSchema,
  statusType: StatusTypeSchema,
  startDate: IsoDateSchema,
  endDate: IsoDateSchema.nullable(),
  certainty: CertaintySchema.optional(),
  notes: z.string().max(SHORT_NOTE_MAX_LENGTH).optional(),
});
export type StatusPeriod = z.infer<typeof StatusPeriodSchema>;

export const PR_RULE_EXCEPTION_RULE_ID = 'CA_PR_RESIDENCY';
export const CITIZENSHIP_RULE_ID = 'CA_CITIZENSHIP_PRESENCE';

export const EXCEPTION_CATEGORIES = [
  'accompanying-citizen',
  'full-time-canadian-business',
  'accompanying-pr-employee',
] as const;
export const ExceptionCategorySchema = z.enum(EXCEPTION_CATEGORIES);
export type ExceptionCategory = z.infer<typeof ExceptionCategorySchema>;

export const EXCLUSION_TYPES = ['incarceration', 'parole', 'probation', 'other'] as const;
export const ExclusionTypeSchema = z.enum(EXCLUSION_TYPES);
export type ExclusionType = z.infer<typeof ExclusionTypeSchema>;

export const DOCUMENT_TYPES = ['pr-card', 'passport', 'other'] as const;
export const DocumentTypeSchema = z.enum(DOCUMENT_TYPES);
export type DocumentType = z.infer<typeof DocumentTypeSchema>;

export const RuleExceptionSchema = z.object({
  id: IdSchema,
  profileId: IdSchema,
  ruleId: z.literal(PR_RULE_EXCEPTION_RULE_ID),
  category: ExceptionCategorySchema,
  startDate: IsoDateSchema,
  endDate: IsoDateSchema.nullable(),
  reviewState: z.literal('unverified'),
  evidenceNote: z.string().max(SHORT_NOTE_MAX_LENGTH).optional(),
});
export type RuleException = z.infer<typeof RuleExceptionSchema>;

export const ExclusionPeriodSchema = z.object({
  id: IdSchema,
  profileId: IdSchema,
  ruleId: z.literal(CITIZENSHIP_RULE_ID),
  exclusionType: ExclusionTypeSchema,
  startDate: IsoDateSchema,
  endDate: IsoDateSchema.nullable(),
  reviewState: z.literal('unverified'),
  notes: z.string().max(SHORT_NOTE_MAX_LENGTH).optional(),
});
export type ExclusionPeriod = z.infer<typeof ExclusionPeriodSchema>;

export const DocumentMetadataSchema = z.object({
  id: IdSchema,
  profileId: IdSchema,
  documentType: DocumentTypeSchema,
  expiryDate: IsoDateSchema,
  nickname: z.string().max(200).optional(),
});
export type DocumentMetadata = z.infer<typeof DocumentMetadataSchema>;

/** 申请（第 5 版）：类型、状态、预设步骤清单和长度上限（FR1、FR2）。 */
export const APPLICATION_KINDS = ['pr', 'citizenship', 'other'] as const;
export const ApplicationKindSchema = z.enum(APPLICATION_KINDS);
export type ApplicationKind = z.infer<typeof ApplicationKindSchema>;

export const APPLICATION_STATUSES = ['in-progress', 'ended'] as const;
export const ApplicationStatusSchema = z.enum(APPLICATION_STATUSES);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

/** 每种类型的预设步骤标识，顺序即界面里的列出顺序；"其他"没有预设（FR2.2）。 */
export const APPLICATION_PRESETS = {
  pr: ['submitted', 'biometrics', 'medical', 'background', 'ppr', 'copr', 'landing'],
  citizenship: ['submitted', 'test', 'interview', 'oath'],
  other: [],
} as const satisfies Record<ApplicationKind, ReadonlyArray<string>>;

/** "提交（AOR）"的预设标识：已等待天数从这一步算起。 */
export const APPLICATION_SUBMITTED_KEY = 'submitted';
/** PR 申请的"登陆"预设标识：触发新增 PR 身份的询问。 */
export const APPLICATION_LANDING_KEY = 'landing';

export const APPLICATION_NAME_MAX_LENGTH = 60;
export const APPLICATION_NOTES_MAX_LENGTH = SHORT_NOTE_MAX_LENGTH;
export const APPLICATION_MAX_STEPS = 40;
export const APPLICATION_MAX_PER_PERSON = 50;

/**
 * 内嵌在申请里的一个步骤：预设标识和自定义名称二选一。
 * position 是加入顺序，同一天的步骤按它排序（FR2.4）。
 */
export const ApplicationStepSchema = z
  .object({
    presetKey: z.string().min(1).max(32).optional(),
    customName: z.string().min(1).max(APPLICATION_NAME_MAX_LENGTH).optional(),
    date: IsoDateSchema,
    position: z.number().int().min(0),
  })
  .strict()
  .refine((step) => (step.presetKey === undefined) !== (step.customName === undefined), {
    message: 'EXACTLY_ONE_OF_PRESET_OR_CUSTOM',
  });
export type ApplicationStep = z.infer<typeof ApplicationStepSchema>;

export const ApplicationSchema = z
  .object({
    id: IdSchema,
    profileId: IdSchema,
    kind: ApplicationKindSchema,
    otherName: z.string().min(1).max(APPLICATION_NAME_MAX_LENGTH).optional(),
    status: ApplicationStatusSchema,
    endDate: IsoDateSchema.nullable(),
    steps: z.array(ApplicationStepSchema).max(APPLICATION_MAX_STEPS),
    notes: z.string().max(APPLICATION_NOTES_MAX_LENGTH).optional(),
    createdAt: DateTimeSchema,
    updatedAt: DateTimeSchema,
  })
  .strict();
export type Application = z.infer<typeof ApplicationSchema>;

export const CoveragePeriodSchema = z.object({
  id: IdSchema,
  profileId: IdSchema,
  startDate: IsoDateSchema,
  endDate: IsoDateSchema.nullable(),
  initialLocation: CountryCodeSchema,
  completenessAttested: z.boolean(),
  notes: NotesSchema.optional(),
});
export type CoveragePeriod = z.infer<typeof CoveragePeriodSchema>;

export const TripSchema = z.object({
  id: IdSchema,
  purpose: z.string().max(200).optional(),
  destinations: z.array(z.string().max(120)).optional(),
  notes: NotesSchema.optional(),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});
export type Trip = z.infer<typeof TripSchema>;

export const TripParticipationSchema = z.object({
  id: IdSchema,
  tripId: IdSchema,
  profileId: IdSchema,
  departureDate: IsoDateSchema,
  returnDate: IsoDateSchema.nullable(),
  ongoing: z.boolean(),
  source: z.string().max(32).optional(),
  confidence: z.string().max(32).optional(),
});
export type TripParticipation = z.infer<typeof TripParticipationSchema>;

/** 计算结果里注明的假设（契约 C2）；情景也保存它们。 */
export const ASSUMPTION_CODES = [
  'BOUNDARY_RULE_PENDING',
  'FUTURE_IN_CANADA',
  'FUTURE_UNKNOWN',
  /** U5：规划里计划之外的日子按在加拿大计算。 */
  'OUTSIDE_PLAN_IN_CANADA',
] as const;
export const AssumptionCodeSchema = z.enum(ASSUMPTION_CODES);
export type AssumptionCode = z.infer<typeof AssumptionCodeSchema>;

/**
 * U5：情景。MVP 只有一个默认情景，第一次保存计划时自动建立，界面不显示（functional-spec 2.1）。
 */
export const ScenarioSchema = z.object({
  id: IdSchema,
  name: z.string().max(80),
  evaluationDates: z.array(IsoDateSchema),
  assumptions: z.array(AssumptionCodeSchema),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export const PLANNED_TRIP_STATUSES = ['planned', 'converted'] as const;
export const PlannedTripStatusSchema = z.enum(PLANNED_TRIP_STATUSES);
export type PlannedTripStatus = z.infer<typeof PlannedTripStatusSchema>;

/** U5：一条计划行程。形状与 Trip 对称；转为实际后 status 变为 converted。 */
export const PlannedTripSchema = z.object({
  id: IdSchema,
  scenarioId: IdSchema,
  purpose: z.string().max(200).optional(),
  destinations: z.array(z.string().max(120)).optional(),
  notes: NotesSchema.optional(),
  status: PlannedTripStatusSchema,
  convertedTripId: IdSchema.optional(),
  convertedAt: DateTimeSchema.optional(),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});
export type PlannedTrip = z.infer<typeof PlannedTripSchema>;

/** U5：一个人在一条计划里的日期；返回日期必填（计划没有"进行中"）。 */
export const PlannedParticipationSchema = z.object({
  id: IdSchema,
  plannedTripId: IdSchema,
  scenarioId: IdSchema,
  profileId: IdSchema,
  plannedDepartureDate: IsoDateSchema,
  plannedReturnDate: IsoDateSchema,
});
export type PlannedParticipation = z.infer<typeof PlannedParticipationSchema>;

export interface PlannedTripWithParticipations {
  readonly plannedTrip: PlannedTrip;
  readonly participations: ReadonlyArray<PlannedParticipation>;
}

export interface ScenarioWithPlannedTrips {
  readonly scenario: Scenario;
  readonly plannedTrips: ReadonlyArray<PlannedTripWithParticipations>;
}

export const LOCAL_SETTINGS_ID = 'local';

export const LocalSettingsSchema = z.object({
  id: z.literal(LOCAL_SETTINGS_ID),
  language: LanguageSchema,
  theme: ThemeSchema,
  citizenshipSafetyMarginDays: z.number().int().min(0).max(365),
  /** U4：证件到期提醒范围（天）；读出时缺省按 180。 */
  documentReminderDays: z.union([z.literal(90), z.literal(180), z.literal(365)]).optional(),
  backupReminderEnabled: z.boolean(),
  /** U6：备份提醒频率（天），7、30 或 90；读出时缺省或不合法按 30（存储层规范化）。 */
  backupReminderFrequencyDays: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional(),
  lastBackupAt: DateTimeSchema.nullable(),
  /** U6：最近一次打开备份提醒开关的时间；关闭开关时清空。 */
  backupReminderEnabledAt: DateTimeSchema.optional(),
  /** U6：最近一次关闭总览上备份提醒的时间；关闭开关时清空。 */
  backupReminderDismissedAt: DateTimeSchema.optional(),
  onboardingCompleted: z.boolean(),
  schemaVersion: z.number().int().min(1),
});
export type LocalSettings = z.infer<typeof LocalSettingsSchema>;

/** C5 update 可以修改的字段（id 和 schemaVersion 由存储层维护）。 */
export const LocalSettingsInputSchema = LocalSettingsSchema.omit({ id: true, schemaVersion: true });
export type LocalSettingsInput = z.infer<typeof LocalSettingsInputSchema>;

export const LocalSettingsPatchSchema = LocalSettingsInputSchema.partial().strict();

export interface TripWithParticipations {
  readonly trip: Trip;
  readonly participations: ReadonlyArray<TripParticipation>;
}

/** listTrips 的一项：一次出行带它的全部参与记录，以及满足过滤条件的那些参与记录的 id（U3）。 */
export interface TripListItem extends TripWithParticipations {
  readonly matchedParticipationIds: ReadonlyArray<string>;
}
