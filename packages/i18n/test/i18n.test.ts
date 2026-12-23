import { describe, expect, it } from 'vitest';
import enCA from '../src/en-CA.json';
import zhHans from '../src/zh-Hans.json';
import { TRIP_COUNTRY_CODES } from '@resiva/domain';
import {
  createI18n,
  formatCountryName,
  formatDays,
  formatDisplayDate,
  formatMonthName,
  formatPeriod,
  formatWeekdayNames,
  isSupportedLanguage,
  sortCountryCodes,
} from '../src';

function flatten(value: unknown, prefix = ''): Map<string, unknown> {
  const entries = new Map<string, unknown>();
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (child !== null && typeof child === 'object') {
        flatten(child, path).forEach((leaf, leafPath) => entries.set(leafPath, leaf));
      } else {
        entries.set(path, child);
      }
    }
  }
  return entries;
}

const placeholders = (text: unknown) =>
  [...String(text).matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort();

/** 去掉复数后缀：英文用 _one/_other，中文只写不带后缀的键。 */
const stripPlural = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, '');
const baseKeys = (resource: unknown) =>
  [...new Set([...flatten(resource).keys()].map(stripPlural))].sort();

describe('i18n: resource files', () => {
  it('en-CA and zh-Hans have the same keys once plural suffixes are removed (NFR11.1)', () => {
    expect(baseKeys(zhHans)).toEqual(baseKeys(enCA));
  });

  it('gives every English key that takes a count both _one and _other forms', () => {
    const english = flatten(enCA);
    for (const [key, text] of english) {
      if (!/\{\{count\}\}/.test(String(text)) || !/_(one|other)$/.test(key)) continue;
      const base = stripPlural(key);
      expect(english.has(`${base}_one`), base).toBe(true);
      expect(english.has(`${base}_other`), base).toBe(true);
    }
    expect(english.has('manage.statusPeriods_one')).toBe(true);
  });

  it('keeps Chinese keys that take a count without plural suffixes', () => {
    for (const key of flatten(zhHans).keys()) {
      expect(key, key).toBe(stripPlural(key));
    }
  });

  it('has no empty strings in either language', () => {
    for (const resource of [enCA, zhHans]) {
      for (const [key, text] of flatten(resource)) {
        expect(typeof text === 'string' && text.trim().length > 0, key).toBe(true);
      }
    }
  });

  it('uses the same interpolation variables in both languages', () => {
    const zh = flatten(zhHans);
    for (const [key, text] of flatten(enCA)) {
      const zhText = zh.get(key) ?? zh.get(stripPlural(key));
      expect(placeholders(zhText), key).toEqual(placeholders(text));
    }
  });

  it('includes the privacy notice about unencrypted storage', () => {
    expect(zhHans.onboarding.privacy.notEncrypted).toBe('浏览器存储没有加密，建议开启设备锁屏。');
    expect(enCA.onboarding.privacy.notEncrypted).toContain('not encrypted');
  });
});

describe('i18n: runtime', () => {
  it('translates, switches language and escapes interpolated values', () => {
    const i18n = createI18n('en-CA');
    expect(i18n.t('nav.overview')).toBe('Overview');
    void i18n.changeLanguage('zh-Hans');
    expect(i18n.t('nav.overview')).toBe('总览');
    expect(i18n.t('overview.viewing', { name: '<b>x</b>' })).toBe('正在查看 &lt;b&gt;x&lt;/b&gt;');
    expect(isSupportedLanguage('zh-Hans')).toBe(true);
    expect(isSupportedLanguage('fr-CA')).toBe(false);
  });
});

describe('i18n: whole sentences (U2)', () => {
  it('picks the English plural form for counts 1 and 2', () => {
    const i18n = createI18n('en-CA');
    expect(i18n.t('manage.statusPeriods', { count: 1 })).toBe('1 status period');
    expect(i18n.t('manage.statusPeriods', { count: 2 })).toBe('2 status periods');
    expect(i18n.t('manage.tripsRemoved', { count: 1 })).toContain('1 trip has only');
  });

  it('uses the single Chinese form for counts 1 and 2', () => {
    const i18n = createI18n('zh-Hans');
    expect(i18n.t('manage.statusPeriods', { count: 1 })).toBe('身份区间 1 段');
    expect(i18n.t('manage.statusPeriods', { count: 2 })).toBe('身份区间 2 段');
    expect(i18n.t('manage.tripsRemoved', { count: 2 })).toBe(
      '其中 2 次出行只有他一人，会被整条删除',
    );
  });

  it('builds the overlap sentence from a formatted period in both languages', () => {
    const en = createI18n('en-CA');
    const open = formatPeriod(en.t, 'en-CA', 'PR', '2021-03-01', null);
    expect(open).toBe('PR, from Mar 1, 2021 until now');
    expect(en.t('validation.STATUS_OVERLAP', { period: open })).toBe(
      'Overlaps PR, from Mar 1, 2021 until now.',
    );
    const zh = createI18n('zh-Hans');
    const closed = formatPeriod(zh.t, 'zh-Hans', '工作', '2018-06-01', '2021-02-28');
    expect(closed).toBe('工作，2018年6月1日 至 2021年2月28日');
    expect(zh.t('validation.SPECIAL_OVERLAP', { period: closed })).toBe(
      '与 工作，2018年6月1日 至 2021年2月28日 重叠。',
    );
    expect(formatPeriod(zh.t, 'zh-Hans', '缓刑', '2025-01-01', null, 'openOngoing')).toBe(
      '缓刑，2025年1月1日 起，仍在持续',
    );
  });
});

describe('i18n: date display', () => {
  it('formats English dates as "Dec 21, 2026"', () => {
    expect(formatDisplayDate('2026-12-21', 'en-CA')).toBe('Dec 21, 2026');
    expect(formatDisplayDate('2024-02-29', 'en-CA')).toBe('Feb 29, 2024');
  });

  it('formats Chinese dates as "2026年12月21日"', () => {
    expect(formatDisplayDate('2026-12-21', 'zh-Hans')).toBe('2026年12月21日');
    expect(formatDisplayDate('2024-02-29', 'zh-Hans')).toBe('2024年2月29日');
  });

  it('leaves invalid input unchanged and names months and weekdays', () => {
    expect(formatDisplayDate('not-a-date', 'en-CA')).toBe('not-a-date');
    expect(formatMonthName(12, 'en-CA')).toBe('December');
    expect(formatMonthName(12, 'zh-Hans')).toBe('十二月');
    expect(formatWeekdayNames('en-CA')).toHaveLength(7);
  });
});

describe('i18n: U3 trips', () => {
  it('resolves every country code in the list to a name different from the code, in both languages', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      for (const code of TRIP_COUNTRY_CODES) {
        expect(formatCountryName(code, language), `${language} ${code}`).not.toBe(code);
      }
    }
  });

  it('shows an unrecognised code as it is instead of throwing', () => {
    expect(formatCountryName('not a code', 'en-CA')).toBe('not a code');
    expect(formatCountryName('???', 'zh-Hans')).toBe('???');
  });

  it('sorts country codes by the displayed name with Intl.Collator, without changing the input', () => {
    const codes = ['JP', 'CA', 'FR', 'DE'];
    expect(sortCountryCodes(codes, 'en-CA')).toEqual(['CA', 'FR', 'DE', 'JP']);
    expect(codes).toEqual(['JP', 'CA', 'FR', 'DE']);
    const collator = new Intl.Collator('zh-Hans-CN');
    const zhNames = sortCountryCodes(codes, 'zh-Hans').map((code) =>
      formatCountryName(code, 'zh-Hans'),
    );
    expect(zhNames).toEqual([...zhNames].sort(collator.compare));
  });

  it('builds the overlap sentence as one whole sentence in both languages', () => {
    const en = createI18n('en-CA');
    expect(
      en.t('trips.overlapMessage', { name: 'Test Dad', from: 'Mar 1, 2025', to: 'Mar 9, 2025' }),
    ).toBe('Test Dad overlaps the trip from Mar 1, 2025 to Mar 9, 2025. Nothing was saved.');
    const zh = createI18n('zh-Hans');
    expect(
      zh.t('trips.overlapMessage', { name: '测试爸爸', from: '2025年3月1日', to: '2025年3月9日' }),
    ).toBe('测试爸爸 与 2025年3月1日 至 2025年3月9日 的出行重叠，没有保存任何内容。');
  });

  it('uses English plural forms for counts and one form in Chinese', () => {
    const en = createI18n('en-CA');
    expect(en.t('trips.resultCount', { count: 1 })).toBe('1 entry');
    expect(en.t('trips.resultCount', { count: 3 })).toBe('3 entries');
    expect(en.t('trips.charCount', { count: 1, max: 200 })).toBe('1 / 200 character');
    expect(en.t('trips.charCount', { count: 5, max: 200 })).toBe('5 / 200 characters');
    const zh = createI18n('zh-Hans');
    expect(zh.t('trips.resultCount', { count: 1 })).toBe('共 1 条记录');
    expect(zh.t('trips.resultCount', { count: 3 })).toBe('共 3 条记录');
  });

  it('interpolates the preview and companion sentences without joining fragments', () => {
    const en = createI18n('en-CA');
    expect(en.t('trips.previewChangedItem', { name: 'Test Mom', from: 'a', to: 'b' })).toBe(
      'Test Mom: a changes to b',
    );
    expect(en.t('trips.companions', { names: 'Test Dad, Test Kid' })).toBe(
      'Travelled with Test Dad, Test Kid',
    );
    const zh = createI18n('zh-Hans');
    expect(zh.t('trips.previewChangedItem', { name: '测试妈妈', from: 'a', to: 'b' })).toBe(
      '测试妈妈：a 改为 b',
    );
    expect(zh.t('trips.archivedName', { name: '测试爸爸' })).toBe('测试爸爸（已归档）');
  });

  it('builds the document label as a whole sentence, not by joining ASCII parentheses', () => {
    const en = createI18n('en-CA');
    expect(en.t('documents.labelWithNickname', { type: 'Passport', nickname: 'Mom’s' })).toBe(
      'Passport (Mom’s)',
    );
    const zh = createI18n('zh-Hans');
    expect(zh.t('documents.labelWithNickname', { type: '护照', nickname: '妈妈的' })).toBe(
      '护照（妈妈的）',
    );
  });

  it('has a validation message for the new issue codes in both languages', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      for (const code of ['STALE', 'DUPLICATE', 'PARTICIPANT_REQUIRED']) {
        expect(instance.t(`validation.${code}`), `${language} ${code}`).not.toBe(
          `validation.${code}`,
        );
      }
    }
  });
});

describe('i18n: U4 result text', () => {
  /** U4 新增的文案范围（功能规格第 7 节第 7 点）：命名空间 + 设置里的两项 + 改过的 U1 字符串。 */
  const isU4Key = (key: string) =>
    /^(result|explanation|reminders)\./.test(key) ||
    /^settings\.(citizenshipMargin|documentReminder|saveFailed)/.test(key) ||
    key === 'status.gap';

  it('has the exact Chinese wording for every card state', () => {
    const zh = createI18n('zh-Hans');
    const expected: Record<string, string> = {
      met: '已达标',
      'met-with-unconfirmed': '已达标（含未确认日期）',
      'below-target': '低于目标',
      'first-five-years-achievable': '首五年内仍可达到',
      'first-five-years-at-risk': '首五年内有风险',
      'needs-review': '需要确认',
      'needs-manual-review': '需要人工确认',
      'cannot-calculate': '暂时无法计算',
      'not-applicable': '不适用',
    };
    for (const [state, text] of Object.entries(expected)) {
      expect(zh.t(`result.state.${state}`), state).toBe(text);
    }
    expect(zh.t('result.badge.estimated')).toBe('含估计日期');
    expect(zh.t('result.badge.boundaryPending')).toBe('边界规则待核实');
    expect(zh.t('reminders.stateExpired')).toBe('已到期');
    expect(zh.t('reminders.stateSoon')).toBe('即将到期');
    expect(zh.t('explanation.incomplete')).toBe('未完成');
  });

  it('has an English text for every card state, and the two languages differ', () => {
    const en = createI18n('en-CA');
    const states = Object.keys(enCA.result.state);
    expect(states).toHaveLength(9);
    for (const state of states) {
      expect(en.t(`result.state.${state}`), state).not.toBe(`result.state.${state}`);
    }
    expect(en.t('result.state.needs-manual-review')).toBe('Needs manual review');
  });

  it('covers every missing-information code, assumption code and exclusion reason', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      for (const code of [
        'PR_START_DATE_MISSING',
        'COVERAGE_GAP',
        'STATUS_GAP',
        'ONGOING_TRIP_UNRESOLVED',
        'COMPLEX_CASE',
      ]) {
        expect(instance.t(`result.missing.${code}`, { range: 'x' }), code).not.toContain(
          'result.missing',
        );
      }
      for (const code of ['BOUNDARY_RULE_PENDING', 'FUTURE_IN_CANADA', 'FUTURE_UNKNOWN']) {
        expect(instance.t(`explanation.assumption.${code}`), code).not.toContain('explanation.');
      }
      for (const reason of ['exclusion-period', 'status-gap', 'cap']) {
        expect(instance.t(`explanation.reason.${reason}`), reason).not.toContain('explanation.');
      }
    }
  });

  it('builds the safety margin and range sentences as whole sentences', () => {
    const en = createI18n('en-CA');
    expect(en.t('result.margin', { target: '1,095', margin: '30', suggested: '1,125' })).toBe(
      'The legal threshold is 1,095 days. With your safety margin (30 days), we suggest reaching 1,125 days before you apply.',
    );
    const zh = createI18n('zh-Hans');
    expect(zh.t('result.margin', { target: '1,095', margin: '30', suggested: '1,125' })).toBe(
      '法定门槛 1,095 天；按你的安全余量（30 天），建议达到 1,125 天后再申请。',
    );
    const period = formatPeriod(zh.t, 'zh-Hans', '未知', '2025-02-01', '2025-04-01');
    expect(zh.t('result.missing.COVERAGE_GAP', { range: period })).toBe(
      '未知，2025年2月1日 至 2025年4月1日 的位置未知，请补充出行或确认这段时间都在加拿大。',
    );
    expect(zh.t('explanation.windowLine', { date: '2026年6月1日', from: 'a', to: 'b' })).toBe(
      '计算日期 2026年6月1日；窗口从 a 到 b。',
    );
  });

  it('picks English plural forms for reminders and skipped records, one Chinese form', () => {
    const en = createI18n('en-CA');
    expect(en.t('reminders.expired', { count: 1 })).toBe('Expired 1 day ago');
    expect(en.t('reminders.expired', { count: 12 })).toBe('Expired 12 days ago');
    expect(en.t('reminders.expiringSoon', { count: 1 })).toBe('Expires in 1 day');
    expect(en.t('reminders.expiringSoon', { count: 30 })).toBe('Expires in 30 days');
    expect(en.t('reminders.skipped', { count: 1 })).toContain('1 document record couldn’t');
    expect(en.t('reminders.skipped', { count: 2 })).toContain('2 document records couldn’t');
    const zh = createI18n('zh-Hans');
    expect(zh.t('reminders.expired', { count: 1 })).toBe('已到期 1 天');
    expect(zh.t('reminders.expiringSoon', { count: 30 })).toBe('还有 30 天到期');
  });

  it('builds the reminder line as one sentence with the interpolated parts', () => {
    const zh = createI18n('zh-Hans');
    expect(
      zh.t('reminders.item', {
        person: '测试妈妈',
        document: '护照（妈妈的）',
        date: '2026年8月1日',
        status: '还有 30 天到期',
      }),
    ).toBe('测试妈妈：护照（妈妈的），2026年8月1日 到期，还有 30 天到期');
  });

  it('keeps wording neutral: no 合格 in Chinese, no eligible or qualified in English', () => {
    const zh = flatten(zhHans);
    const en = flatten(enCA);
    let checked = 0;
    for (const [key, text] of zh) {
      if (!isU4Key(key)) continue;
      checked += 1;
      expect(String(text), key).not.toContain('合格');
    }
    for (const [key, text] of en) {
      if (!isU4Key(key)) continue;
      expect(String(text), key).not.toMatch(/eligible|qualified/i);
    }
    expect(checked).toBeGreaterThan(60);
    // 改过的 U1 字符串以及整个中文文件都不再出现“合格”。
    expect(JSON.stringify(zhHans)).not.toContain('合格');
    expect(zh.get('status.gap')).toBe('{{range}} 无身份记录（不计入任何天数）');
  });

  it('has settings labels, hints, errors and the three reminder options in both languages', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      for (const key of [
        'settings.citizenshipMargin',
        'settings.citizenshipMarginHint',
        'settings.citizenshipMarginError.REQUIRED',
        'settings.citizenshipMarginError.INVALID',
        'settings.documentReminder',
        'settings.documentReminderOption.90',
        'settings.documentReminderOption.180',
        'settings.documentReminderOption.365',
        'settings.saveFailed',
      ]) {
        expect(instance.t(key), `${language} ${key}`).not.toBe(key);
      }
    }
  });
});

describe('i18n: formatDays (T26)', () => {
  it.each([
    [1094.5, '1,094.5'],
    [1095, '1,095'],
    [0.5, '0.5'],
    [0, '0'],
    [10_000, '10,000'],
    [999, '999'],
    [10_000.5, '10,000.5'],
  ])('shows %j as %j in both languages', (value, expected) => {
    expect(formatDays(value, 'en-CA')).toBe(expected);
    expect(formatDays(value, 'zh-Hans')).toBe(expected);
  });

  it('shows whole numbers without decimals and treats non-finite values as 0', () => {
    expect(formatDays(1826, 'zh-Hans')).toBe('1,826');
    expect(formatDays(Number.NaN, 'en-CA')).toBe('0');
    expect(formatDays(Number.POSITIVE_INFINITY, 'zh-Hans')).toBe('0');
  });
});
