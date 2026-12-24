import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { IMPORT_MAX_ROWS } from '@resiva/domain';
import { formatDays } from '@resiva/i18n';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';
import { useLanguage } from '../../lib/useLanguage';
import { ImportFilePicker } from './ImportFilePicker';
import { ImportPreview } from './ImportPreview';
import { ImportResult } from './ImportResult';
import { useImportCheck, type ImportFailure } from './useImportCheck';

type Step = 'pick' | 'checking' | 'preview' | 'writing' | 'result';

function useFailureText() {
  const { t } = useTranslation();
  const language = useLanguage();
  return (failure: ImportFailure): string => {
    switch (failure.kind) {
      case 'NOT_CSV':
        return t('import.fileError.notCsv');
      case 'TOO_LARGE':
        return t('import.fileError.tooLarge', { max: '1 MB' });
      case 'BAD_ENCODING':
        return t('import.fileError.badEncoding');
      case 'READ_FAILED':
        return t('import.fileError.readFailed');
      case 'INVALID_FILE':
        return t('import.fileError.invalidFile');
      case 'TOO_MANY_ROWS':
        return t('import.fileError.tooManyRows', { max: formatDays(IMPORT_MAX_ROWS, language) });
      case 'MISSING_COLUMNS':
        return t('import.fileError.missingColumns', { columns: failure.columns.join(', ') });
      case 'CHECK_FAILED':
        return t('import.checkFailed');
    }
  };
}

/**
 * 导入对话框（frontend-components 2）：选文件、检查中、预览、写入中、结果五步。
 * 文件文字和解析结果只放在 `useImportCheck` 的引用和这里的状态里；关闭、取消、导入完成后全部清空。
 * 写入中不可关闭。关闭后焦点回到"导入 CSV"按钮。
 */
export function ImportCsvDialog({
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
  const failureText = useFailureText();
  const check = useImportCheck();
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [writing, setWriting] = React.useState(false);
  const [saveFailed, setSaveFailed] = React.useState(false);
  const [result, setResult] = React.useState<{ trips: number; skipped: number } | null>(null);
  const titleRef = React.useRef<HTMLHeadingElement>(null);

  const { state } = check;
  const step: Step = result
    ? 'result'
    : writing
      ? 'writing'
      : state.phase === 'ready'
        ? 'preview'
        : state.phase === 'checking'
          ? 'checking'
          : 'pick';

  function clearAll() {
    check.reset();
    setFileName(null);
    setWriting(false);
    setSaveFailed(false);
    setResult(null);
  }

  function close() {
    clearAll();
    onOpenChange(false);
  }

  function chooseFile(file: File) {
    setFileName(file.name);
    setSaveFailed(false);
    void check.start(file);
  }

  async function confirm() {
    if (state.phase !== 'ready' || writing) return;
    const { groups, preview } = state.result;
    setWriting(true);
    setSaveFailed(false);
    try {
      const outcome = await services.dataTransaction.importTrips(groups);
      if (outcome.ok) {
        const skipped = preview.totalRows - preview.validRowCount;
        // 导入完成：丢弃文件和解析结果，只留下结果摘要。
        check.reset();
        setFileName(null);
        setWriting(false);
        setResult({ trips: outcome.value.trips, skipped });
        return;
      }
      setWriting(false);
      if (outcome.error.issues.some((issue) => issue.code === 'STALE')) {
        // 预览之后数据变了：什么都没写，用最新数据重新检查。
        void check.recheck();
      } else {
        setSaveFailed(true);
      }
    } catch {
      logErrorCode('IMPORT_FAILED');
      setWriting(false);
      setSaveFailed(true);
    }
  }

  return (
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
        className="max-w-2xl"
        data-testid="import-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusRef.current?.focus();
        }}
      >
        <DialogTitle ref={titleRef} tabIndex={-1} data-testid="import-title">
          {t('import.title')}
        </DialogTitle>
        <DialogDescription data-testid="import-step">{t(`import.steps.${step}`)}</DialogDescription>

        {step === 'pick' || step === 'checking' ? (
          <>
            <ImportFilePicker fileName={fileName} onFile={chooseFile} />
            {state.phase === 'error' ? (
              <div role="alert" className="grid gap-1" data-testid="import-file-error">
                <p className="font-semibold">{t('import.fileError.title')}</p>
                <p>{failureText(state.failure)}</p>
              </div>
            ) : null}
            {state.phase === 'checking' ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p aria-live="polite" data-testid="import-status">
                  {state.percent === 0
                    ? t('import.progress.starting')
                    : t('import.progress.percent', { percent: state.percent })}
                </p>
                <Button
                  variant="outline"
                  data-testid="import-cancel-check-button"
                  onClick={() => {
                    check.reset();
                    setFileName(null);
                  }}
                >
                  {t('import.progress.cancel')}
                </Button>
              </div>
            ) : null}
          </>
        ) : null}

        {step === 'preview' && state.phase === 'ready' ? (
          <ImportPreview
            preview={state.result.preview}
            stale={state.stale}
            saveFailed={saveFailed}
            onConfirm={() => void confirm()}
            onCancel={close}
          />
        ) : null}

        {step === 'writing' ? (
          <div className="grid gap-2" role="status" data-testid="import-writing">
            <p className="font-semibold">{t('import.writing.title')}</p>
            <p>{t('import.writing.body')}</p>
          </div>
        ) : null}

        {step === 'result' && result ? (
          <ImportResult trips={result.trips} skipped={result.skipped} onDone={close} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
