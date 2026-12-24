import { describe, expect, it } from 'vitest';
import type { IsoDate } from '@resiva/domain';
import {
  buildWeeks,
  clampMonth,
  firstDayOf,
  lastDayOf,
  monthFromIndex,
  monthIndex,
  monthOf,
  shiftMonth,
  weekdayOf,
  WEEKDAY_KEYS,
} from './calendarHelpers';

/** 日历的月份和网格计算（US4.10，functional-spec 第 6 节）。只用写死的日期。 */
describe('calendarHelpers: months (US4.10)', () => {
  it('converts a month to an index and back for every month of several years', () => {
    for (let year = 2019; year <= 2032; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        expect(monthFromIndex(monthIndex({ year, month }))).toEqual({ year, month });
      }
    }
    expect(monthIndex({ year: 2026, month: 6 })).toBe(2026 * 12 + 5);
  });

  it('reads the month of an ISO date and rejects an invalid one', () => {
    expect(monthOf('2026-06-15' as IsoDate)).toEqual({ year: 2026, month: 6 });
    expect(monthOf('2024-02-29' as IsoDate)).toEqual({ year: 2024, month: 2 });
    expect(() => monthOf('2026-13-01' as IsoDate)).toThrow('INVALID_ISO_DATE');
    expect(() => monthOf('not-a-date' as IsoDate)).toThrow(RangeError);
  });

  it('shifts across year boundaries in both directions and by more than a year', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 6 }, 0)).toEqual({ year: 2026, month: 6 });
    expect(shiftMonth({ year: 2026, month: 6 }, 18)).toEqual({ year: 2027, month: 12 });
    expect(shiftMonth({ year: 2026, month: 6 }, -30)).toEqual({ year: 2023, month: 12 });
  });

  it('clamps a month into the allowed range', () => {
    const first = { year: 2026, month: 4 };
    const last = { year: 2031, month: 6 };
    expect(clampMonth({ year: 2025, month: 1 }, first, last)).toBe(first);
    expect(clampMonth({ year: 2040, month: 1 }, first, last)).toBe(last);
    const inside = { year: 2028, month: 9 };
    expect(clampMonth(inside, first, last)).toBe(inside);
    expect(clampMonth(first, first, last)).toBe(first);
    expect(clampMonth(last, first, last)).toBe(last);
  });

  it('gives the first and last day of a month, including February in leap and common years', () => {
    expect(firstDayOf({ year: 2026, month: 6 })).toBe('2026-06-01');
    expect(lastDayOf({ year: 2026, month: 6 })).toBe('2026-06-30');
    expect(lastDayOf({ year: 2026, month: 12 })).toBe('2026-12-31');
    expect(lastDayOf({ year: 2024, month: 2 })).toBe('2024-02-29');
    expect(lastDayOf({ year: 2026, month: 2 })).toBe('2026-02-28');
    expect(lastDayOf({ year: 2100, month: 2 })).toBe('2100-02-28');
  });
});

describe('calendarHelpers: weekday and grid (US4.10)', () => {
  it('finds the weekday, with Sunday as 0', () => {
    expect(weekdayOf('1970-01-01' as IsoDate)).toBe(4);
    expect(weekdayOf('1969-12-31' as IsoDate)).toBe(3);
    expect(weekdayOf('2000-01-02' as IsoDate)).toBe(0);
    expect(weekdayOf('2026-06-01' as IsoDate)).toBe(1);
    expect(weekdayOf('2026-06-06' as IsoDate)).toBe(6);
    expect(WEEKDAY_KEYS).toHaveLength(7);
    expect(WEEKDAY_KEYS[0]).toBe('sun');
  });

  it('builds June 2026 as five weeks with one blank before the 1st and four after the 30th', () => {
    const weeks = buildWeeks({ year: 2026, month: 6 });
    expect(weeks).toHaveLength(5);
    for (const week of weeks) expect(week).toHaveLength(7);
    expect(weeks[0]?.[0]).toBeNull();
    expect(weeks[0]?.[1]).toBe('2026-06-01');
    expect(weeks[4]?.slice(3)).toEqual([null, null, null, null]);
    expect(weeks[4]?.[2]).toBe('2026-06-30');
    const dates = weeks.flat().filter((cell): cell is IsoDate => cell !== null);
    expect(dates).toHaveLength(30);
  });

  it('builds February 2026 as exactly four full weeks with no blanks', () => {
    const weeks = buildWeeks({ year: 2026, month: 2 });
    expect(weeks).toHaveLength(4);
    expect(weeks.flat().every((cell) => cell !== null)).toBe(true);
    expect(weeks[0]?.[0]).toBe('2026-02-01');
    expect(weeks[3]?.[6]).toBe('2026-02-28');
  });

  it('keeps days in order, each in the column of its weekday, for a month that needs six rows', () => {
    // 2026-08 开始于星期六，31 天，要六行。
    const weeks = buildWeeks({ year: 2026, month: 8 });
    expect(weeks).toHaveLength(6);
    weeks.forEach((week) =>
      week.forEach((cell, column) => {
        if (cell !== null) expect(weekdayOf(cell)).toBe(column);
      }),
    );
    const dates = weeks.flat().filter((cell): cell is IsoDate => cell !== null);
    expect(dates[0]).toBe('2026-08-01');
    expect(dates.at(-1)).toBe('2026-08-31');
    expect([...dates].sort()).toEqual(dates);
  });
});
