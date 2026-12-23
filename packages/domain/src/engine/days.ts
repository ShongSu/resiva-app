import {
  fromDayNumber,
  isValidIsoDate,
  toDayNumber,
  type DayNumber,
  type IsoDate,
} from '../calendar';
import type {
  DailyState,
  DailyStatus,
  DateRange,
  PersonFactsSnapshot,
  QualifyingStatus,
  StatusType,
} from '../contracts';
import { IntervalCursor, mergeIntervals, type DayInterval } from './intervals';

/**
 * 每日状态归一（functional-spec 第 3 节，FR10.1）：
 * 1. 离开日期 < d < 返回日期 → 整天在外；
 * 2. 否则落在有效覆盖区间内 → 在加拿大（出入境当天按这一条处理）；
 * 3. 否则 → 未知。
 */

/** 整天在外的天数 = 返回 − 离开 − 1，不小于 0。日期不合法或顺序颠倒时返回 null。 */
export function countFullDaysAbroad(departureDate: IsoDate, returnDate: IsoDate): number | null {
  if (!isValidIsoDate(departureDate) || !isValidIsoDate(returnDate)) {
    return null;
  }
  const difference = toDayNumber(returnDate) - toDayNumber(departureDate);
  return difference < 0 ? null : Math.max(0, difference - 1);
}

function endOrOpen(endDate: IsoDate | null): DayNumber {
  return endDate === null ? Number.POSITIVE_INFINITY : toDayNumber(endDate);
}

export function abroadIntervals(snapshot: PersonFactsSnapshot): DayInterval[] {
  return mergeIntervals(
    snapshot.participations.map((participation) => ({
      start: toDayNumber(participation.departureDate) + 1,
      // 进行中的出行（U3）没有返回日期：离开后的日子都算整天在外。
      end:
        participation.returnDate === null
          ? Number.POSITIVE_INFINITY
          : toDayNumber(participation.returnDate) - 1,
    })),
  );
}

export function coverageIntervals(snapshot: PersonFactsSnapshot): DayInterval[] {
  return mergeIntervals(
    snapshot.coveragePeriods
      .filter((period) => period.completenessAttested)
      .map((period) => ({ start: toDayNumber(period.startDate), end: endOrOpen(period.endDate) })),
  );
}

export function statusIntervals(
  snapshot: PersonFactsSnapshot,
  matches: (statusType: StatusType) => boolean,
): DayInterval[] {
  return mergeIntervals(
    snapshot.statusPeriods
      .filter((period) => matches(period.statusType))
      .map((period) => ({ start: toDayNumber(period.startDate), end: endOrOpen(period.endDate) })),
  );
}

export const isPermanentResident = (statusType: StatusType): boolean =>
  statusType === 'permanent-resident';

/** 同时追踪三类区间的扫描器，按天递增调用。 */
export class DayClassifier {
  private readonly abroad: IntervalCursor;
  private readonly covered: IntervalCursor;

  /**
   * knownThrough：记录到哪一天（含）。大于它的日子一律返回 unknown，不管有没有开放结束日期的
   * 覆盖区间或进行中的出行；没传时不裁剪（U1 的行为）。
   */
  constructor(
    snapshot: PersonFactsSnapshot,
    private readonly knownThrough: DayNumber = Number.POSITIVE_INFINITY,
  ) {
    this.abroad = new IntervalCursor(abroadIntervals(snapshot));
    this.covered = new IntervalCursor(coverageIntervals(snapshot));
  }

  stateOf(day: DayNumber): DailyState {
    if (day > this.knownThrough) {
      return 'unknown';
    }
    // 两个指针都要前进，所以先分别求值。
    const isAbroad = this.abroad.contains(day);
    const isCovered = this.covered.contains(day);
    if (isAbroad) {
      return 'full-day-abroad';
    }
    return isCovered ? 'in-canada' : 'unknown';
  }
}

/** 契约 C2 normalizeDays：返回范围内每一天的状态和身份（U7 日历使用）。 */
export function normalizeDays(snapshot: PersonFactsSnapshot, range: DateRange): DailyStatus[] {
  const from = toDayNumber(range.from);
  const to = toDayNumber(range.to);
  const classifier = new DayClassifier(snapshot);
  const pr = new IntervalCursor(statusIntervals(snapshot, isPermanentResident));
  const protectedPerson = new IntervalCursor(
    statusIntervals(snapshot, (type) => type === 'protected-person'),
  );
  const temporary = new IntervalCursor(
    statusIntervals(snapshot, (type) => type.startsWith('temporary-')),
  );
  const days: DailyStatus[] = [];
  for (let day = from; day <= to; day += 1) {
    const state = classifier.stateOf(day);
    const isPr = pr.contains(day);
    const isProtected = protectedPerson.contains(day);
    const isTemporary = temporary.contains(day);
    const qualifyingStatus: QualifyingStatus = isPr
      ? 'permanent-resident'
      : isProtected
        ? 'protected-person'
        : isTemporary
          ? 'temporary'
          : 'none';
    days.push({ date: fromDayNumber(day), state, qualifyingStatus });
  }
  return days;
}
