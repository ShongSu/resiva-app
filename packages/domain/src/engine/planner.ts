import {
  addDays,
  compareIsoDate,
  fromDayNumber,
  sameDayYearsAfter,
  sameDayYearsBefore,
  toDayNumber,
  type DayNumber,
  type IsoDate,
} from '../calendar';
import {
  CITIZENSHIP_RULE_ID,
  PLANNER_SEARCH_YEARS,
  PlanScenarioInputSchema,
  err,
  ok,
  shapeIssues,
  type EvaluationInput,
  type EvaluationStatus,
  type MissingInfo,
  type PersonPlanResult,
  type PlanColumn,
  type PlanComparison,
  type PlanComparisonCell,
  type PlanScenarioInput,
  type PlanWarning,
  type PlannedParticipationInput,
  type Result,
  type RuleId,
  type SearchNotApplicableCause,
  type SearchOutcome,
} from '../contracts';
import { evaluateCitizenshipValidated } from './citizenshipResidency';
import { plannedIntervals } from './days';
import type { DayInterval } from './intervals';
import { evaluatePrValidated } from './prResidency';
import {
  PLANNER_RULE_IDS,
  PrefixSums,
  buildRuleContext,
  classifyDays,
  evaluateFast,
  withForcedRange,
  type RuleContext,
  type SumFn,
} from './projection';

/**
 * 规划计算（functional-spec 第 5、6 节；performance-design 2）：对比、最早达标日期、最晚返回日期。
 * 全部是纯函数：不读系统日期（`knownThrough` 由调用方给），不修改输入，不依赖输入数组的顺序。
 * 入口 `planScenario` 只校验一次输入；其余函数接收已经准备好的 `PlanContext`。
 */

const OUTSIDE_PLAN: PlanComparison['assumptions'] = ['OUTSIDE_PLAN_IN_CANADA'];

const ACCEPTED_STATUSES: ReadonlyArray<EvaluationStatus> = [
  'met',
  'met-with-unconfirmed',
  'first-five-years-achievable',
];

const isUndecidable = (status: EvaluationStatus): boolean =>
  status === 'needs-review' || status === 'cannot-calculate';

/** 已经校验过的一个人的规划上下文：一次分类、两套前缀和。 */
export interface PlanContext {
  readonly input: PlanScenarioInput;
  readonly profileId: string;
  /** 今天：knownThrough 的后一天。 */
  readonly today: IsoDate;
  /** 这个人在所选计划里的参与记录（按离开、返回日期排序）。 */
  readonly mine: ReadonlyArray<PlannedParticipationInput>;
  readonly evaluationDates: ReadonlyArray<IsoDate>;
  readonly selectedPlanCount: number;
  readonly hasOngoingTrip: boolean;
  readonly ruleContext: RuleContext;
  /** "不出行"：投影口径，不带计划。 */
  readonly baseline: SumFn;
  /** "出行"：同一份分类结果上屏蔽计划的整天在外日子。 */
  readonly plan: SumFn;
  readonly forced: ReadonlyArray<DayInterval>;
}

function minIso(dates: ReadonlyArray<IsoDate>): IsoDate {
  return dates.reduce((a, b) => (compareIsoDate(a, b) <= 0 ? a : b));
}
function maxIso(dates: ReadonlyArray<IsoDate>): IsoDate {
  return dates.reduce((a, b) => (compareIsoDate(a, b) >= 0 ? a : b));
}

/** 准备上下文：输入必须已经通过 `PlanScenarioInputSchema`。 */
export function preparePlan(input: PlanScenarioInput): PlanContext {
  const { snapshot, knownThrough } = input;
  const profileId = snapshot.profile.id;
  const today = addDays(knownThrough, 1);
  const evaluationDates = [...new Set(input.evaluationDates)];
  const mine = input.planned
    .filter((participation) => participation.profileId === profileId)
    .slice()
    .sort(
      (a, b) =>
        compareIsoDate(a.plannedDepartureDate, b.plannedDepartureDate) ||
        compareIsoDate(a.plannedReturnDate, b.plannedReturnDate),
    );
  const tomorrow = addDays(today, 1);
  const searchLast = sameDayYearsAfter(today, PLANNER_SEARCH_YEARS);
  // 分类范围覆盖所有评估日期的窗口和最早达标搜索的全部候选日期；多留几天余量。
  const from = toDayNumber(sameDayYearsBefore(minIso([...evaluationDates, tomorrow]), 5)) - 3;
  const to = toDayNumber(maxIso([...evaluationDates, searchLast])) - 1;
  const days = classifyDays(snapshot, knownThrough, from, to);
  const forced = plannedIntervals(snapshot, mine);
  return {
    input,
    profileId,
    today,
    mine,
    evaluationDates,
    selectedPlanCount: input.selectedPlanCount ?? mine.length,
    hasOngoingTrip: snapshot.participations.some(
      (participation) => participation.returnDate === null,
    ),
    ruleContext: buildRuleContext(snapshot),
    baseline: new PrefixSums(days).sum,
    plan: new PrefixSums(days, forced).sum,
    forced,
  };
}

function hasSelectedPlansOverlap(forced: ReadonlyArray<PlannedParticipationInput>): boolean {
  const ranges = forced
    .map((participation) => ({
      start: toDayNumber(participation.plannedDepartureDate) + 1,
      end: toDayNumber(participation.plannedReturnDate) - 1,
    }))
    .filter((range) => range.end >= range.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  let maxEnd = Number.NEGATIVE_INFINITY;
  for (const range of ranges) {
    if (range.start <= maxEnd) return true;
    maxEnd = Math.max(maxEnd, range.end);
  }
  return false;
}

function deltaOf(without: PlanColumn, withTrip: PlanColumn): number | null {
  if (isUndecidable(without.status) || isUndecidable(withTrip.status)) return null;
  if (without.counts === null || withTrip.counts === null) return null;
  return withTrip.counts.confirmedDays - without.counts.confirmedDays;
}

/** 每个评估日期、每条规则，"不出行"和"出行"两列和差值（每个日期都重新计算窗口，FR13.2）。 */
export function comparePlan(context: PlanContext): PlanComparison {
  const earliestDeparture = context.mine[0]?.plannedDepartureDate;
  const cells: PlanComparisonCell[] = [];
  for (const evaluationDate of context.evaluationDates) {
    for (const ruleId of PLANNER_RULE_IDS) {
      const withoutTrip = evaluateFast(
        ruleId,
        context.ruleContext,
        context.baseline,
        evaluationDate,
      );
      const withTrip = evaluateFast(ruleId, context.ruleContext, context.plan, evaluationDate);
      cells.push({
        ruleId,
        evaluationDate,
        withoutTrip,
        withTrip,
        deltaDays: deltaOf(withoutTrip, withTrip),
        beforePlanStart:
          earliestDeparture !== undefined && compareIsoDate(evaluationDate, earliestDeparture) <= 0,
      });
    }
  }
  const warnings: PlanWarning[] = hasSelectedPlansOverlap(context.mine)
    ? ['SELECTED_PLANS_OVERLAP']
    : [];
  return { profileId: context.profileId, cells, warnings, assumptions: OUTSIDE_PLAN };
}

/**
 * 某一格的缺失信息：对这一格做一次完整计算（不重复校验输入）。
 * 只在用户展开这一格、或搜索停在这一天需要原因时才调用。
 */
export function missingInfoForCell(
  context: PlanContext,
  ruleId: RuleId,
  column: 'baseline' | 'plan',
  evaluationDate: IsoDate,
): MissingInfo[] {
  const input: EvaluationInput = {
    snapshot: context.input.snapshot,
    evaluationDate,
    knownThrough: context.input.knownThrough,
    options: {
      projection: true,
      ...(column === 'plan' ? { planned: context.mine.slice() } : {}),
    },
  };
  const evaluation =
    ruleId === CITIZENSHIP_RULE_ID
      ? evaluateCitizenshipValidated(input)
      : evaluatePrValidated(input);
  const info: MissingInfo[] = [...evaluation.missingInfo];
  if (
    evaluation.status === 'needs-review' &&
    context.hasOngoingTrip &&
    compareIsoDate(evaluation.window.to, context.input.knownThrough) > 0
  ) {
    info.push({ code: 'ONGOING_TRIP_UNRESOLVED', profileId: context.profileId, section: 'trips' });
  }
  return info;
}

/** 最早达标日期：带上所选计划，从明天起逐日找，最多到今天后五年（functional-spec 6.1）。 */
export function findEarliestMetDate(context: PlanContext, ruleId: RuleId): SearchOutcome {
  const first = toDayNumber(addDays(context.today, 1));
  const last = toDayNumber(sameDayYearsAfter(context.today, PLANNER_SEARCH_YEARS));
  for (let day = first; day <= last; day += 1) {
    const evaluationDate = fromDayNumber(day);
    const { status } = evaluateFast(ruleId, context.ruleContext, context.plan, evaluationDate);
    if (status === 'met' || status === 'met-with-unconfirmed') {
      return {
        ruleId,
        found: true,
        date: evaluationDate,
        alreadyMet: day === first,
        reachesEvaluationDate: false,
        acceptedStatus: status,
        assumptions: OUTSIDE_PLAN,
      };
    }
    if (isUndecidable(status)) {
      return {
        ruleId,
        found: false,
        reason: 'INCOMPLETE_INFO',
        blockingDate: evaluationDate,
        missingInfo: missingInfoForCell(context, ruleId, 'plan', evaluationDate),
      };
    }
  }
  return { ruleId, found: false, reason: 'NOT_REACHABLE_WITHIN_5_YEARS' };
}

function notApplicable(ruleId: RuleId, cause: SearchNotApplicableCause): SearchOutcome {
  return { ruleId, found: false, reason: 'NOT_APPLICABLE', cause };
}

/**
 * 最晚返回日期：只在正好勾选一条计划时计算；离开日期不变，按第一个评估日期找出结果仍可接受的
 * 最晚返回日期（functional-spec 6.2）。在外天数越多结果只会越差，所以对返回日期二分。
 */
export function findLatestReturnDate(context: PlanContext, ruleId: RuleId): SearchOutcome {
  if (context.selectedPlanCount !== 1) return notApplicable(ruleId, 'MULTIPLE_PLANS');
  const participation = context.mine[0];
  if (context.mine.length !== 1 || participation === undefined) {
    return notApplicable(ruleId, 'NOT_IN_PLAN');
  }
  const evaluationDate = context.evaluationDates[0] as IsoDate;
  const departure = participation.plannedDepartureDate;
  if (compareIsoDate(evaluationDate, departure) <= 0) {
    return notApplicable(ruleId, 'EVALUATION_BEFORE_DEPARTURE');
  }
  const departureDay = toDayNumber(departure);
  const evaluationDay = toDayNumber(evaluationDate);
  const maxReturnDay = Math.min(
    evaluationDay - 1,
    toDayNumber(sameDayYearsAfter(departure, PLANNER_SEARCH_YEARS)),
  );
  const evaluateReturn = (returnDay: DayNumber): PlanColumn =>
    evaluateFast(
      ruleId,
      context.ruleContext,
      withForcedRange(context.baseline, { start: departureDay + 1, end: returnDay - 1 }),
      evaluationDate,
    );
  const accepted = (returnDay: DayNumber): boolean =>
    ACCEPTED_STATUSES.includes(evaluateReturn(returnDay).status);

  const shortest = evaluateReturn(departureDay);
  if (shortest.status === 'not-applicable') return notApplicable(ruleId, 'RULE_NOT_APPLICABLE');
  if (isUndecidable(shortest.status)) {
    return {
      ruleId,
      found: false,
      reason: 'INCOMPLETE_INFO',
      blockingDate: evaluationDate,
      missingInfo: missingInfoForCell(context, ruleId, 'baseline', evaluationDate),
    };
  }
  if (!ACCEPTED_STATUSES.includes(shortest.status)) {
    return { ruleId, found: false, reason: 'NOT_REACHABLE_WITHIN_5_YEARS' };
  }
  let low = departureDay;
  if (accepted(maxReturnDay)) {
    low = maxReturnDay;
  } else {
    let high = maxReturnDay;
    while (high - low > 1) {
      const middle = low + Math.floor((high - low) / 2);
      if (accepted(middle)) low = middle;
      else high = middle;
    }
  }
  return {
    ruleId,
    found: true,
    date: fromDayNumber(low),
    alreadyMet: false,
    reachesEvaluationDate: low === evaluationDay - 1,
    acceptedStatus: evaluateReturn(low).status,
    assumptions: OUTSIDE_PLAN,
  };
}

/**
 * 规划入口（契约 C4）：对一个人给出对比、最早达标日期和最晚返回日期。
 * 输入只在这里校验一次；输入没通过时返回 VALIDATION_FAILED，不抛异常。
 */
export function planScenario(input: PlanScenarioInput): Result<PersonPlanResult> {
  const parsed = PlanScenarioInputSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION_FAILED', shapeIssues(parsed.error, input));
  }
  const context = preparePlan(parsed.data);
  return ok({
    profileId: context.profileId,
    comparison: comparePlan(context),
    earliestMet: PLANNER_RULE_IDS.map((ruleId) => findEarliestMetDate(context, ruleId)),
    latestReturn: PLANNER_RULE_IDS.map((ruleId) => findLatestReturnDate(context, ruleId)),
  });
}
