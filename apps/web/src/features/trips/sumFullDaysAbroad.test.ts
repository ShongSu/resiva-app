import { describe, expect, it } from 'vitest';
import { sumFullDaysAbroad, type TripRow } from './tripRows';

/** 只填合计用到的字段；其余字段与计算无关。 */
function row(profileId: string, departureDate: string, returnDate: string | null): TripRow {
  return {
    key: `${profileId}-${departureDate}`,
    item: {} as TripRow['item'],
    participation: {
      profileId,
      departureDate,
      returnDate,
      ongoing: returnDate === null,
    } as TripRow['participation'],
  };
}

const KNOWN_THROUGH = '2026-12-20';

describe('sumFullDaysAbroad', () => {
  it('adds the full days of each trip, not counting the departure and return days', () => {
    const total = sumFullDaysAbroad(
      [row('mom', '2025-01-01', '2025-01-11'), row('mom', '2025-03-01', '2025-03-03')],
      KNOWN_THROUGH,
    );
    expect(total).toEqual({ days: 9 + 1, people: 1, ongoing: 0 });
  });

  it('counts a same-day trip and a next-day return as zero full days', () => {
    const total = sumFullDaysAbroad(
      [row('mom', '2025-05-01', '2025-05-01'), row('mom', '2025-06-01', '2025-06-02')],
      KNOWN_THROUGH,
    );
    expect(total.days).toBe(0);
  });

  it('counts an ongoing trip up to the known-through date', () => {
    const total = sumFullDaysAbroad([row('mom', '2026-12-10', null)], KNOWN_THROUGH);
    expect(total).toEqual({ days: 10, people: 1, ongoing: 1 });
  });

  it('only counts the days inside the selected period', () => {
    const total = sumFullDaysAbroad([row('mom', '2024-12-25', '2025-01-05')], KNOWN_THROUGH, {
      from: '2025-01-01',
      to: '2025-12-31',
    });
    // 2025-01-01 至 2025-01-04 是范围内的整天在外日子。
    expect(total.days).toBe(4);
  });

  it('adds the days of several people and reports how many people there are', () => {
    const total = sumFullDaysAbroad(
      [row('mom', '2025-01-01', '2025-01-11'), row('dad', '2025-01-01', '2025-01-11')],
      KNOWN_THROUGH,
    );
    expect(total).toEqual({ days: 18, people: 2, ongoing: 0 });
  });

  it('returns zero for an empty list', () => {
    expect(sumFullDaysAbroad([], KNOWN_THROUGH)).toEqual({ days: 0, people: 0, ongoing: 0 });
  });
});
