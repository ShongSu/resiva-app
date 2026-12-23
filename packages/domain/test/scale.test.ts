import { describe, expect, it } from 'vitest';
import { generateScaleFixture, shiftIso } from '@resiva/test-fixtures';
import {
  addDays,
  compareIsoDate,
  countDaysInclusive,
  evaluatePrResidency,
  normalizeDays,
  toDayNumber,
  type PersonFactsSnapshot,
} from '../src';

/**
 * 规模对照测试（performance-design 5）：1 人、1,000 次出行、10 年，
 * 结果与逐日暴力参考实现一致。
 */

const fixture = generateScaleFixture({
  seed: 20261222,
  tripCount: 1000,
  years: 10,
  startDate: '2015-01-01',
});

const OPEN = Number.POSITIVE_INFINITY;
const endDay = (end: string | null) => (end === null ? OPEN : toDayNumber(end));

/** 把记录换成天数（只为加快参考实现，不排序也不合并）。 */
function toReference(snapshot: PersonFactsSnapshot) {
  return {
    trips: snapshot.participations.map((trip) => [
      toDayNumber(trip.departureDate),
      endDay(trip.returnDate),
    ]),
    coverage: snapshot.coveragePeriods
      .filter((period) => period.completenessAttested)
      .map((period) => [toDayNumber(period.startDate), endDay(period.endDate)]),
    pr: snapshot.statusPeriods
      .filter((period) => period.statusType === 'permanent-resident')
      .map((period) => [toDayNumber(period.startDate), endDay(period.endDate)]),
  };
}

const reference = toReference(fixture.snapshot);

/** 逐日暴力判断：对每一天检查每一条记录，不使用排序、合并或指针。 */
function bruteForceDay(day: number) {
  const abroad = reference.trips.some(([departure, back]) => departure! < day && day < back!);
  const covered = reference.coverage.some(([start, end]) => start! <= day && day <= end!);
  const isPr = reference.pr.some(([start, end]) => start! <= day && day <= end!);
  const state = abroad ? 'full-day-abroad' : covered ? 'in-canada' : 'unknown';
  return { state, isPr };
}

function bruteForceCounts(from: string, to: string) {
  let confirmedDays = 0;
  let unknownDays = 0;
  for (let day = toDayNumber(from); day <= toDayNumber(to); day += 1) {
    const { state, isPr } = bruteForceDay(day);
    if (isPr && state === 'in-canada') confirmedDays += 1;
    if (isPr && state === 'unknown') unknownDays += 1;
  }
  return { confirmedDays, unknownDays };
}

describe('scale: 1 person, 1,000 trips, 10 years', () => {
  it('generates the requested deterministic data', () => {
    expect(fixture.snapshot.participations).toHaveLength(1000);
    const again = generateScaleFixture({
      seed: 20261222,
      tripCount: 1000,
      years: 10,
      startDate: '2015-01-01',
    });
    expect(again).toEqual(fixture);
  });

  it('normalizeDays matches the brute-force reference for every day', () => {
    const from = '2015-01-01';
    const days = normalizeDays(fixture.snapshot, { from, to: fixture.endDate });
    expect(days).toHaveLength(countDaysInclusive(from, fixture.endDate));
    for (const day of days) {
      const expected = bruteForceDay(toDayNumber(day.date));
      expect(day.state).toBe(expected.state);
      expect(day.qualifyingStatus === 'permanent-resident').toBe(expected.isPr);
    }
  });

  it('PR counts match the brute-force reference on many evaluation dates', () => {
    const evaluationDates = Array.from({ length: 24 }, (_, index) =>
      shiftIso('2015-02-01', index * 150),
    ).filter((date) => compareIsoDate(date, addDays(fixture.endDate, 1)) <= 0);
    expect(evaluationDates.length).toBeGreaterThan(20);
    for (const evaluationDate of evaluationDates) {
      const result = evaluatePrResidency({ snapshot: fixture.snapshot, evaluationDate });
      expect(result.ok).toBe(true);
      if (!result.ok || result.value.counts === null) continue;
      if (result.value.status === 'not-applicable') continue;
      const { from, to } = result.value.window;
      expect({
        confirmedDays: result.value.counts.confirmedDays,
        unknownDays: result.value.counts.unknownDays,
      }).toEqual(bruteForceCounts(from, to));
    }
  });
});
