import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleHelp,
  Clock,
  Hourglass,
  Info,
  type LucideIcon,
} from 'lucide-react';
import {
  CITIZENSHIP_RULE_ID,
  PR_RULE_ID,
  isManualReview,
  type EvaluationStatus,
  type IsoDate,
  type PersonProfile,
  type RuleEvaluation,
} from '@resiva/domain';
import { formatDays } from '@resiva/i18n';
import { Card, CardContent, Skeleton } from '@resiva/ui';
import type { RuleEvaluationState } from '../../app/CalculationProvider';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { useLanguage } from '../../lib/useLanguage';
import { ExplanationPanel } from './ExplanationPanel';
import { MissingInfoList } from './MissingInfoList';
import { numbersVisible, OfficialLink, ruleDefinitionOf } from './ruleParts';

export type CardKind = 'pr' | 'citizenship';
export type CardStateKey = EvaluationStatus | 'needs-manual-review';

export const STATE_ICONS: Record<CardStateKey, LucideIcon> = {
  met: CheckCircle2,
  'met-with-unconfirmed': CheckCircle2,
  'below-target': AlertTriangle,
  'first-five-years-achievable': Hourglass,
  'first-five-years-at-risk': AlertTriangle,
  'needs-review': CircleHelp,
  'needs-manual-review': CircleHelp,
  'not-applicable': Ban,
  'cannot-calculate': AlertCircle,
};

export const STATE_TONES: Partial<Record<CardStateKey, string>> = {
  met: 'text-emerald-700 dark:text-emerald-300',
  'met-with-unconfirmed': 'text-emerald-700 dark:text-emerald-300',
  'below-target': 'text-amber-800 dark:text-amber-300',
  'first-five-years-achievable': 'text-sky-800 dark:text-sky-300',
  'first-five-years-at-risk': 'text-amber-800 dark:text-amber-300',
};

/** 状态到文案键：复杂情况（需要人工确认）单独一个状态文字。 */
export function cardStateOf(evaluation: RuleEvaluation | null): CardStateKey {
  if (!evaluation) return 'cannot-calculate';
  return isManualReview(evaluation) ? 'needs-manual-review' : evaluation.status;
}

export interface ExtrasContext {
  readonly evaluation: RuleEvaluation;
  readonly format: (days: number) => string;
}

/**
 * 两张结果卡片共用的外壳：标题、状态（图标加文字）、天数、缺失清单、徽标、
 * "不是官方结论"一句话和说明面板。`extras` 放在天数块里（只在显示天数时出现），
 * `notes` 放在天数块之后（规则特有的提示）。所有天数只出现在 `days-count` 里。
 */
export function RuleResultCard({
  kind,
  person,
  evaluationDate,
  knownThrough,
  state,
  extras,
  notes,
}: {
  kind: CardKind;
  person: PersonProfile;
  evaluationDate: IsoDate;
  knownThrough: IsoDate;
  state: RuleEvaluationState;
  extras?: (context: ExtrasContext) => React.ReactNode;
  notes?: (evaluation: RuleEvaluation) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { evaluation, computing, errorCode } = state;
  const ruleId = kind === 'pr' ? PR_RULE_ID : CITIZENSHIP_RULE_ID;
  const definition = ruleDefinitionOf(ruleId);
  const title = t(`result.cardTitle.${kind}`);
  const skeleton = computing || (!evaluation && !errorCode);
  const stateKey = skeleton ? null : cardStateOf(errorCode ? null : evaluation);
  const stateText = stateKey ? t(`result.state.${stateKey}`) : t('result.computing');
  const format = (days: number) => formatDays(days, language);
  const Icon = stateKey ? STATE_ICONS[stateKey] : Clock;
  const testId = `${kind}-card-${person.id}`;

  const shown = !skeleton && !errorCode ? evaluation : null;
  const manual = shown ? isManualReview(shown) : false;
  const estimated = (shown?.explanation.estimatedRanges?.length ?? 0) > 0;
  const showNumbers = shown ? numbersVisible(shown) : false;

  return (
    <Card className="min-w-0" data-testid={testId}>
      <CardContent className="grid min-w-0 gap-3 pt-5">
        <section
          className="grid min-w-0 gap-3"
          aria-label={t('result.cardAria', {
            person: person.nickname,
            rule: title,
            status: stateText,
          })}
          aria-busy={skeleton}
        >
          <h3 className="min-w-0 break-words text-base font-semibold">{title}</h3>
          <p
            className={`flex min-w-0 items-start gap-2 text-lg font-semibold ${
              (stateKey && STATE_TONES[stateKey]) ?? ''
            }`}
            data-testid={stateKey ? 'card-status' : 'card-status-computing'}
            data-status={stateKey ?? 'computing'}
          >
            <Icon className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{stateText}</span>
          </p>

          {skeleton ? (
            <div className="grid gap-2" data-testid="card-skeleton">
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : null}

          {errorCode ? (
            <p className="break-words text-sm" data-testid="card-error">
              {t('errors.resultFailed', { code: errorCode })}
            </p>
          ) : null}

          {shown ? (
            <>
              <PerfMark name={PERF_MARKS.overviewReady} />
              {showNumbers && shown.counts ? (
                <div className="grid min-w-0 gap-1" data-testid="days-count">
                  <p className="break-words text-2xl font-bold">
                    {t('result.countedDays', {
                      confirmed: format(shown.counts.confirmedDays),
                      target: format(shown.counts.targetDays),
                    })}
                  </p>
                  {shown.counts.unknownDays > 0 ? (
                    <p className="break-words text-sm">
                      {t('result.unconfirmedDays', { days: format(shown.counts.unknownDays) })}
                    </p>
                  ) : null}
                  {extras ? extras({ evaluation: shown, format }) : null}
                </div>
              ) : null}

              {shown.status === 'not-applicable' ? (
                <p className="break-words text-sm">{t('result.notApplicableReason')}</p>
              ) : null}

              {manual ? (
                <div className="grid min-w-0 gap-1" data-testid="card-manual-review">
                  <p className="break-words text-sm">{t('result.manualReview.body')}</p>
                  <OfficialLink
                    url={definition?.sourceLinks[0]}
                    label={t('result.officialLink')}
                    testId="card-official-link"
                  />
                </div>
              ) : null}

              {shown.status === 'needs-review' && !manual && shown.missingInfo.length === 0 ? (
                <p className="break-words text-sm" data-testid="card-future-note">
                  {t('result.calcDate.future')}
                </p>
              ) : null}

              <MissingInfoList person={person} items={shown.missingInfo} />

              {notes ? notes(shown) : null}

              <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1">
                {estimated ? (
                  <p className="flex items-center gap-2 text-sm" data-testid="card-badge-estimated">
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t('result.badge.estimated')}
                  </p>
                ) : null}
                {definition?.boundaryStatus === 'pending' ? (
                  <p
                    className="flex items-center gap-2 text-sm text-muted-foreground"
                    data-testid="card-badge-boundary"
                  >
                    <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t('result.badge.boundaryPending')}
                  </p>
                ) : null}
              </div>
              <p
                className="break-words text-sm text-muted-foreground"
                data-testid="card-not-official"
              >
                {t('result.notOfficial')}
              </p>
              <ExplanationPanel
                person={person}
                evaluation={shown}
                calculationDate={evaluationDate}
                knownThrough={knownThrough}
                testId={`${kind}-explanation-${person.id}`}
              />
            </>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}
