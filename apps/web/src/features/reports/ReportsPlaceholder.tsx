import { useTranslation } from 'react-i18next';

/** 报告区域在 U1 只有占位（frontend-components 2）。 */
export function ReportsPlaceholder() {
  const { t } = useTranslation();
  return (
    <div className="grid gap-3" data-testid="reports-placeholder">
      <h1 className="text-2xl font-bold">{t('reports.title')}</h1>
      <p>{t('reports.placeholder')}</p>
    </div>
  );
}
