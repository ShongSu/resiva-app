import { fromDayNumber, toDayNumber, type IsoDate } from '../calendar';
import type {
  DailyState,
  DailyStatus,
  DateRange,
  PlannedParticipationInput,
  QualifyingStatus,
} from '../contracts';

/**
 * 日历的两个纯函数（U7 functional-spec 第 6 节）：月汇总和过期计划的裁剪。
 * 不读系统日期，不修改输入。
 */

const STATES: ReadonlyArray<DailyState> = ['in-canada', 'full-day-abroad', 'unknown', 'planned'];
const STATUSES: ReadonlyArray<QualifyingStatus> = [
  'permanent-resident',
  'temporary',
  'protected-person',
  'none',
];

export type DayCountsByStatus = Record<QualifyingStatus, number>;

/** 状态乘身份的交叉计数，另附每个状态的合计和"无身份记录"的天数。 */
export interface DaySummary {
  readonly range: DateRange;
  /** counts[状态][身份] = 范围内这样的天数。 */
  readonly counts: Readonly<Record<DailyState, Readonly<DayCountsByStatus>>>;
  readonly totals: Readonly<Record<DailyState, number>>;
  /** 在加拿大、整天在外、未知三种已记录状态里，没有有效身份的天数。 */
  readonly withoutStatusDays: number;
  /** 范围内被统计的全部天数。 */
  readonly totalDays: number;
}

function emptyStatusCounts(): DayCountsByStatus {
  return { 'permanent-resident': 0, temporary: 0, 'protected-person': 0, none: 0 };
}

/**
 * 按状态和身份交叉统计 range 内的天数。range 是任意日期范围；不在 range 内的日子忽略，
 * range 为空（from 晚于 to）时全部为 0。
 */
export function summarizeDays(days: ReadonlyArray<DailyStatus>, range: DateRange): DaySummary {
  const from = toDayNumber(range.from);
  const to = toDayNumber(range.to);
  const counts = {} as Record<DailyState, DayCountsByStatus>;
  for (const state of STATES) counts[state] = emptyStatusCounts();
  for (const day of days) {
    const dayNumber = toDayNumber(day.date);
    if (dayNumber >= from && dayNumber <= to) {
      counts[day.state][day.qualifyingStatus] += 1;
    }
  }
  const totals = {} as Record<DailyState, number>;
  let totalDays = 0;
  for (const state of STATES) {
    totals[state] = STATUSES.reduce((sum, status) => sum + counts[state][status], 0);
    totalDays += totals[state];
  }
  const withoutStatusDays =
    counts['in-canada'].none + counts['full-day-abroad'].none + counts.unknown.none;
  return { range, counts, totals, withoutStatusDays, totalDays };
}

/**
 * 过期的计划不能改变过去日子的状态：离开日期改为"原离开日期和 knownThrough 中较晚者"。
 * 计划的整天在外从离开日的后一天算，所以裁剪后只影响 knownThrough 之后的日子；
 * 裁剪后没有整天在外的计划去掉。没有被裁剪的计划原样返回（同一个对象）。
 */
export function clipPlannedToFuture(
  planned: ReadonlyArray<PlannedParticipationInput>,
  knownThrough: IsoDate,
): PlannedParticipationInput[] {
  const limit = toDayNumber(knownThrough);
  const result: PlannedParticipationInput[] = [];
  for (const item of planned) {
    const departure = toDayNumber(item.plannedDepartureDate);
    const clippedDeparture = Math.max(departure, limit);
    // 整天在外是 (离开, 返回) 之间的日子；不足一天的去掉。
    if (toDayNumber(item.plannedReturnDate) - clippedDeparture < 2) continue;
    result.push(
      clippedDeparture === departure
        ? item
        : { ...item, plannedDepartureDate: fromDayNumber(clippedDeparture) },
    );
  }
  return result;
}
