import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../app/AppContext';
import { ErrorBoundary } from '../../app/ErrorBoundary';
import { CalculationReportPanel } from './CalculationReportPanel';
import { TripCsvExportPanel } from './TripCsvExportPanel';
import './print.css';

/** 打印样式只在报告页生效：页面挂载期间给 body 加这个类（print.css 的规则都带它）。 */
const BODY_CLASS = 'reports-page-active';

/**
 * 报告页（frontend-components 2 ReportsPage）：CSV 出行清单导出和计算报告两块。
 * 打印时只印报告文档，导航和选择区隐藏（print.css）。
 */
export function ReportsPage() {
  const { t } = useTranslation();
  const { allPeople } = useApp();

  React.useEffect(() => {
    document.body.classList.add(BODY_CLASS);
    return () => document.body.classList.remove(BODY_CLASS);
  }, []);

  return (
    <div className="grid min-w-0 gap-8" data-testid="reports-page">
      <h1 className="report-screen-only text-2xl font-bold">{t('reports.title')}</h1>
      {allPeople.length === 0 ? (
        <p className="report-screen-only" data-testid="reports-no-people">
          {t('reports.noPeople')}
        </p>
      ) : (
        <>
          <div className="report-screen-only">
            <ErrorBoundary>
              <TripCsvExportPanel />
            </ErrorBoundary>
          </div>
          <ErrorBoundary>
            <CalculationReportPanel />
          </ErrorBoundary>
        </>
      )}
    </div>
  );
}
