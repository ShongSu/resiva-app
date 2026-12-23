import { describe, expect, it } from 'vitest';
import { parseCalculationDate } from './calculationDate';
import { suggestedCitizenshipDays } from './safetyMargin';

const TODAY = '2026-12-22';

describe('parseCalculationDate', () => {
  it('accepts today, a past day, 1900-01-01 and the last allowed future day', () => {
    expect(parseCalculationDate('2026-12-22', TODAY)).toEqual({ ok: true, value: '2026-12-22' });
    expect(parseCalculationDate('2020-06-15', TODAY)).toEqual({ ok: true, value: '2020-06-15' });
    expect(parseCalculationDate('1900-01-01', TODAY)).toEqual({ ok: true, value: '1900-01-01' });
    expect(parseCalculationDate('2031-12-22', TODAY)).toEqual({ ok: true, value: '2031-12-22' });
  });

  it('rejects days that do not exist and malformed text', () => {
    for (const value of ['2026-02-30', '2025-02-29', '2026-13-01', '2026-1-1', '', 'abc']) {
      expect(parseCalculationDate(value, TODAY)).toEqual({ ok: false, error: 'INVALID_DATE' });
    }
  });

  it('rejects days before 1900-01-01', () => {
    expect(parseCalculationDate('1899-12-31', TODAY)).toEqual({ ok: false, error: 'BEFORE_1900' });
  });

  it('rejects days later than today plus 5 years', () => {
    expect(parseCalculationDate('2031-12-23', TODAY)).toEqual({
      ok: false,
      error: 'TOO_FAR_IN_FUTURE',
    });
  });

  it('follows the injected today for the upper bound, including 29 February', () => {
    expect(parseCalculationDate('2029-03-01', '2024-02-29').ok).toBe(true);
    expect(parseCalculationDate('2029-03-02', '2024-02-29')).toEqual({
      ok: false,
      error: 'TOO_FAR_IN_FUTURE',
    });
  });
});

describe('suggestedCitizenshipDays', () => {
  it('adds the safety margin to the target days', () => {
    expect(suggestedCitizenshipDays({ targetDays: 1095 }, 30)).toBe(1125);
    expect(suggestedCitizenshipDays({ targetDays: 1095 }, 0)).toBe(1095);
    expect(suggestedCitizenshipDays({ targetDays: 1095 }, 365)).toBe(1460);
  });
});
