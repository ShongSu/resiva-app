/**
 * 测试数据专用的日期换算。test-fixtures 只依赖 packages/domain 的类型，
 * 所以这里用 UTC 的 Date 自己换算，不调用计算包的函数（代码生成计划 Step 8）。
 */
const MS_PER_DAY = 86_400_000;

export function isoToEpochDay(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return Math.round(Date.UTC(year!, month! - 1, day!) / MS_PER_DAY);
}

export function epochDayToIso(epochDay: number): string {
  return new Date(epochDay * MS_PER_DAY).toISOString().slice(0, 10);
}

export function shiftIso(iso: string, days: number): string {
  return epochDayToIso(isoToEpochDay(iso) + days);
}
