import { describe, expect, it } from 'vitest';
import { fixtureId } from '@resiva/test-fixtures';
import {
  addDays,
  daysBetween,
  evaluateCitizenshipResidency,
  evaluatePrResidency,
  firstFiveYearsEndDate,
  formatHalfDays,
  isManualReview,
} from '../../src';
import { deepFreeze, evalCit, evalPr, snapshotWith } from '../helpers';

/**
 * 入籍和 PR 的黄金测试（functional-spec 第 12 节 T1 至 T31）。
 * 虚构人物，日期和期望值全部手算写死，不依赖系统日期。
 * 窗口：计算日期 2026-06-01 的窗口是 2021-06-01 至 2026-05-31，共 1,826 天（含 2024-02-29）。
 */

const E = '2026-06-01';
const PROFILE = fixtureId(1);

/** T1：PR 之前 730 天临时身份（全在加拿大），PR 期间 1,096 天里整天在外 366 天，在加拿大 730 天。 */
function t1Snapshot(preType: 'temporary-worker' | 'protected-person' = 'temporary-worker') {
  return snapshotWith(
    {
      pr: [{ start: '2023-06-01' }],
      coverage: [{ start: '2021-06-01' }],
      trips: [['2024-06-01', '2025-06-03']],
    },
    { statuses: [{ type: preType, start: '2021-06-01', end: '2023-05-31' }] },
  );
}

describe('citizenship golden: half days and the cap (T1, T2, T3, T25, T26)', () => {
  it('T1: 730 PR days + 730 pre-PR days is 1,095 days and met', () => {
    const result = evalCit(t1Snapshot(), E);
    expect(result.status).toBe('met');
    expect(result.ruleId).toBe('CA_CITIZENSHIP_PRESENCE');
    expect(result.ruleVersion).toBe('0.1.0');
    expect(result.window).toEqual({ from: '2021-06-01', to: '2026-05-31' });
    expect(result.counts).toEqual({
      confirmedDays: 1095,
      unknownDays: 0,
      targetDays: 1095,
      citizenship: {
        prHalfDays: 1460,
        preprHalfDays: 730,
        preprRawHalfDays: 730,
        bestCaseHalfDays: 2190,
        excludedDays: 0,
      },
    });
    expect(result.missingInfo).toEqual([]);
  });

  it('T2: 1,000 pre-PR days are capped at 730 half-days; 729 PR days gives 1,094 and below-target', () => {
    const preEnd = addDays('2021-06-01', 999);
    const snapshot = snapshotWith(
      {
        pr: [{ start: addDays(preEnd, 1) }],
        coverage: [{ start: '2021-06-01' }],
        trips: [['2025-01-01', '2025-04-09']],
      },
      { statuses: [{ type: 'temporary-student', start: '2021-06-01', end: preEnd }] },
    );
    const result = evalCit(snapshot, E);
    expect(result.status).toBe('below-target');
    expect(result.counts).toMatchObject({
      confirmedDays: 1094,
      citizenship: {
        prHalfDays: 1458,
        preprHalfDays: 730,
        preprRawHalfDays: 1000,
        bestCaseHalfDays: 2188,
      },
    });
  });

  it('T3: the signing day itself is not counted, so day 1,095 landing on it gives 1,094', () => {
    const start = '2023-06-01';
    const snapshot = snapshotWith({ pr: [{ start }], coverage: [{ start }] });
    const onSigningDay = evalCit(snapshot, addDays(start, 1094));
    expect(onSigningDay.status).toBe('below-target');
    expect(onSigningDay.counts?.confirmedDays).toBe(1094);
    const nextDay = evalCit(snapshot, addDays(start, 1095));
    expect(nextDay.status).toBe('met');
    expect(nextDay.counts?.confirmedDays).toBe(1095);
  });

  it('T25: a protected person counts like a temporary resident and does not need manual review', () => {
    const result = evalCit(t1Snapshot('protected-person'), E);
    expect(result.status).toBe('met');
    expect(result.counts?.citizenship?.preprHalfDays).toBe(730);
    expect(isManualReview(result)).toBe(false);
  });

  it('T25: temporary visitor and student periods also count one half-day per day', () => {
    for (const type of ['temporary-visitor', 'temporary-student'] as const) {
      const snapshot = snapshotWith(
        { pr: [{ start: '2023-06-01' }], coverage: [{ start: '2021-06-01' }] },
        { statuses: [{ type, start: '2021-06-01', end: '2021-06-10' }] },
      );
      expect(evalCit(snapshot, E).counts?.citizenship?.preprRawHalfDays).toBe(10);
    }
  });

  it('T26: half days show as .5 when the confirmed half-day total is odd', () => {
    const start = '2023-06-01';
    const snapshot = snapshotWith(
      { pr: [{ start }], coverage: [{ start: '2023-05-31' }] },
      { statuses: [{ type: 'temporary-worker', start: '2023-05-31', end: '2023-05-31' }] },
    );
    const result = evalCit(snapshot, addDays(start, 1094));
    expect(result.counts?.confirmedDays).toBe(1094.5);
    expect(result.counts?.citizenship?.preprHalfDays).toBe(1);
    expect(formatHalfDays(2189)).toEqual({ whole: 1094, half: true });
    expect(formatHalfDays(2190)).toEqual({ whole: 1095, half: false });
    expect(formatHalfDays(1)).toEqual({ whole: 0, half: true });
    expect(formatHalfDays(0)).toEqual({ whole: 0, half: false });
  });

  it('counts pre-PR unknown days toward the best case (capped together with the confirmed ones)', () => {
    const snapshot = snapshotWith(
      { pr: [{ start: '2023-06-01' }], coverage: [{ start: '2021-10-09' }] },
      { statuses: [{ type: 'temporary-worker', start: '2021-06-01', end: '2023-05-31' }] },
    );
    const result = evalCit(snapshot, E);
    // 2021-06-01 至 2021-10-08 共 130 天没有覆盖声明：PR 之前已确认 600 天，未知 130 天。
    expect(result.counts?.unknownDays).toBe(130);
    expect(result.counts?.citizenship).toMatchObject({
      prHalfDays: 2192,
      preprHalfDays: 600,
      preprRawHalfDays: 600,
      bestCaseHalfDays: 2192 + 600 + 130,
    });
    expect(result.status).toBe('met-with-unconfirmed');
  });
});

describe('citizenship golden: exclusion periods and manual review (T4, T5, T16, T31)', () => {
  it('T4 and T31: an "other" exclusion period needs manual review with only COMPLEX_CASE', () => {
    const snapshot = snapshotWith(
      {
        pr: [{ start: '2023-06-01' }],
        coverage: [{ start: '2021-06-01' }],
        trips: [['2024-06-01', '2025-06-03']],
      },
      {
        statuses: [{ type: 'temporary-worker', start: '2021-06-01', end: '2023-05-31' }],
        exclusions: [{ type: 'other', start: '2024-01-01', end: '2024-01-31' }],
      },
    );
    const result = evalCit(snapshot, E);
    expect(result.status).toBe('needs-review');
    expect(result.missingInfo).toEqual([
      { code: 'COMPLEX_CASE', profileId: PROFILE, section: 'special' },
    ]);
    expect(isManualReview(result)).toBe(true);
    expect(result.counts).not.toBeNull();
    expect(result.counts?.citizenship?.excludedDays).toBe(31);
  });

  it('T31: unknown days alongside an "other" exclusion still give only COMPLEX_CASE', () => {
    const snapshot = snapshotWith(
      { pr: [{ start: '2023-06-01' }], coverage: [{ start: '2024-01-01' }] },
      { exclusions: [{ type: 'other', start: '2025-01-01', end: null }] },
    );
    const result = evalCit(snapshot, E);
    expect(result.counts?.unknownDays).toBeGreaterThan(0);
    expect(result.missingInfo.map((item) => item.code)).toEqual(['COMPLEX_CASE']);
    expect(isManualReview(result)).toBe(true);
  });

  it('T31: manual review comes before met, and an "other" period outside the window is ignored', () => {
    const met = t1Snapshot();
    expect(evalCit(met, E).status).toBe('met');
    const outside = snapshotWith(
      {
        pr: [{ start: '2023-06-01' }],
        coverage: [{ start: '2021-06-01' }],
        trips: [['2024-06-01', '2025-06-03']],
      },
      {
        statuses: [{ type: 'temporary-worker', start: '2021-06-01', end: '2023-05-31' }],
        exclusions: [{ type: 'other', start: '2015-01-01', end: '2021-05-31' }],
      },
    );
    const result = evalCit(outside, E);
    expect(result.status).toBe('met');
    expect(isManualReview(result)).toBe(false);
  });

  it('isManualReview is false for ordinary needs-review results and for other statuses', () => {
    const start = '2023-06-01';
    const gap = snapshotWith({ pr: [{ start }], coverage: [{ start: addDays(start, 60) }] });
    const result = evalCit(gap, addDays(start, 1100));
    expect(result.status).toBe('needs-review');
    expect(isManualReview(result)).toBe(false);
    expect(isManualReview(evalCit(t1Snapshot(), E))).toBe(false);
  });

  it('T5: a 40-day exclusion period removes 40 days from citizenship only', () => {
    const base = t1Snapshot();
    const withExclusion = snapshotWith(
      {
        pr: [{ start: '2023-06-01' }],
        coverage: [{ start: '2021-06-01' }],
        trips: [['2024-06-01', '2025-06-03']],
      },
      {
        statuses: [{ type: 'temporary-worker', start: '2021-06-01', end: '2023-05-31' }],
        exclusions: [{ type: 'incarceration', start: '2024-01-01', end: '2024-02-09' }],
      },
    );
    const citizenship = evalCit(withExclusion, E);
    expect(citizenship.counts?.confirmedDays).toBe(1095 - 40);
    expect(citizenship.counts?.citizenship).toMatchObject({ prHalfDays: 1380, excludedDays: 40 });
    expect(citizenship.status).toBe('below-target');
    expect(citizenship.explanation.excludedRanges).toEqual([
      { from: '2024-01-01', to: '2024-02-09', reason: 'exclusion-period' },
    ]);
    // PR 结果不看排除期（AC2.8.2）。
    expect(evalPr(withExclusion, E)).toEqual(evalPr(base, E));
  });

  it('T16: a 30-day status gap is neither counted nor unknown; an exclusion is clipped to the window', () => {
    const snapshot = snapshotWith(
      {
        pr: [{ start: '2021-06-01', end: '2023-12-31' }, { start: '2024-01-31' }],
        coverage: [{ start: '2021-06-01' }],
      },
      { exclusions: [{ type: 'incarceration', start: '2021-05-01', end: '2021-06-10' }] },
    );
    const result = evalCit(snapshot, E);
    expect(result.status).toBe('met');
    expect(result.counts).toMatchObject({
      confirmedDays: 1826 - 30 - 10,
      unknownDays: 0,
      citizenship: { excludedDays: 10 },
    });
    expect(result.explanation.excludedRanges).toEqual([
      { from: '2021-06-01', to: '2021-06-10', reason: 'exclusion-period' },
      { from: '2024-01-01', to: '2024-01-30', reason: 'status-gap' },
    ]);
    expect(result.missingInfo).toEqual([]);
  });

  it('T17: a window that starts on a missing 2028-02-29 anniversary is flagged as pending', () => {
    const snapshot = snapshotWith({
      pr: [{ start: '2020-01-01' }],
      coverage: [{ start: '2020-01-01' }],
    });
    const result = evalCit(snapshot, '2028-02-29');
    expect(result.window).toEqual({ from: '2023-03-01', to: '2028-02-28' });
    expect(result.explanation.assumptions).toContain('BOUNDARY_RULE_PENDING');
  });
});

describe('PR golden: exceptions and incomplete records (T7 to T11)', () => {
  const D = '2022-01-01';
  const abroad600 = (exceptions: Array<{ start: string; end: string }>) =>
    snapshotWith(
      {
        pr: [{ start: '2015-01-01' }],
        coverage: [{ start: '2015-01-01' }],
        trips: [[D, addDays(D, 1227)]],
      },
      { exceptions },
    );

  it('T7: 600 confirmed days and a 200-day exception credit 200 more without changing the result', () => {
    const result = evalPr(abroad600([{ start: addDays(D, 10), end: addDays(D, 209) }]), E);
    expect(result.status).toBe('below-target');
    expect(result.counts?.confirmedDays).toBe(600);
    expect(result.conditionalWithExceptions).toEqual({ creditedDays: 200 });
  });

  it('T8: exception days that are already counted (in Canada) are not credited again', () => {
    const result = evalPr(abroad600([{ start: addDays(D, -50), end: addDays(D, 159) }]), E);
    expect(result.counts?.confirmedDays).toBe(600);
    expect(result.conditionalWithExceptions).toEqual({ creditedDays: 159 });
  });

  it('T8: overlapping exception ranges credit each day once, and unknown days are creditable', () => {
    const overlapping = abroad600([
      { start: addDays(D, 10), end: addDays(D, 60) },
      { start: addDays(D, 40), end: addDays(D, 100) },
    ]);
    expect(evalPr(overlapping, E).conditionalWithExceptions).toEqual({ creditedDays: 91 });
    const gap = snapshotWith(
      {
        pr: [{ start: '2015-01-01' }],
        coverage: [{ start: '2015-01-01', end: '2022-12-31' }, { start: '2023-01-11' }],
      },
      { exceptions: [{ start: '2022-12-25', end: '2023-01-14' }] },
    );
    expect(evalPr(gap, E).conditionalWithExceptions).toEqual({ creditedDays: 10 });
  });

  it('has no conditional estimate without exceptions or when the exception adds nothing', () => {
    expect(evalPr(abroad600([]), E).conditionalWithExceptions).toBeNull();
    const inCanada = snapshotWith(
      { pr: [{ start: '2015-01-01' }], coverage: [{ start: '2015-01-01' }] },
      { exceptions: [{ start: '2023-01-01', end: '2023-02-01' }] },
    );
    expect(evalPr(inCanada, E).conditionalWithExceptions).toBeNull();
  });

  /** 窗口里有 60 天未知（2022-01-01 至 2022-03-01），再加一次整天在外 `abroad` 天的出行。 */
  const withGap = (abroad: number) =>
    snapshotWith({
      pr: [{ start: '2015-01-01' }],
      coverage: [{ start: '2015-01-01', end: '2021-12-31' }, { start: '2022-03-02' }],
      trips: [['2023-01-01', addDays('2023-01-01', abroad + 1)]],
    });

  it('T9: 700 confirmed and 60 unknown days need review and list the unknown range', () => {
    const result = evalPr(withGap(1066), E);
    expect(result.status).toBe('needs-review');
    expect(result.counts).toMatchObject({ confirmedDays: 700, unknownDays: 60 });
    expect(result.missingInfo).toEqual([
      {
        code: 'COVERAGE_GAP',
        profileId: PROFILE,
        section: 'coverage',
        range: { from: '2022-01-01', to: '2022-03-01' },
      },
    ]);
  });

  it('T10: 900 confirmed and 60 unknown days is met with unconfirmed dates', () => {
    const result = evalPr(withGap(866), E);
    expect(result.status).toBe('met-with-unconfirmed');
    expect(result.counts).toMatchObject({ confirmedDays: 900, unknownDays: 60 });
    expect(result.missingInfo).toEqual([]);
  });

  it('T11: 600 confirmed and 60 unknown days cannot reach 730, so below-target', () => {
    const result = evalPr(withGap(1166), E);
    expect(result.status).toBe('below-target');
    expect(result.counts).toMatchObject({ confirmedDays: 600, unknownDays: 60 });
    expect(result.missingInfo).toEqual([]);
  });

  it('T13: a person without a PR period cannot be calculated for either rule', () => {
    const snapshot = snapshotWith({ coverage: [{ start: '2020-01-01' }] });
    for (const result of [evalPr(snapshot, E), evalCit(snapshot, E)]) {
      expect(result.status).toBe('cannot-calculate');
      expect(result.counts).toBeNull();
      expect(result.missingInfo).toEqual([
        { code: 'PR_START_DATE_MISSING', profileId: PROFILE, section: 'status' },
      ]);
    }
  });
});

describe('decision order (functional-spec section 3)', () => {
  it('not-applicable when the calculation date is not later than the PR start (both rules)', () => {
    const snapshot = snapshotWith({
      pr: [{ start: '2026-06-01' }],
      coverage: [{ start: '2026-06-01' }],
    });
    for (const date of ['2026-05-31', '2026-06-01']) {
      expect(evalPr(snapshot, date).status).toBe('not-applicable');
      const citizenship = evalCit(snapshot, date);
      expect(citizenship.status).toBe('not-applicable');
      expect(citizenship.counts).toEqual({ confirmedDays: 0, unknownDays: 0, targetDays: 1095 });
    }
    expect(evalPr(snapshot, '2026-06-02').status).not.toBe('not-applicable');
  });

  it('citizenship: met, met-with-unconfirmed, needs-review and below-target', () => {
    const start = '2023-06-01';
    const partial = snapshotWith({ pr: [{ start }], coverage: [{ start: addDays(start, 60) }] });
    // 窗口 1,100 天，前 60 天未知：已确认 2,080 个半天，最好情况 2,200 ≥ 2,190。
    const review = evalCit(partial, addDays(start, 1100));
    expect(review.status).toBe('needs-review');
    expect(review.counts).toMatchObject({ confirmedDays: 1040, unknownDays: 60 });
    expect(review.missingInfo).toEqual([
      {
        code: 'COVERAGE_GAP',
        profileId: PROFILE,
        section: 'coverage',
        range: { from: start, to: addDays(start, 59) },
      },
    ]);
    // 窗口 1,090 天：已确认 2,060，最好情况 2,180 < 2,190。
    expect(evalCit(partial, addDays(start, 1090)).status).toBe('below-target');
    expect(evalCit(partial, addDays(start, 1200)).status).toBe('met-with-unconfirmed');
  });

  it('PR first five years: achievable, needs-review and at-risk (T30)', () => {
    const start = '2022-01-01';
    const end = firstFiveYearsEndDate(start);
    expect(end).toBe('2026-12-31');
    const calcDate = addDays(end, -149); // 剩余 150 天
    const length = daysBetween(start, calcDate);
    const build = (confirmed: number, unknown: number) =>
      snapshotWith({
        pr: [{ start }],
        coverage: [{ start: addDays(start, unknown) }],
        trips: [
          [addDays(start, unknown), addDays(start, unknown + length - unknown - confirmed + 1)],
        ],
      });
    const review = evalPr(build(500, 100), calcDate);
    expect(review.counts).toMatchObject({
      confirmedDays: 500,
      unknownDays: 100,
      remainingDays: 150,
    });
    expect(review.status).toBe('needs-review');
    expect(review.missingInfo.map((item) => item.code)).toEqual(['COVERAGE_GAP']);

    const atRisk = evalPr(build(500, 0), calcDate);
    expect(atRisk.counts).toMatchObject({ confirmedDays: 500, unknownDays: 0, remainingDays: 150 });
    expect(atRisk.status).toBe('first-five-years-at-risk');

    expect(evalPr(build(600, 0), calcDate).status).toBe('first-five-years-achievable');
    // 边界：已确认 + 剩余 = 730 可达成，729 有风险。
    expect(evalPr(build(580, 0), calcDate).status).toBe('first-five-years-achievable');
    expect(evalPr(build(579, 0), calcDate).status).toBe('first-five-years-at-risk');
    // 已确认达到目标：met；有未知则带"含未确认日期"。
    expect(evalPr(build(740, 0), calcDate).status).toBe('met');
    expect(evalPr(build(740, 10), calcDate).status).toBe('met-with-unconfirmed');
  });

  it('adds FUTURE_IN_CANADA in the first five years, together with FUTURE_UNKNOWN for a future date', () => {
    const snapshot = snapshotWith({
      pr: [{ start: '2026-12-01' }],
      coverage: [{ start: '2026-12-01' }],
    });
    const result = evalPr(snapshot, '2027-01-10', '2026-12-21');
    expect(result.explanation.assumptions).toEqual([
      'BOUNDARY_RULE_PENDING',
      'FUTURE_UNKNOWN',
      'FUTURE_IN_CANADA',
    ]);
    expect(result.counts).toMatchObject({ confirmedDays: 21, unknownDays: 19 });
  });
});

describe('knownThrough (T28)', () => {
  const mature = snapshotWith({
    pr: [{ start: '2015-01-01' }],
    coverage: [{ start: '2015-01-01' }],
  });

  it('without knownThrough the open-ended coverage is not clipped (U1 behaviour)', () => {
    const result = evalPr(mature, '2027-01-10');
    expect(result.counts).toMatchObject({ confirmedDays: 1826, unknownDays: 0 });
    expect(result.explanation.assumptions).toEqual(['BOUNDARY_RULE_PENDING']);
  });

  it('days after knownThrough become unknown and are marked FUTURE_UNKNOWN', () => {
    const result = evalPr(mature, '2027-01-10', '2026-12-21');
    expect(result.counts).toMatchObject({ confirmedDays: 1807, unknownDays: 19 });
    expect(result.status).toBe('met-with-unconfirmed');
    expect(result.explanation.assumptions).toContain('FUTURE_UNKNOWN');
    expect(result.explanation.unknownRanges).toEqual([{ from: '2026-12-22', to: '2027-01-09' }]);
    // 已是今天的计算日期没有将来的日子，也没有 FUTURE_UNKNOWN。
    const today = evalPr(mature, '2026-12-22', '2026-12-21');
    expect(today.counts?.unknownDays).toBe(0);
    expect(today.explanation.assumptions).not.toContain('FUTURE_UNKNOWN');
  });

  it('future unknown days alone give needs-review without any "go fill in" entry', () => {
    // 窗口 2022-01-10 至 2027-01-09；过去 1,807 天里整天在外 1,082 天，已确认 725，将来未知 19 天。
    const snapshot = snapshotWith({
      pr: [{ start: '2015-01-01' }],
      coverage: [{ start: '2015-01-01' }],
      trips: [['2022-03-01', addDays('2022-03-01', 1083)]],
    });
    const result = evalPr(snapshot, '2027-01-10', '2026-12-21');
    expect(result.counts).toMatchObject({ confirmedDays: 725, unknownDays: 19 });
    expect(result.status).toBe('needs-review');
    expect(result.missingInfo).toEqual([]);
    expect(result.explanation.unknownRanges).toEqual([{ from: '2026-12-22', to: '2027-01-09' }]);
    expect(isManualReview(result)).toBe(false);
  });

  it('an ongoing trip counts as abroad only up to knownThrough', () => {
    const snapshot = snapshotWith({
      pr: [{ start: '2015-01-01' }],
      coverage: [{ start: '2015-01-01' }],
      trips: [['2026-12-01', null]],
    });
    expect(evalPr(snapshot, '2026-12-25').counts?.unknownDays).toBe(0);
    const clipped = evalPr(snapshot, '2026-12-25', '2026-12-21');
    expect(clipped.counts?.unknownDays).toBe(3);
    expect(clipped.explanation.unknownRanges).toEqual([{ from: '2026-12-22', to: '2026-12-24' }]);
  });

  it('citizenship also clips at knownThrough', () => {
    const start = '2023-06-01';
    const snapshot = snapshotWith({ pr: [{ start }], coverage: [{ start }] });
    const date = addDays(start, 1200);
    const through = addDays(date, -11);
    const result = evalCit(snapshot, date, through);
    expect(result.counts?.unknownDays).toBe(10);
    expect(result.explanation.assumptions).toContain('FUTURE_UNKNOWN');
    expect(result.status).toBe('met-with-unconfirmed');
  });
});

describe('estimated ranges (Q3)', () => {
  it('lists counted days that rely on estimated status periods without changing the status', () => {
    const exact = snapshotWith({
      pr: [{ start: '2015-01-01' }],
      coverage: [{ start: '2015-01-01' }],
    });
    const estimated = snapshotWith(
      { pr: [{ start: '2015-01-01' }], coverage: [{ start: '2015-01-01' }] },
      { estimatedPr: true },
    );
    const a = evalPr(exact, E);
    const b = evalPr(estimated, E);
    expect(a.explanation.estimatedRanges).toEqual([]);
    expect(b.explanation.estimatedRanges).toEqual([{ from: '2021-06-01', to: '2026-05-31' }]);
    expect(b.status).toBe(a.status);
    expect(b.counts).toEqual(a.counts);
  });

  it('citizenship: an estimated temporary period is listed only where it was counted', () => {
    const snapshot = snapshotWith(
      {
        pr: [{ start: '2023-06-01' }],
        coverage: [{ start: '2021-06-01' }],
        trips: [['2022-01-01', '2022-01-11']],
      },
      {
        statuses: [
          {
            type: 'temporary-worker',
            start: '2021-06-01',
            end: '2023-05-31',
            certainty: 'estimated',
          },
        ],
      },
    );
    expect(evalCit(snapshot, E).explanation.estimatedRanges).toEqual([
      { from: '2021-06-01', to: '2022-01-01' },
      { from: '2022-01-11', to: '2023-05-31' },
    ]);
  });
});

describe('purity and determinism (NFR8.7, NFR13)', () => {
  const snapshot = snapshotWith(
    {
      pr: [{ start: '2023-06-01' }, { start: '2015-01-01', end: '2015-06-30' }],
      coverage: [{ start: '2021-06-01' }, { start: '2015-01-01', end: '2015-12-31' }],
      trips: [
        ['2024-06-01', '2025-06-03'],
        ['2022-02-01', '2022-02-20'],
      ],
    },
    {
      statuses: [
        { type: 'temporary-worker', start: '2021-06-01', end: '2023-05-31' },
        { type: 'temporary-visitor', start: '2015-07-01', end: '2015-12-31' },
      ],
      exclusions: [
        { type: 'incarceration', start: '2024-01-01', end: '2024-01-10' },
        { type: 'parole', start: '2022-05-01', end: '2022-05-20' },
      ],
      exceptions: [
        { start: '2024-07-01', end: '2024-08-01' },
        { start: '2025-01-01', end: '2025-02-01' },
      ],
    },
  );

  it('does not mutate a deeply frozen snapshot and gives equal results twice', () => {
    const frozen = deepFreeze(JSON.parse(JSON.stringify(snapshot)) as typeof snapshot);
    for (const evaluate of [evaluatePrResidency, evaluateCitizenshipResidency]) {
      const first = evaluate({ snapshot: frozen, evaluationDate: E, knownThrough: '2026-05-01' });
      const second = evaluate({ snapshot: frozen, evaluationDate: E, knownThrough: '2026-05-01' });
      expect(first.ok).toBe(true);
      expect(second).toEqual(first);
    }
  });

  it('gives the same result whatever the order of the stored records', () => {
    const shuffled = {
      ...snapshot,
      statusPeriods: [...snapshot.statusPeriods].reverse(),
      coveragePeriods: [...snapshot.coveragePeriods].reverse(),
      participations: [...snapshot.participations].reverse(),
      ruleExceptions: [...snapshot.ruleExceptions].reverse(),
      exclusionPeriods: [...snapshot.exclusionPeriods].reverse(),
    };
    for (const evaluate of [evaluatePrResidency, evaluateCitizenshipResidency]) {
      expect(evaluate({ snapshot: shuffled, evaluationDate: E })).toEqual(
        evaluate({ snapshot, evaluationDate: E }),
      );
    }
  });

  it('does not depend on the safety margin option, and rejects an unknown rule version', () => {
    const base = evalCit(snapshot, E);
    for (const margin of [0, 30, 365]) {
      const result = evaluateCitizenshipResidency({
        snapshot,
        evaluationDate: E,
        options: { citizenshipSafetyMarginDays: margin },
      });
      expect(result.ok && result.value).toEqual(base);
    }
    const unknown = evaluateCitizenshipResidency({
      snapshot,
      evaluationDate: E,
      ruleVersion: '0.2.0',
    });
    expect(unknown.ok ? null : unknown.error.issues[0]?.code).toBe('UNKNOWN_RULE_VERSION');
    expect(
      evaluateCitizenshipResidency({ snapshot, evaluationDate: E, ruleVersion: '0.1.0' }).ok,
    ).toBe(true);
    const invalid = evaluateCitizenshipResidency({ snapshot, evaluationDate: '2026-02-30' });
    expect(invalid.ok ? null : invalid.error.code).toBe('VALIDATION_FAILED');
  });
});
