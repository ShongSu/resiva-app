import { describe, expect, it } from 'vitest';
import enCA from '../src/en-CA.json';
import zhHans from '../src/zh-Hans.json';
import {
  BACKUP_PROBLEM_CODES,
  BACKUP_TABLE_NAMES,
  IMPORT_COLUMNS,
  IMPORT_ONLY_REASONS,
  RESTORE_POINT_REASONS,
  TRIP_COUNTRY_CODES,
} from '@resiva/domain';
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

describe('i18n: U5 planner text', () => {
  const plannerKeys = (resource: unknown) =>
    [...flatten(resource)].filter(
      ([key]) => key.startsWith('planner.') || key === 'errors.LIMIT_REACHED',
    );

  it('has the planner namespace in both languages with the fixed sentences', () => {
    expect(plannerKeys(enCA).length).toBeGreaterThan(80);
    expect(plannerKeys(zhHans).length).toBeGreaterThan(80);
    expect(zhHans.planner.notGuaranteed).toBe(
      '这些结果只用于规划，不能说明出行一定安全，也不是官方结论。',
    );
    expect(enCA.planner.notGuaranteed).toBe(
      'These results are for planning only. They do not mean a trip is safe, and they are not an official decision.',
    );
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      for (const key of [
        'planner.assumptionOutside',
        'planner.assumptionRecords',
        'planner.assumptionBoundary',
        'planner.notGuaranteed',
        'planner.pastPlanNote',
        'planner.overlapWarning',
        'errors.LIMIT_REACHED',
      ]) {
        expect(instance.t(key), `${language} ${key}`).not.toBe(key);
      }
    }
    expect(createI18n('zh-Hans').t('planner.pastPlanNote')).toBe('计划已结束，按今天对比。');
    expect(createI18n('zh-Hans').t('planner.overlapWarning')).toBe(
      '所选计划日期重叠，重叠的日子只算一次。',
    );
  });

  it('mentions the 200 plan limit in the limit error in both languages', () => {
    expect(createI18n('en-CA').t('errors.LIMIT_REACHED')).toContain('200');
    expect(createI18n('zh-Hans').t('errors.LIMIT_REACHED')).toContain('200');
  });

  it('picks English plural forms for counts and one form in Chinese', () => {
    const en = createI18n('en-CA');
    expect(en.t('planner.selectedCount', { count: 1 })).toBe('1 plan selected');
    expect(en.t('planner.selectedCount', { count: 3 })).toBe('3 plans selected');
    expect(en.t('planner.skipped', { count: 1 })).toContain('1 planned trip record couldn’t');
    expect(en.t('planner.skipped', { count: 2 })).toContain('2 planned trip records couldn’t');
    expect(en.t('planner.delta', { sign: '-', count: 61 })).toBe('-61 days');
    expect(en.t('planner.delta', { sign: '+', count: 1 })).toBe('+1 day');
    const zh = createI18n('zh-Hans');
    expect(zh.t('planner.selectedCount', { count: 1 })).toBe('已选择 1 条计划');
    expect(zh.t('planner.selectedCount', { count: 3 })).toBe('已选择 3 条计划');
    expect(zh.t('planner.delta', { sign: '-', count: 61 })).toBe('-61 天');
  });

  it('builds the delete and selection sentences as whole sentences in both languages', () => {
    const en = createI18n('en-CA');
    expect(
      en.t('planner.deleteBody', { names: 'Test Mom', from: 'Mar 1, 2027', to: 'Mar 10, 2027' }),
    ).toBe('The plan from Mar 1, 2027 to Mar 10, 2027 for Test Mom will be deleted.');
    const zh = createI18n('zh-Hans');
    expect(
      zh.t('planner.deleteBody', {
        names: '测试妈妈',
        from: '2027年3月1日',
        to: '2027年3月10日',
      }),
    ).toBe('测试妈妈 在 2027年3月1日 至 2027年3月10日 的计划会被删除。');
    expect(zh.t('planner.selectForCompare', { range: 'a 至 b', names: '测试妈妈' })).toBe(
      '选择用于对比：a 至 b，测试妈妈',
    );
  });

  it('shows the two planned-record lines in the person delete preview', () => {
    const en = createI18n('en-CA');
    expect(en.t('manage.plannedParticipations', { count: 1 })).toBe('1 planned trip record');
    expect(en.t('manage.plannedParticipations', { count: 2 })).toBe('2 planned trip records');
    expect(en.t('manage.plannedTripsRemoved', { count: 1 })).toContain('1 planned trip has only');
    const zh = createI18n('zh-Hans');
    expect(zh.t('manage.plannedParticipations', { count: 2 })).toBe('计划出行参与记录 2 条');
    expect(zh.t('manage.plannedTripsRemoved', { count: 2 })).toBe(
      '其中 2 条计划只有他一人，会被整条删除',
    );
  });

  it('has a reason for every way the earliest and latest dates can be unknown', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      for (const code of [
        'INCOMPLETE_INFO',
        'INCOMPLETE_INFO_NO_DATE',
        'NOT_REACHABLE_WITHIN_5_YEARS',
        'NOT_APPLICABLE',
        'MULTIPLE_PLANS',
        'NOT_IN_PLAN',
        'EVALUATION_BEFORE_DEPARTURE',
        'RULE_NOT_APPLICABLE',
      ]) {
        expect(
          instance.t(`planner.reason.${code}`, { date: 'x' }),
          `${language} ${code}`,
        ).not.toContain('planner.reason');
      }
    }
  });

  it('T15 keeps planner wording neutral in both languages', () => {
    const zh = flatten(zhHans);
    const en = flatten(enCA);
    const scope = (key: string) =>
      key.startsWith('planner.') || key === 'errors.LIMIT_REACHED' || /^manage\.planned/.test(key);
    let checked = 0;
    for (const [key, text] of zh) {
      if (!scope(key)) continue;
      checked += 1;
      expect(String(text), key).not.toContain('合格');
    }
    for (const [key, text] of en) {
      if (!scope(key)) continue;
      expect(String(text), key).not.toMatch(/eligible|qualified|safe to travel|guaranteed/i);
    }
    expect(checked).toBeGreaterThan(80);
    // 整个文件：中文没有"合格"和"保证"，英文没有 guarantee；"一定安全"只在 planner.notGuaranteed 的否定句里。
    expect(JSON.stringify(zhHans)).not.toContain('合格');
    expect([...zh.values()].join('\n')).not.toContain('保证');
    expect([...en.values()].join('\n')).not.toMatch(/guarantee/i);
    for (const [key, text] of zh) {
      if (key === 'planner.notGuaranteed') continue;
      expect(String(text), key).not.toMatch(/一定安全/);
    }
    expect(String(zh.get('planner.notGuaranteed'))).toContain('不能说明出行一定安全');
    expect(String(en.get('planner.notGuaranteed'))).toContain('do not mean a trip is safe');
  });

  it('uses the same interpolation variables for every planner key in both languages', () => {
    const zh = flatten(zhHans);
    for (const [key, text] of plannerKeys(enCA)) {
      const zhText = zh.get(key) ?? zh.get(stripPlural(key));
      expect(zhText, key).toBeDefined();
      expect(placeholders(zhText), key).toEqual(placeholders(text));
    }
  });
});

describe('i18n: U7 import and calendar text', () => {
  const inScope = (key: string) => /^(import|calendar)\./.test(key);
  const scoped = (resource: unknown) => [...flatten(resource)].filter(([key]) => inScope(key));

  it('has both namespaces in both languages with the same base keys and variables (NFR11.8)', () => {
    const en = scoped(enCA);
    const zh = flatten(zhHans);
    expect(en.length).toBeGreaterThan(100);
    expect(scoped(zhHans).length).toBeGreaterThan(100);
    expect(baseKeys(zhHans).filter(inScope)).toEqual(baseKeys(enCA).filter(inScope));
    for (const [key, text] of en) {
      const zhText = zh.get(key) ?? zh.get(stripPlural(key));
      expect(zhText, key).toBeDefined();
      expect(placeholders(zhText), key).toEqual(placeholders(text));
    }
  });

  it('covers every import column, every row reason code and the file-level errors', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      for (const column of IMPORT_COLUMNS) {
        expect(instance.t(`import.column.${column}`), `${language} ${column}`).not.toContain(
          'import.column',
        );
      }
      const codes = [
        ...IMPORT_ONLY_REASONS,
        'REQUIRED',
        'INVALID',
        'INVALID_DATE',
        'FUTURE_DATE',
        'TOO_LONG',
        'RETURN_BEFORE_DEPARTURE',
        'DUPLICATE',
        'TRIP_OVERLAP',
        'PERSON_ARCHIVED',
        'STALE',
      ];
      for (const code of codes) {
        expect(
          instance.t(`import.reason.${code}`, { column: 'x' }),
          `${language} ${code}`,
        ).not.toContain('import.reason');
      }
      for (const key of [
        'notCsv',
        'tooLarge',
        'tooManyRows',
        'missingColumns',
        'invalidFile',
        'badEncoding',
        'readFailed',
      ]) {
        expect(instance.t(`import.fileError.${key}`), `${language} ${key}`).not.toContain(
          'import.fileError',
        );
      }
    }
  });

  it('builds row messages as whole sentences with interpolation in both languages', () => {
    const en = createI18n('en-CA');
    const reason = en.t('import.reason.DUPLICATE_EXISTING', {
      from: formatDisplayDate('2026-03-01', 'en-CA'),
      to: formatDisplayDate('2026-03-10', 'en-CA'),
    });
    expect(reason).toBe('This trip already exists (Mar 1, 2026 to Mar 10, 2026).');
    expect(en.t('import.preview.rowError', { row: 8, reason })).toBe(
      'Row 8: This trip already exists (Mar 1, 2026 to Mar 10, 2026).',
    );
    expect(en.t('import.preview.rowErrorPerson', { row: 9, person: 'Nobody', reason: 'x' })).toBe(
      'Row 9 (Nobody): x',
    );
    const zh = createI18n('zh-Hans');
    const zhReason = zh.t('import.reason.TRIP_OVERLAP', {
      from: formatDisplayDate('2026-04-01', 'zh-Hans'),
      to: formatDisplayDate('2026-04-10', 'zh-Hans'),
    });
    expect(zhReason).toBe('与已有出行重叠（2026年4月1日 至 2026年4月10日）。');
    expect(zh.t('import.preview.rowError', { row: 11, reason: zhReason })).toBe(
      '第 11 行：与已有出行重叠（2026年4月1日 至 2026年4月10日）。',
    );
    expect(zh.t('import.reason.REQUIRED', { column: zh.t('import.column.status') })).toBe(
      '“status”列不能为空。',
    );
    expect(zh.t('import.reason.DUPLICATE_ROW', { other: 4 })).toBe(
      '与第 4 行是同一个人的同一次出行。',
    );
  });

  it('picks English plural forms for counts 1 and 2 and one form in Chinese', () => {
    const en = createI18n('en-CA');
    expect(en.t('import.preview.ready', { count: 1, skipped: 4 })).toBe(
      '1 row can be imported, 4 skipped',
    );
    expect(en.t('import.preview.ready', { count: 2, skipped: 4 })).toBe(
      '2 rows can be imported, 4 skipped',
    );
    expect(en.t('import.preview.confirm', { count: 1 })).toBe('Import 1 valid row');
    expect(en.t('import.preview.confirm', { count: 6 })).toBe('Import 6 valid rows');
    expect(en.t('import.preview.trips', { count: 1, shared: 0 })).toBe(
      '1 trip will be imported, 0 of them shared',
    );
    expect(en.t('import.preview.trips', { count: 5, shared: 1 })).toBe(
      '5 trips will be imported, 1 of them shared',
    );
    expect(en.t('import.result.summary', { count: 1, skipped: 2 })).toBe(
      'Imported 1 trip. Rows skipped: 2.',
    );
    expect(en.t('import.result.summary', { count: 5, skipped: 4 })).toBe(
      'Imported 5 trips. Rows skipped: 4.',
    );
    expect(en.t('import.preview.errors', { count: 1 })).toBe('Row with errors (1)');
    expect(en.t('import.preview.errors', { count: 2 })).toBe('Rows with errors (2)');
    const zh = createI18n('zh-Hans');
    expect(zh.t('import.preview.ready', { count: 1, skipped: 4 })).toBe('可以导入 1 行，跳过 4 行');
    expect(zh.t('import.preview.ready', { count: 2, skipped: 4 })).toBe('可以导入 2 行，跳过 4 行');
    expect(zh.t('import.preview.confirm', { count: 6 })).toBe('导入 6 条有效行');
    expect(zh.t('import.result.summary', { count: 5, skipped: 4 })).toBe(
      '已导入 5 条出行，跳过 4 行。',
    );
  });

  it('names all four day states, the status types and the weekdays in both languages', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      for (const state of ['in-canada', 'full-day-abroad', 'unknown', 'planned']) {
        expect(instance.t(`calendar.state.${state}`), `${language} ${state}`).not.toContain(
          'calendar.state',
        );
        expect(instance.t(`calendar.stateShort.${state}`), `${language} ${state}`).not.toContain(
          'calendar.stateShort',
        );
      }
      for (const status of ['permanent-resident', 'temporary', 'protected-person', 'none']) {
        expect(
          instance.t(`calendar.immigrationStatus.${status}`),
          `${language} ${status}`,
        ).not.toContain('calendar.immigrationStatus');
      }
      for (const day of ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']) {
        expect(instance.t(`calendar.weekday.${day}`), `${language} ${day}`).not.toContain(
          'calendar.weekday',
        );
      }
    }
    const zh = createI18n('zh-Hans');
    expect(zh.t('calendar.stateShort.in-canada')).toBe('在');
    expect(zh.t('calendar.stateShort.full-day-abroad')).toBe('外');
    expect(zh.t('calendar.stateShort.unknown')).toBe('?');
    expect(zh.t('calendar.stateShort.planned')).toBe('计');
    const en = createI18n('en-CA');
    expect(en.t('calendar.stateShort.in-canada')).toBe('In');
    expect(en.t('calendar.stateShort.planned')).toBe('Plan');
  });

  it('builds cell names, the month summary and the month title as whole sentences', () => {
    const zh = createI18n('zh-Hans');
    expect(
      zh.t('calendar.cellNoStatus', {
        date: formatDisplayDate('2026-05-12', 'zh-Hans'),
        state: zh.t('calendar.state.full-day-abroad'),
      }),
    ).toBe('2026年5月12日，整天在外，无身份记录');
    expect(
      zh.t('calendar.summary.counts', { inDays: 22, outDays: 9, unknownDays: 0, noStatusDays: 3 }),
    ).toBe('本月在加拿大 22 天、整天在外 9 天、未知 0 天；其中无身份记录 3 天。');
    expect(zh.t('calendar.summary.through', { date: '2026年5月31日' })).toBe(
      '统计到 2026年5月31日。',
    );
    expect(zh.t('calendar.summary.rangeNote')).toBe(
      '月汇总按日历月统计；规则结果按五年窗口统计，两者范围不同。',
    );
    expect(zh.t('calendar.monthTitle', { year: 2026, month: formatMonthName(5, 'zh-Hans') })).toBe(
      '2026年五月',
    );
    const en = createI18n('en-CA');
    expect(en.t('calendar.cell', { date: 'May 12, 2026', state: 'In Canada' })).toBe(
      'May 12, 2026, In Canada',
    );
    expect(en.t('calendar.monthTitle', { year: 2026, month: formatMonthName(5, 'en-CA') })).toBe(
      'May 2026',
    );
    expect(en.t('calendar.detail.tripRange', { from: 'a', to: 'b' })).toBe('Trip: a to b');
  });

  it('escapes interpolated names so a nickname or file name is shown as text', () => {
    const en = createI18n('en-CA');
    expect(en.t('import.picker.selected', { name: '<img src=x>.csv' })).toBe(
      'Selected file: &lt;img src=x&gt;.csv',
    );
    expect(en.t('import.reason.PERSON_NOT_FOUND', { person: '<b>x</b>' })).toContain('&lt;b&gt;');
  });

  it('T13 keeps wording neutral: no 合格 in Chinese, no eligible or qualified in English', () => {
    let checked = 0;
    for (const [key, text] of flatten(zhHans)) {
      if (!inScope(key)) continue;
      checked += 1;
      expect(String(text), key).not.toContain('合格');
    }
    for (const [key, text] of flatten(enCA)) {
      if (!inScope(key)) continue;
      expect(String(text), key).not.toMatch(/eligible|qualified/i);
    }
    expect(checked).toBeGreaterThan(100);
    expect(JSON.stringify(zhHans)).not.toContain('合格');
  });

  it('always carries the fixed range note that the monthly summary and the rule results differ', () => {
    expect(enCA.calendar.summary.rangeNote).toContain('five-year window');
    expect(zhHans.calendar.summary.rangeNote).toContain('五年窗口');
  });
});

describe('i18n: U6 reports, backup and privacy text', () => {
  const inScope = (key: string) => /^(reports|backup|privacy)\./.test(key);
  const scoped = (resource: unknown) => [...flatten(resource)].filter(([key]) => inScope(key));

  it('has the three namespaces in both languages with the same base keys and variables', () => {
    const en = scoped(enCA);
    const zh = flatten(zhHans);
    expect(en.length).toBeGreaterThan(150);
    expect(scoped(zhHans).length).toBeGreaterThan(150);
    expect(baseKeys(zhHans).filter(inScope)).toEqual(baseKeys(enCA).filter(inScope));
    for (const [key, text] of en) {
      const zhText = zh.get(key) ?? zh.get(stripPlural(key));
      expect(zhText, key).toBeDefined();
      expect(placeholders(zhText), key).toEqual(placeholders(text));
    }
    expect(createI18n('en-CA').t('reports.report.print')).not.toBe('reports.report.print');
    // 占位文案和"导入前没有恢复点"文案已删除。
    expect(en.some(([key]) => key === 'reports.placeholder')).toBe(false);
    expect(en.some(([key]) => key === 'import.result.noRestorePoint')).toBe(false);
  });

  it('covers every problem code, table name, restore point reason and file reason', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      const keys = [
        ...BACKUP_PROBLEM_CODES.map((code) => `backup.problem.${code}`),
        ...BACKUP_TABLE_NAMES.map((table) => `backup.table.${table}`),
        ...RESTORE_POINT_REASONS.map((reason) => `backup.points.reason.${reason}`),
        ...[
          'NOT_JSON_FILE',
          'FILE_TOO_LARGE',
          'BAD_ENCODING',
          'READ_FAILED',
          'INVALID_FILE',
          'NEWER_BACKUP_VERSION',
          'UNSUPPORTED_VERSION',
        ].map((code) => `backup.restore.reason.${code}`),
        ...['7', '30', '90'].map((days) => `backup.reminder.option.${days}`),
        'reports.disclaimer',
        'reports.incomplete',
        'privacy.resetConfirmWord',
      ];
      for (const key of keys) {
        expect(instance.t(key), `${language} ${key}`).not.toBe(key);
      }
    }
  });

  it('builds the restore result, problem line and counts line as whole sentences', () => {
    const en = createI18n('en-CA');
    const people = en.t('backup.count.people', { count: 3 });
    const trips = en.t('backup.count.trips', { count: 12 });
    expect(en.t('backup.restore.done', { people, trips })).toBe('Restored 3 people and 12 trips.');
    expect(
      en.t('backup.restore.problemItem', {
        table: en.t('backup.table.trips'),
        number: 4,
        field: 'departureDate',
        reason: en.t('backup.problem.INVALID'),
      }),
    ).toBe('Trips, record 4, field departureDate: the value isn’t valid');
    const zh = createI18n('zh-Hans');
    const zhPeople = zh.t('backup.count.people', { count: 3 });
    const zhTrips = zh.t('backup.count.trips', { count: 12 });
    expect(zh.t('backup.restore.done', { people: zhPeople, trips: zhTrips })).toBe(
      '已恢复 3 个人、12 条出行。',
    );
    expect(
      zh.t('backup.countsLine', {
        people: zhPeople,
        trips: zhTrips,
        plannedTrips: zh.t('backup.count.plannedTrips', { count: 0 }),
      }),
    ).toBe('3 个人、12 条出行、0 条计划');
    expect(
      zh.t('backup.restore.conflictItem', {
        name: '测试妈妈',
        from: '2025年3月1日',
        to: '2025年3月9日',
        otherFrom: '2025年3月5日',
        otherTo: '2025年3月12日',
      }),
    ).toBe(
      '测试妈妈：2025年3月1日 至 2025年3月9日 的出行，与 2025年3月5日 至 2025年3月12日 的出行重叠',
    );
    expect(zh.t('reports.facts.tripsRange', { from: '2021年6月1日', to: '2026年6月1日' })).toBe(
      '2021年6月1日 至 2026年6月1日 的出行',
    );
  });

  it('picks English plural forms for counts 1 and 2', () => {
    const en = createI18n('en-CA');
    expect(en.t('backup.count.people', { count: 1 })).toBe('1 person');
    expect(en.t('backup.count.people', { count: 2 })).toBe('2 people');
    expect(en.t('backup.count.trips', { count: 1 })).toBe('1 trip');
    expect(en.t('backup.count.plannedTrips', { count: 2 })).toBe('2 planned trips');
    expect(en.t('backup.banner.overdue', { count: 1 })).toBe(
      'It has been 1 day since you last exported a backup.',
    );
    expect(en.t('backup.banner.overdue', { count: 30 })).toBe(
      'It has been 30 days since you last exported a backup.',
    );
    expect(en.t('backup.export.dropped', { count: 1 })).toContain('1 record couldn’t be read');
    expect(en.t('backup.export.dropped', { count: 2 })).toContain('2 records couldn’t be read');
    expect(en.t('backup.restore.problemsTitle', { count: 1 })).toBe('1 problem found');
    expect(en.t('backup.restore.problemsTitle', { count: 2 })).toBe('2 problems found');
    expect(en.t('backup.restore.conflictsTitle', { count: 1 })).toBe('1 pair of overlapping trips');
    expect(en.t('reports.csv.count', { count: 1 })).toBe('1 trip in this range');
    expect(en.t('reports.csv.count', { count: 5 })).toBe('5 trips in this range');
  });

  it('uses the single Chinese form for counts 1 and 2', () => {
    const zh = createI18n('zh-Hans');
    expect(zh.t('backup.banner.overdue', { count: 1 })).toBe('已经 1 天没有导出备份了。');
    expect(zh.t('backup.banner.overdue', { count: 30 })).toBe('已经 30 天没有导出备份了。');
    expect(zh.t('backup.export.dropped', { count: 2 })).toBe('有 2 条记录无法读取，没有放进备份。');
    expect(zh.t('reports.csv.count', { count: 1 })).toBe('这个范围内有 1 次出行');
  });

  it('T17 keeps wording neutral and avoids promising that data is kept', () => {
    const zh = scoped(zhHans);
    const en = scoped(enCA);
    for (const [key, text] of zh) {
      expect(String(text), key).not.toMatch(/合格|一定保留|永久保存/);
    }
    for (const [key, text] of en) {
      expect(String(text), key).not.toMatch(/eligible|qualified|guaranteed/i);
    }
    expect(zhHans.privacy.persistence.granted).toContain('仍然可能丢失');
    expect(enCA.privacy.persistence.granted).toContain('can still be lost');
  });

  it('uses a different reset confirmation word in each language and puts it in the label', () => {
    expect(zhHans.privacy.resetConfirmWord).toBe('重置');
    expect(enCA.privacy.resetConfirmWord).toBe('RESET');
    expect(zhHans.privacy.resetConfirmWord).not.toBe(enCA.privacy.resetConfirmWord);
    const en = createI18n('en-CA');
    expect(en.t('privacy.reset.confirmLabel', { word: en.t('privacy.resetConfirmWord') })).toBe(
      'Type “RESET” to confirm',
    );
    const zh = createI18n('zh-Hans');
    expect(zh.t('privacy.reset.confirmLabel', { word: zh.t('privacy.resetConfirmWord') })).toBe(
      '请输入“重置”以确认',
    );
  });

  it('lists the four ways local data can be lost and the export warning in both languages', () => {
    for (const language of ['en-CA', 'zh-Hans'] as const) {
      const instance = createI18n(language);
      for (const key of ['clearData', 'incognito', 'uninstall', 'changeAddress']) {
        expect(instance.t(`privacy.risk.${key}`), `${language} ${key}`).not.toContain('privacy.');
      }
    }
    expect(zhHans.backup.export.body).toBe('备份文件没有加密，包含全家的敏感记录，请妥善保管。');
    expect(enCA.backup.export.body).toContain('not encrypted');
  });
});
