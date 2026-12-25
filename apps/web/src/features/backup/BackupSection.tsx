import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { Download, Upload } from 'lucide-react';
import { Button } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { useDisplayDateTime } from '../../lib/useLanguage';
import { BackupExportDialog } from './BackupExportDialog';
import { BackupReminderSettings } from './BackupReminderSettings';
import { RestoreDialog } from './RestoreDialog';
import { RestorePointList } from './RestorePointList';

/**
 * 设置里的"备份和恢复"（functional-spec 第 2 至 5 节）：上次导出备份、导出、恢复、提醒、恢复点。
 * 锚点 `#backup`：总览的备份提醒跳到这里。
 */
export function BackupSection() {
  const { t } = useTranslation();
  const { settings, allPeople } = useApp();
  const dateTime = useDisplayDateTime();
  const location = useLocation();
  const [exportOpen, setExportOpen] = React.useState(false);
  const [restoreOpen, setRestoreOpen] = React.useState(false);
  const sectionRef = React.useRef<HTMLElement>(null);
  const exportButtonRef = React.useRef<HTMLButtonElement>(null);
  const restoreButtonRef = React.useRef<HTMLButtonElement>(null);

  // 从总览的提醒跳过来（/settings#backup）：滚动到这一节。
  React.useEffect(() => {
    if (location.hash !== '#backup') return;
    const section = sectionRef.current;
    if (section !== null && typeof section.scrollIntoView === 'function') {
      section.scrollIntoView({ block: 'start' });
    }
  }, [location.hash]);

  // 还没有人员时没有可以备份的记录。
  const nothingToBackUp = allPeople.length === 0;
  const lastBackupAt = settings.lastBackupAt;

  return (
    <section
      id="backup"
      ref={sectionRef}
      className="grid min-w-0 gap-4"
      aria-labelledby="backup-title"
      data-testid="backup-section"
    >
      <div className="grid gap-1">
        <h2 id="backup-title" className="text-lg font-semibold">
          {t('backup.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('backup.description')}</p>
      </div>
      <p data-testid="backup-last-export">
        {lastBackupAt === null
          ? t('backup.neverExported')
          : t('backup.lastExport', { time: dateTime(lastBackupAt) })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          ref={exportButtonRef}
          disabled={nothingToBackUp}
          data-testid="backup-export-button"
          onClick={() => setExportOpen(true)}
        >
          <Download aria-hidden="true" />
          {t('backup.exportBackup')}
        </Button>
        <Button
          ref={restoreButtonRef}
          variant="outline"
          data-testid="backup-restore-button"
          onClick={() => setRestoreOpen(true)}
        >
          <Upload aria-hidden="true" />
          {t('backup.restoreBackup')}
        </Button>
      </div>
      {nothingToBackUp ? (
        <p className="text-sm" data-testid="backup-nothing-to-back-up">
          {t('backup.nothingToBackUp')}
        </p>
      ) : null}
      <BackupReminderSettings />
      <RestorePointList />
      <BackupExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        returnFocusRef={exportButtonRef}
      />
      <RestoreDialog
        open={restoreOpen}
        onOpenChange={setRestoreOpen}
        source={{ kind: 'file' }}
        returnFocusRef={restoreButtonRef}
      />
    </section>
  );
}
