import { describe, expect, it } from 'vitest';
import { buildSnapshot, fixtureId } from '@resiva/test-fixtures';
import {
  FORBIDDEN_RESULT_FIELDS,
  countFullDaysAbroad,
  evaluatePrResidency,
  findPrStartDate,
  findTripOverlap,
  listRuleDefinitions,
  normalizeDays,
  tripsOverlap,
} from '../src';

const BASE = buildSnapshot({
  pr: [{ start: '2015-01-01' }],
  coverage: [{ start: '2015-01-01' }],
  trips: [['2021-01-01', '2024-01-03']],
});

function collectKeys(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    value.forEach((item) => collectKeys(item, keys));
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      keys.add(key);
      collectKeys(child, keys);
    }
  }
  return keys;
}

describe('engine: result contract', () => {
  it('never contains eligibility fields in any status', () => {
    const snapshots = [
      BASE,
      buildSnapshot({}),
      buildSnapshot({ pr: [{ start: '2026-01-01' }] }),
      buildSnapshot({ pr: [{ start: '2026-01-01' }], coverage: [{ start: '2026-01-01' }] }),
    ];
    for (const snapshot of snapshots) {
      const result = evaluatePrResidency({ snapshot, evaluationDate: '2026-06-01' });
      expect(result.ok).toBe(true);
      const keys = collectKeys(result);
      for (const forbidden of FORBIDDEN_RESULT_FIELDS) {
        expect(keys.has(forbidden)).toBe(false);
      }
    }
  });

  it('returns VALIDATION_FAILED instead of throwing on invalid input', () => {
    const invalidDate = evaluatePrResidency({ snapshot: BASE, evaluationDate: '2026-02-30' });
    expect(invalidDate).toEqual({
      ok: false,
      error: { code: 'VALIDATION_FAILED', issues: [{ path: ['evaluationDate'], code: 'INVALID' }] },
    });
    const broken = evaluatePrResidency({
      snapshot: { ...BASE, coveragePeriods: [{ ...BASE.coveragePeriods[0]!, startDate: 'x' }] },
      evaluationDate: '2026-01-01',
    });
    expect(broken.ok).toBe(false);
  });

  it('rejects an unknown rule version and accepts the bundled one', () => {
    const unknown = evaluatePrResidency({
      snapshot: BASE,
      evaluationDate: '2026-01-01',
      ruleVersion: '9.9.9',
    });
    expect(unknown.ok ? null : unknown.error.issues[0]?.code).toBe('UNKNOWN_RULE_VERSION');
    expect(
      evaluatePrResidency({ snapshot: BASE, evaluationDate: '2026-01-01', ruleVersion: '0.2.0' })
        .ok,
    ).toBe(true);
  });

  it('is deterministic: the same input gives the same result every time', () => {
    const input = { snapshot: BASE, evaluationDate: '2026-01-01' };
    const first = evaluatePrResidency(input);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(evaluatePrResidency(input)).toEqual(first);
    }
    expect(evaluatePrResidency(JSON.parse(JSON.stringify(input)))).toEqual(first);
  });

  it('does not depend on the order of stored records', () => {
    const shuffled = buildSnapshot({
      pr: [{ start: '2023-01-31' }, { start: '2020-01-01', end: '2022-12-31' }],
      coverage: [{ start: '2023-06-01' }, { start: '2020-01-01', end: '2023-06-10' }],
      trips: [
        ['2024-05-01', '2024-05-20'],
        ['2021-03-01', '2021-03-05'],
      ],
    });
    const ordered = {
      ...shuffled,
      statusPeriods: [...shuffled.statusPeriods].reverse(),
      coveragePeriods: [...shuffled.coveragePeriods].reverse(),
      participations: [...shuffled.participations].reverse(),
    };
    const a = evaluatePrResidency({ snapshot: shuffled, evaluationDate: '2026-01-01' });
    const b = evaluatePrResidency({ snapshot: ordered, evaluationDate: '2026-01-01' });
    expect(a).toEqual(b);
  });
});

describe('engine: day normalisation', () => {
  it('counts departure and return days as in Canada and marks status gaps as none', () => {
    const snapshot = buildSnapshot({
      pr: [{ start: '2025-07-02', end: '2025-07-03' }],
      coverage: [{ start: '2025-07-01', end: '2025-07-04' }],
      trips: [['2025-07-01', '2025-07-03']],
    });
    expect(normalizeDays(snapshot, { from: '2025-06-30', to: '2025-07-05' })).toEqual([
      { date: '2025-06-30', state: 'unknown', qualifyingStatus: 'none' },
      { date: '2025-07-01', state: 'in-canada', qualifyingStatus: 'none' },
      { date: '2025-07-02', state: 'full-day-abroad', qualifyingStatus: 'permanent-resident' },
      { date: '2025-07-03', state: 'in-canada', qualifyingStatus: 'permanent-resident' },
      { date: '2025-07-04', state: 'in-canada', qualifyingStatus: 'none' },
      { date: '2025-07-05', state: 'unknown', qualifyingStatus: 'none' },
    ]);
  });

  it('treats a trip that departed before coverage as abroad (Q5)', () => {
    const snapshot = buildSnapshot({
      coverage: [{ start: '2025-07-05' }],
      trips: [['2025-07-01', '2025-07-08']],
    });
    const states = normalizeDays(snapshot, { from: '2025-07-05', to: '2025-07-08' }).map(
      (day) => day.state,
    );
    expect(states).toEqual(['full-day-abroad', 'full-day-abroad', 'full-day-abroad', 'in-canada']);
  });

  it('treats overlapping coverage periods as covered once', () => {
    const snapshot = buildSnapshot({
      pr: [{ start: '2020-01-01' }],
      coverage: [{ start: '2021-01-01', end: '2023-06-30' }, { start: '2023-01-01' }],
    });
    const result = evaluatePrResidency({ snapshot, evaluationDate: '2026-01-01' });
    expect(result.ok && result.value.counts?.confirmedDays).toBe(1826);
  });

  it('countFullDaysAbroad returns null for invalid or reversed dates', () => {
    expect(countFullDaysAbroad('2025-07-15', '2025-07-01')).toBeNull();
    expect(countFullDaysAbroad('2025-02-29', '2025-03-01')).toBeNull();
    expect(countFullDaysAbroad('2025-07-01', '2025-07-02')).toBe(0);
  });
});

describe('engine: helpers', () => {
  it('finds the earliest PR start date across several periods', () => {
    const snapshot = buildSnapshot({ pr: [{ start: '2023-01-31' }, { start: '2020-01-01' }] });
    expect(findPrStartDate(snapshot)).toBe('2020-01-01');
    expect(findPrStartDate(buildSnapshot({}))).toBeNull();
  });

  it('detects duplicates, containment and same-day trips; excludes the edited trip', () => {
    const trips = [
      { id: fixtureId(1), departureDate: '2025-07-01', returnDate: '2025-07-01' },
      { id: fixtureId(2), departureDate: '2025-08-01', returnDate: '2025-08-15' },
    ];
    expect(
      findTripOverlap(trips, { departureDate: '2025-07-01', returnDate: '2025-07-01' })?.id,
    ).toBe(fixtureId(1));
    expect(
      findTripOverlap(trips, { departureDate: '2025-08-05', returnDate: '2025-08-05' })?.id,
    ).toBe(fixtureId(2));
    expect(
      findTripOverlap(trips, { departureDate: '2025-08-15', returnDate: '2025-08-15' }),
    ).toBeNull();
    expect(
      findTripOverlap(
        trips,
        { departureDate: '2025-08-02', returnDate: '2025-08-20' },
        fixtureId(2),
      ),
    ).toBeNull();
    expect(tripsOverlap({ departureDate: '2025-01-01', returnDate: null }, trips[1]!)).toBe(true);
  });

  it('lists the PR rule definition with a pending boundary status', () => {
    const [rule] = listRuleDefinitions();
    expect(rule).toMatchObject({
      ruleId: 'CA_PR_RESIDENCY',
      version: '0.2.0',
      jurisdiction: 'CA',
      boundaryStatus: 'pending',
    });
    expect(rule?.sourceLinks.length).toBeGreaterThan(0);
    expect(rule?.sourceLinks.every((link) => link.startsWith('https://'))).toBe(true);
  });
});
