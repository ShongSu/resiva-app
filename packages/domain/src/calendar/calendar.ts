/**
 * 日历日工具（tech-stack-decisions"日期"、functional-spec 第 2 节）。
 * 只处理不含时间和时区的 ISO 日期 YYYY-MM-DD，用纯整数运算，不使用 Date，
 * 因此结果不受设备时区影响（NFR13）。
 */

/** 不含时间的 ISO 8601 日期字符串，例如 "2026-12-21"。 */
export type IsoDate = string;

/** 自 1970-01-01 起的整数天数（1970-01-01 为 0）。 */
export type DayNumber = number;

export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** 解析 ISO 日期；格式不对或日期不存在时返回 null。 */
export function parseIsoDate(value: string): CalendarDate | null {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return null;
  }
  return { year, month, day };
}

/** 是否为真实存在的日历日（例如 2025-02-29 不是）。 */
export function isValidIsoDate(value: unknown): value is IsoDate {
  return typeof value === 'string' && parseIsoDate(value) !== null;
}

function requireDate(value: IsoDate): CalendarDate {
  const parsed = parseIsoDate(value);
  if (!parsed) {
    throw new RangeError(`INVALID_ISO_DATE: ${value}`);
  }
  return parsed;
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

export function formatIsoDate(date: CalendarDate): IsoDate {
  return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`;
}

/** 公历日期转整数天数（Howard Hinnant 的 days_from_civil 算法）。 */
function daysFromCivil({ year, month, day }: CalendarDate): DayNumber {
  const shiftedYear = month <= 2 ? year - 1 : year;
  const era = Math.floor(shiftedYear / 400);
  const yearOfEra = shiftedYear - era * 400;
  const monthIndex = month > 2 ? month - 3 : month + 9;
  const dayOfYear = Math.floor((153 * monthIndex + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/** 整数天数转公历日期（civil_from_days 算法）。 */
function civilFromDays(dayNumber: DayNumber): CalendarDate {
  const shifted = dayNumber + 719468;
  const era = Math.floor(shifted / 146097);
  const dayOfEra = shifted - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365,
  );
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthIndex = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthIndex + 2) / 5) + 1;
  const month = monthIndex < 10 ? monthIndex + 3 : monthIndex - 9;
  const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

/** ISO 日期转整数天数；日期不合法时抛出 RangeError。 */
export function toDayNumber(value: IsoDate): DayNumber {
  return daysFromCivil(requireDate(value));
}

/** 整数天数转 ISO 日期。 */
export function fromDayNumber(dayNumber: DayNumber): IsoDate {
  if (!Number.isInteger(dayNumber)) {
    throw new RangeError(`INVALID_DAY_NUMBER: ${dayNumber}`);
  }
  return formatIsoDate(civilFromDays(dayNumber));
}

export function addDays(value: IsoDate, days: number): IsoDate {
  return fromDayNumber(toDayNumber(value) + days);
}

/** to − from 的天数差（不含首尾的概念，纯差值）。 */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return toDayNumber(to) - toDayNumber(from);
}

/** 区间天数，首尾都计入；to 早于 from 时为 0。 */
export function countDaysInclusive(from: IsoDate, to: IsoDate): number {
  return Math.max(0, daysBetween(from, to) + 1);
}

export function compareIsoDate(a: IsoDate, b: IsoDate): number {
  return toDayNumber(a) - toDayNumber(b);
}

function shiftYears(value: IsoDate, years: number): IsoDate {
  const { year, month, day } = requireDate(value);
  const targetYear = year + years;
  if (month === 2 && day === 29 && !isLeapYear(targetYear)) {
    // 2 月 29 日在目标年份不存在时取 3 月 1 日（functional-spec 第 2 节，Q2）。
    return formatIsoDate({ year: targetYear, month: 3, day: 1 });
  }
  return formatIsoDate({ year: targetYear, month, day });
}

/** 往前若干年的同月同日；2 月 29 日不存在时取 3 月 1 日。 */
export function sameDayYearsBefore(value: IsoDate, years: number): IsoDate {
  return shiftYears(value, -years);
}

/** 往后若干年的同月同日；2 月 29 日不存在时取 3 月 1 日。 */
export function sameDayYearsAfter(value: IsoDate, years: number): IsoDate {
  return shiftYears(value, years);
}
