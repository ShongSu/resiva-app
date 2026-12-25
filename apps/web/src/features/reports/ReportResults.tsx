import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isManualReview, type ReportRuleResult } from '@resiva/domain';
import { formatDays } from '@resiva/i18n';
import { useDisplayDate, useLanguage } from '../../lib/useLanguage';
import { cardStateOf } from '../overview/RuleResultCard';
import { OfficialLink, ruleDefinitionOf } from '../overview/ruleParts';

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 gap-1">
      <h5 className="text-sm font-semibold">{title}</h5>
      {children}
    </section>
  );
}

/** 一条规则的结果：状态、天数（需要确认时照常显示）、窗口、版本和来源、警告、假设、缺失清单。 */
function RuleSection({ entry }: { entry: ReportRuleResult }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const display = useDisplayDate();
  const { rule, result } = entry;
  const definition = ruleDefinitionOf(result.ruleId);
  const days = (value: number) => formatDays(value, language);
  const incomplete = result.status === 'needs-review';
  const citizenship = result.counts?.citizenship;
  const estimated = (result.explanation.estimatedRanges?.length ?? 0) > 0;

  const warnings: Array<{ key: string; text: string }> = [];
  if (isManualReview(result)) warnings.push({ key: 'manual', text: t('result.manualReview.body') });
  if (result.status === 'not-applicable') {
    warnings.push({ key: 'not-applicable', text: t('result.notApplicableReason') });
  }
  if (estimated) warnings.push({ key: 'estimated', text: t('result.badge.estimated') });
  if (definition?.boundaryStatus === 'pending') {
    warnings.push({ key: 'boundary', text: t('result.badge.boundaryPending') });
  }

  return (
    <section className="grid min-w-0 gap-3" data-testid={`report-rule-${rule}`}>
      <h4 className="text-base font-semibold">{t(`result.cardTitle.${rule}`)}</h4>
      <p
        className="break-words text-sm font-semibold"
        data-testid={`report-rule-${rule}-state`}
        data-status={cardStateOf(result)}
      >
        {t('reports.results.state', { state: t(`result.state.${cardStateOf(result)}`) })}
      </p>

      {result.counts ? (
        <div className="grid min-w-0 gap-1" data-testid={`report-rule-${rule}-days`}>
          <p className="break-words text-sm">
            {t('reports.results.confirmedDays', { days: days(result.counts.confirmedDays) })}
          </p>
          <p className="break-words text-sm">
            {t('reports.results.unknownDays', { days: days(result.counts.unknownDays) })}
          </p>
          <p className="break-words text-sm">
            {t('reports.results.targetDays', { days: days(result.counts.targetDays) })}
          </p>
          {citizenship ? (
            <>
              <p className="break-words text-sm">
                {t('explanation.prPart', { days: days(citizenship.prHalfDays / 2) })}
              </p>
              <p className="break-words text-sm">
                {t('explanation.prePart', { days: days(citizenship.preprHalfDays / 2) })}
              </p>
              {citizenship.preprRawHalfDays > citizenship.preprHalfDays ? (
                <p className="break-words text-sm">
                  {t('explanation.capLine', {
                    before: days(citizenship.preprRawHalfDays / 2),
                    after: days(citizenship.preprHalfDays / 2),
                  })}
                </p>
              ) : null}
              {citizenship.excludedDays > 0 ? (
                <p className="break-words text-sm">
                  {t('explanation.excludedDays', { days: days(citizenship.excludedDays) })}
                </p>
              ) : null}
            </>
          ) : null}
          {incomplete ? (
            <p className="break-words text-sm font-medium" data-testid={`report-rule-${rule}-note`}>
              {t('reports.results.incompleteNote')}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="break-words text-sm" data-testid={`report-rule-${rule}-window`}>
        {t('reports.results.window', {
          from: display(result.window.from),
          to: display(result.window.to),
        })}
      </p>
      <p className="break-words text-sm">
        {t('reports.results.version', { version: result.ruleVersion })}
      </p>
      {definition ? (
        <>
          <p className="break-words text-sm" data-testid={`report-rule-${rule}-reviewed`}>
            {t('reports.results.reviewedOn', { date: display(definition.reviewedOn) })}
          </p>
          <Part title={t('reports.results.sources')}>
            <ul className="grid min-w-0 gap-0">
              {definition.sourceLinks.map((url, index) => (
                <li key={url} className="min-w-0">
                  <OfficialLink
                    url={url}
                    label={new URL(url).hostname}
                    testId={`report-rule-${rule}-source-${index}`}
                  />
                </li>
              ))}
            </ul>
          </Part>
        </>
      ) : null}

      <Part title={t('reports.results.warnings')}>
        {warnings.length === 0 ? (
          <p className="text-sm">{t('reports.facts.none')}</p>
        ) : (
          <ul className="grid min-w-0 gap-1 pl-4" data-testid={`report-rule-${rule}-warnings`}>
            {warnings.map((warning) => (
              <li key={warning.key} className="list-disc break-words text-sm">
                {warning.text}
              </li>
            ))}
          </ul>
        )}
      </Part>

      <Part title={t('reports.results.assumptions')}>
        {result.explanation.assumptions.length === 0 ? (
          <p className="text-sm">{t('reports.facts.none')}</p>
        ) : (
          <ul className="grid min-w-0 gap-1 pl-4" data-testid={`report-rule-${rule}-assumptions`}>
            {result.explanation.assumptions.map((code) => (
              <li key={code} className="list-disc break-words text-sm">
                {t(`explanation.assumption.${code}`)}
              </li>
            ))}
          </ul>
        )}
      </Part>

      {result.missingInfo.length > 0 ? (
        <Part title={t('reports.results.missing')}>
          <ul className="grid min-w-0 gap-1 pl-4" data-testid={`report-rule-${rule}-missing`}>
            {result.missingInfo.map((item, index) => (
              <li
                key={`${item.code}-${item.range?.from ?? index}`}
                className="list-disc break-words text-sm"
                data-testid={`report-missing-${item.code}`}
              >
                {t(`result.missing.${item.code}`, {
                  range: item.range
                    ? t('common.range', {
                        from: display(item.range.from),
                        to: display(item.range.to),
                      })
                    : '',
                })}
              </li>
            ))}
          </ul>
        </Part>
      ) : null}
    </section>
  );
}

/** 规则结果部分：每条所选规则一节，顺序同选择。 */
export function ReportResults({ results }: { results: ReadonlyArray<ReportRuleResult> }) {
  const { t } = useTranslation();
  return (
    <section className="grid min-w-0 gap-4" data-testid="report-results">
      <h3 className="text-base font-semibold">{t('reports.results.title')}</h3>
      {results.map((entry) => (
        <RuleSection key={entry.rule} entry={entry} />
      ))}
    </section>
  );
}
