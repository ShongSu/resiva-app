import { describe, expect, it } from 'vitest';
import { buildSnapshot, fixtureId, type SnapshotSpec } from '@resiva/test-fixtures';
import {
  addDays,
  countFullDaysAbroad,
  evaluatePrResidency,
  findTripOverlap,
  firstFiveYearsEndDate,
  normalizeDays,
  type RuleEvaluation,
} from '../../src';

/**
 * 黄金测试 G1 至 G19（functional-spec 第 10 节）。日期和期望值全部写死。
 * 除非另外说明，覆盖区间从 PR 获批日期开始、结束留空、已勾选完整性声明。
 */

function evaluate(spec: SnapshotSpec, calcTo: string): RuleEvaluation {
  const result = evaluatePrResidency({
    snapshot: buildSnapshot(spec),
    evaluationDate: addDays(calcTo, 1),
  });
  if (!result.ok) {
    throw new Error(`unexpected error ${result.error.code}`);
  }
  return result.value;
}

const G4_SPEC: SnapshotSpec = {
  pr: [{ start: '2015-01-01' }],
  coverage: [{ start: '2015-01-01' }],
  trips: [['2021-01-01', '2024-01-03']],
};

describe('golden: full days abroad (G1 to G3)', () => {
  it('G1: 2025-07-01 to 2025-07-15 is 13 full days abroad', () => {
    expect(countFullDaysAbroad('2025-07-01', '2025-07-15')).toBe(13);
  });

  it('G2: same-day departure and return is 0 days', () => {
    expect(countFullDaysAbroad('2025-07-01', '2025-07-01')).toBe(0);
  });

  it('G3: 2024-02-28 to 2024-03-01 is 1 day (2024-02-29)', () => {
    expect(countFullDaysAbroad('2024-02-28', '2024-03-01')).toBe(1);
    const days = normalizeDays(
      buildSnapshot({ coverage: [{ start: '2024-01-01' }], trips: [['2024-02-28', '2024-03-01']] }),
      { from: '2024-02-28', to: '2024-03-01' },
    );
    expect(days.map((day) => day.state)).toEqual(['in-canada', 'full-day-abroad', 'in-canada']);
  });
});

describe('golden: mature PR (G4, G5, G8, G11, G13)', () => {
  it('G4: window 2021-01-01 to 2025-12-31 (1,826 days, 1,096 abroad) is met at 730', () => {
    const result = evaluate(G4_SPEC, '2025-12-31');
    expect(result.status).toBe('met');
    expect(result.window).toEqual({ from: '2021-01-01', to: '2025-12-31' });
    expect(result.counts).toEqual({ confirmedDays: 730, unknownDays: 0, targetDays: 730 });
    const days = normalizeDays(buildSnapshot(G4_SPEC), result.window);
    expect(days).toHaveLength(1826);
    expect(days.filter((day) => day.state === 'full-day-abroad')).toHaveLength(1096);
    expect(result.explanation.assumptions).toEqual(['BOUNDARY_RULE_PENDING']);
    expect(result.explanation.firstFiveYearsEnd).toBeUndefined();
    expect(result.counts?.remainingDays).toBeUndefined();
  });

  it('G5: returning one day later gives 729 and below-target', () => {
    const result = evaluate({ ...G4_SPEC, trips: [['2021-01-01', '2024-01-04']] }, '2025-12-31');
    expect(result.status).toBe('below-target');
    expect(result.counts?.confirmedDays).toBe(729);
  });

  it('G8: evaluation date 2028-02-29 starts the window on 2023-03-01 and flags the boundary', () => {
    const result = evaluate(
      { pr: [{ start: '2015-01-01' }], coverage: [{ start: '2015-01-01' }] },
      '2028-02-28',
    );
    expect(result.window).toEqual({ from: '2023-03-01', to: '2028-02-28' });
    expect(result.counts?.confirmedDays).toBe(1826);
    expect(result.explanation.assumptions).toContain('BOUNDARY_RULE_PENDING');
  });

  it('G11: a 30-day status gap does not count; 1,796 of 1,826 days qualify', () => {
    const result = evaluate(
      {
        pr: [{ start: '2020-01-01', end: '2022-12-31' }, { start: '2023-01-31' }],
        coverage: [{ start: '2020-01-01' }],
      },
      '2025-12-31',
    );
    expect(result.status).toBe('met');
    expect(result.counts?.confirmedDays).toBe(1796);
    expect(result.explanation.countedRanges).toEqual([
      { from: '2021-01-01', to: '2022-12-31' },
      { from: '2023-01-31', to: '2025-12-31' },
    ]);
  });

  it('G13: leaving on the evaluation date itself does not change the result', () => {
    const result = evaluate(
      { ...G4_SPEC, trips: [...(G4_SPEC.trips ?? []), ['2026-01-01', '2026-01-10']] },
      '2025-12-31',
    );
    expect(result).toEqual(evaluate(G4_SPEC, '2025-12-31'));
  });
});

describe('golden: first five years (G6, G7, G9, G10, G12)', () => {
  it('G6: PR 2026-01-01, calculated to 2026-04-10 has 100 days and is achievable', () => {
    const result = evaluate(
      { pr: [{ start: '2026-01-01' }], coverage: [{ start: '2026-01-01' }] },
      '2026-04-10',
    );
    expect(result.status).toBe('first-five-years-achievable');
    expect(result.window).toEqual({ from: '2026-01-01', to: '2026-04-10' });
    expect(result.counts).toEqual({
      confirmedDays: 100,
      unknownDays: 0,
      targetDays: 730,
      remainingDays: 1726,
    });
    expect(result.explanation.firstFiveYearsEnd).toBe('2030-12-31');
    expect(result.explanation.assumptions).toEqual(['BOUNDARY_RULE_PENDING', 'FUTURE_IN_CANADA']);
  });

  it('G7: 182 accumulated plus 184 remaining is 366 < 730, so at risk', () => {
    const result = evaluate(
      {
        pr: [{ start: '2022-01-01' }],
        coverage: [{ start: '2022-01-01' }],
        trips: [['2022-01-01', '2026-01-01']],
      },
      '2026-06-30',
    );
    expect(result.status).toBe('first-five-years-at-risk');
    expect(result.counts?.confirmedDays).toBe(182);
    expect(result.counts?.remainingDays).toBe(184);
    expect(result.explanation.firstFiveYearsEnd).toBe('2026-12-31');
    expect(result.explanation.assumptions).toContain('FUTURE_IN_CANADA');
  });

  it('G9: PR 2023-03-01 evaluated on 2028-02-29 is still first five years with 1 day left', () => {
    const result = evaluate(
      { pr: [{ start: '2023-03-01' }], coverage: [{ start: '2023-03-01' }] },
      '2028-02-28',
    );
    expect(result.explanation.firstFiveYearsEnd).toBe('2028-02-29');
    expect(result.counts?.remainingDays).toBe(1);
    expect(result.window).toEqual({ from: '2023-03-01', to: '2028-02-28' });
    expect(result.status).toBe('met');
  });

  it('G10: PR 2024-02-29 has first-five-years end 2029-02-28', () => {
    expect(firstFiveYearsEndDate('2024-02-29')).toBe('2029-02-28');
    const result = evaluate(
      { pr: [{ start: '2024-02-29' }], coverage: [{ start: '2024-02-29' }] },
      '2026-12-21',
    );
    expect(result.explanation.firstFiveYearsEnd).toBe('2029-02-28');
  });

  it('G12: days before PR approval are not counted', () => {
    const result = evaluate(
      { pr: [{ start: '2024-06-01' }], coverage: [{ start: '2020-01-01' }] },
      '2024-06-30',
    );
    expect(result.counts?.confirmedDays).toBe(30);
    expect(result.window.from).toBe('2024-06-01');
    expect(result.status).toBe('first-five-years-achievable');
  });
});

describe('golden: incomplete and non-calculable (G14 to G17)', () => {
  it('G14: unattested coverage makes the 730 non-trip days unknown', () => {
    const result = evaluate(
      { ...G4_SPEC, coverage: [{ start: '2015-01-01', attested: false }] },
      '2025-12-31',
    );
    expect(result.status).toBe('needs-review');
    expect(result.counts).toEqual({ confirmedDays: 0, unknownDays: 730, targetDays: 730 });
    expect(result.explanation.unknownRanges).toEqual([
      { from: '2021-01-01', to: '2021-01-01' },
      { from: '2024-01-03', to: '2025-12-31' },
    ]);
    expect(result.missingInfo).toEqual([
      {
        code: 'COVERAGE_GAP',
        profileId: fixtureId(1),
        section: 'coverage',
        range: { from: '2021-01-01', to: '2021-01-01' },
      },
      {
        code: 'COVERAGE_GAP',
        profileId: fixtureId(1),
        section: 'coverage',
        range: { from: '2024-01-03', to: '2025-12-31' },
      },
    ]);
  });

  it('G15: coverage from 2022-01-01 leaves only 2021-01-01 unknown', () => {
    const result = evaluate({ ...G4_SPEC, coverage: [{ start: '2022-01-01' }] }, '2025-12-31');
    expect(result.status).toBe('needs-review');
    expect(result.counts?.unknownDays).toBe(1);
    expect(result.explanation.unknownRanges).toEqual([{ from: '2021-01-01', to: '2021-01-01' }]);
  });

  it('G16: no PR period means cannot-calculate with null counts', () => {
    const result = evaluate({ coverage: [{ start: '2020-01-01' }] }, '2025-12-31');
    expect(result.status).toBe('cannot-calculate');
    expect(result.counts).toBeNull();
    expect(result.window).toEqual({ from: '2021-01-01', to: '2025-12-31' });
    expect(result.missingInfo).toEqual([
      { code: 'PR_START_DATE_MISSING', profileId: fixtureId(1), section: 'status' },
    ]);
    expect(result.explanation.countedRanges).toEqual([]);
  });

  it('G17: calculating to a date before PR approval is not applicable', () => {
    const result = evaluate(
      { pr: [{ start: '2026-06-01' }], coverage: [{ start: '2026-06-01' }] },
      '2026-05-31',
    );
    expect(result.status).toBe('not-applicable');
    expect(result.counts).toEqual({ confirmedDays: 0, unknownDays: 0, targetDays: 730 });
    expect(result.window).toEqual({ from: '2021-06-01', to: '2026-05-31' });
    expect(result.missingInfo).toEqual([]);
    expect(result.explanation.unknownRanges).toEqual([]);
  });
});

describe('golden: trip overlap (G18, G19)', () => {
  const existing = (departureDate: string, returnDate: string) => [
    { id: fixtureId(7), departureDate, returnDate },
  ];

  it('G18: 07-10 to 07-20 overlaps 07-01 to 07-15 and names the first trip', () => {
    const conflict = findTripOverlap(existing('2025-07-01', '2025-07-15'), {
      departureDate: '2025-07-10',
      returnDate: '2025-07-20',
    });
    expect(conflict?.id).toBe(fixtureId(7));
  });

  it('G19: returning and leaving again on 07-10 is allowed', () => {
    const conflict = findTripOverlap(existing('2025-07-01', '2025-07-10'), {
      departureDate: '2025-07-10',
      returnDate: '2025-07-20',
    });
    expect(conflict).toBeNull();
  });
});
