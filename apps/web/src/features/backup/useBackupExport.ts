import * as React from 'react';
import { useApp } from '../../app/AppContext';
import { downloadBlob } from '../../lib/download';
import { toLocalDate } from '../../lib/localDate';
import { logErrorCode } from '../../lib/logErrorCode';

export type BackupExportState =
  | { readonly phase: 'idle' }
  | { readonly phase: 'working' }
  | { readonly phase: 'done'; readonly dropped: number }
  | { readonly phase: 'tooLarge' }
  | { readonly phase: 'nothing' }
  | { readonly phase: 'failed' };

/**
 * 导出完整备份（functional-spec 第 2 节）：只读事务读出、剔除损坏行并自检（存储层），
 * 这里生成紧凑 JSON 交给浏览器下载，成功后把 `lastBackupAt` 设为文件里的 `exportedAt`。
 * 备份文本只在这个函数里，不留在状态里。
 */
export function useBackupExport() {
  const { services, updateSettings } = useApp();
  const [state, setState] = React.useState<BackupExportState>({ phase: 'idle' });
  const running = React.useRef(false);

  const run = React.useCallback(async (): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setState({ phase: 'working' });
    try {
      const outcome = await services.dataTransaction.exportBackup();
      if (!outcome.ok) {
        if (outcome.error.code === 'FILE_TOO_LARGE') {
          setState({ phase: 'tooLarge' });
        } else if (outcome.error.code === 'NOT_FOUND') {
          setState({ phase: 'nothing' });
        } else {
          logErrorCode('BACKUP_EXPORT_FAILED');
          setState({ phase: 'failed' });
        }
        return;
      }
      const { payload, droppedCount } = outcome.value;
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json;charset=utf-8' });
      downloadBlob(blob, `resiva-backup-${toLocalDate(payload.exportedAt)}.json`);
      // 文件已交给浏览器：本地的 lastBackupAt 与文件里的 settings.lastBackupAt 相同。
      const saved = await updateSettings({ lastBackupAt: payload.exportedAt }).catch(() => null);
      if (!saved?.ok) logErrorCode('BACKUP_EXPORT_FAILED');
      setState({ phase: 'done', dropped: droppedCount });
    } catch {
      logErrorCode('BACKUP_EXPORT_FAILED');
      setState({ phase: 'failed' });
    } finally {
      running.current = false;
    }
  }, [services, updateSettings]);

  const reset = React.useCallback(() => setState({ phase: 'idle' }), []);

  return { state, run, reset };
}
