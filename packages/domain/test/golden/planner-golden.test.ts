import { describe, expect, it } from 'vitest';
import { buildSnapshot } from '@resiva/test-fixtures';
import {
  addDays,
  compareIsoDate,
  evaluateCitizenshipResidency,
  evaluatePrResidency,
  toDayNumber,
} from '../../src';
import {
  CIT_RULE,
  KNOWN_THROUGH,
  PERSON_A_SPEC,
  PR_RULE,
  TODAY,
  contextOf,
  plannedFor,
  planInput,
  runPlan,
  slowColumn,
} from '../plannerHelpers';

/**
 * 规划的黄金场景（functional-spec 第 11 节）。只用虚构人物，日期全部写死，
 * 今天 2026-06-01、knownThrough 2026-05-31，不依赖系统日期。
 */

const personA = buildSnapshot(PERSON_A_SPEC);
const planA = plannedFor(personA, '2026-07-01', '2026-09-01');

function cell(result: ReturnType<typeof runPlan>, ruleId: string, evaluationDate: string) {
  const found = result.comparison.cells.find(
    (item) => item.ruleId === ruleId && item.evaluationDate === evaluationDate,
  );
  if (!found) throw new Error(`no cell ${ruleId} ${evaluationDate}`);
  return found;
}

describe('T1 PRD T-16: each evaluation date recomputes its own window', () => {
  const result = runPlan(planInput(personA, [planA], ['2026-09-02', '2027-09-02']));

  it('PR, 2026-09-02: 1,340 without the trip, 1,279 with it, difference -61', () => {
    const item = cell(result, PR_RULE, '2026-09-02');
    expect(item.withoutTrip.counts?.confirmedDays).toBe(1340);
    expect(item.withTrip.counts?.confirmedDays).toBe(1279);
    expect(item.deltaDays).toBe(-61);
    expect(item.withoutTrip.status).toBe('met');
    expect(item.withTrip.status).toBe('met');
  });

  it('PR, 2027-09-02: 1,705 without the trip, 1,644 with it', () => {
    const item = cell(result, PR_RULE, '2027-09-02');
    expect(item.withoutTrip.counts?.confirmedDays).toBe(1705);
    expect(item.withTrip.counts?.confirmedDays).toBe(1644);
    expect(item.deltaDays).toBe(-61);
  });

  it('is not "today total minus 61": the second date does not start from the first', () => {
    // 2027-09-02 的窗口从 2022-09-02 开始，已不含 2021 年的那一段在外天数。
    const first = cell(result, PR_RULE, '2026-09-02').withoutTrip.counts?.confirmedDays ?? 0;
    const second = cell(result, PR_RULE, '2027-09-02').withoutTrip.counts?.confirmedDays ?? 0;
    expect(second - first).toBe(365);
  });

  it('citizenship uses the same projection: 1,340 / 1,279 and 1,705 / 1,644', () => {
    expect(cell(result, CIT_RULE, '2026-09-02').withoutTrip.counts?.confirmedDays).toBe(1340);
    expect(cell(result, CIT_RULE, '2026-09-02').withTrip.counts?.confirmedDays).toBe(1279);
    expect(cell(result, CIT_RULE, '2027-09-02').withoutTrip.counts?.confirmedDays).toBe(1705);
    expect(cell(result, CIT_RULE, '2027-09-02').withTrip.counts?.confirmedDays).toBe(1644);
  });

  it('the "without trip" column does not change with the selected plan', () => {
    const other = runPlan(
      planInput(personA, [plannedFor(personA, '2026-10-01', '2026-12-01')], ['2026-09-02']),
    );
    expect(cell(other, PR_RULE, '2026-09-02').withoutTrip).toEqual(
      cell(result, PR_RULE, '2026-09-02').withoutTrip,
    );
    // 评估日期在这条计划开始之前，计划不影响结果。
    expect(cell(other, PR_RULE, '2026-09-02').beforePlanStart).toBe(true);
    expect(cell(other, PR_RULE, '2026-09-02').deltaDays).toBe(0);
  });

  it('matches the slow reference (full rule functions) for both dates and both rules', () => {
    for (const ruleId of [PR_RULE, CIT_RULE]) {
      for (const date of ['2026-09-02', '2027-09-02']) {
        const item = cell(result, ruleId, date);
        expect(item.withoutTrip).toEqual(slowColumn(ruleId, personA, date));
        expect(item.withTrip).toEqual(slowColumn(ruleId, personA, date, [planA]));
      }
    }
  });
});

describe('T2 without projection the overview numbers do not change', () => {
  it('days after knownThrough stay unknown and match the U4 overview', () => {
    const result = evaluatePrResidency({
      snapshot: personA,
      evaluationDate: '2026-09-02',
      knownThrough: KNOWN_THROUGH,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 2026-06-01 至 2026-09-01 共 93 天未知。
    expect(result.value.counts?.unknownDays).toBe(93);
    expect(result.value.counts?.confirmedDays).toBe(1340 - 93);
    expect(result.value.status).toBe('met-with-unconfirmed');
    expect(result.value.explanation.assumptions).toContain('FUTURE_UNKNOWN');
    expect(result.value.explanation.assumptions).not.toContain('OUTSIDE_PLAN_IN_CANADA');
  });

  it('projection turns the same future days into days in Canada', () => {
    const result = evaluatePrResidency({
      snapshot: personA,
      evaluationDate: '2026-09-02',
      knownThrough: KNOWN_THROUGH,
      options: { projection: true },
    });
    expect(result.ok && result.value.counts?.confirmedDays).toBe(1340);
    expect(result.ok && result.value.counts?.unknownDays).toBe(0);
    expect(result.ok && result.value.explanation.assumptions).toContain('OUTSIDE_PLAN_IN_CANADA');
    expect(result.ok && result.value.status).toBe('met');
  });
});

describe('T3 an ongoing actual trip keeps the future unknown', () => {
  // PR 自 2025-06-01（首五年内），2025-09-01 出发、还没回来。
  const ongoing = buildSnapshot({
    pr: [{ start: '2025-06-01' }],
    coverage: [{ start: '2025-06-01' }],
    trips: [['2025-09-01', null]],
  });

  it('earliest met date is unknown, with the ongoing-trip reason', () => {
    const result = runPlan(planInput(ongoing, [], ['2026-09-02']));
    const outcome = result.earliestMet[0];
    expect(outcome?.found).toBe(false);
    if (!outcome || outcome.found) return;
    expect(outcome.reason).toBe('INCOMPLETE_INFO');
    expect(outcome.blockingDate).toBeDefined();
    expect(compareIsoDate(outcome.blockingDate as string, TODAY)).toBeGreaterThan(0);
    expect(outcome.missingInfo?.map((item) => item.code)).toContain('ONGOING_TRIP_UNRESOLVED');
  });

  it('projection keeps assumptions for both the plan and the unknown future', () => {
    const evaluation = evaluatePrResidency({
      snapshot: ongoing,
      evaluationDate: '2026-09-02',
      knownThrough: KNOWN_THROUGH,
      options: { projection: true },
    });
    expect(evaluation.ok && evaluation.value.explanation.assumptions).toEqual(
      expect.arrayContaining(['OUTSIDE_PLAN_IN_CANADA', 'FUTURE_UNKNOWN']),
    );
    expect(evaluation.ok && evaluation.value.counts?.unknownDays).toBe(93);
  });
});

describe('T5 two selected plans that overlap', () => {
  const second = plannedFor(personA, '2026-08-01', '2026-10-01');
  const result = runPlan(planInput(personA, [planA, second], ['2026-10-02']));

  it('counts the overlapping days once and warns', () => {
    // 并集：2026-07-02 至 2026-09-30，共 91 天。
    const item = cell(result, PR_RULE, '2026-10-02');
    expect(item.deltaDays).toBe(-91);
    expect(result.comparison.warnings).toEqual(['SELECTED_PLANS_OVERLAP']);
  });

  it('warns for nothing when the plans only touch (return day = next departure day)', () => {
    const touching = runPlan(
      planInput(personA, [planA, plannedFor(personA, '2026-09-01', '2026-10-01')], ['2026-10-02']),
    );
    expect(touching.comparison.warnings).toEqual([]);
  });
});

describe('T7 a cell that needs review shows no days and no difference', () => {
  // PR 自 2018-01-01，只记录到 2023-06-30；之后的日子未知。
  const gap = buildSnapshot({
    pr: [{ start: '2018-01-01' }],
    coverage: [{ start: '2018-01-01', end: '2023-06-30' }],
  });

  it('without the trip is met-with-unconfirmed; with it needs-review and deltaDays is null', () => {
    const result = runPlan(
      planInput(gap, [plannedFor(gap, '2026-07-01', '2026-09-01')], ['2026-09-02']),
    );
    const item = cell(result, PR_RULE, '2026-09-02');
    expect(item.withoutTrip.status).toBe('met-with-unconfirmed');
    expect(item.withoutTrip.counts?.confirmedDays).toBe(760);
    expect(item.withTrip.status).toBe('needs-review');
    expect(item.deltaDays).toBeNull();
  });
});

describe('T8 a new PR holder who cannot get there within five years', () => {
  const fresh = buildSnapshot({
    pr: [{ start: '2026-05-01' }],
    coverage: [{ start: '2026-05-01' }],
  });

  it('earliest met date is not reachable and carries no date', () => {
    const result = runPlan(
      planInput(fresh, [plannedFor(fresh, '2026-07-01', '2031-05-31')], ['2026-06-02']),
    );
    for (const outcome of result.earliestMet) {
      expect(outcome).toEqual({
        ruleId: outcome.ruleId,
        found: false,
        reason: 'NOT_REACHABLE_WITHIN_5_YEARS',
      });
    }
  });

  it('without a plan the same person does reach the target (two years in Canada)', () => {
    const result = runPlan(planInput(fresh, [], ['2026-06-02']));
    const outcome = result.earliestMet[0];
    expect(outcome?.found).toBe(true);
    if (outcome?.found) {
      expect(outcome.alreadyMet).toBe(false);
      // 2026-05-01 起算，满 730 天的次日。
      expect(toDayNumber(outcome.date) - toDayNumber('2026-05-01')).toBe(730);
    }
  });
});

describe('T9 more than one selected plan', () => {
  it('latest return date is not applicable', () => {
    const result = runPlan(
      planInput(personA, [planA, plannedFor(personA, '2026-11-01', '2026-11-20')], ['2027-09-02']),
    );
    expect(result.latestReturn).toEqual([
      { ruleId: PR_RULE, found: false, reason: 'NOT_APPLICABLE', cause: 'MULTIPLE_PLANS' },
      { ruleId: CIT_RULE, found: false, reason: 'NOT_APPLICABLE', cause: 'MULTIPLE_PLANS' },
    ]);
  });

  it('a person who is not in the single selected plan gets NOT_IN_PLAN', () => {
    const result = runPlan(planInput(personA, [], ['2027-09-02'], 1));
    expect(result.latestReturn[0]).toMatchObject({ found: false, cause: 'NOT_IN_PLAN' });
  });
});

describe('T10 the latest return date boundary', () => {
  // PR 自 2024-01-01（首五年到 2028-12-31），计划 2024-03-01 离开，评估日期 2028-01-01。
  const fresh = buildSnapshot({
    pr: [{ start: '2024-01-01' }],
    coverage: [{ start: '2024-01-01' }],
  });
  const departure = '2024-03-01';
  const evaluationDate = '2028-01-01';

  it('the found date is accepted and one day later is not (first five years)', () => {
    const result = runPlan(
      planInput(fresh, [plannedFor(fresh, departure, '2024-03-02')], [evaluationDate]),
    );
    const outcome = result.latestReturn[0];
    expect(outcome?.found).toBe(true);
    if (!outcome?.found) return;
    const accepted = (returnDate: string) =>
      ['met', 'met-with-unconfirmed', 'first-five-years-achievable'].includes(
        slowColumn(PR_RULE, fresh, evaluationDate, [plannedFor(fresh, departure, returnDate)])
          .status,
      );
    expect(accepted(outcome.date)).toBe(true);
    expect(accepted(addDays(outcome.date, 1))).toBe(false);
    // 整个五年共 1,827 天，在外天数最多 1,097 天，所以返回日 = 离开日 + 1,098。
    expect(toDayNumber(outcome.date) - toDayNumber(departure)).toBe(1098);
    expect(outcome.reachesEvaluationDate).toBe(false);
  });

  it('is capped at the day before the evaluation date', () => {
    const result = runPlan(planInput(personA, [planA], ['2027-09-02']));
    const outcome = result.latestReturn[0];
    expect(outcome).toMatchObject({ found: true, date: '2027-09-01', reachesEvaluationDate: true });
  });
});

describe('T16 a plan that has already ended', () => {
  it('still counts the planned days as away, even though records say in Canada', () => {
    const past = plannedFor(personA, '2026-03-01', '2026-03-10');
    const result = runPlan(planInput(personA, [past], [TODAY]));
    const item = cell(result, PR_RULE, TODAY);
    // 2026-03-02 至 2026-03-09 共 8 天。
    expect(item.deltaDays).toBe(-8);
    expect(item.withTrip).toEqual(slowColumn(PR_RULE, personA, TODAY, [past]));
  });
});

describe('T17 an undecidable day appears before the first met day', () => {
  const partial = buildSnapshot({
    pr: [{ start: '2018-01-01' }],
    coverage: [{ start: '2018-01-01', end: '2022-12-31' }],
  });

  it('stops with INCOMPLETE_INFO, the blocking date and the coverage gap', () => {
    const result = runPlan(planInput(partial, [], ['2026-09-02']));
    const outcome = result.earliestMet[0];
    expect(outcome?.found).toBe(false);
    if (!outcome || outcome.found) return;
    expect(outcome.reason).toBe('INCOMPLETE_INFO');
    expect(outcome.blockingDate).toBe('2026-06-02');
    expect(outcome.missingInfo).toEqual([
      expect.objectContaining({
        code: 'COVERAGE_GAP',
        section: 'coverage',
        range: { from: '2023-01-01', to: '2026-05-31' },
      }),
    ]);
  });
});

describe('T18 a new PR holder inside the first five years', () => {
  const fresh = buildSnapshot({
    pr: [{ start: '2025-01-01' }],
    coverage: [{ start: '2025-01-01' }],
  });

  it('latest return date is accepted as first-five-years-achievable, not as unreachable', () => {
    const result = runPlan(
      planInput(fresh, [plannedFor(fresh, '2026-07-01', '2026-08-01')], ['2026-08-02']),
    );
    const outcome = result.latestReturn[0];
    expect(outcome).toMatchObject({
      found: true,
      date: '2026-08-01',
      acceptedStatus: 'first-five-years-achievable',
      reachesEvaluationDate: true,
    });
  });
});

describe('T19 projection needs knownThrough', () => {
  it('both rule functions return VALIDATION_FAILED', () => {
    for (const evaluate of [evaluatePrResidency, evaluateCitizenshipResidency]) {
      const result = evaluate({
        snapshot: personA,
        evaluationDate: '2026-09-02',
        options: { projection: true },
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe('VALIDATION_FAILED');
        expect(result.error.issues[0]?.path).toEqual(['options', 'projection']);
      }
    }
  });
});

describe('earliest met date for a person who is already there', () => {
  it('reports alreadyMet with tomorrow as the date', () => {
    const result = runPlan(planInput(personA, [], ['2026-09-02']));
    expect(result.earliestMet[0]).toMatchObject({
      found: true,
      alreadyMet: true,
      date: '2026-06-02',
      assumptions: ['OUTSIDE_PLAN_IN_CANADA'],
    });
  });

  it('the context is built from validated input only', () => {
    const context = contextOf(planInput(personA, [planA], ['2026-09-02']));
    expect(context.today).toBe(TODAY);
    expect(context.mine).toEqual([planA]);
  });
});
