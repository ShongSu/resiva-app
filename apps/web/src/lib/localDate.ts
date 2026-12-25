import type { IsoDate } from '@resiva/domain';
import { deviceLocalToday } from './today';

/** 把存下的时间戳（带时区的 ISO 日期时间）换算成设备当地的日历日期；无法解析时取日期部分。 */
export function toLocalDate(dateTime: string): IsoDate {
  const parsed = new Date(dateTime);
  if (Number.isNaN(parsed.getTime())) return dateTime.slice(0, 10);
  return deviceLocalToday(parsed);
}
