import { useTranslation } from 'react-i18next';
import { Button } from '@resiva/ui';

/**
 * 结果：已导入几条、跳过几行，并说明导入前的记录已存为恢复点，可以在设置里回到导入前
 * （functional-spec 第 4 节）。"完成"关闭对话框，焦点由对话框交还给"导入 CSV"按钮。
 */
export function ImportResult({
  trips,
  skipped,
  onDone,
}: {
  trips: number;
  skipped: number;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-3" data-testid="import-result">
      <p role="status" data-testid="import-result-summary">
        {t('import.result.summary', { count: trips, skipped })}
      </p>
      <p className="text-sm text-muted-foreground" data-testid="import-result-restore-point">
        {t('backup.afterImport')}
      </p>
      <div className="flex justify-end">
        <Button data-testid="import-done-button" onClick={onDone}>
          {t('import.result.done')}
        </Button>
      </div>
    </div>
  );
}
