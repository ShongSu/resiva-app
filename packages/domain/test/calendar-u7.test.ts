import { describe, expect, it } from 'vitest';
import { buildSnapshot, fixtureId, type SnapshotSpec } from '@resiva/test-fixtures';
import {
  clipPlannedToFuture,
  compareIsoDate,
  normalizeDays,
  summarizeDays,
  type DailyStatus,
  type DateRange,
  type PersonFactsSnapshot,
  type PlannedParticipationInput,
} from '../src';
import { deepFreeze, evalPr } from './helpers';

/** 规格 U7 第 9 节的共同前提：今天 2026-06-01，knownThrough 2026-05-31。 */
const KNOWN_THROUGH = '2026-05-31';
const MOM = fixtureId(1);

const momSpec: SnapshotSpec = {
  profile: { id: MOM, nickname: 'Test Mom', trackingStartDate: '2020-01-01' },
  pr: [{ start: '2020-01-01' }],
  coverage: [{ start: '2020-01-01' }],
  trips: [['2026-05-10', '2026-05-20']],
};
const mom = buildSnapshot(momSpec);
const momPlan: PlannedParticipationInput = {
  profileId: MOM,
  plannedDepartureDate: '2026-06-10',
  plannedReturnDate: '2026-06-20',
};

const MAY: DateRange = { from: '2026-05-01', to: '2026-05-31' };
const JUNE: DateRange = { from: '2026-06-01', to: '2026-06-30' };

/** 日历一个月的做法：先裁剪计划，再传 knownThrough。 */
function monthOf(
  snapshot: PersonFactsSnapshot,
  month: DateRange,
  planned: ReadonlyArray<PlannedParticipationInput>,
): DailyStatus[] {
  return normalizeDays(snapshot, month, clipPlannedToFuture(planned, KNOWN_THROUGH), {
    knownThrough: KNOWN_THROUGH,
  });
}

/** 月汇总的范围：这个月 与 [开始记录日期, knownThrough] 的交集（可能为空）。 */
function summaryRange(snapshot: PersonFactsSnapshot, month: DateRange): DateRange {
  const start = snapshot.profile.trackingStartDate;
  const from = compareIsoDate(month.from, start) >= 0 ? month.from : start;
  const to = compareIsoDate(month.to, KNOWN_THROUGH) <= 0 ? month.to : KNOWN_THROUGH;
  return { from, to };
}

const stateOn = (days: ReadonlyArray<DailyStatus>, date: string) =>
  days.find((day) => day.date === date)?.state;

describe('T9 calendar: May and June for Test Mom', () => {
  it('T9 May: the 11th to the 19th are away, the other 22 days are in Canada; the summary is 22 in, 9 out, 0 unknown', () => {
    const days = monthOf(mom, MAY, [momPlan]);
    expect(days).toHaveLength(31);
    const away = days.filter((day) => day.state === 'full-day-abroad').map((day) => day.date);
    expect(away).toEqual(
      Array.from({ length: 9 }, (_, i) => `2026-05-${String(11 + i).padStart(2, '0')}`),
    );
    expect(days.filter((day) => day.state === 'in-canada')).toHaveLength(22);
    // 出入境当天按在加拿大算。
    expect(stateOn(days, '2026-05-10')).toBe('in-canada');
    expect(stateOn(days, '2026-05-20')).toBe('in-canada');
    const summary = summarizeDays(days, summaryRange(mom, MAY));
    expect(summary.totals).toEqual({
      'in-canada': 22,
      'full-day-abroad': 9,
      unknown: 0,
      planned: 0,
    });
    expect(summary.totalDays).toBe(31);
  });

  it('T9 June: the 11th to the 19th are planned, the other days are unknown, and the summary range is empty', () => {
    const days = monthOf(mom, JUNE, [momPlan]);
    const planned = days.filter((day) => day.state === 'planned').map((day) => day.date);
    expect(planned).toEqual(
      Array.from({ length: 9 }, (_, i) => `2026-06-${String(11 + i).padStart(2, '0')}`),
    );
    expect(days.filter((day) => day.state === 'unknown')).toHaveLength(21);
    expect(days.some((day) => day.state === 'in-canada' || day.state === 'full-day-abroad')).toBe(
      false,
    );
    const range = summaryRange(mom, JUNE);
    expect(compareIsoDate(range.from, range.to)).toBeGreaterThan(0);
    const summary = summarizeDays(days, range);
    expect(summary.totalDays).toBe(0);
    expect(summary.totals).toEqual({
      'in-canada': 0,
      'full-day-abroad': 0,
      unknown: 0,
      planned: 0,
    });
  });

  it('T9 a month that starts before the tracking start counts only from the start day', () => {
    const late = buildSnapshot({
      ...momSpec,
      profile: { id: MOM, trackingStartDate: '2026-05-16' },
      coverage: [{ start: '2026-05-16' }],
      trips: [],
    });
    const days = monthOf(late, MAY, []);
    const summary = summarizeDays(days, summaryRange(late, MAY));
    expect(summaryRange(late, MAY)).toEqual({ from: '2026-05-16', to: '2026-05-31' });
    expect(summary.totals['in-canada']).toBe(16);
    expect(summary.totals.unknown).toBe(0);
    // 开始记录之前的 15 天没有覆盖，状态是未知，但不在汇总范围里。
    expect(days.filter((day) => day.state === 'unknown')).toHaveLength(15);
  });
});

describe('T10 calendar summary agrees with the PR rule', () => {
  /** 在规则的窗口里，用同一批日子汇总，取"在加拿大且为 PR"和"未知且为 PR"。 */
  function compare(snapshot: PersonFactsSnapshot, evaluationDate: string) {
    const evaluation = evalPr(snapshot, evaluationDate, KNOWN_THROUGH);
    if (evaluation.counts === null || evaluation.window === undefined) {
      throw new Error('the rule gave no counts');
    }
    const window = evaluation.window;
    const days = normalizeDays(snapshot, window, [], { knownThrough: KNOWN_THROUGH });
    const summary = summarizeDays(days, {
      from:
        compareIsoDate(window.from, snapshot.profile.trackingStartDate) >= 0
          ? window.from
          : snapshot.profile.trackingStartDate,
      to: compareIsoDate(window.to, KNOWN_THROUGH) <= 0 ? window.to : KNOWN_THROUGH,
    });
    return {
      window,
      confirmed: summary.counts['in-canada']['permanent-resident'],
      unknown: summary.counts.unknown['permanent-resident'],
      rule: evaluation.counts,
    };
  }

  it('T10 evaluation date 2026-06-01: window 2021-06-01 to 2026-05-31, 1,817 days confirmed and 0 unknown on both sides', () => {
    const result = compare(mom, '2026-06-01');
    expect(result.window).toEqual({ from: '2021-06-01', to: '2026-05-31' });
    expect(result.confirmed).toBe(1817);
    expect(result.unknown).toBe(0);
    expect(result.rule.confirmedDays).toBe(1817);
    expect(result.rule.unknownDays).toBe(0);
  });

  it('T10 evaluation date 2026-05-16 (window starts mid-month): 1,821 confirmed and 0 unknown on both sides', () => {
    const result = compare(mom, '2026-05-16');
    expect(result.window).toEqual({ from: '2021-05-16', to: '2026-05-15' });
    expect(result.confirmed).toBe(1821);
    expect(result.unknown).toBe(0);
    expect(result.rule.confirmedDays).toBe(1821);
    expect(result.rule.unknownDays).toBe(0);
  });

  it('T10 a person with a status gap: days without PR status count on neither side', () => {
    const gap = buildSnapshot({
      ...momSpec,
      pr: [{ start: '2020-01-01', end: '2022-12-31' }, { start: '2023-03-01' }],
    });
    const result = compare(gap, '2026-06-01');
    // 2023-01-01 至 2023-02-28 共 59 天没有 PR 身份。
    expect(result.confirmed).toBe(1817 - 59);
    expect(result.confirmed).toBe(result.rule.confirmedDays);
    expect(result.unknown).toBe(result.rule.unknownDays);
  });

  it('T10 a person with an ongoing trip: the days since leaving are away on both sides', () => {
    const ongoing = buildSnapshot({ ...momSpec, trips: [['2026-05-20', null]] });
    const result = compare(ongoing, '2026-06-01');
    expect(result.confirmed).toBe(1826 - 11);
    expect(result.confirmed).toBe(result.rule.confirmedDays);
    expect(result.unknown).toBe(result.rule.unknownDays);
  });

  it('T10 a person with an uncovered stretch: unknown days match on both sides', () => {
    const holes = buildSnapshot({
      ...momSpec,
      coverage: [{ start: '2020-01-01', end: '2023-12-31' }, { start: '2024-02-01' }],
    });
    const result = compare(holes, '2026-06-01');
    expect(result.unknown).toBeGreaterThan(0);
    expect(result.unknown).toBe(result.rule.unknownDays);
    expect(result.confirmed).toBe(result.rule.confirmedDays);
  });
});

describe('T11 days without a valid status', () => {
  const noStatus = buildSnapshot({
    ...momSpec,
    pr: [{ start: '2020-06-01' }],
    trips: [],
  });

  it('T11 days before the PR start show their state and the qualifying status none', () => {
    const days = normalizeDays(noStatus, { from: '2020-05-25', to: '2020-06-05' }, [], {
      knownThrough: KNOWN_THROUGH,
    });
    const none = days.filter((day) => day.qualifyingStatus === 'none');
    expect(none.map((day) => day.date)).toEqual(
      Array.from({ length: 7 }, (_, i) => `2020-05-${25 + i}`),
    );
    expect(none.every((day) => day.state === 'in-canada')).toBe(true);
    expect(days.filter((day) => day.qualifyingStatus === 'permanent-resident')).toHaveLength(5);
  });

  it('T11 the summary lists the no-status days on their own, across states, and leaves planned days out of that count', () => {
    const planned: PlannedParticipationInput = {
      profileId: MOM,
      plannedDepartureDate: '2026-06-10',
      plannedReturnDate: '2026-06-14',
    };
    const days = normalizeDays(
      buildSnapshot({ ...momSpec, pr: [], trips: [['2020-02-01', '2020-02-05']] }),
      { from: '2020-01-30', to: '2020-02-07' },
      [],
      { knownThrough: KNOWN_THROUGH },
    );
    const summary = summarizeDays(days, { from: '2020-01-30', to: '2020-02-07' });
    // 2020-01-30、01-31、02-01、02-05、02-06、02-07 在加拿大；02-02 至 02-04 整天在外。
    expect(summary.counts['in-canada'].none).toBe(6);
    expect(summary.counts['full-day-abroad'].none).toBe(3);
    expect(summary.withoutStatusDays).toBe(9);

    const future = normalizeDays(
      buildSnapshot({ ...momSpec, pr: [], trips: [] }),
      { from: '2026-06-08', to: '2026-06-16' },
      clipPlannedToFuture([planned], KNOWN_THROUGH),
      { knownThrough: KNOWN_THROUGH },
    );
    const futureSummary = summarizeDays(future, { from: '2026-06-08', to: '2026-06-16' });
    expect(futureSummary.totals.planned).toBe(3);
    expect(futureSummary.counts.planned.none).toBe(3);
    expect(futureSummary.withoutStatusDays).toBe(futureSummary.counts.unknown.none);
  });
});

describe('T12 normalizeDays with and without the fourth argument', () => {
  const range = { from: '2026-05-25', to: '2026-06-20' };

  it('T12 without the fourth argument the result is identical, with and without planned', () => {
    const baseline = normalizeDays(mom, range);
    expect(normalizeDays(mom, range, undefined)).toEqual(baseline);
    expect(normalizeDays(mom, range, [])).toEqual(baseline);
    expect(normalizeDays(mom, range, [momPlan])).toEqual(normalizeDays(mom, range, [momPlan], {}));
    expect(normalizeDays(mom, range, [momPlan], {})).toEqual(
      normalizeDays(mom, range, [momPlan], { knownThrough: undefined }),
    );
    // 不传时，开放覆盖区间让晚于记录日期的日子仍是"在加拿大"（U4 行为）。
    expect(stateOn(baseline, '2026-06-05')).toBe('in-canada');
  });

  it('T12 with only knownThrough, days after it are only planned or unknown, and earlier days are unchanged', () => {
    const plain = normalizeDays(mom, range, [momPlan]);
    const cut = normalizeDays(mom, range, [momPlan], { knownThrough: KNOWN_THROUGH });
    const after = cut.filter((day) => compareIsoDate(day.date, KNOWN_THROUGH) > 0);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((day) => day.state === 'planned' || day.state === 'unknown')).toBe(true);
    expect(stateOn(cut, '2026-06-12')).toBe('planned');
    expect(stateOn(cut, '2026-06-05')).toBe('unknown');
    const before = (days: DailyStatus[]) =>
      days.filter((day) => compareIsoDate(day.date, KNOWN_THROUGH) <= 0);
    expect(before(cut)).toEqual(before(plain));
  });

  it('T12 knownThrough does not change the qualifying status of any day', () => {
    const plain = normalizeDays(mom, range);
    const cut = normalizeDays(mom, range, undefined, { knownThrough: KNOWN_THROUGH });
    expect(cut.map((day) => day.qualifyingStatus)).toEqual(
      plain.map((day) => day.qualifyingStatus),
    );
  });

  it('T12 an ongoing trip shows as away up to knownThrough and unknown after it', () => {
    const ongoing = buildSnapshot({ ...momSpec, trips: [['2026-05-20', null]] });
    const days = normalizeDays(ongoing, range, undefined, { knownThrough: KNOWN_THROUGH });
    expect(stateOn(days, '2026-05-31')).toBe('full-day-abroad');
    expect(stateOn(days, '2026-06-01')).toBe('unknown');
  });
});

describe('T16 plans that are already in the past', () => {
  const stale: PlannedParticipationInput = {
    profileId: MOM,
    plannedDepartureDate: '2026-03-01',
    plannedReturnDate: '2026-03-10',
  };
  const MARCH: DateRange = { from: '2026-03-01', to: '2026-03-31' };

  it('T16 clipping drops a plan that lies wholly in the past; March shows the record, not "planned"', () => {
    expect(clipPlannedToFuture([stale], KNOWN_THROUGH)).toEqual([]);
    const days = monthOf(mom, MARCH, [stale]);
    expect(days.some((day) => day.state === 'planned')).toBe(false);
    expect(days.every((day) => day.state === 'in-canada')).toBe(true);
    const summary = summarizeDays(days, summaryRange(mom, MARCH));
    expect(summary.totals['in-canada']).toBe(31);
    expect(summary.totals.planned).toBe(0);
  });

  it('T16 without the clip, the same plan would wrongly turn past days into "planned" (why the clip exists)', () => {
    const unclipped = normalizeDays(mom, MARCH, [stale], { knownThrough: KNOWN_THROUGH });
    expect(unclipped.filter((day) => day.state === 'planned')).toHaveLength(8);
  });

  it('T16 a plan that crosses knownThrough keeps only its days after knownThrough', () => {
    const crossing: PlannedParticipationInput = {
      profileId: MOM,
      plannedDepartureDate: '2026-05-20',
      plannedReturnDate: '2026-06-10',
    };
    const clipped = clipPlannedToFuture([crossing], KNOWN_THROUGH);
    expect(clipped).toEqual([{ ...crossing, plannedDepartureDate: KNOWN_THROUGH }]);
    const days = normalizeDays(
      buildSnapshot({ ...momSpec, trips: [] }),
      { from: '2026-05-28', to: '2026-06-12' },
      clipped,
      { knownThrough: KNOWN_THROUGH },
    );
    const planned = days.filter((day) => day.state === 'planned').map((day) => day.date);
    expect(planned).toEqual(Array.from({ length: 9 }, (_, i) => `2026-06-0${1 + i}`));
  });

  it('T16 clipping boundaries: a plan whose only full day is knownThrough is dropped, one whose first full day is after it is kept as it is', () => {
    const ends = { ...stale, plannedDepartureDate: '2026-05-30', plannedReturnDate: '2026-06-01' };
    expect(clipPlannedToFuture([ends], KNOWN_THROUGH)).toEqual([]);
    const starts = {
      ...stale,
      plannedDepartureDate: '2026-05-31',
      plannedReturnDate: '2026-06-02',
    };
    const kept = clipPlannedToFuture([starts], KNOWN_THROUGH);
    expect(kept).toHaveLength(1);
    expect(kept[0]).toBe(starts);
    const future = {
      ...stale,
      plannedDepartureDate: '2026-07-01',
      plannedReturnDate: '2026-07-05',
    };
    expect(clipPlannedToFuture([future], KNOWN_THROUGH)[0]).toBe(future);
  });

  it('T16 clipping keeps the order and every other field, and does not modify its input', () => {
    const first = { ...stale, plannedDepartureDate: '2026-06-02', plannedReturnDate: '2026-06-05' };
    const second = {
      ...stale,
      profileId: fixtureId(9),
      plannedDepartureDate: '2026-05-01',
      plannedReturnDate: '2026-06-03',
    };
    const input = deepFreeze([first, second]);
    const clipped = clipPlannedToFuture(input, KNOWN_THROUGH);
    expect(clipped).toEqual([first, { ...second, plannedDepartureDate: KNOWN_THROUGH }]);
    expect(input[1]?.plannedDepartureDate).toBe('2026-05-01');
  });
});

describe('summarizeDays', () => {
  const days = normalizeDays(mom, MAY, undefined, { knownThrough: KNOWN_THROUGH });

  it('counts every state and status pair inside the range and ignores days outside it', () => {
    const summary = summarizeDays(days, { from: '2026-05-08', to: '2026-05-12' });
    expect(summary.range).toEqual({ from: '2026-05-08', to: '2026-05-12' });
    expect(summary.counts['in-canada']['permanent-resident']).toBe(3);
    expect(summary.counts['full-day-abroad']['permanent-resident']).toBe(2);
    expect(summary.totalDays).toBe(5);
    expect(summary.withoutStatusDays).toBe(0);
  });

  it('an empty range, an empty list, and a range with no matching days all give zero', () => {
    for (const result of [
      summarizeDays(days, { from: '2026-05-10', to: '2026-05-09' }),
      summarizeDays([], MAY),
      summarizeDays(days, { from: '2030-01-01', to: '2030-01-31' }),
    ]) {
      expect(result.totalDays).toBe(0);
      expect(Object.values(result.totals).every((count) => count === 0)).toBe(true);
    }
  });

  it('is a pure function: frozen input is accepted and the same input gives the same result', () => {
    const frozen = deepFreeze([...days]);
    expect(summarizeDays(frozen, MAY)).toEqual(summarizeDays(days, MAY));
  });

  it('the calendar functions do not read the system clock (the lint rule already forbids a random source)', () => {
    const realNow = Date.now;
    let calls = 0;
    Date.now = () => {
      calls += 1;
      return realNow();
    };
    try {
      summarizeDays(monthOf(mom, MAY, [momPlan]), MAY);
      clipPlannedToFuture(
        [momPlan, { ...momPlan, plannedDepartureDate: '2026-01-01' }],
        KNOWN_THROUGH,
      );
    } finally {
      Date.now = realNow;
    }
    expect(calls).toBe(0);
  });
});
