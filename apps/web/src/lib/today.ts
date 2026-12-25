import { addDays, type IsoDate } from '@resiva/domain';

/** 设备当地的日历日期（functional-spec 第 2 节"今天"）。只在界面层读取系统时间。 */
export function deviceLocalToday(now: Date = new Date()): IsoDate {
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 当前时间戳（ISO 日期时间，UTC）。写"关闭提醒"这类时间戳用；界面层唯一读系统时间的地方。 */
export function nowTimestamp(): string {
  return new Date().toISOString();
}

/** "计算到"的默认值：今天的前一天（只计已经结束的日子，FR8.3）。 */
export function yesterdayOf(today: IsoDate): IsoDate {
  return addDays(today, -1);
}
