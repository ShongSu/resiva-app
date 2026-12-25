import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@resiva/ui';
import { useBackupExport } from './useBackupExport';

/**
 * 导出完整备份对话框（AC7.1.1）：先写明备份文件未加密；确认后才生成并下载，取消什么都不做。
 * 生成中不可关闭；关闭后焦点回到打开它的按钮。
 */
export function BackupExportDialog({
  open,
  onOpenChange,
  returnFocusRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const { state, run, reset } = useBackupExport();
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const working = state.phase === 'working';
  const finished = state.phase !== 'idle' && state.phase !== 'working';

  function close() {
    reset();
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else if (!working) close();
      }}
    >
      <DialogContent
        closeLabel={t('common.close')}
        dismissible={!working}
        data-testid="backup-export-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusRef.current?.focus();
        }}
      >
        <DialogTitle ref={titleRef} tabIndex={-1} data-testid="backup-export-title">
          {t('backup.export.title')}
        </DialogTitle>
        <DialogDescription data-testid="backup-export-warning">
          {t('backup.export.body')}
        </DialogDescription>

        <div aria-live="polite" className="grid gap-1" data-testid="backup-export-status">
          {working ? <p>{t('backup.export.exporting')}</p> : null}
          {state.phase === 'done' ? (
            <>
              <p data-testid="backup-export-done">{t('backup.export.done')}</p>
              {state.dropped > 0 ? (
                <p data-testid="backup-export-dropped">
                  {t('backup.export.dropped', { count: state.dropped })}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
        {state.phase === 'tooLarge' ? (
          <p role="alert" data-testid="backup-export-too-large">
            {t('backup.export.tooLarge')}
          </p>
        ) : null}
        {state.phase === 'nothing' ? (
          <p role="alert" data-testid="backup-export-nothing">
            {t('backup.nothingToBackUp')}
          </p>
        ) : null}
        {state.phase === 'failed' ? (
          <p role="alert" className="text-destructive" data-testid="backup-export-failed">
            {t('backup.export.failed')}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          {state.phase === 'done' ? (
            <Button data-testid="backup-export-close-button" onClick={close}>
              {t('common.close')}
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={working}
                data-testid="backup-export-cancel-button"
                onClick={close}
              >
                {finished ? t('common.close') : t('common.cancel')}
              </Button>
              <Button
                disabled={working}
                data-testid="backup-export-confirm-button"
                onClick={() => void run()}
              >
                {t('backup.export.confirm')}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
