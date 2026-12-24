import {
  daysInMonth,
  formatIsoDate,
  fromDayNumber,
  parseIsoDate,
  toDayNumber,
  type IsoDate,
} from '@resiva/domain';

/** 日历的一个月：month 为 1 至 12。 */
export interface MonthRef {
  readonly year: number;
  readonly month: number;
}

export function monthIndex(value: MonthRef): number {
  return value.year * 12 + value.month - 1;
}

export function monthFromIndex(index: number): MonthRef {
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthOf(date: IsoDate): MonthRef {
  const parsed = parseIsoDate(date);
  if (parsed === null) throw new RangeError(`INVALID_ISO_DATE: ${date}`);
  return { year: parsed.year, month: parsed.month };
}

export function shiftMonth(value: MonthRef, delta: number): MonthRef {
  return monthFromIndex(monthIndex(value) + delta);
}

export function clampMonth(value: MonthRef, first: MonthRef, last: MonthRef): MonthRef {
  const index = monthIndex(value);
  if (index < monthIndex(first)) return first;
  if (index > monthIndex(last)) return last;
  return value;
}

export function firstDayOf(value: MonthRef): IsoDate {
  return formatIsoDate({ year: value.year, month: value.month, day: 1 });
}

export function lastDayOf(value: MonthRef): IsoDate {
  return formatIsoDate({
    year: value.year,
    month: value.month,
    day: daysInMonth(value.year, value.month),
  });
}

/** 星期几，0 为星期日（1970-01-01 是星期四）。 */
export function weekdayOf(date: IsoDate): number {
  return (((toDayNumber(date) + 4) % 7) + 7) % 7;
}

/** 一个月的网格：每周 7 格，月初之前和月末之后是 null。 */
export function buildWeeks(value: MonthRef): Array<Array<IsoDate | null>> {
  const first = firstDayOf(value);
  const total = daysInMonth(value.year, value.month);
  const lead = weekdayOf(first);
  const cells: Array<IsoDate | null> = Array.from({ length: lead }, () => null);
  const firstNumber = toDayNumber(first);
  for (let offset = 0; offset < total; offset += 1) cells.push(fromDayNumber(firstNumber + offset));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: Array<Array<IsoDate | null>> = [];
  for (let start = 0; start < cells.length; start += 7) weeks.push(cells.slice(start, start + 7));
  return weeks;
}

export const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
