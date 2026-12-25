import { useTranslation } from 'react-i18next';
import type { IsoDate, ReportFacts as ReportFactsData, ReportRuleResult } from '@resiva/domain';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { useDisplayDate, useDisplayDateTime } from '../../lib/useLanguage';
import { ReportDisclaimer } from './ReportDisclaimer';
import { ReportFacts } from './ReportFacts';
import { ReportResults } from './ReportResults';

/**
 * 报告文档（屏幕预览和打印共用）。整份报告外面套一个布局表格：`<thead>` 和 `<tfoot>` 里放免责声明
 * 和"未完成"，打印时每页重复且占文档流位置，不会盖住内容（performance-design 6）；
 * 屏幕上它们隐藏（print.css），改看正文开头和结尾各一次的免责声明；打印时正文里的两处隐藏，避免重复。
 */
export function ReportDocument({
  facts,
  results,
  evaluationDate,
  generatedAt,
}: {
  facts: ReportFactsData;
  results: ReadonlyArray<ReportRuleResult>;
  evaluationDate: IsoDate;
  generatedAt: string;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const dateTime = useDisplayDateTime();
  const { incomplete } = facts;

  return (
    <article className="report-sheet min-w-0" data-testid="report-document">
      <PerfMark name={PERF_MARKS.reportPreviewReady} />
      <table className="report-layout w-full border-collapse text-left" role="presentation">
        <thead>
          <tr>
            <td>
              <ReportDisclaimer
                incomplete={incomplete}
                testId="report-disclaimer-page-head"
                withCommon
              />
            </td>
          </tr>
        </thead>
        <tfoot>
          <tr>
            <td>
              <ReportDisclaimer
                incomplete={incomplete}
                testId="report-disclaimer-page-foot"
                withCommon
              />
            </td>
          </tr>
        </tfoot>
        <tbody>
          <tr>
            <td className="align-top">
              <div className="grid min-w-0 gap-4">
                <div className="report-body-disclaimer">
                  <ReportDisclaimer incomplete={incomplete} testId="report-disclaimer-start" />
                </div>
                <header className="grid min-w-0 gap-1">
                  <h2 className="text-xl font-bold" data-testid="report-title">
                    {t('reports.document.title')}
                  </h2>
                  <p className="break-words text-sm">{t('reports.document.generatedBy')}</p>
                  <p className="break-words text-sm" data-testid="report-generated-at">
                    {t('reports.document.generatedAt', { time: dateTime(generatedAt) })}
                  </p>
                  <p className="break-words text-sm" data-testid="report-evaluation-date">
                    {t('reports.document.evaluationDate', { date: display(evaluationDate) })}
                  </p>
                  <p className="break-words text-sm font-medium" data-testid="report-person">
                    {t('reports.document.person', {
                      name: facts.nickname,
                      interpolation: { escapeValue: false },
                    })}
                  </p>
                </header>
                <ReportFacts facts={facts} />
                <ReportResults results={results} />
                <div className="report-body-disclaimer">
                  <ReportDisclaimer incomplete={incomplete} testId="report-disclaimer-end" />
                </div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  );
}
