import { fromDayNumber, toDayNumber, type IsoDate } from '../calendar';
import type {
  DateRange,
  PersonFactsSnapshot,
  PlannedParticipationInput,
  StatusType,
} from '../contracts';
import { DayClassifier, isPermanentResident, statusIntervals } from './days';
import { IntervalCursor, mergeIntervals, type DayInterval } from './intervals';

/**
 * 单遍扫描（performance-design 1，NFR6.14）：在窗口内按天递增扫描一遍，同时推进最多 8 个游标
 * （整天在外、覆盖、PR、临时、受保护人、排除期、估计身份、PR 例外），累计计数并记录连续区间。
 * 纯函数：不读系统日期，不修改快照，不依赖输入数组的顺序（区间先合并排序）。
 */

export type ScanRule = 'pr' | 'citizenship';

export interface ScanOptions {
  readonly rule: ScanRule;
  /** 记录到哪天（含）；大于它的日子按未知处理。没传时不裁剪。 */
  readonly knownThrough?: IsoDate;
  /** U5：晚于 knownThrough 的日子按"计划之外在加拿大"计算；需要同时给 knownThrough。 */
  readonly projection?: boolean;
  /** U5：计划行程；计划的整天在外日子按整天在外计算。 */
  readonly planned?: ReadonlyArray<PlannedParticipationInput>;
}

export type ExcludedReason = 'exclusion-period' | 'status-gap';

export interface ScanResult {
  /** 已确认：在加拿大且有对应身份（入籍规则还要求不在排除期内）；PR 身份的天数。 */
  readonly prDays: number;
  /** 已确认：入籍规则里临时或受保护人身份的天数；PR 规则恒为 0。 */
  readonly preDays: number;
  readonly prUnknownDays: number;
  readonly preUnknownDays: number;
  /** 落在入籍排除期内的天数（PR 规则恒为 0）。 */
  readonly excludedDays: number;
  /** 没有任何对应身份的天数（"身份空档"）。 */
  readonly statusGapDays: number;
  /** PR 规则：例外区间内、PR 身份、但没有被计入的天数（"若例外成立"）。 */
  readonly creditedDays: number;
  readonly countedRanges: DateRange[];
  /** 所有未知区间（含将来的日子）。 */
  readonly unknownRanges: DateRange[];
  /** 未知区间里不晚于 knownThrough 的部分：用户可以补充记录的日子。 */
  readonly fillableUnknownRanges: DateRange[];
  readonly estimatedRanges: DateRange[];
  readonly excludedRanges: Array<DateRange & { reason: ExcludedReason }>;
}

/** 记录连续区间的起止。 */
export class RunCollector {
  readonly ranges: DateRange[] = [];
  private runStart: number | null = null;

  step(day: number, active: boolean): void {
    if (active && this.runStart === null) {
      this.runStart = day;
    } else if (!active && this.runStart !== null) {
      this.close(day - 1);
    }
  }

  close(lastDay: number): void {
    if (this.runStart !== null) {
      this.ranges.push({ from: fromDayNumber(this.runStart), to: fromDayNumber(lastDay) });
      this.runStart = null;
    }
  }
}

export function periodIntervals(
  periods: ReadonlyArray<{ startDate: IsoDate; endDate: IsoDate | null }>,
): DayInterval[] {
  return mergeIntervals(
    periods.map((period) => ({
      start: toDayNumber(period.startDate),
      end: period.endDate === null ? Number.POSITIVE_INFINITY : toDayNumber(period.endDate),
    })),
  );
}

const isProtectedPerson = (type: StatusType): boolean => type === 'protected-person';
const isTemporary = (type: StatusType): boolean => type.startsWith('temporary-');

export function scanWindow(
  snapshot: PersonFactsSnapshot,
  window: DateRange,
  options: ScanOptions,
): ScanResult {
  const from = toDayNumber(window.from);
  const to = toDayNumber(window.to);
  const knownThrough =
    options.knownThrough === undefined ? undefined : toDayNumber(options.knownThrough);
  const isCitizenship = options.rule === 'citizenship';

  const classifier = new DayClassifier(snapshot, knownThrough, {
    ...(options.projection === true ? { projection: true } : {}),
    ...(options.planned !== undefined ? { planned: options.planned } : {}),
  });
  const pr = new IntervalCursor(statusIntervals(snapshot, isPermanentResident));
  const protectedPerson = isCitizenship
    ? new IntervalCursor(statusIntervals(snapshot, isProtectedPerson))
    : null;
  const temporary = isCitizenship
    ? new IntervalCursor(statusIntervals(snapshot, isTemporary))
    : null;
  const exclusion = isCitizenship
    ? new IntervalCursor(periodIntervals(snapshot.exclusionPeriods))
    : null;
  const exception = isCitizenship
    ? null
    : new IntervalCursor(periodIntervals(snapshot.ruleExceptions));
  const estimated = new IntervalCursor(
    mergeIntervals(
      snapshot.statusPeriods
        .filter(
          (period) =>
            period.certainty === 'estimated' &&
            (isCitizenship ? true : isPermanentResident(period.statusType)),
        )
        .map((period) => ({
          start: toDayNumber(period.startDate),
          end: period.endDate === null ? Number.POSITIVE_INFINITY : toDayNumber(period.endDate),
        })),
    ),
  );

  const counted = new RunCollector();
  const unknown = new RunCollector();
  const fillable = new RunCollector();
  const estimatedRuns = new RunCollector();
  const excluded = new RunCollector();
  const gap = new RunCollector();

  let prDays = 0;
  let preDays = 0;
  let prUnknownDays = 0;
  let preUnknownDays = 0;
  let excludedDays = 0;
  let statusGapDays = 0;
  let creditedDays = 0;

  for (let day = from; day <= to; day += 1) {
    const isExcluded = exclusion !== null && exclusion.contains(day);
    const isPr = pr.contains(day);
    const hasPreStatus =
      !isPr &&
      protectedPerson !== null &&
      temporary !== null &&
      (protectedPerson.contains(day) || temporary.contains(day));
    const hasStatus = isPr || hasPreStatus;
    const state = classifier.stateOf(day);

    let isCounted = false;
    let isUnknown = false;
    let isFillable = false;
    let isGap = false;
    if (isExcluded) {
      excludedDays += 1;
    } else if (!hasStatus) {
      isGap = true;
      statusGapDays += 1;
    } else if (state === 'in-canada') {
      isCounted = true;
      if (isPr) prDays += 1;
      else preDays += 1;
    } else if (state === 'unknown') {
      isUnknown = true;
      isFillable = knownThrough === undefined || day <= knownThrough;
      if (isPr) prUnknownDays += 1;
      else preUnknownDays += 1;
    } else if (isPr && exception !== null && exception.contains(day)) {
      // 整天在外且在例外区间内：若例外成立可以多计的日子。
      creditedDays += 1;
    }
    // 未知的日子同样可能落在例外区间里（"整天在外的日子和未知的日子都算可加的日子"）。
    if (isUnknown && isPr && exception !== null && exception.contains(day)) {
      creditedDays += 1;
    }

    counted.step(day, isCounted);
    unknown.step(day, isUnknown);
    fillable.step(day, isFillable);
    estimatedRuns.step(day, isCounted && estimated.contains(day));
    excluded.step(day, isExcluded);
    gap.step(day, isGap);
  }
  for (const collector of [counted, unknown, fillable, estimatedRuns, excluded, gap]) {
    collector.close(to);
  }

  const excludedRanges: Array<DateRange & { reason: ExcludedReason }> = [
    ...excluded.ranges.map((range) => ({ ...range, reason: 'exclusion-period' as const })),
    ...gap.ranges.map((range) => ({ ...range, reason: 'status-gap' as const })),
  ].sort((a, b) => a.from.localeCompare(b.from));

  return {
    prDays,
    preDays,
    prUnknownDays,
    preUnknownDays,
    excludedDays,
    statusGapDays,
    creditedDays,
    countedRanges: counted.ranges,
    unknownRanges: unknown.ranges,
    fillableUnknownRanges: fillable.ranges,
    estimatedRanges: estimatedRuns.ranges,
    excludedRanges,
  };
}
