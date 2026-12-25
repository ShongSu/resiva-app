import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  Label,
} from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';
import { useLanguage } from '../../lib/useLanguage';
import { BackupExportDialog } from '../backup/BackupExportDialog';

/**
 * 重置所有数据对话框（functional-spec 第 6 节，AC7.5.1、AC7.5.2）：
 * 先写明会删除什么并提供"先导出备份"；确认文字随界面语言，去掉首尾空格后完全一致时"重置"才可用；
 * 选项"同时删除恢复点"默认不勾选；取消任何时候可用（写入中除外），取消后数据不变。
 * 成功后应用回到首次使用引导（由 App 订阅 `reset` 完成）。
 */
export function ResetDataDialog({
  open,
  onOpenChange,
  returnFocusRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const { services } = useApp();
  const language = useLanguage();
  const word = t('privacy.resetConfirmWord');
  const [typed, setTyped] = React.useState('');
  const [deleteRestorePoints, setDeleteRestorePoints] = React.useState(false);
  const [writing, setWriting] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [unreadable, setUnreadable] = React.useState(0);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const exportButtonRef = React.useRef<HTMLButtonElement>(null);

  // 切换界面语言后确认文字随之改变，已输入的内容清空。
  React.useEffect(() => {
    setTyped('');
  }, [word]);

  // 打开时数一下读不出来的行；读取失败时不显示提示，也不阻止重置。
  React.useEffect(() => {
    if (!open) return;
    let active = true;
    setUnreadable(0);
    services.dataTransaction.countUnreadableRows().then(
      (outcome) => {
        if (!active) return;
        if (outcome.ok) setUnreadable(outcome.value);
        else logErrorCode('RESET_FAILED');
      },
      () => {
        if (active) logErrorCode('RESET_FAILED');
      },
    );
    return () => {
      active = false;
    };
  }, [open, services]);

  const matches = typed.trim() === word;
  const canReset = matches && !writing;

  function close() {
    setTyped('');
    setDeleteRestorePoints(false);
    setWriting(false);
    setFailed(false);
    onOpenChange(false);
  }

  async function reset() {
    if (!canReset) return;
    setWriting(true);
    setFailed(false);
    try {
      const outcome = await services.dataTransaction.resetAll({
        keepRestorePoint: !deleteRestorePoints,
        language,
      });
      if (outcome.ok) {
        // 成功：App 订阅 `reset`，回到引导；这个对话框随设置页一起卸载。
        setWriting(false);
        setTyped('');
        onOpenChange(false);
        return;
      }
      logErrorCode('RESET_FAILED');
    } catch {
      logErrorCode('RESET_FAILED');
    }
    setWriting(false);
    setFailed(true);
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) onOpenChange(true);
          else if (!writing) close();
        }}
      >
        <DialogContent
          closeLabel={t('common.close')}
          dismissible={!writing}
          data-testid="reset-dialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            titleRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusRef.current?.focus();
          }}
        >
          <DialogTitle ref={titleRef} tabIndex={-1} data-testid="reset-title">
            {t('privacy.reset.title')}
          </DialogTitle>
          <DialogDescription data-testid="reset-will-delete">
            {t('privacy.reset.willDelete')}
          </DialogDescription>
          <p>{t('privacy.reset.advice')}</p>
          {unreadable > 0 ? (
            <p data-testid="reset-unreadable-note">
              {t('backup.restore.deviceUnreadable', { count: unreadable })}
            </p>
          ) : null}
          <div>
            <Button
              ref={exportButtonRef}
              variant="outline"
              disabled={writing}
              data-testid="reset-export-button"
              onClick={() => setExportOpen(true)}
            >
              {t('privacy.reset.exportFirst')}
            </Button>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="reset-confirm-input">{t('privacy.reset.confirmLabel', { word })}</Label>
            <Input
              id="reset-confirm-input"
              value={typed}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={writing}
              aria-describedby={matches ? undefined : 'reset-disabled-reason'}
              data-testid="reset-confirm-input"
              onChange={(event) => setTyped(event.target.value)}
            />
            {matches ? null : (
              <p
                id="reset-disabled-reason"
                className="text-sm text-muted-foreground"
                data-testid="reset-disabled-reason"
              >
                {t('privacy.reset.disabledReason')}
              </p>
            )}
          </div>

          <div className="grid gap-1">
            <div className="flex min-h-11 items-center gap-3">
              <Checkbox
                id="reset-delete-restore-points"
                checked={deleteRestorePoints}
                disabled={writing}
                data-testid="reset-delete-restore-points-checkbox"
                onCheckedChange={(state) => setDeleteRestorePoints(state === true)}
              />
              <Label htmlFor="reset-delete-restore-points" className="min-h-11 flex-1 py-2.5">
                {t('privacy.reset.deleteRestorePoints')}
              </Label>
            </div>
            <p className="text-sm text-muted-foreground">
              {t('privacy.reset.deleteRestorePointsHint')}
            </p>
          </div>

          <p data-testid="reset-other-tabs-note">{t('backup.restore.otherTabNote')}</p>
          {writing ? (
            <p role="status" data-testid="reset-writing">
              {t('privacy.reset.resetting')}
            </p>
          ) : null}
          {failed ? (
            <p role="alert" className="text-destructive" data-testid="reset-failed">
              {t('privacy.reset.failed')}
            </p>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={writing}
              data-testid="reset-cancel-button"
              onClick={close}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={!canReset}
              aria-describedby={matches ? undefined : 'reset-disabled-reason'}
              data-testid="reset-confirm-button"
              onClick={() => void reset()}
            >
              {t('privacy.reset.confirm')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <BackupExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        returnFocusRef={exportButtonRef}
      />
    </>
  );
}
