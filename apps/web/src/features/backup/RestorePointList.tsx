import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  BACKUP_MAX_FILE_BYTES,
  isStorageFailure,
  type Id,
  type RestorePointSummary,
  type StorageFailureReason,
} from '@resiva/domain';
import { checkBackupValue, migrateTables, toBackupPayload } from '@resiva/persistence';
import { Button } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { APP_VERSION } from '../../lib/appVersion';
import { downloadBlob } from '../../lib/download';
import { toLocalDate } from '../../lib/localDate';
import { logErrorCode } from '../../lib/logErrorCode';
import { useDisplayDateTime } from '../../lib/useLanguage';
import { RestoreDialog } from './RestoreDialog';
import { useCountsText } from './useCountsText';

type Notice =
  | { readonly kind: 'downloaded'; readonly dropped: number }
  | { readonly kind: 'tooLarge' }
  | { readonly kind: 'failed' };

type ListState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'ready'; readonly points: ReadonlyArray<RestorePointSummary> }
  | { readonly phase: 'error'; readonly code: StorageFailureReason };

/**
 * 恢复点列表（functional-spec 第 4 节）：只读元数据表，最新的在最上面。
 * "恢复到这个点"打开同一个恢复对话框（跳过选文件）；"下载为备份文件"读出原样行，
 * 先升级，再走 `toBackupPayload`（剔除读不出来的行）和自检，提示被剔除的条数。
 * 下载不改 `lastBackupAt`：这不是当前数据的备份。
 */
export function RestorePointList() {
  const { t } = useTranslation();
  const { services } = useApp();
  const dateTime = useDisplayDateTime();
  const counts = useCountsText();
  const [list, setList] = React.useState<ListState>({ phase: 'loading' });
  const [restoreId, setRestoreId] = React.useState<Id | null>(null);
  const [notice, setNotice] = React.useState<Notice | null>(null);
  const [downloading, setDownloading] = React.useState(false);
  const returnFocusRef = React.useRef<HTMLElement | null>(null);

  // 读出元数据；恢复、重置、导入后重新读取（契约 C3）。
  React.useEffect(() => {
    let active = true;
    const load = () => {
      services.dataTransaction.listRestorePoints().then(
        (outcome) => {
          if (!active) return;
          setList(
            outcome.ok
              ? { phase: 'ready', points: outcome.value }
              : { phase: 'error', code: 'UNKNOWN' },
          );
        },
        (error) => {
          if (!active) return;
          const code = isStorageFailure(error) ? error.reason : 'UNKNOWN';
          logErrorCode(code);
          setList({ phase: 'error', code });
        },
      );
    };
    load();
    const unsubscribe = services.bus.subscribe((event) => {
      if (event.kind === 'restore' || event.kind === 'reset' || event.kind === 'trip') load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services]);

  async function download(point: RestorePointSummary) {
    if (downloading) return;
    setDownloading(true);
    setNotice(null);
    try {
      const outcome = await services.dataTransaction.getRestorePoint(point.id);
      if (!outcome.ok) {
        setNotice({ kind: 'failed' });
        return;
      }
      const { summary, tables } = outcome.value;
      const built = toBackupPayload(migrateTables(tables, summary.schemaVersion), {
        exportedAt: summary.createdAt,
        appVersion: APP_VERSION,
      });
      if (!built.ok || !checkBackupValue(built.payload).ok) {
        logErrorCode('BACKUP_EXPORT_FAILED');
        setNotice({ kind: 'failed' });
        return;
      }
      const blob = new Blob([JSON.stringify(built.payload)], {
        type: 'application/json;charset=utf-8',
      });
      if (blob.size > BACKUP_MAX_FILE_BYTES) {
        setNotice({ kind: 'tooLarge' });
        return;
      }
      downloadBlob(blob, `resiva-backup-${toLocalDate(summary.createdAt)}.json`);
      setNotice({ kind: 'downloaded', dropped: built.droppedCount });
    } catch {
      logErrorCode('BACKUP_EXPORT_FAILED');
      setNotice({ kind: 'failed' });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="grid gap-2" aria-labelledby="restore-points-title">
      <h3 id="restore-points-title" className="text-base font-semibold">
        {t('backup.points.title')}
      </h3>
      <p className="text-sm text-muted-foreground">{t('backup.points.description')}</p>
      {list.phase === 'error' ? (
        <p role="alert" data-testid="restore-points-error">
          {t('backup.points.loadFailed', { code: list.code })}
        </p>
      ) : null}
      {list.phase === 'ready' && list.points.length === 0 ? (
        <p data-testid="restore-points-empty">{t('backup.points.empty')}</p>
      ) : null}
      {list.phase === 'ready' && list.points.length > 0 ? (
        <ul className="grid gap-3" data-testid="restore-points-list">
          {list.points.map((point) => {
            const time = dateTime(point.createdAt);
            return (
              <li
                key={point.id}
                className="grid min-w-0 gap-2 rounded-md border border-border p-3"
                data-testid="restore-point-item"
              >
                <p className="break-words" data-testid="restore-point-summary">
                  {t('backup.points.item', {
                    time,
                    reason: t(`backup.points.reason.${point.reason}`),
                  })}
                </p>
                <p className="break-words text-sm text-muted-foreground">
                  {counts.line(point.counts)}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    aria-label={t('backup.points.restoreToAria', { time })}
                    data-testid="restore-point-restore-button"
                    onClick={(event) => {
                      returnFocusRef.current = event.currentTarget;
                      setRestoreId(point.id);
                    }}
                  >
                    {t('backup.points.restoreTo')}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={downloading}
                    aria-label={t('backup.points.downloadAria', { time })}
                    data-testid="restore-point-download-button"
                    onClick={() => void download(point)}
                  >
                    {t('backup.points.download')}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div aria-live="polite" data-testid="restore-points-notice">
        {notice?.kind === 'downloaded' ? (
          <>
            <p>{t('backup.points.downloaded')}</p>
            {notice.dropped > 0 ? (
              <p data-testid="restore-point-dropped">
                {t('backup.export.dropped', { count: notice.dropped })}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
      {notice?.kind === 'tooLarge' ? (
        <p role="alert" data-testid="restore-point-too-large">
          {t('backup.export.tooLarge')}
        </p>
      ) : null}
      {notice?.kind === 'failed' ? (
        <p role="alert" data-testid="restore-point-download-failed">
          {t('backup.points.downloadFailed')}
        </p>
      ) : null}
      {restoreId !== null ? (
        <RestoreDialog
          open
          onOpenChange={(open) => {
            if (!open) setRestoreId(null);
          }}
          source={{ kind: 'point', id: restoreId }}
          returnFocusRef={returnFocusRef}
        />
      ) : null}
    </section>
  );
}
