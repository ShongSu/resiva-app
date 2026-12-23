import type { DayNumber } from '../calendar';

/** 整数天数区间，首尾都计入。end 可以是 Infinity，表示"至今"。 */
export interface DayInterval {
  readonly start: DayNumber;
  readonly end: DayNumber;
}

/** 排序并合并重叠或首尾相接的区间（performance-design 1 第 2 步）。 */
export function mergeIntervals(intervals: ReadonlyArray<DayInterval>): DayInterval[] {
  const sorted = intervals
    .filter((interval) => interval.end >= interval.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: DayInterval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end + 1) {
      merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, interval.end) };
    } else {
      merged.push(interval);
    }
  }
  return merged;
}

/**
 * 按递增的日子查询"是否落在区间内"的指针（performance-design 1 第 3 步）。
 * 调用方必须按天数从小到大调用 contains。
 */
export class IntervalCursor {
  private index = 0;

  constructor(private readonly intervals: ReadonlyArray<DayInterval>) {}

  contains(day: DayNumber): boolean {
    while (this.index < this.intervals.length && this.intervals[this.index]!.end < day) {
      this.index += 1;
    }
    const current = this.intervals[this.index];
    return current !== undefined && current.start <= day;
  }
}
