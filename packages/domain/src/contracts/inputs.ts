import { z } from 'zod';
import { IdSchema, IsoDateSchema, type Id, type IsoDate, type Issue } from './common';
import {
  ApplicationKindSchema,
  ApplicationStatusSchema,
  type AssumptionCode,
  CertaintySchema,
  CountryCodeSchema,
  CoveragePeriodSchema,
  DocumentMetadataSchema,
  DocumentTypeSchema,
  ExceptionCategorySchema,
  ExclusionPeriodSchema,
  ExclusionTypeSchema,
  PersonProfileSchema,
  RuleExceptionSchema,
  StatusPeriodSchema,
  StatusTypeSchema,
} from './entities';

/**
 * 接口输入的"形状"结构。日期是否存在、是否晚于今天、先后顺序等规则
 * 在 validation.ts 里按字段给出细分代码（functional-spec 第 6 节）。
 */

const OptionalText = (max: number) => z.string().max(max).optional();

export const PersonInputSchema = z.object({
  nickname: z.string(),
  homeCountry: CountryCodeSchema,
  trackingStartDate: z.string(),
  birthDate: z.string().optional(),
  displayColor: OptionalText(32),
  nationality: OptionalText(80),
  notes: OptionalText(2000),
});
export type PersonInput = z.infer<typeof PersonInputSchema>;

export const CreatePersonWithInitialFactsInputSchema = z.object({
  person: PersonInputSchema,
  prStartDate: z.string().optional(),
  coverageFromTrackingStart: z.boolean(),
});
export type CreatePersonWithInitialFactsInput = z.infer<
  typeof CreatePersonWithInitialFactsInputSchema
>;

export const StatusPeriodInputSchema = z.object({
  id: IdSchema.optional(),
  profileId: IdSchema,
  country: CountryCodeSchema,
  statusType: StatusTypeSchema,
  startDate: z.string(),
  endDate: z.string().nullable(),
  certainty: CertaintySchema.optional(),
  notes: z.string().optional(),
});
export type StatusPeriodInput = z.infer<typeof StatusPeriodInputSchema>;

/** U2：PR 境外例外。ruleId 和 reviewState 由存储层固定，不由调用方传入。 */
export const RuleExceptionInputSchema = z.object({
  id: IdSchema.optional(),
  profileId: IdSchema,
  category: ExceptionCategorySchema,
  startDate: z.string(),
  endDate: z.string().nullable(),
  evidenceNote: z.string().optional(),
});
export type RuleExceptionInput = z.infer<typeof RuleExceptionInputSchema>;

export const ExclusionPeriodInputSchema = z.object({
  id: IdSchema.optional(),
  profileId: IdSchema,
  exclusionType: ExclusionTypeSchema,
  startDate: z.string(),
  endDate: z.string().nullable(),
  notes: z.string().optional(),
});
export type ExclusionPeriodInput = z.infer<typeof ExclusionPeriodInputSchema>;

export const DocumentInputSchema = z.object({
  id: IdSchema.optional(),
  profileId: IdSchema,
  documentType: DocumentTypeSchema,
  expiryDate: z.string(),
  nickname: z.string().optional(),
});
export type DocumentInput = z.infer<typeof DocumentInputSchema>;

/**
 * 申请的写入输入。steps 的顺序就是加入顺序：校验通过后 position 按下标写入，
 * 调用方传来的 position 不采用。新增时没有 id、createdAt、updatedAt（存储层写入）。
 */
export const ApplicationStepInputSchema = z.object({
  presetKey: z.string().optional(),
  customName: z.string().optional(),
  date: z.string(),
  position: z.number().optional(),
});
export type ApplicationStepInput = z.infer<typeof ApplicationStepInputSchema>;

export const ApplicationInputSchema = z.object({
  id: IdSchema.optional(),
  profileId: IdSchema,
  kind: ApplicationKindSchema,
  otherName: z.string().optional(),
  status: ApplicationStatusSchema,
  endDate: z.string().nullable().optional(),
  steps: z.array(ApplicationStepInputSchema),
  notes: z.string().optional(),
});
export type ApplicationInput = z.infer<typeof ApplicationInputSchema>;

export const SPECIAL_RECORD_KINDS = ['rule-exception', 'exclusion-period', 'document'] as const;
export type SpecialRecordKind = (typeof SPECIAL_RECORD_KINDS)[number];

/** previewDeletePerson / deletePerson 返回的各类数量（functional-spec 第 5 节）。 */
export interface DeletePersonSummary {
  readonly statusPeriods: number;
  readonly coveragePeriods: number;
  readonly ruleExceptions: number;
  readonly exclusionPeriods: number;
  readonly documents: number;
  /** 第 5 版：此人的申请数（步骤跟着申请一起删除，不单独计数）。 */
  readonly applications: number;
  readonly participations: number;
  readonly tripsRemoved: number;
  /** U5：此人的计划参与记录数，和因此被删除的空计划数。 */
  readonly plannedParticipations: number;
  readonly plannedTripsRemoved: number;
}

export const CoveragePeriodInputSchema = z.object({
  id: IdSchema.optional(),
  profileId: IdSchema,
  startDate: z.string(),
  endDate: z.string().nullable(),
  initialLocation: CountryCodeSchema,
  completenessAttested: z.boolean(),
  notes: OptionalText(2000),
});
export type CoveragePeriodInput = z.infer<typeof CoveragePeriodInputSchema>;

/** U3：returnDate 为 null 表示进行中（V2）；ongoing 由存储层据此写入，调用方不单独传。 */
export const TripParticipantInputSchema = z.object({
  profileId: IdSchema,
  departureDate: z.string(),
  returnDate: z.string().nullable(),
});
export type TripParticipantInput = z.infer<typeof TripParticipantInputSchema>;

/**
 * 写用的出行输入（functional-spec 第 2、3 节）。形状在这里，长度（TOO_LONG）、
 * 国家代码是否有效和是否重复（INVALID、DUPLICATE）在 validation.ts 里按字段给出细分代码。
 * 读出时用 entities.ts 的 TripSchema，目的地接受旧的自由文本（最长 120 字符）。
 */
export const TripInputSchema = z.object({
  purpose: z.string().optional(),
  destinations: z.array(z.string()).optional(),
  notes: z.string().optional(),
  participants: z.array(TripParticipantInputSchema),
});
export type TripInput = z.infer<typeof TripInputSchema>;

/** 一个人在一次出行里的日期；returnDate 为 null 表示进行中。 */
export interface TripDateRange {
  readonly departureDate: IsoDate;
  readonly returnDate: IsoDate | null;
}

/** 整次出行共同的内容。 */
export interface TripCommonFields {
  readonly purpose?: string;
  readonly destinations?: string[];
  readonly notes?: string;
}

export type TripChangeScope = 'this-person' | 'all-participants';

/** 改动的公共部分：basis 是界面打开编辑或删除时读到的出行内容指纹（computeTripBasis）。 */
interface TripChangeBase {
  readonly tripId: Id;
  /** 发起操作的这一行所属的人。 */
  readonly profileId: Id;
  readonly basis: string;
}

export interface TripUpdateThisPerson extends TripChangeBase {
  readonly kind: 'update';
  readonly scope: 'this-person';
  readonly dates: TripDateRange;
}

export interface TripUpdateAllParticipants extends TripChangeBase {
  readonly kind: 'update';
  readonly scope: 'all-participants';
  /** 修改后的共同内容（完整替换）。 */
  readonly common: TripCommonFields;
  /** 修改后的同行人名单（V3：不能为空）。 */
  readonly participantIds: Id[];
  /** 打开编辑时算出的原共用日期（computeOriginalShared）。 */
  readonly originalShared: TripDateRange;
  /** 表单上的新共用日期。 */
  readonly newShared: TripDateRange;
  /** 单独日期，每人一组。 */
  readonly overrides: Array<{ profileId: Id } & TripDateRange>;
}

export interface TripDelete extends TripChangeBase {
  readonly kind: 'delete';
  readonly scope: TripChangeScope;
}

/** 出行改动（契约 C1，U3 拆分为三种形状）。 */
export type TripChange = TripUpdateThisPerson | TripUpdateAllParticipants | TripDelete;

export type TripStatusFilter = 'completed' | 'ongoing';

/** listTrips 的过滤条件（WF4 第 4 步）；每个条件都作用于参与记录这一行。 */
export interface TripFilter {
  /** 'all' 或不传：全部家人（包括已归档的人）。 */
  readonly profileId?: Id | 'all';
  /** 参与记录的离开到返回日期（进行中算到"今天"）与此区间有重叠；from、to 都可省略。 */
  readonly period?: { readonly from?: IsoDate; readonly to?: IsoDate };
  /** 所属出行的目的地里包含这个国家代码。 */
  readonly country?: string;
  readonly status?: TripStatusFilter;
}

export type TripUnchangedReason = 'individually-set' | 'not-affected';

/** previewTripChange 的结果（functional-spec 第 5 节）。 */
export type TripChangePreview =
  | {
      readonly kind: 'update';
      readonly changed: ReadonlyArray<{
        readonly profileId: Id;
        readonly from: TripDateRange;
        readonly to: TripDateRange;
      }>;
      readonly unchanged: ReadonlyArray<{
        readonly profileId: Id;
        readonly reason: TripUnchangedReason;
      }>;
      readonly added: ReadonlyArray<{ readonly profileId: Id } & TripDateRange>;
      readonly removed: ReadonlyArray<{ readonly profileId: Id }>;
      readonly commonChanged: boolean;
      /** 与 applyTripChange 失败时返回的 issues 是同一个列表。 */
      readonly conflicts: ReadonlyArray<Issue>;
    }
  | {
      readonly kind: 'delete';
      readonly removed: ReadonlyArray<{ readonly profileId: Id }>;
      readonly kept: ReadonlyArray<{ readonly profileId: Id }>;
      readonly tripDeleted: boolean;
    };

/** 计算输入快照（C1 输出，C2 输入）。只含实际出行，不含计划。 */
export const SnapshotParticipationSchema = z.object({
  tripId: IdSchema,
  participationId: IdSchema,
  departureDate: IsoDateSchema,
  returnDate: IsoDateSchema.nullable(),
  ongoing: z.boolean(),
});
export type SnapshotParticipation = z.infer<typeof SnapshotParticipationSchema>;

export const PersonFactsSnapshotSchema = z.object({
  profile: PersonProfileSchema,
  statusPeriods: z.array(StatusPeriodSchema),
  coveragePeriods: z.array(CoveragePeriodSchema),
  participations: z.array(SnapshotParticipationSchema),
  /** U2 起：计算用不到，U4 使用。 */
  ruleExceptions: z.array(RuleExceptionSchema),
  exclusionPeriods: z.array(ExclusionPeriodSchema),
  documents: z.array(DocumentMetadataSchema),
});
export type PersonFactsSnapshot = z.infer<typeof PersonFactsSnapshotSchema>;

/**
 * U5：一个人在一条计划里的日期（C2 `options.planned` 和规划计算的输入）。
 * 返回日期不早于离开日期；整天在外的日子是两者之间的日子。
 */
export const PlannedParticipationInputSchema = z
  .object({
    profileId: IdSchema,
    plannedDepartureDate: IsoDateSchema,
    plannedReturnDate: IsoDateSchema,
  })
  .refine((value) => value.plannedReturnDate >= value.plannedDepartureDate, {
    path: ['plannedReturnDate'],
    message: 'RETURN_BEFORE_DEPARTURE',
  });
export type PlannedParticipationInput = z.infer<typeof PlannedParticipationInputSchema>;

export const EvaluationInputSchema = z
  .object({
    snapshot: PersonFactsSnapshotSchema,
    evaluationDate: IsoDateSchema,
    /**
     * U4：调用方告诉引擎"记录到哪天为止"（通常是今天的前一天）。大于它的日子一律按未知处理；
     * 没传时不裁剪（保持 U1 的行为）。引擎是纯函数，自己不读系统日期。
     */
    knownThrough: IsoDateSchema.optional(),
    ruleVersion: z.string().optional(),
    options: z
      .object({
        citizenshipSafetyMarginDays: z.number().int().min(0).optional(),
        /**
         * U5：晚于 knownThrough 的日子按"计划之外在加拿大"计算（有进行中的出行时仍按未知）。
         * 必须同时传 knownThrough：投影的分界只有它一个。
         */
        projection: z.literal(true).optional(),
        /** U5：计划行程；只取 profileId 等于快照主人的那些，计划的整天在外日子标为 planned。 */
        planned: z.array(PlannedParticipationInputSchema).optional(),
      })
      .optional(),
  })
  .refine((value) => value.options?.projection !== true || value.knownThrough !== undefined, {
    path: ['options', 'projection'],
    message: 'PROJECTION_REQUIRES_KNOWN_THROUGH',
  });
export type EvaluationInput = z.infer<typeof EvaluationInputSchema>;

export const RULE_IDS = ['CA_PR_RESIDENCY', 'CA_CITIZENSHIP_PRESENCE'] as const;
export type RuleId = (typeof RULE_IDS)[number];

export const EVALUATION_STATUSES = [
  'met',
  'met-with-unconfirmed',
  'below-target',
  'first-five-years-achievable',
  'first-five-years-at-risk',
  'needs-review',
  'not-applicable',
  'cannot-calculate',
] as const;
export type EvaluationStatus = (typeof EVALUATION_STATUSES)[number];

export type MissingInfoCode =
  | 'PR_START_DATE_MISSING'
  | 'COVERAGE_GAP'
  | 'STATUS_GAP'
  | 'ONGOING_TRIP_UNRESOLVED'
  | 'COMPLEX_CASE';

export type MissingInfoSection = 'status' | 'coverage' | 'trips' | 'special';

export interface DateRange {
  readonly from: IsoDate;
  readonly to: IsoDate;
}

export interface MissingInfo {
  readonly code: MissingInfoCode;
  readonly profileId: Id;
  readonly section: MissingInfoSection;
  readonly range?: DateRange;
}

/** U4：入籍结果的半天明细（内部全是整数半天）。 */
export interface CitizenshipCounts {
  /** PR 期间的半天数（每天 2 个）。 */
  readonly prHalfDays: number;
  /** PR 之前的半天数，已按 730 封顶。 */
  readonly preprHalfDays: number;
  /** PR 之前的半天数，封顶前。 */
  readonly preprRawHalfDays: number;
  /** 所有未知日子都变成已确认时的合计半天数（PR 之前部分同样封顶）。 */
  readonly bestCaseHalfDays: number;
  /** 落在入籍排除期内、被扣除的天数。 */
  readonly excludedDays: number;
}

export interface EvaluationCounts {
  /** 入籍结果里可以是 .5（半天换算）。 */
  readonly confirmedDays: number;
  readonly unknownDays: number;
  readonly targetDays: number;
  /** 新增可选字段：首五年时，从评估日到首五年截止日的天数（首尾都计入）。 */
  readonly remainingDays?: number;
  /** U4 新增可选字段：只有入籍结果带。 */
  readonly citizenship?: CitizenshipCounts;
}

export interface EvaluationExplanation {
  readonly countedRanges: ReadonlyArray<DateRange>;
  readonly excludedRanges: ReadonlyArray<DateRange & { readonly reason: string }>;
  readonly unknownRanges: ReadonlyArray<DateRange>;
  readonly assumptions: ReadonlyArray<AssumptionCode>;
  readonly sourceRefs: ReadonlyArray<string>;
  /** 新增可选字段：首五年截止日。 */
  readonly firstFiveYearsEnd?: IsoDate;
  /** U4 新增可选字段：被计入的日子里，身份区间可信度为"估计"的部分。 */
  readonly estimatedRanges?: ReadonlyArray<DateRange>;
}

/** 契约 C2 RuleEvaluation。结果里没有 isEligible、eligible、qualified（FR10.5）。 */
export interface RuleEvaluation {
  readonly ruleId: RuleId;
  readonly ruleVersion: string;
  readonly evaluationDate: IsoDate;
  readonly status: EvaluationStatus;
  readonly counts: EvaluationCounts | null;
  readonly window: DateRange;
  readonly missingInfo: ReadonlyArray<MissingInfo>;
  readonly conditionalWithExceptions: { readonly creditedDays: number } | null;
  readonly explanation: EvaluationExplanation;
}

export const FORBIDDEN_RESULT_FIELDS = ['isEligible', 'eligible', 'qualified'] as const;

export interface RuleDefinition {
  readonly ruleId: RuleId;
  readonly jurisdiction: 'CA';
  readonly version: string;
  readonly effectiveFrom?: IsoDate;
  readonly effectiveTo?: IsoDate;
  readonly sourceLinks: ReadonlyArray<string>;
  /** U4：卡片上的单条官方指引链接（PR 规则指向"理解 PR 身份"页）。 */
  readonly guidanceLinks?: { readonly prStatus: string };
  readonly reviewedOn: IsoDate;
  readonly boundaryStatus: 'pending' | 'verified';
}

export type DailyState = 'in-canada' | 'full-day-abroad' | 'unknown' | 'planned';
export type QualifyingStatus = 'permanent-resident' | 'temporary' | 'protected-person' | 'none';

export interface DailyStatus {
  readonly date: IsoDate;
  readonly state: DailyState;
  readonly qualifyingStatus: QualifyingStatus;
}
