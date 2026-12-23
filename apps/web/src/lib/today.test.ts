import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceLocalToday, yesterdayOf } from './today';

/** 设备当地日期换算和"昨天"（U1 代码审阅 R-03）。日期全部写死。 */
describe('deviceLocalToday', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses the device local calendar date of the given time', () => {
    expect(deviceLocalToday(new Date(2026, 11, 21, 23, 59))).toBe('2026-12-21');
    expect(deviceLocalToday(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
  });

  it('reads the fake system clock when no argument is given', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 2, 9, 12, 0));
    expect(deviceLocalToday()).toBe('2027-03-09');
  });
});

describe('yesterdayOf', () => {
  it('returns the previous day inside a month', () => {
    expect(yesterdayOf('2026-12-21')).toBe('2026-12-20');
  });

  it('crosses a month boundary', () => {
    expect(yesterdayOf('2026-03-01')).toBe('2026-02-28');
  });

  it('crosses a year boundary and a leap day', () => {
    expect(yesterdayOf('2027-01-01')).toBe('2026-12-31');
    expect(yesterdayOf('2028-03-01')).toBe('2028-02-29');
  });
});
