import { afterEach, describe, expect, it, vi } from 'vitest';
import { toLocalDate } from './localDate';

describe('toLocalDate', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('按设备当地日期换算时间戳', () => {
    const date = new Date('2026-03-05T12:00:00.000Z');
    const expected = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
    expect(toLocalDate('2026-03-05T12:00:00.000Z')).toBe(expected);
  });

  it('当地日期可以与 UTC 日期不同', () => {
    vi.spyOn(Date.prototype, 'getFullYear').mockReturnValue(2026);
    vi.spyOn(Date.prototype, 'getMonth').mockReturnValue(2);
    vi.spyOn(Date.prototype, 'getDate').mockReturnValue(4);
    expect(toLocalDate('2026-03-05T01:00:00.000Z')).toBe('2026-03-04');
  });

  it('无法解析时取日期部分', () => {
    expect(toLocalDate('2026-03-05 bad')).toBe('2026-03-05');
  });
});
