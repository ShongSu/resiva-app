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
  NormalizeDaysOptions,
  PersonFactsSnapshot,
  PlannedParticipationInput,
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

/** 计划里整天在外的日子（离开日和返回日按在加拿大算），只取快照主人的参与记录（U5）。 */
export function plannedIntervals(
  snapshot: PersonFactsSnapshot,
  planned: ReadonlyArray<PlannedParticipationInput> | undefined,
): DayInterval[] {
  return mergeIntervals(
    (planned ?? [])
      .filter((participation) => participation.profileId === snapshot.profile.id)
      .map((participation) => ({
        start: toDayNumber(participation.plannedDepartureDate) + 1,
        end: toDayNumber(participation.plannedReturnDate) - 1,
      })),
  );
}

export interface ClassifierOptions {
  /** 晚于 knownThrough 的日子按"计划之外在加拿大"计算（有进行中的出行时仍按未知）。 */
  readonly projection?: boolean;
  readonly planned?: ReadonlyArray<PlannedParticipationInput>;
}

/** 同时追踪三类区间的扫描器，按天递增调用。 */
export class DayClassifier {
  private readonly abroad: IntervalCursor;
  private readonly abroadClosed: IntervalCursor;
  private readonly planned: IntervalCursor;
  private readonly covered: IntervalCursor;
  private readonly projection: boolean;
  private readonly hasOngoing: boolean;

  /**
   * knownThrough：记录到哪一天（含）。大于它的日子一律返回 unknown，不管有没有开放结束日期的
   * 覆盖区间或进行中的出行；没传时不裁剪（U1 的行为）。
   *
   * U5 的 options：判断顺序（functional-spec 第 3 节）为
   * 实际出行的整天在外 → 计划的整天在外（planned）→ 不晚于 knownThrough 的按覆盖区间 →
   * 晚于 knownThrough 且有进行中的出行则未知 → 否则在加拿大（只在 projection 时）。
   * 不传 options 时与 U4 完全相同。
   */
  constructor(
    snapshot: PersonFactsSnapshot,
    private readonly knownThrough: DayNumber = Number.POSITIVE_INFINITY,
    options: ClassifierOptions = {},
  ) {
    this.abroad = new IntervalCursor(abroadIntervals(snapshot));
    this.abroadClosed = new IntervalCursor(
      mergeIntervals(
        snapshot.participations
          .filter((participation) => participation.returnDate !== null)
          .map((participation) => ({
            start: toDayNumber(participation.departureDate) + 1,
            end: toDayNumber(participation.returnDate as IsoDate) - 1,
          })),
      ),
    );
    this.planned = new IntervalCursor(plannedIntervals(snapshot, options.planned));
    this.covered = new IntervalCursor(coverageIntervals(snapshot));
    this.projection = options.projection === true;
    this.hasOngoing = snapshot.participations.some(
      (participation) => participation.returnDate === null,
    );
  }

  stateOf(day: DayNumber): DailyState {
    // 所有指针都要前进，所以先分别求值。
    const isAbroad = this.abroad.contains(day);
    const isClosedAbroad = this.abroadClosed.contains(day);
    const isPlanned = this.planned.contains(day);
    const isCovered = this.covered.contains(day);
    if (day > this.knownThrough) {
      if (!this.projection) {
        return isPlanned ? 'planned' : 'unknown';
      }
      if (isClosedAbroad) return 'full-day-abroad';
      if (isPlanned) return 'planned';
      return this.hasOngoing ? 'unknown' : 'in-canada';
    }
    if (isAbroad) {
      return 'full-day-abroad';
    }
    if (isPlanned) {
      return 'planned';
    }
    return isCovered ? 'in-canada' : 'unknown';
  }
}

/**
 * 契约 C2 normalizeDays：返回范围内每一天的状态和身份（U7 日历使用）。
 * planned（U5）：计划的整天在外日子标为 planned；不传时与 U4 完全相同。
 * options.knownThrough（U7）：晚于它的日子只有 planned 或 unknown（不使用投影）；
 * 不传 options 或不传 knownThrough 时，与不带第四个参数时逐项相同。
 */
export function normalizeDays(
  snapshot: PersonFactsSnapshot,
  range: DateRange,
  planned?: ReadonlyArray<PlannedParticipationInput>,
  options?: NormalizeDaysOptions,
): DailyStatus[] {
  const from = toDayNumber(range.from);
  const to = toDayNumber(range.to);
  const knownThrough =
    options?.knownThrough === undefined
      ? Number.POSITIVE_INFINITY
      : toDayNumber(options.knownThrough);
  const classifier = new DayClassifier(
    snapshot,
    knownThrough,
    planned === undefined ? {} : { planned },
  );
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
