import { addDays, compareIsoDate, type CoveragePeriod, type IsoDate } from '@resiva/domain';

/**
 * 从开始记录日期到 upTo（含）之间，是否有日子不在任何"已确认录全"的覆盖区间里。
 * 结束日期为 null 的区间一直延伸到 upTo 之后。
 */
export function hasCoverageGap(
  trackingStartDate: IsoDate,
  periods: ReadonlyArray<CoveragePeriod>,
  upTo: IsoDate,
): boolean {
  let cursor = trackingStartDate;
  if (compareIsoDate(cursor, upTo) > 0) return false;
  const attested = periods
    .filter((period) => period.completenessAttested)
    .sort((a, b) => compareIsoDate(a.startDate, b.startDate));
  for (const period of attested) {
    if (compareIsoDate(period.startDate, cursor) > 0) return true;
    if (period.endDate === null) return false;
    const next = addDays(period.endDate, 1);
    if (compareIsoDate(next, cursor) > 0) cursor = next;
    if (compareIsoDate(cursor, upTo) > 0) return false;
  }
  return true;
}
