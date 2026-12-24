import {
  CITIZENSHIP_RULE_ID,
  PlanScenarioInputSchema,
  evaluateCitizenshipResidency,
  evaluatePrResidency,
  planScenario,
  preparePlan,
  type PersonFactsSnapshot,
  type PersonPlanResult,
  type PlanColumn,
  type PlanContext,
  type PlanScenarioInput,
  type PlannedParticipationInput,
  type RuleId,
} from '../src';

/** 规格的共同前提：今天 2026-06-01，knownThrough 2026-05-31（functional-spec 第 11 节）。 */
export const TODAY = '2026-06-01';
export const KNOWN_THROUGH = '2026-05-31';
export const PR_RULE: RuleId = 'CA_PR_RESIDENCY';
export const CIT_RULE: RuleId = CITIZENSHIP_RULE_ID;

/** 一个人在一条计划里的日期。 */
export function plannedFor(
  snapshot: PersonFactsSnapshot,
  departure: string,
  returnDate: string,
): PlannedParticipationInput {
  return {
    profileId: snapshot.profile.id,
    plannedDepartureDate: departure,
    plannedReturnDate: returnDate,
  };
}

export function planInput(
  snapshot: PersonFactsSnapshot,
  planned: ReadonlyArray<PlannedParticipationInput>,
  evaluationDates: ReadonlyArray<string>,
  selectedPlanCount?: number,
): PlanScenarioInput {
  return {
    snapshot,
    planned: planned.slice(),
    knownThrough: KNOWN_THROUGH,
    evaluationDates: evaluationDates.slice(),
    ...(selectedPlanCount !== undefined ? { selectedPlanCount } : {}),
  };
}

export function runPlan(input: PlanScenarioInput): PersonPlanResult {
  const result = planScenario(input);
  if (!result.ok) throw new Error(`unexpected error ${result.error.code}`);
  return result.value;
}

export function contextOf(input: PlanScenarioInput): PlanContext {
  return preparePlan(PlanScenarioInputSchema.parse(input));
}

/** 慢路径：完整规则函数，带 projection 和 planned（参考实现）。 */
export function slowColumn(
  ruleId: RuleId,
  snapshot: PersonFactsSnapshot,
  evaluationDate: string,
  planned?: ReadonlyArray<PlannedParticipationInput>,
): PlanColumn {
  const input = {
    snapshot,
    evaluationDate,
    knownThrough: KNOWN_THROUGH,
    options: {
      projection: true as const,
      ...(planned !== undefined ? { planned: planned.slice() } : {}),
    },
  };
  const result =
    ruleId === CITIZENSHIP_RULE_ID
      ? evaluateCitizenshipResidency(input)
      : evaluatePrResidency(input);
  if (!result.ok) throw new Error(`unexpected error ${result.error.code}`);
  const { status, counts } = result.value;
  return {
    status,
    counts:
      counts === null
        ? null
        : {
            confirmedDays: counts.confirmedDays,
            unknownDays: counts.unknownDays,
            targetDays: counts.targetDays,
            ...(counts.remainingDays !== undefined ? { remainingDays: counts.remainingDays } : {}),
          },
  };
}

/** 人物 A（规格第 11 节）：PR 自 2018-01-01，覆盖自 2018-01-01 起开放，2021-01-01 至 2023-01-01 在外。 */
export const PERSON_A_SPEC = {
  pr: [{ start: '2018-01-01' }],
  coverage: [{ start: '2018-01-01' }],
  trips: [['2021-01-01', '2023-01-01']] as ReadonlyArray<readonly [string, string | null]>,
};
