import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { buildTripCsvTemplate, TRIP_CSV_TEMPLATE_FILE_NAME } from '@resiva/domain';
import { Button, Label } from '@resiva/ui';

/** 下载模板：Blob 加锚点的 download 属性，随后立即 revokeObjectURL；不发网络请求。 */
function downloadTemplate(): void {
  const blob = new Blob([buildTripCsvTemplate()], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = TRIP_CSV_TEMPLATE_FILE_NAME;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * 选文件（frontend-components 2）：原生文件输入加下载模板。
 * 文件对象只交给调用方，这里不保存。
 */
export function ImportFilePicker({
  fileName,
  onFile,
}: {
  fileName: string | null;
  onFile: (file: File) => void;
}) {
  const { t } = useTranslation();
  const inputId = React.useId();
  const hintId = `${inputId}-hint`;
  return (
    <div className="grid gap-3" data-testid="import-file-picker">
      <div className="grid gap-1.5">
        <Label htmlFor={inputId}>
          {fileName === null ? t('import.picker.fileLabel') : t('import.picker.chooseAnother')}
        </Label>
        <input
          id={inputId}
          type="file"
          accept=".csv,text/csv"
          aria-describedby={hintId}
          data-testid="import-file-input"
          className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm file:mr-3 file:min-h-8 file:rounded file:border-0 file:bg-secondary file:px-3 file:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // 清空取值，同一个文件可以再选一次。
            const input = event.target;
            if (file) onFile(file);
            input.value = '';
          }}
        />
        <p id={hintId} className="text-sm text-muted-foreground">
          {t('import.picker.fileHint')}
        </p>
      </div>
      {fileName === null ? null : (
        <p className="text-sm" data-testid="import-selected-file">
          {t('import.picker.selected', { name: fileName, interpolation: { escapeValue: false } })}
        </p>
      )}
      <div className="grid justify-items-start gap-1.5">
        <Button variant="outline" data-testid="import-template-button" onClick={downloadTemplate}>
          <Download aria-hidden="true" />
          {t('import.picker.downloadTemplate')}
        </Button>
        <p className="text-sm text-muted-foreground">{t('import.picker.templateHint')}</p>
      </div>
      <p className="text-sm text-muted-foreground">{t('import.picker.privacy')}</p>
    </div>
  );
}
