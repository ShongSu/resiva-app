import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { BACKUP_REMINDER_FREQUENCIES, DEFAULT_BACKUP_REMINDER_DAYS } from '@resiva/domain';
import { Checkbox, Label } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { nowTimestamp } from '../../lib/today';

/**
 * 备份提醒设置（functional-spec 第 5.2 节）：开关默认关；开启后选 7、30、90 天，默认 30。
 * 打开开关时记下开启时间并清掉"已关闭"；关闭开关时两者都清空。
 */
export function BackupReminderSettings() {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const [failed, setFailed] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const frequency = settings.backupReminderFrequencyDays ?? DEFAULT_BACKUP_REMINDER_DAYS;

  async function save(patch: Parameters<typeof updateSettings>[0]) {
    setSaving(true);
    setFailed(false);
    const result = await updateSettings(patch).catch(() => null);
    setSaving(false);
    if (!result?.ok) setFailed(true);
  }

  function toggle(enabled: boolean) {
    if (enabled) {
      // 记下开启时间；可选字段用"未设置"表示没有关闭过，所以这里不写 dismissed。
      void save({
        backupReminderEnabled: true,
        backupReminderEnabledAt: nowTimestamp(),
        backupReminderFrequencyDays: frequency,
      });
    } else {
      void save({
        backupReminderEnabled: false,
        backupReminderEnabledAt: undefined,
        backupReminderDismissedAt: undefined,
      });
    }
  }

  return (
    <div className="grid gap-2" data-testid="backup-reminder-settings">
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id="backup-reminder-enabled"
          checked={settings.backupReminderEnabled}
          disabled={saving}
          data-testid="backup-reminder-enabled-checkbox"
          onCheckedChange={(state) => toggle(state === true)}
        />
        <Label htmlFor="backup-reminder-enabled" className="min-h-11 flex-1 py-2.5">
          {t('backup.reminder.enable')}
        </Label>
      </div>
      {settings.backupReminderEnabled ? (
        <fieldset className="grid min-w-0 gap-1" data-testid="backup-reminder-frequency">
          <legend className="mb-1 font-semibold">{t('backup.reminder.frequency')}</legend>
          {BACKUP_REMINDER_FREQUENCIES.map((days) => (
            <label key={days} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="backup-reminder-frequency"
                className="h-5 w-5 shrink-0"
                checked={frequency === days}
                disabled={saving}
                data-testid={`backup-reminder-${days}-radio`}
                onChange={() => void save({ backupReminderFrequencyDays: days })}
              />
              <span className="min-w-0 break-words">{t(`backup.reminder.option.${days}`)}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {failed ? (
        <p role="alert" className="text-sm" data-testid="backup-reminder-save-failed">
          {t('backup.reminder.saveFailed')}
        </p>
      ) : null}
    </div>
  );
}
