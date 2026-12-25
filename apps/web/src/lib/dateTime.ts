import { formatDisplayDate, type SupportedLanguage } from '@resiva/i18n';
import { toLocalDate } from './localDate';

/**
 * 把存下的时间戳显示成设备当地的日期和时间（备份时间、恢复点时间用）。
 * 日期部分与应用其余地方同一写法；无法解析时原样返回。
 */
export function formatDateTime(dateTime: string, language: SupportedLanguage): string {
  const parsed = new Date(dateTime);
  if (Number.isNaN(parsed.getTime())) return dateTime;
  const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }).format(
    parsed,
  );
  return `${formatDisplayDate(toLocalDate(dateTime), language)} ${time}`;
}
