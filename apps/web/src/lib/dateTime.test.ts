import { describe, expect, it } from 'vitest';
import { formatDateTime } from './dateTime';

/**
 * 备份时间、恢复点时间的显示（functional-spec 第 2、4 节）。
 * 用不带时区的本地时间写死，所以结果不随运行机器的时区变化。
 */
describe('formatDateTime', () => {
  it('shows the device-local date in the English style, then the time', () => {
    const text = formatDateTime('2026-06-01T09:30:00', 'en-CA');
    expect(text.startsWith('Jun 1, 2026 ')).toBe(true);
    expect(text).toMatch(/09:30/);
  });

  it('shows the date in the Chinese style, then the time', () => {
    const text = formatDateTime('2026-06-01T09:30:00', 'zh-Hans');
    expect(text.startsWith('2026年6月1日 ')).toBe(true);
    expect(text).toMatch(/09:30/);
  });

  it('uses the local calendar day for a timestamp stored in UTC', () => {
    const stored = new Date(2026, 5, 1, 23, 45).toISOString();
    expect(formatDateTime(stored, 'en-CA').startsWith('Jun 1, 2026 ')).toBe(true);
  });

  it('returns a value that cannot be read as a date unchanged', () => {
    expect(formatDateTime('not a date', 'en-CA')).toBe('not a date');
    expect(formatDateTime('', 'zh-Hans')).toBe('');
  });
});
