import { z } from 'zod';
import { IdSchema, IsoDateSchema, type Id, type IsoDate, type Result } from './common';
import type {
  AssumptionCode,
  PlannedTripWithParticipations,
  ScenarioWithPlannedTrips,
  TripWithParticipations,
} from './entities';
import {
  PersonFactsSnapshotSchema,
  PlannedParticipationInputSchema,
  type EvaluationStatus,
  type MissingInfo,
  type RuleId,
  type TripParticipantInput,
} from './inputs';

/**
 * U5 规划的契约（C4）：计划行程的写入输入、对比和搜索的结果形状、规划计算的输入，
 * 以及规划存储接口。规划计算是纯函数（packages/domain/src/engine/planner.ts）。
 */

/** 一个人在计划里的日期（写入用，形状在这里，日期规则在存储层按字段给出细分代码）。 */
export const PlannedTripParticipantInputSchema = z.object({
  profileId: IdSchema,
  plannedDepartureDate: z.string(),
  plannedReturnDate: z.string(),
});
export type PlannedTripParticipantInput = z.infer<typeof PlannedTripParticipantInputSchema>;

/** 保存计划行程：id 存在表示编辑。目的地沿用 U3 的国家代码。 */
export const PlannedTripInputSchema = z.object({
  id: IdSchema.optional(),
  purpose: z.string().optional(),
  destinations: z.array(z.string()).optional(),
  notes: z.string().optional(),
  participants: z.array(PlannedTripParticipantInputSchema),
});
export type PlannedTripInput = z.infer<typeof PlannedTripInputSchema>;

/** 一个计划行程最多这么多条（新建时在事务里检查；编辑不受限）。 */
export const MAX_PLANNED_TRIPS = 200;
/** 一次对比最多勾选的计划数。 */
export const MAX_SELECTED_PLANS = 10;
/** 一次对比最多的评估日期数。 */
export const MAX_EVALUATION_DATES = 3;
/** 最早达标日期的搜索和最晚返回日期的上限（年）。 */
export const PLANNER_SEARCH_YEARS = 5;

export const PlanScenarioInputSchema = z.object({
  /** 这个人的计算输入快照（只含实际出行）。 */
  snapshot: PersonFactsSnapshotSchema,
  /** 所选计划里的参与记录；只取 profileId 等于快照主人的那些。 */
  planned: z.array(PlannedParticipationInputSchema),
  /** 记录到哪天为止（今天的前一天）；"今天"是它的后一天。 */
  knownThrough: IsoDateSchema,
  /** 评估日期，最多三个，不重复；第一个用于最晚返回日期。 */
  evaluationDates: z.array(IsoDateSchema).min(1).max(MAX_EVALUATION_DATES),
  /** 勾选了几条计划（所有人合计）；省略时按这个人的参与记录数。最晚返回日期只在 1 条时计算。 */
  selectedPlanCount: z.number().int().min(0).optional(),
});
export type PlanScenarioInput = z.infer<typeof PlanScenarioInputSchema>;

export type PlanWarning = 'SELECTED_PLANS_OVERLAP';

/** 对比里一列（"不出行"或"出行"）的结果；只有状态和数量，不带完整说明。 */
export interface PlanColumn {
  readonly status: EvaluationStatus;
  readonly counts: {
    /** 入籍结果可以是 .5。 */
    readonly confirmedDays: number;
    readonly unknownDays: number;
    readonly targetDays: number;
    readonly remainingDays?: number;
  } | null;
}

export interface PlanComparisonCell {
  readonly ruleId: RuleId;
  readonly evaluationDate: IsoDate;
  /** 不带计划。 */
  readonly withoutTrip: PlanColumn;
  /** 带上所选计划里这个人的参与记录。 */
  readonly withTrip: PlanColumn;
  /**
   * "出行"的已计入天数减"不出行"的已计入天数；任一列是需要确认或暂时无法计算时为 null
   * （不显示天数，FR10.3）。
   */
  readonly deltaDays: number | null;
  /** 评估日期不晚于这个人在所选计划里最早的离开日期：计划不影响结果。 */
  readonly beforePlanStart: boolean;
}

export interface PlanComparison {
  readonly profileId: Id;
  /** 按评估日期的传入顺序，每个日期里先 PR 后入籍。 */
  readonly cells: ReadonlyArray<PlanComparisonCell>;
  readonly warnings: ReadonlyArray<PlanWarning>;
  readonly assumptions: ReadonlyArray<AssumptionCode>;
}

export type SearchFailureReason =
  'INCOMPLETE_INFO' | 'NOT_REACHABLE_WITHIN_5_YEARS' | 'NOT_APPLICABLE';

/** NOT_APPLICABLE 的具体原因，界面据此选文案。 */
export type SearchNotApplicableCause =
  'MULTIPLE_PLANS' | 'NOT_IN_PLAN' | 'EVALUATION_BEFORE_DEPARTURE' | 'RULE_NOT_APPLICABLE';

export type SearchOutcome =
  | {
      readonly ruleId: RuleId;
      readonly found: true;
      readonly date: IsoDate;
      /** 最早达标：明天就已达标（不显示日期）。 */
      readonly alreadyMet: boolean;
      /** 最晚返回：直到评估日期前一天回来都仍可接受。 */
      readonly reachesEvaluationDate: boolean;
      readonly acceptedStatus: EvaluationStatus;
      readonly assumptions: ReadonlyArray<AssumptionCode>;
    }
  | {
      readonly ruleId: RuleId;
      readonly found: false;
      readonly reason: SearchFailureReason;
      readonly cause?: SearchNotApplicableCause;
      readonly blockingDate?: IsoDate;
      readonly missingInfo?: ReadonlyArray<MissingInfo>;
    };

/** 规划入口对一个人的结果（逐人出结果）。 */
export interface PersonPlanResult {
  readonly profileId: Id;
  readonly comparison: PlanComparison;
  /** 先 PR 后入籍。 */
  readonly earliestMet: ReadonlyArray<SearchOutcome>;
  /** 先 PR 后入籍；只在正好勾选一条计划时有结果，否则 NOT_APPLICABLE。 */
  readonly latestReturn: ReadonlyArray<SearchOutcome>;
}

/** 契约 C4 规划存储接口。 */
export interface PlannerRepository {
  /** 新建或更新（有 id 为更新）；内部取得默认情景。 */
  savePlannedTrip(input: PlannedTripInput): Promise<Result<PlannedTripWithParticipations>>;
  deletePlannedTrip(id: Id): Promise<Result<void>>;
  /** 读出宽松：解析失败的行跳过并计数，由界面层记录错误代码。 */
  listPlannedTrips(): Promise<{
    items: PlannedTripWithParticipations[];
    skipped: number;
  }>;
  listScenarios(): Promise<ScenarioWithPlannedTrips[]>;
  deleteScenario(id: Id): Promise<Result<void>>;
  /** 一个事务：新建实际出行、把计划标为已转换、删除没勾选的人的参与记录。 */
  convertToActual(
    plannedTripId: Id,
    participants: TripParticipantInput[],
  ): Promise<Result<TripWithParticipations>>;
}
