import { addDays, compareIsoDate, type IsoDate } from '../calendar';
import type { LocalSettings } from '../contracts';

/**
 * 备份提醒判定（functional-spec 第 5.2 节，R7）。纯函数："今天"由调用方传入（设备当地日期）。
 *
 * - 起点 = `lastBackupAt` 的日期；没有时用 `backupReminderEnabledAt` 的日期；两者都没有时不提醒。
 * - 今天 ≥ 起点 + 频率天数，并且（没有关闭过，或今天 ≥ 关闭日期 + 频率天数）时显示。
 * - 开关关闭时永远不显示。
 */

export const BACKUP_REMINDER_FREQUENCIES = [7, 30, 90] as const;
export const DEFAULT_BACKUP_REMINDER_DAYS = 30;

export type BackupReminderSettings = Pick<
  LocalSettings,
  | 'backupReminderEnabled'
  | 'backupReminderFrequencyDays'
  | 'backupReminderEnabledAt'
  | 'backupReminderDismissedAt'
  | 'lastBackupAt'
>;

/** 日期时间（ISO 8601）换算成日期的函数。 */
export type ToLocalDate = (dateTime: string) => IsoDate;

/** 默认换算：取日期时间字符串的日期部分（UTC 日期，不做时区换算），保持纯函数。 */
const utcDatePart: ToLocalDate = (dateTime) => dateTime.slice(0, 10);

/**
 * @param today 设备当地的今天
 * @param toLocalDate 把存下的时间戳换算成设备当地日期；网页应用传入带时区的换算，默认取 UTC 日期部分
 */
export function isBackupReminderDue(
  settings: BackupReminderSettings,
  today: IsoDate,
  toLocalDate: ToLocalDate = utcDatePart,
): boolean {
  if (!settings.backupReminderEnabled) return false;
  const frequency = settings.backupReminderFrequencyDays ?? DEFAULT_BACKUP_REMINDER_DAYS;

  const startAt = settings.lastBackupAt ?? settings.backupReminderEnabledAt;
  if (startAt === undefined || startAt === null) return false;
  if (compareIsoDate(today, addDays(toLocalDate(startAt), frequency)) < 0) return false;

  const dismissedAt = settings.backupReminderDismissedAt;
  if (dismissedAt === undefined) return true;
  return compareIsoDate(today, addDays(toLocalDate(dismissedAt), frequency)) >= 0;
}
