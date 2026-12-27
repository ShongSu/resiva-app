import { describe, expect, it } from 'vitest';
import { buildSnapshot, type CoverageSpec } from '@resiva/test-fixtures';
import {
  OAS_SOURCE_LINKS,
  OAS_STAT_VERSION,
  addDays,
  evaluateOasResidence,
  isOfficialUrl,
  type OasComputedResult,
  type OasResidenceResult,
  type PersonFactsSnapshot,
} from '../src';
import { deepFreeze } from './helpers';

/** 全部用虚构人物和固定日期，不读系统日期（team Testing Posture）。 */

type TripSpec = readonly [string, string | null];

function snapshotOf(options: {
  birthDate?: string;
  coverage?: ReadonlyArray<CoverageSpec>;
  trips?: ReadonlyArray<TripSpec>;
}): PersonFactsSnapshot {
  return buildSnapshot({
    profile: {
      nickname: 'Test Mom',
      ...(options.birthDate !== undefined ? { birthDate: options.birthDate } : {}),
    },
    coverage: options.coverage ?? [{ start: '2010-01-01' }],
    ...(options.trips !== undefined ? { trips: options.trips } : {}),
  });
}

/** 整天在外的日子正好是 [first, last] 的一次出行：离开日是前一天，返回日是后一天。 */
function absence(first: string, last: string): TripSpec {
  return [addDays(first, -1), addDays(last, 1)];
}

/** cutoff 是统计截止日：评估日期取它的后一天，knownThrough 取它。 */
function run(snapshot: PersonFactsSnapshot, cutoff: string): OasResidenceResult {
  const result = evaluateOasResidence({
    snapshot,
    evaluationDate: addDays(cutoff, 1),
    knownThrough: cutoff,
  });
  if (!result.ok) throw new Error(`unexpected error ${result.error.code}`);
  return result.value;
}

function computed(snapshot: PersonFactsSnapshot, cutoff: string): OasComputedResult {
  const result = run(snapshot, cutoff);
  if (result.state !== 'computed') throw new Error(`unexpected state ${result.state}`);
  return result;
}

const outcomes = (result: OasComputedResult): string[] =>
  result.years.map((year) => `${year.index}:${year.outcome}`);

describe('states (BR2.4, E1-E3)', () => {
  it('E1: no birth date gives missing-birth-date and no figures', () => {
    const result = run(snapshotOf({}), '2026-12-26');
    expect(result).toEqual({
      profileId: result.profileId,
      evaluationDate: '2026-12-27',
      cutoffDate: '2026-12-26',
      state: 'missing-birth-date',
      statVersion: OAS_STAT_VERSION,
      sourceLinks: [...OAS_SOURCE_LINKS],
    });
  });

  it('E2: before the 18th birthday gives under-eighteen with the birthday', () => {
    const result = run(snapshotOf({ birthDate: '2010-06-01' }), '2026-12-26');
    expect(result.state).toBe('under-eighteen');
    if (result.state === 'under-eighteen') {
      expect(result.eighteenthBirthday).toBe('2028-06-01');
    }
    expect('years' in result).toBe(false);
  });

  it('the day before the 18th birthday is still under-eighteen', () => {
    expect(run(snapshotOf({ birthDate: '2008-12-27' }), '2026-12-26').state).toBe('under-eighteen');
  });

  it('E3: on the 18th birthday there are no finished years and one in-progress year', () => {
    const covered = computed(snapshotOf({ birthDate: '2008-12-26' }), '2026-12-26');
    expect(covered.eighteenthBirthday).toBe('2026-12-26');
    expect(covered.countedYears).toBe(0);
    expect(covered.years).toEqual([
      {
        index: 1,
        startDate: '2026-12-26',
        endDate: '2027-12-25',
        lengthDays: 365,
        outcome: 'in-progress',
      },
    ]);
    expect(covered.currentYearConfirmedDays).toBe(1);
    const uncovered = computed(
      snapshotOf({ birthDate: '2008-12-26', coverage: [{ start: '2026-12-27' }] }),
      '2026-12-26',
    );
    expect(uncovered.currentYearConfirmedDays).toBe(0);
  });

  it('takes the earlier of the evaluation date and knownThrough as the cutoff (BR2.3)', () => {
    const snapshot = snapshotOf({ birthDate: '2000-01-01' });
    const early = evaluateOasResidence({
      snapshot,
      evaluationDate: '2024-01-01',
      knownThrough: '2030-01-01',
    });
    const late = evaluateOasResidence({
      snapshot,
      evaluationDate: '2030-01-01',
      knownThrough: '2024-01-01',
    });
    expect(early.ok && early.value.cutoffDate).toBe('2024-01-01');
    expect(late.ok && late.value.cutoffDate).toBe('2024-01-01');
    // 2024-01-01 是第 7 个生日年的第一天：前 6 个已结束，第 7 个进行中。
    expect(early.ok && early.value.state === 'computed' && early.value.years.length).toBe(7);
  });
});

describe('birthday years (BR2.1, BR2.2, E4)', () => {
  it('E4: a Feb 29 birth uses March 1 in common years and keeps 365 or 366 day lengths', () => {
    const result = computed(snapshotOf({ birthDate: '2000-02-29' }), '2021-12-31');
    expect(result.eighteenthBirthday).toBe('2018-03-01');
    expect(
      result.years.slice(0, 4).map((year) => [year.startDate, year.endDate, year.lengthDays]),
    ).toEqual([
      ['2018-03-01', '2019-02-28', 365],
      ['2019-03-01', '2020-02-28', 365],
      ['2020-02-29', '2021-02-28', 366],
      ['2021-03-01', '2022-02-28', 365],
    ]);
    expect(result.years[3]!.outcome).toBe('in-progress');
  });

  it('counts a plain run of covered years and sizes the in-progress year', () => {
    const result = computed(snapshotOf({ birthDate: '2000-01-01' }), '2024-06-14');
    expect(outcomes(result)).toEqual([
      '1:counted',
      '2:counted',
      '3:counted',
      '4:counted',
      '5:counted',
      '6:counted',
      '7:in-progress',
    ]);
    expect(result.countedYears).toBe(6);
    // 2024-01-01 到 2024-06-14：31 + 29 + 31 + 30 + 31 + 14 = 166 天。
    expect(result.currentYearConfirmedDays).toBe(166);
  });

  it('has no in-progress year when the cutoff is the last day of a birthday year', () => {
    const result = computed(snapshotOf({ birthDate: '2000-01-01' }), '2023-12-31');
    expect(result.years).toHaveLength(6);
    expect(result.years.every((year) => year.outcome !== 'in-progress')).toBe(true);
    expect(result.currentYearConfirmedDays).toBe(0);
  });

  it('only counts confirmed days in the current year: abroad days and uncovered days drop out', () => {
    const trip = computed(
      snapshotOf({ birthDate: '2000-01-01', trips: [absence('2024-03-02', '2024-03-10')] }),
      '2024-06-14',
    );
    expect(trip.currentYearConfirmedDays).toBe(166 - 9);
    expect(trip.longAbsences).toEqual([]);
    const late = computed(
      snapshotOf({ birthDate: '2000-01-01', coverage: [{ start: '2024-02-01' }] }),
      '2024-06-14',
    );
    // 2024-02-01 到 2024-06-14：29 + 31 + 30 + 31 + 14 = 135 天。
    expect(late.currentYearConfirmedDays).toBe(135);
  });
});

describe('record completeness (BR3.1, BR3.5, E5)', () => {
  it('E5: one day outside the attested coverage makes the year incomplete-record', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        coverage: [{ start: '2010-01-01', end: '2019-12-31' }, { start: '2020-01-02' }],
      }),
      '2021-06-30',
    );
    expect(outcomes(result)).toEqual([
      '1:counted',
      '2:counted',
      '3:incomplete-record',
      '4:in-progress',
    ]);
    expect(result.countedYears).toBe(2);
    expect(result.incompleteRecordYears).toBe(1);
    expect(result.longAbsenceYears).toBe(0);
  });

  it('ignores coverage that is not attested complete, and the missing coverage before it', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        coverage: [{ start: '2010-01-01', attested: false }],
      }),
      '2019-12-31',
    );
    expect(result.countedYears).toBe(0);
    expect(result.incompleteRecordYears).toBe(2);
  });

  it('a year is complete when two adjacent attested periods cover it together', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        coverage: [{ start: '2010-01-01', end: '2018-06-30' }, { start: '2018-07-01' }],
      }),
      '2018-12-31',
    );
    expect(result.countedYears).toBe(1);
  });
});

describe('long absences (BR3.2 to BR3.4, E6 to E12)', () => {
  it('E6: exactly 183 full days abroad is not a long absence', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [absence('2019-03-01', addDays('2019-03-01', 182))],
      }),
      '2021-06-30',
    );
    expect(result.longAbsences).toEqual([]);
    expect(result.countedYears).toBe(3);
  });

  it('184 full days inside one year is a long absence that charges that year', () => {
    const snapshot = snapshotOf({
      birthDate: '2000-01-01',
      trips: [absence('2019-03-01', addDays('2019-03-01', 183))],
    });
    const result = computed(snapshot, '2021-06-30');
    expect(result.longAbsences).toEqual([
      {
        participationId: snapshot.participations[0]!.participationId,
        departureDate: '2019-02-28',
        returnDate: addDays('2019-03-01', 184),
        fullDaysAbroad: 184,
        chargedYearIndexes: [2],
      },
    ]);
    expect(outcomes(result)).toEqual(['1:counted', '2:long-absence', '3:counted', '4:in-progress']);
    expect(result.longAbsenceYears).toBe(1);
    expect(result.countedYears).toBe(2);
  });

  it('E7: 184 days split 120 and 64 with no majority charges only the larger year', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [absence(addDays('2020-12-31', -119), addDays('2021-01-01', 63))],
      }),
      '2022-06-30',
    );
    expect(result.longAbsences[0]!.fullDaysAbroad).toBe(184);
    expect(result.longAbsences[0]!.chargedYearIndexes).toEqual([3]);
    expect(outcomes(result).slice(2, 4)).toEqual(['3:long-absence', '4:counted']);
  });

  it('E8: equal days in two years with no majority charges the earlier year', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [absence(addDays('2020-12-31', -99), addDays('2021-01-01', 99))],
      }),
      '2022-06-30',
    );
    expect(result.longAbsences[0]!.chargedYearIndexes).toEqual([3]);
    expect(outcomes(result).slice(2, 4)).toEqual(['3:long-absence', '4:counted']);
  });

  it('E9: a 730-day absence charges the two years it fills and leaves the third to completeness', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [absence(addDays('2022-12-31', -199), addDays('2024-01-01', 164))],
      }),
      '2025-06-30',
    );
    expect(result.longAbsences[0]!.fullDaysAbroad).toBe(730);
    expect(result.longAbsences[0]!.chargedYearIndexes).toEqual([5, 6]);
    expect(outcomes(result).slice(4, 7)).toEqual(['5:long-absence', '6:long-absence', '7:counted']);
    expect(result.longAbsenceYears).toBe(2);
  });

  it('E10: a half-year in a 366-day year is not a majority, 183 and 184 days differ (R-04)', () => {
    // 第 3 年是 2020 年，366 天。183 天正好一半，不算超过；其余 7 天在第 4 年，也没有多数：兜底扣第 3 年。
    const half = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [absence(addDays('2020-12-31', -182), addDays('2021-01-01', 6))],
      }),
      '2022-06-30',
    );
    expect(half.longAbsences[0]!.fullDaysAbroad).toBe(190);
    expect(half.longAbsences[0]!.chargedYearIndexes).toEqual([3]);

    // 第 3 年 183 天（不超过一半）、第 4 年 200 天（超过 365 的一半）：只扣第 4 年。
    const only4 = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [absence(addDays('2020-12-31', -182), addDays('2021-01-01', 199))],
      }),
      '2022-06-30',
    );
    expect(only4.longAbsences[0]!.chargedYearIndexes).toEqual([4]);
    expect(outcomes(only4).slice(2, 4)).toEqual(['3:counted', '4:long-absence']);

    // 第 3 年 184 天（超过 366 的一半）、第 4 年 200 天：两年都扣。
    const both = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [absence(addDays('2020-12-31', -183), addDays('2021-01-01', 199))],
      }),
      '2022-06-30',
    );
    expect(both.longAbsences[0]!.chargedYearIndexes).toEqual([3, 4]);
    expect(outcomes(both).slice(2, 4)).toEqual(['3:long-absence', '4:long-absence']);
  });

  it('E11: an ongoing trip counts full days up to the cutoff', () => {
    const result = computed(
      snapshotOf({ birthDate: '2000-01-01', trips: [['2026-01-01', null]] }),
      '2026-12-26',
    );
    expect(result.longAbsences).toHaveLength(1);
    expect(result.longAbsences[0]).toMatchObject({
      returnDate: null,
      fullDaysAbroad: 359,
      chargedYearIndexes: [9],
    });
    // 被扣的是进行中的当前生日年，结束前不影响已结束年数。
    expect(result.years[8]!.outcome).toBe('in-progress');
    // 当前生日年里只有 2026-01-01 这一天不是整天在外。
    expect(result.currentYearConfirmedDays).toBe(1);
  });

  it('R-05: for an ongoing trip the charged year moves as the cutoff moves', () => {
    const snapshot = snapshotOf({ birthDate: '2000-01-01', trips: [['2022-09-01', null]] });
    // 到 2023-03-04：2022 年 121 天、2023 年 63 天，共 184 天，没有多数，扣天数多的第 5 年。
    const early = computed(snapshot, '2023-03-04');
    expect(early.longAbsences[0]!.fullDaysAbroad).toBe(184);
    expect(early.longAbsences[0]!.chargedYearIndexes).toEqual([5]);
    // 到 2023-12-31：2023 年整年在外，第 6 年超过一半，被扣的年变成第 6 年。
    const late = computed(snapshot, '2023-12-31');
    expect(late.longAbsences[0]!.chargedYearIndexes).toEqual([6]);
    expect(outcomes(late).slice(4, 6)).toEqual(['5:counted', '6:long-absence']);
  });

  it('only counts a trip up to the cutoff when its return date is later', () => {
    const result = computed(
      snapshotOf({ birthDate: '2000-01-01', trips: [['2022-09-01', '2024-01-01']] }),
      '2023-03-04',
    );
    expect(result.longAbsences[0]!.fullDaysAbroad).toBe(184);
    expect(result.longAbsences[0]!.returnDate).toBe('2024-01-01');
  });

  it('ignores a trip that starts after the cutoff', () => {
    const result = computed(
      snapshotOf({ birthDate: '2000-01-01', trips: [['2025-01-01', '2026-06-01']] }),
      '2024-06-14',
    );
    expect(result.longAbsences).toEqual([]);
  });

  it('a long absence across the 18th birthday charges year 1 as the fallback', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [absence(addDays('2018-01-01', -150), addDays('2018-01-01', 39))],
      }),
      '2020-06-30',
    );
    // 整段 190 天都计入天数，18 岁之后只有 40 天，仍是长时间离境。
    expect(result.longAbsences[0]!.fullDaysAbroad).toBe(190);
    expect(result.longAbsences[0]!.chargedYearIndexes).toEqual([1]);
    expect(outcomes(result).slice(0, 2)).toEqual(['1:long-absence', '2:counted']);
  });

  it('a long absence entirely before the 18th birthday charges no year', () => {
    const result = computed(
      snapshotOf({ birthDate: '2000-01-01', trips: [['2016-01-01', '2016-12-31']] }),
      '2019-06-30',
    );
    expect(result.longAbsences).toHaveLength(1);
    expect(result.longAbsences[0]!.chargedYearIndexes).toEqual([]);
    expect(result.longAbsenceYears).toBe(0);
    expect(result.countedYears).toBe(1);
  });

  it('two long absences in the same year charge it once', () => {
    // 第一次：2018 年 85 天加 2019 年 100 天，没有多数，扣天数多的第 2 年；第二次整个落在第 2 年里。
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        trips: [
          absence(addDays('2019-01-01', -85), addDays('2019-01-01', 99)),
          absence('2019-04-12', addDays('2019-04-12', 189)),
        ],
      }),
      '2020-06-30',
    );
    expect(result.longAbsences.map((absence) => absence.chargedYearIndexes)).toEqual([[2], [2]]);
    expect(outcomes(result)).toEqual(['1:counted', '2:long-absence', '3:in-progress']);
    expect(result.longAbsenceYears).toBe(1);
  });

  it('E12: a charged year that also has a coverage gap counts only as long-absence', () => {
    const result = computed(
      snapshotOf({
        birthDate: '2000-01-01',
        coverage: [{ start: '2010-01-01', end: '2019-06-30' }, { start: '2019-07-02' }],
        trips: [absence('2019-03-01', addDays('2019-03-01', 190))],
      }),
      '2021-06-30',
    );
    expect(outcomes(result).slice(0, 3)).toEqual(['1:counted', '2:long-absence', '3:counted']);
    expect(result.longAbsenceYears).toBe(1);
    expect(result.incompleteRecordYears).toBe(0);
  });
});

describe('thresholds and the 40-year reference (BR4.1, BR4.2, E13, E14)', () => {
  it('E13: 12 counted years reach the 10-year threshold only', () => {
    const result = computed(
      snapshotOf({ birthDate: '1990-01-01', coverage: [{ start: '2000-01-01' }] }),
      '2020-03-01',
    );
    expect(result.countedYears).toBe(12);
    expect(result.yearsToTen).toBe(0);
    expect(result.yearsToTwenty).toBe(8);
    expect(result.yearsToForty).toBe(28);
    expect(result.partialFortieths).toBe(12);
  });

  it('E14: 3 counted years still show the gaps and 3/40', () => {
    const result = computed(snapshotOf({ birthDate: '2000-01-01' }), '2021-06-30');
    expect(result.countedYears).toBe(3);
    expect([result.yearsToTen, result.yearsToTwenty, result.yearsToForty]).toEqual([7, 17, 37]);
    expect(result.partialFortieths).toBe(3);
  });

  it('never goes negative and caps the reference at 40', () => {
    const result = computed(
      snapshotOf({ birthDate: '1950-01-01', coverage: [{ start: '1960-01-01' }] }),
      '2030-01-01',
    );
    expect(result.countedYears).toBe(62);
    expect([result.yearsToTen, result.yearsToTwenty, result.yearsToForty]).toEqual([0, 0, 0]);
    expect(result.partialFortieths).toBe(40);
  });
});

describe('result shape and failure', () => {
  it('returns copies of the official source links and the stat version', () => {
    const result = run(snapshotOf({ birthDate: '2000-01-01' }), '2024-06-14');
    expect(result.statVersion).toBe(OAS_STAT_VERSION);
    expect(result.sourceLinks).toEqual([...OAS_SOURCE_LINKS]);
    expect(result.sourceLinks).not.toBe(OAS_SOURCE_LINKS);
    for (const link of OAS_SOURCE_LINKS) expect(isOfficialUrl(link)).toBe(true);
  });

  it('does not change a frozen input', () => {
    const snapshot = deepFreeze(
      snapshotOf({ birthDate: '2000-01-01', trips: [['2022-09-01', null]] }),
    );
    expect(() => run(snapshot, '2024-06-14')).not.toThrow();
  });

  it('returns a failed result instead of throwing for an invalid date', () => {
    const snapshot = snapshotOf({ birthDate: '2000-01-01' });
    for (const input of [
      { snapshot, evaluationDate: '2025-02-30', knownThrough: '2025-01-01' },
      { snapshot, evaluationDate: '2025-01-02', knownThrough: 'not-a-date' },
    ]) {
      const result = evaluateOasResidence(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('VALIDATION_FAILED');
    }
  });

  it('returns a failed result for a snapshot with an invalid birth date', () => {
    const snapshot = snapshotOf({ birthDate: '2001-02-29' });
    const result = evaluateOasResidence({
      snapshot,
      evaluationDate: '2025-01-02',
      knownThrough: '2025-01-01',
    });
    expect(result.ok).toBe(false);
  });
});
