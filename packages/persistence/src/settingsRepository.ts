import {
  DateTimeSchema,
  LOCAL_SETTINGS_ID,
  LocalSettingsPatchSchema,
  LocalSettingsSchema,
  err,
  ok,
  shapeIssues,
  type DataChangeBus,
  type LocalSettings,
  type SettingsRepository,
} from '@resiva/domain';
import type { ResivaDb } from './db';
import { guardStorage } from './errors';
import { SCHEMA_VERSION } from './migrations';
import { parseRow, withoutUndefined } from './rows';

export interface SettingsRepositoryDeps {
  readonly db: ResivaDb;
  readonly bus: DataChangeBus;
  readonly now: () => string;
}

/** 设置不存在时的默认值（契约 C5）。语言在引导第 1 步由用户选择后写入。 */
export function defaultSettings(): LocalSettings {
  return {
    id: LOCAL_SETTINGS_ID,
    language: 'en-CA',
    theme: 'system',
    citizenshipSafetyMarginDays: DEFAULT_SAFETY_MARGIN_DAYS,
    documentReminderDays: DEFAULT_DOCUMENT_REMINDER_DAYS,
    backupReminderEnabled: false,
    backupReminderFrequencyDays: DEFAULT_BACKUP_REMINDER_DAYS,
    lastBackupAt: null,
    onboardingCompleted: false,
    schemaVersion: SCHEMA_VERSION,
  };
}

const DEFAULT_SAFETY_MARGIN_DAYS = 30;
const MAX_SAFETY_MARGIN_DAYS = 365;
const DEFAULT_DOCUMENT_REMINDER_DAYS = 180;
const REMINDER_CHOICES: ReadonlyArray<unknown> = [90, 180, 365];
const DEFAULT_BACKUP_REMINDER_DAYS = 30;
const BACKUP_REMINDER_CHOICES: ReadonlyArray<unknown> = [7, 30, 90];

/**
 * 读出设置时先修复可以安全修复的坏值，再交给 parseRow（NFR 设计）：
 * 非对象的行用默认值；安全余量不是整数用 30，小于 0 用 0，大于 365 用 365；
 * 提醒范围缺省或不是 90、180、365 用 180；备份提醒频率缺省或不是 7、30、90 用 30；
 * 备份提醒的开启时间和关闭时间不是合法时间戳时去掉。其他字段不在这里修，仍由 parseRow 判断是否损坏。
 */
export function normalizeSettingsRow(row: unknown): unknown {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) {
    return defaultSettings();
  }
  const raw = row as Record<string, unknown>;
  const margin = raw['citizenshipSafetyMarginDays'];
  let citizenshipSafetyMarginDays: number;
  if (typeof margin !== 'number' || !Number.isInteger(margin)) {
    citizenshipSafetyMarginDays = DEFAULT_SAFETY_MARGIN_DAYS;
  } else {
    citizenshipSafetyMarginDays = Math.min(Math.max(margin, 0), MAX_SAFETY_MARGIN_DAYS);
  }
  const reminder = raw['documentReminderDays'];
  const documentReminderDays = REMINDER_CHOICES.includes(reminder)
    ? reminder
    : DEFAULT_DOCUMENT_REMINDER_DAYS;
  const frequency = raw['backupReminderFrequencyDays'];
  const backupReminderFrequencyDays = BACKUP_REMINDER_CHOICES.includes(frequency)
    ? frequency
    : DEFAULT_BACKUP_REMINDER_DAYS;
  const normalized: Record<string, unknown> = {
    ...raw,
    citizenshipSafetyMarginDays,
    documentReminderDays,
    backupReminderFrequencyDays,
  };
  for (const key of ['backupReminderEnabledAt', 'backupReminderDismissedAt'] as const) {
    if (key in normalized && !DateTimeSchema.safeParse(normalized[key]).success) {
      delete normalized[key];
    }
  }
  return normalized;
}

/** 契约 C5 的 Dexie 实现。 */
export function createSettingsRepository(deps: SettingsRepositoryDeps): SettingsRepository {
  const { db, bus, now } = deps;

  async function read(): Promise<LocalSettings> {
    const row = await db.settings.get(LOCAL_SETTINGS_ID);
    return row === undefined
      ? defaultSettings()
      : parseRow(LocalSettingsSchema, normalizeSettingsRow(row));
  }

  return {
    async get() {
      return guardStorage(read);
    },

    async update(patch) {
      const parsed = LocalSettingsPatchSchema.safeParse(patch);
      if (!parsed.success) {
        return err('VALIDATION_FAILED', shapeIssues(parsed.error, patch));
      }
      const saved = await guardStorage(() =>
        db.transaction('rw', db.settings, async () => {
          const next: LocalSettings = withoutUndefined({
            ...(await read()),
            ...parsed.data,
            schemaVersion: SCHEMA_VERSION,
          });
          await db.settings.put(next);
          return next;
        }),
      );
      bus.publish({ kind: 'settings', profileIds: [], occurredAt: now() });
      return ok(saved);
    },
  };
}
