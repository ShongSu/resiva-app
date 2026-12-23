import i18next, { type i18n } from 'i18next';
import enCA from './en-CA.json';
import zhHans from './zh-Hans.json';

/** 第一版支持的两种语言（FR19）。 */
export const SUPPORTED_LANGUAGES = ['en-CA', 'zh-Hans'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const resources = {
  'en-CA': { translation: enCA },
  'zh-Hans': { translation: zhHans },
} as const;

export type TranslationResource = typeof enCA;

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/**
 * 建立一个已初始化的 i18next 实例（同步初始化）。插值转义开启（security-design 2）。
 * 每个应用实例或测试各用一个，互不影响。
 */
export function createI18n(language: SupportedLanguage): i18n {
  const instance = i18next.createInstance();
  void instance.init({
    resources,
    lng: language,
    fallbackLng: 'en-CA',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    initAsync: false,
    returnNull: false,
    interpolation: { escapeValue: true },
  });
  return instance;
}

const DISPLAY_LOCALES: Record<SupportedLanguage, string> = {
  'en-CA': 'en-CA',
  'zh-Hans': 'zh-Hans-CN',
};

const formatters = new Map<SupportedLanguage, Intl.DateTimeFormat>();

function formatterFor(language: SupportedLanguage): Intl.DateTimeFormat {
  let formatter = formatters.get(language);
  if (!formatter) {
    // 固定 UTC：ISO 日期按日历日显示，不受设备时区影响。
    formatter = new Intl.DateTimeFormat(DISPLAY_LOCALES[language], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    formatters.set(language, formatter);
  }
  return formatter;
}

/**
 * 区间的整句描述："PR，2021年3月1日 起，至今"（两种语言各一套模板，见 period.* 键）。
 * 结束日期为空时用 openKey 选择"至今"或"仍在持续"。
 */
export function formatPeriod(
  t: i18n['t'],
  language: SupportedLanguage,
  label: string,
  from: string,
  to: string | null,
  openKey: 'openUntilNow' | 'openOngoing' = 'openUntilNow',
): string {
  const start = formatDisplayDate(from, language);
  return to === null
    ? t(`period.${openKey}`, { label, from: start })
    : t('period.closed', { label, from: start, to: formatDisplayDate(to, language) });
}

/** 按语言显示 ISO 日期：英文 "Dec 21, 2026"，中文 "2026年12月21日"（WF5）。 */
export function formatDisplayDate(iso: string, language: SupportedLanguage): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return iso;
  }
  const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(utc)) {
    return iso;
  }
  return formatterFor(language).format(utc);
}

const dayFormatters = new Map<string, Intl.NumberFormat>();

/**
 * 天数的显示（T26）：千位分隔符按语言；整数不带小数，有半天时显示一位小数。
 * 1094.5 → "1,094.5"，1095 → "1,095"，0.5 → "0.5"。传入非有限数时返回 "0"。
 */
export function formatDays(value: number, language: SupportedLanguage): string {
  const safe = Number.isFinite(value) ? value : 0;
  const fractionDigits = Number.isInteger(safe) ? 0 : 1;
  const cacheKey = `${language}:${fractionDigits}`;
  let formatter = dayFormatters.get(cacheKey);
  if (!formatter) {
    formatter = new Intl.NumberFormat(DISPLAY_LOCALES[language], {
      useGrouping: true,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    dayFormatters.set(cacheKey, formatter);
  }
  return formatter.format(safe);
}

const regionNames = new Map<SupportedLanguage, Intl.DisplayNames>();
const collators = new Map<SupportedLanguage, Intl.Collator>();

/**
 * 国家或地区代码按界面语言显示的名称（缓存 Intl.DisplayNames）；
 * 认不出的代码原样显示，不抛错（WF1 第 7 步，NFR11.4）。
 */
export function formatCountryName(code: string, language: SupportedLanguage): string {
  let names = regionNames.get(language);
  if (!names) {
    names = new Intl.DisplayNames([DISPLAY_LOCALES[language]], { type: 'region' });
    regionNames.set(language, names);
  }
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/** 按当前语言的名称顺序排列国家代码（Intl.Collator，中文按拼音），不改变传入的数组。 */
export function sortCountryCodes(
  codes: ReadonlyArray<string>,
  language: SupportedLanguage,
): string[] {
  let collator = collators.get(language);
  if (!collator) {
    collator = new Intl.Collator(DISPLAY_LOCALES[language]);
    collators.set(language, collator);
  }
  const names = new Map(codes.map((code) => [code, formatCountryName(code, language)]));
  return [...codes].sort(
    (a, b) => collator.compare(names.get(a) ?? a, names.get(b) ?? b) || a.localeCompare(b),
  );
}

const MONTH_FORMAT: Record<SupportedLanguage, Intl.DateTimeFormatOptions> = {
  'en-CA': { month: 'long', timeZone: 'UTC' },
  'zh-Hans': { month: 'long', timeZone: 'UTC' },
};

/** 日历控件标题里的月份名称。 */
export function formatMonthName(month: number, language: SupportedLanguage): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALES[language], MONTH_FORMAT[language]).format(
    Date.UTC(2000, month - 1, 1),
  );
}

/** 日历控件的星期标题，从星期日开始。 */
export function formatWeekdayNames(language: SupportedLanguage): string[] {
  const formatter = new Intl.DateTimeFormat(DISPLAY_LOCALES[language], {
    weekday: 'narrow',
    timeZone: 'UTC',
  });
  // 2000-01-02 是星期日。
  return Array.from({ length: 7 }, (_, index) => formatter.format(Date.UTC(2000, 0, 2 + index)));
}
