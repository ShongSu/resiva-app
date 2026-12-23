import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareIsoDate,
  countDaysInclusive,
  daysBetween,
  fromDayNumber,
  isLeapYear,
  isValidIsoDate,
  parseIsoDate,
  sameDayYearsAfter,
  sameDayYearsBefore,
  toDayNumber,
} from '../src/calendar';

describe('calendar: validation and parsing', () => {
  it('accepts real calendar dates including leap days', () => {
    expect(isValidIsoDate('2026-12-21')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2000-02-29')).toBe(true);
  });

  it('rejects dates that do not exist or are badly formatted', () => {
    expect(isValidIsoDate('2025-02-29')).toBe(false);
    expect(isValidIsoDate('1900-02-29')).toBe(false);
    expect(isValidIsoDate('2026-04-31')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-00-10')).toBe(false);
    expect(isValidIsoDate('2026-1-01')).toBe(false);
    expect(isValidIsoDate('2026-12-21T00:00:00Z')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
    expect(isValidIsoDate(20261221)).toBe(false);
    expect(parseIsoDate('2026-02-30')).toBeNull();
  });

  it('applies century leap-year rules', () => {
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
  });
});

describe('calendar: day numbers', () => {
  it('maps the epoch and known dates to day numbers', () => {
    expect(toDayNumber('1970-01-01')).toBe(0);
    expect(toDayNumber('1969-12-31')).toBe(-1);
    expect(toDayNumber('2000-03-01')).toBe(11017);
  });

  it('round-trips every day across leap and century years', () => {
    const start = toDayNumber('1899-12-01');
    const end = toDayNumber('2101-03-01');
    for (let day = start; day <= end; day += 1) {
      expect(toDayNumber(fromDayNumber(day))).toBe(day);
    }
  });

  it('throws on invalid input instead of guessing', () => {
    expect(() => toDayNumber('2025-02-29')).toThrow(RangeError);
    expect(() => fromDayNumber(1.5)).toThrow(RangeError);
  });
});

describe('calendar: arithmetic', () => {
  it('adds days across month ends and leap days', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-03-31', 30)).toBe('2026-04-30');
  });

  it('counts days between dates and inclusive ranges', () => {
    expect(daysBetween('2025-07-01', '2025-07-15')).toBe(14);
    expect(countDaysInclusive('2021-01-01', '2025-12-31')).toBe(1826);
    expect(countDaysInclusive('2026-01-01', '2026-01-01')).toBe(1);
    expect(countDaysInclusive('2026-01-02', '2026-01-01')).toBe(0);
  });

  it('compares dates chronologically', () => {
    expect(compareIsoDate('2026-01-01', '2026-01-02')).toBeLessThan(0);
    expect(compareIsoDate('2026-01-02', '2026-01-02')).toBe(0);
    expect(compareIsoDate('2027-01-01', '2026-12-31')).toBeGreaterThan(0);
  });
});

describe('calendar: same day N years before/after', () => {
  it('keeps the month and day for ordinary dates', () => {
    expect(sameDayYearsBefore('2026-12-22', 5)).toBe('2021-12-22');
    expect(sameDayYearsAfter('2023-03-01', 5)).toBe('2028-03-01');
  });

  it('maps February 29 to March 1 when the target year has no leap day', () => {
    expect(sameDayYearsBefore('2028-02-29', 5)).toBe('2023-03-01');
    expect(sameDayYearsAfter('2024-02-29', 5)).toBe('2029-03-01');
  });

  it('keeps February 29 when the target year is a leap year', () => {
    expect(sameDayYearsBefore('2028-02-29', 4)).toBe('2024-02-29');
    expect(sameDayYearsAfter('1996-02-29', 4)).toBe('2000-02-29');
    expect(sameDayYearsAfter('2096-02-29', 4)).toBe('2100-03-01');
  });

  it('rejects invalid input', () => {
    expect(() => sameDayYearsBefore('2025-02-29', 5)).toThrow(RangeError);
  });
});
