import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';
import { addDays, type IsoDate, type PersonProfile, type RuleEvaluation } from '@resiva/domain';
import { formatDays, formatPeriod } from '@resiva/i18n';
import { Button } from '@resiva/ui';
import { useDisplayDate, useLanguage } from '../../lib/useLanguage';
import { OfficialLink, ruleDefinitionOf } from './ruleParts';

/** 区间列表默认只显示前 10 条（performance-design 3）。 */
export const RANGE_PREVIEW_COUNT = 10;

interface RangeItem {
  readonly from: IsoDate;
  readonly to: IsoDate;
  readonly reason?: string;
}

/** 区间很多时只渲染前 10 条，"显示全部"后再渲染其余。 */
function RangeList({
  items,
  label,
  testId,
}: {
  items: ReadonlyArray<RangeItem>;
  label: string;
  testId: string;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [showAll, setShowAll] = React.useState(false);
  if (items.length === 0) return <p className="text-sm">{t('explanation.rangesNone')}</p>;
  const shown = showAll ? items : items.slice(0, RANGE_PREVIEW_COUNT);
  return (
    <div className="grid min-w-0 gap-1">
      <ul className="grid min-w-0 gap-1 pl-4" data-testid={`${testId}-list`}>
        {shown.map((item) => {
          const period = formatPeriod(t, language, label, item.from, item.to);
          return (
            <li
              key={`${item.from}-${item.to}-${item.reason ?? ''}`}
              className="list-disc break-words text-sm"
              data-testid={`${testId}-row`}
            >
              {item.reason
                ? t('explanation.excludedItem', {
                    period,
                    reason: t(`explanation.reason.${item.reason}`),
                  })
                : period}
            </li>
          );
        })}
      </ul>
      {items.length > RANGE_PREVIEW_COUNT ? (
        <Button
          variant="outline"
          size="sm"
          className="h-auto justify-self-start whitespace-normal py-2 text-left"
          aria-expanded={showAll}
          data-testid={`${testId}-toggle`}
          onClick={() => setShowAll((current) => !current)}
        >
          {showAll
            ? t('explanation.showFirst', { count: RANGE_PREVIEW_COUNT })
            : t('explanation.showAll', { count: items.length })}
        </Button>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid min-w-0 gap-1">
      <h4 className="text-sm font-semibold">{title}</h4>
      {children}
    </section>
  );
}

function PanelBody({
  evaluation,
  calculationDate,
  knownThrough,
}: {
  evaluation: RuleEvaluation;
  calculationDate: IsoDate;
  knownThrough: IsoDate;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const display = useDisplayDate();
  const { counts, explanation } = evaluation;
  const definition = ruleDefinitionOf(evaluation.ruleId);
  const incomplete = evaluation.status === 'needs-review';
  const days = (value: number) => formatDays(value, language);
  const ruleTitle =
    evaluation.ruleId === 'CA_CITIZENSHIP_PRESENCE'
      ? t('result.cardTitle.citizenship')
      : t('result.cardTitle.pr');
  const citizenship = counts?.citizenship;
  const estimated = explanation.estimatedRanges ?? [];

  return (
    <div className="grid min-w-0 gap-3 pt-2" data-testid="explanation-body">
      {counts ? (
        <Section title={t('explanation.section.result')}>
          <p
            className="break-words text-sm"
            data-testid="panel-days"
            data-incomplete={incomplete ? 'true' : 'false'}
          >
            {t(incomplete ? 'explanation.resultLineIncomplete' : 'explanation.resultLine', {
              confirmed: days(counts.confirmedDays),
              unknown: days(counts.unknownDays),
              target: days(counts.targetDays),
            })}
          </p>
          {incomplete ? (
            <p
              className="flex items-center gap-2 text-sm font-medium"
              data-testid="panel-incomplete"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('explanation.incomplete')}
            </p>
          ) : null}
          {citizenship ? (
            <>
              <p className="text-sm">
                {t('explanation.prPart', { days: days(citizenship.prHalfDays / 2) })}
              </p>
              <p className="text-sm">
                {t('explanation.prePart', { days: days(citizenship.preprHalfDays / 2) })}
              </p>
              {citizenship.preprRawHalfDays > citizenship.preprHalfDays ? (
                <p className="text-sm" data-testid="explanation-cap-line">
                  {t('explanation.capLine', {
                    before: days(citizenship.preprRawHalfDays / 2),
                    after: days(citizenship.preprHalfDays / 2),
                  })}
                </p>
              ) : null}
              {citizenship.excludedDays > 0 ? (
                <p className="text-sm">
                  {t('explanation.excludedDays', { days: days(citizenship.excludedDays) })}
                </p>
              ) : null}
            </>
          ) : null}
        </Section>
      ) : null}

      <Section title={t('explanation.section.window')}>
        <p className="break-words text-sm" data-testid="panel-window">
          {t('explanation.windowLine', {
            date: display(calculationDate),
            from: display(evaluation.window.from),
            to: display(evaluation.window.to),
          })}
        </p>
        <p className="break-words text-sm" data-testid="panel-through">
          {t('explanation.throughLine', {
            through: display(addDays(calculationDate, -1)),
            known: display(knownThrough),
          })}
        </p>
      </Section>

      <Section title={t('explanation.section.counted')}>
        <RangeList
          items={explanation.countedRanges}
          label={t('explanation.section.counted')}
          testId="panel-counted"
        />
      </Section>
      <Section title={t('explanation.section.excluded')}>
        <RangeList
          items={explanation.excludedRanges}
          label={t('explanation.section.excluded')}
          testId="panel-excluded"
        />
      </Section>
      <Section title={t('explanation.section.unknown')}>
        <RangeList
          items={explanation.unknownRanges}
          label={t('explanation.section.unknown')}
          testId="panel-unknown"
        />
      </Section>

      <Section title={t('explanation.section.rule')}>
        <p className="break-words text-sm" data-testid="panel-rule">
          {t('explanation.ruleName', { name: ruleTitle, version: evaluation.ruleVersion })}
        </p>
        {definition ? (
          <>
            <p className="break-words text-sm" data-testid="panel-reviewed-on">
              {t('explanation.reviewedOn', { date: display(definition.reviewedOn) })}
            </p>
            <p className="break-words text-sm" data-testid="panel-boundary">
              {t(`explanation.boundary.${definition.boundaryStatus}`)}
            </p>
            <p className="text-sm font-medium">{t('explanation.sources')}</p>
            <ul className="grid min-w-0 gap-0">
              {definition.sourceLinks.map((url, index) => (
                <li key={url} className="min-w-0">
                  <OfficialLink
                    url={url}
                    label={new URL(url).hostname}
                    testId={`panel-source-${index}`}
                  />
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </Section>

      <Section title={t('explanation.section.assumptions')}>
        {explanation.assumptions.length === 0 ? (
          <p className="text-sm">{t('explanation.rangesNone')}</p>
        ) : (
          <ul className="grid gap-1 pl-4" data-testid="panel-assumptions">
            {explanation.assumptions.map((code) => (
              <li key={code} className="list-disc break-words text-sm">
                {t(`explanation.assumption.${code}`)}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t('explanation.section.estimated')}>
        {estimated.length === 0 ? (
          <p className="text-sm">{t('explanation.estimatedNone')}</p>
        ) : (
          <RangeList
            items={estimated}
            label={t('explanation.section.estimated')}
            testId="panel-estimated"
          />
        )}
      </Section>

      <Section title={t('explanation.section.notEvaluated')}>
        <p className="break-words text-sm">{t('explanation.notEvaluatedBody')}</p>
      </Section>

      <p className="break-words text-sm text-muted-foreground" data-testid="panel-disclaimer">
        {t('common.disclaimer')}
      </p>
    </div>
  );
}

/**
 * "这是怎么算的"面板：原生 `details`，内容只在展开（`onToggle`）后才挂载，
 * 所以收起时文档里没有区间行（performance-design 3）。规则定义随应用打包，离线可看。
 */
export function ExplanationPanel({
  person,
  evaluation,
  calculationDate,
  knownThrough,
  testId,
}: {
  person: PersonProfile;
  evaluation: RuleEvaluation;
  calculationDate: IsoDate;
  knownThrough: IsoDate;
  testId: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(false);
  const rule =
    evaluation.ruleId === 'CA_CITIZENSHIP_PRESENCE'
      ? t('result.cardTitle.citizenship')
      : t('result.cardTitle.pr');
  return (
    <details
      className="min-w-0 text-sm"
      data-testid={testId}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary
        className="min-h-11 cursor-pointer py-2 font-medium"
        aria-label={t('explanation.panelSummary', { person: person.nickname, rule })}
        data-testid={`${testId}-summary`}
      >
        {t('explanation.title')}
      </summary>
      {open ? (
        <PanelBody
          evaluation={evaluation}
          calculationDate={calculationDate}
          knownThrough={knownThrough}
        />
      ) : null}
    </details>
  );
}
