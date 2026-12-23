import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleHelp,
  Hourglass,
  Info,
  type LucideIcon,
} from 'lucide-react';
import type { EvaluationStatus, RuleEvaluation } from '@resiva/domain';
import { formatDisplayDate, isSupportedLanguage, type SupportedLanguage } from '@resiva/i18n';
import { Button } from './button';
import { Card, CardContent, CardFooter, CardHeader } from './card';
import { Skeleton } from './skeleton';
import { cn } from '../lib/utils';

/**
 * PR 结果卡片（functional-spec 4.2）：状态用图标加文字表示，不只靠颜色（NFR4）；
 * "信息不完整"和"暂时无法计算"时不显示天数；底部固定显示"边界规则待核实"。
 */
export interface ResultCardProps {
  readonly evaluation: RuleEvaluation | null;
  readonly computing?: boolean;
  /** 计算意外出错时的错误代码；卡片显示"暂时无法计算"和这个代码。 */
  readonly errorCode?: string;
  readonly onEdit?: () => void;
}

const STATUS_ICONS: Record<EvaluationStatus, LucideIcon> = {
  met: CheckCircle2,
  'met-with-unconfirmed': CheckCircle2,
  'below-target': AlertTriangle,
  'first-five-years-achievable': Hourglass,
  'first-five-years-at-risk': AlertTriangle,
  'needs-review': CircleHelp,
  'not-applicable': Ban,
  'cannot-calculate': AlertCircle,
};

const STATUS_TONES: Record<EvaluationStatus, string> = {
  met: 'text-emerald-700 dark:text-emerald-300',
  'met-with-unconfirmed': 'text-emerald-700 dark:text-emerald-300',
  'below-target': 'text-amber-800 dark:text-amber-300',
  'first-five-years-achievable': 'text-sky-800 dark:text-sky-300',
  'first-five-years-at-risk': 'text-amber-800 dark:text-amber-300',
  'needs-review': 'text-foreground',
  'not-applicable': 'text-foreground',
  'cannot-calculate': 'text-foreground',
};

/** 显示天数的状态。 */
const COUNTED_STATUSES: ReadonlyArray<EvaluationStatus> = [
  'met',
  'below-target',
  'first-five-years-achievable',
  'first-five-years-at-risk',
];

function useLanguage(): SupportedLanguage {
  const { i18n } = useTranslation();
  return isSupportedLanguage(i18n.language) ? i18n.language : 'en-CA';
}

function StatusLine({ status }: { status: EvaluationStatus }) {
  const { t } = useTranslation();
  const Icon = STATUS_ICONS[status];
  return (
    <p
      className={cn('flex items-center gap-2 text-lg font-semibold', STATUS_TONES[status])}
      data-testid="result-card-status"
      data-status={status}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      {t('result.statusLabel', { status: t(`result.status.${status}`) })}
    </p>
  );
}

function CountedDetails({ evaluation }: { evaluation: RuleEvaluation }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const counts = evaluation.counts;
  if (!counts) return null;
  const date = (iso: string) => formatDisplayDate(iso, language);
  const firstFiveYearsEnd = evaluation.explanation.firstFiveYearsEnd;
  const isPending =
    evaluation.status === 'first-five-years-achievable' ||
    evaluation.status === 'first-five-years-at-risk';
  return (
    <div className="grid gap-1" data-testid="result-card-counts">
      {isPending ? (
        <p className="text-2xl font-bold">
          {t('result.accumulated', { count: counts.confirmedDays })}
        </p>
      ) : (
        <p className="text-2xl font-bold">
          {t('result.days', { confirmed: counts.confirmedDays, target: counts.targetDays })}
        </p>
      )}
      {isPending ? null : (
        <p className="text-sm text-muted-foreground">
          {t('result.window', {
            from: date(evaluation.window.from),
            to: date(evaluation.window.to),
          })}
        </p>
      )}
      {firstFiveYearsEnd ? (
        <p className="text-sm text-muted-foreground">
          {t('result.firstFiveYearsEnd', { date: date(firstFiveYearsEnd) })}
        </p>
      ) : null}
      {evaluation.status === 'below-target' ? (
        <p className="text-sm">{t('result.notLost')}</p>
      ) : null}
      {evaluation.explanation.assumptions.includes('FUTURE_IN_CANADA') ? (
        <p className="text-sm">{t('result.assumeInCanada')}</p>
      ) : null}
      <details className="mt-2 text-sm" data-testid="result-card-explanation">
        <summary className="min-h-11 cursor-pointer py-2 font-medium">
          {t('result.howCalculated')}
        </summary>
        <ul className="grid gap-1 pl-4">
          <li>
            {t('result.explainWindow', {
              from: date(evaluation.window.from),
              to: date(evaluation.window.to),
            })}
          </li>
          <li>{t('result.explainCounted', { count: counts.confirmedDays })}</li>
          <li>{t('result.explainTarget', { target: counts.targetDays })}</li>
          {counts.remainingDays !== undefined ? (
            <li>{t('result.explainRemaining', { count: counts.remainingDays })}</li>
          ) : null}
        </ul>
      </details>
    </div>
  );
}

function IncompleteDetails({
  evaluation,
  onEdit,
}: {
  evaluation: RuleEvaluation;
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const date = (iso: string) => formatDisplayDate(iso, language);
  return (
    <div className="grid gap-2">
      {evaluation.status === 'needs-review' ? (
        <>
          <p className="text-sm font-medium">{t('result.unknownRanges')}</p>
          <ul className="grid gap-1 pl-4 text-sm" data-testid="result-card-unknown-ranges">
            {evaluation.explanation.unknownRanges.map((range) => (
              <li key={range.from} className="list-disc">
                {t('common.range', { from: date(range.from), to: date(range.to) })}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm" data-testid="result-card-missing">
          {t('result.missingPrDate')}
        </p>
      )}
      {onEdit ? (
        <Button
          variant="outline"
          className="justify-self-start"
          data-testid="result-card-edit-button"
          onClick={onEdit}
        >
          {t('result.edit')}
        </Button>
      ) : null}
    </div>
  );
}

function CardBody({ evaluation, onEdit }: { evaluation: RuleEvaluation; onEdit?: () => void }) {
  const { t } = useTranslation();
  if (COUNTED_STATUSES.includes(evaluation.status)) {
    return <CountedDetails evaluation={evaluation} />;
  }
  if (evaluation.status === 'needs-review' || evaluation.status === 'cannot-calculate') {
    return <IncompleteDetails evaluation={evaluation} onEdit={onEdit} />;
  }
  if (evaluation.status === 'not-applicable') {
    return <p className="text-sm">{t('result.notApplicableReason')}</p>;
  }
  return null;
}

export function ResultCard({ evaluation, computing = false, errorCode, onEdit }: ResultCardProps) {
  const { t } = useTranslation();
  const titleId = React.useId();
  const showSkeleton = computing || (!evaluation && !errorCode);
  return (
    <Card className="w-full" data-testid="result-card">
      <section aria-labelledby={titleId}>
        <CardHeader>
          <h2 id={titleId} className="text-base font-semibold">
            {t('result.ruleName')}
          </h2>
        </CardHeader>
        <CardContent>
          <div aria-live="polite" aria-busy={showSkeleton} className="grid gap-3">
            {showSkeleton ? (
              <div className="grid gap-2" data-testid="result-card-skeleton">
                <span className="sr-only">{t('result.computing')}</span>
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-8 w-1/3" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : errorCode ? (
              <>
                <StatusLine status="cannot-calculate" />
                <p className="text-sm" data-testid="result-card-error">
                  {t('errors.resultFailed', { code: errorCode })}
                </p>
              </>
            ) : evaluation ? (
              <>
                <StatusLine status={evaluation.status} />
                <CardBody evaluation={evaluation} onEdit={onEdit} />
              </>
            ) : null}
          </div>
        </CardContent>
        <CardFooter>
          <p
            className="flex items-center gap-2 text-sm text-muted-foreground"
            data-testid="result-card-boundary"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
            {t('result.boundaryPending')}
          </p>
        </CardFooter>
      </section>
    </Card>
  );
}
