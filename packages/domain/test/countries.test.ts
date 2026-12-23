import { describe, expect, it } from 'vitest';
import { TRIP_COUNTRY_CODES, isTripCountryCode } from '../src';

describe('国家代码清单（V7）', () => {
  it('是 249 个不重复的大写两位代码，按字母顺序排列', () => {
    expect(TRIP_COUNTRY_CODES).toHaveLength(249);
    expect(new Set(TRIP_COUNTRY_CODES).size).toBe(249);
    expect(TRIP_COUNTRY_CODES.every((code) => /^[A-Z]{2}$/.test(code))).toBe(true);
    expect([...TRIP_COUNTRY_CODES].sort()).toEqual(TRIP_COUNTRY_CODES);
  });

  it('包含常用的国家和地区代码', () => {
    for (const code of ['CA', 'CN', 'US', 'GB', 'HK', 'TW', 'JP', 'AU', 'ZW', 'FR']) {
      expect(isTripCountryCode(code)).toBe(true);
    }
  });

  it('不含已废弃的代码、小写、自由文本和空字符串', () => {
    for (const code of [
      'AN',
      'CS',
      'SU',
      'YU',
      'ZR',
      'DD',
      'cn',
      'Ca',
      'CAN',
      'China',
      '',
      ' CN',
    ]) {
      expect(isTripCountryCode(code)).toBe(false);
    }
  });
});
