import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { daysBetween, isBackupReminderDue } from '@resiva/domain';
import { Button } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { toLocalDate } from '../../lib/localDate';
import { nowTimestamp } from '../../lib/today';
import { useToday } from '../../lib/useToday';

/**
 * 备份提醒（functional-spec 第 5.2 节）：到期才显示。"今天"来自注入的 today，
 * 存下的时间戳按设备当地日期换算。"关闭"写入 backupReminderDismissedAt。
 */
export function BackupReminderBanner() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { settings, updateSettings } = useApp();
  const today = useToday();
  const [failed, setFailed] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  if (!isBackupReminderDue(settings, today, toLocalDate)) return null;

  const lastBackupAt = settings.lastBackupAt;
  const message =
    lastBackupAt === null || lastBackupAt === undefined
      ? t('backup.banner.never')
      : t('backup.banner.overdue', { count: daysBetween(toLocalDate(lastBackupAt), today) });

  async function dismiss() {
    setSaving(true);
    setFailed(false);
    const result = await updateSettings({ backupReminderDismissedAt: nowTimestamp() });
    setSaving(false);
    if (!result.ok) setFailed(true);
  }

  return (
    <section
      className="grid min-w-0 gap-2 rounded-md border-2 border-border p-3"
      aria-label={t('backup.title')}
      data-testid="backup-reminder-banner"
    >
      <p className="break-words text-base" data-testid="backup-reminder-message">
        {message}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          className="min-h-11 min-w-11"
          data-testid="backup-reminder-export-button"
          onClick={() => navigate('/settings#backup')}
        >
          {t('backup.banner.export')}
        </Button>
        <Button
          variant="outline"
          className="min-h-11 min-w-11"
          disabled={saving}
          data-testid="backup-reminder-dismiss-button"
          onClick={() => void dismiss()}
        >
          {t('backup.banner.dismiss')}
        </Button>
      </div>
      {failed ? (
        <p role="alert" className="break-words text-sm" data-testid="backup-reminder-error">
          {t('backup.banner.dismissFailed')}
        </p>
      ) : null}
    </section>
  );
}
