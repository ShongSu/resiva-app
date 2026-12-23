import { addDays, compareIsoDate, toDayNumber, type IsoDate } from '../calendar';
import type { Id } from '../contracts/common';

/**
 * U2 区间规则（functional-spec V2、V5、V7、V9、V10；R2）。
 * 全部是纯函数，区间首尾都计入，结束日期为 null 视为无限远。
 */

export interface DateRangeLike {
  readonly id?: Id;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate | null;
}

function endDay(endDate: IsoDate | null): number {
  return endDate === null ? Number.POSITIVE_INFINITY : toDayNumber(endDate);
}

/** 两段区间是否重叠：一段的结束日期早于另一段的开始日期时才不重叠。 */
export function rangesOverlap(a: DateRangeLike, b: DateRangeLike): boolean {
  return (
    toDayNumber(a.startDate) <= endDay(b.endDate) && toDayNumber(b.startDate) <= endDay(a.endDate)
  );
}

/**
 * 返回第一条冲突的区间（按开始日期），没有冲突时返回 null。
 * 编辑时用 excludeId 排除它自己（V9）。
 */
export function findRangeOverlap<T extends DateRangeLike & { readonly id: Id }>(
  existing: ReadonlyArray<T>,
  candidate: DateRangeLike,
  excludeId?: Id,
): T | null {
  const conflicts = existing
    .filter((item) => item.id !== excludeId && rangesOverlap(item, candidate))
    .sort((a, b) => compareIsoDate(a.startDate, b.startDate));
  return conflicts[0] ?? null;
}

export interface StatusGap {
  readonly from: IsoDate;
  readonly to: IsoDate;
}

/** 相邻两段身份之间的空档（FR3.2）：从上一段结束的次日到下一段开始的前一天。 */
export function findStatusGaps(periods: ReadonlyArray<DateRangeLike>): StatusGap[] {
  const sorted = [...periods].sort((a, b) => compareIsoDate(a.startDate, b.startDate));
  const gaps: StatusGap[] = [];
  let coveredUntil: IsoDate | null = null;
  let open = false;
  for (const period of sorted) {
    if (open) {
      break;
    }
    if (coveredUntil !== null) {
      const from = addDays(coveredUntil, 1);
      if (compareIsoDate(from, period.startDate) < 0) {
        gaps.push({ from, to: addDays(period.startDate, -1) });
      }
    }
    if (period.endDate === null) {
      open = true;
    } else if (coveredUntil === null || compareIsoDate(period.endDate, coveredUntil) > 0) {
      coveredUntil = period.endDate;
    }
  }
  return gaps;
}

export interface ParticipantSpec {
  readonly profileId: Id;
}

/**
 * V10：编辑出行时只检查本次新加入的参与人，已有的归档参与人保留。
 * 返回新加入且已归档的人员 id（按 next 中的顺序，去重）。
 */
export function findArchivedNewParticipants(
  existing: ReadonlyArray<ParticipantSpec>,
  next: ReadonlyArray<ParticipantSpec>,
  archivedIds: ReadonlySet<Id> | ReadonlyArray<Id>,
): Id[] {
  const archived = archivedIds instanceof Set ? archivedIds : new Set(archivedIds);
  const known = new Set(existing.map((item) => item.profileId));
  const found: Id[] = [];
  for (const item of next) {
    if (
      !known.has(item.profileId) &&
      archived.has(item.profileId) &&
      !found.includes(item.profileId)
    ) {
      found.push(item.profileId);
    }
  }
  return found;
}
