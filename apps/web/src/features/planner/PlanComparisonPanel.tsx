import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { addDays, type Id, type PlannedTripWithParticipations } from '@resiva/domain';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { PersonComparison, PlanAssumptionNotice } from './ComparisonResults';
import { EvaluationDatesField, validEvaluationDates } from './EvaluationDatesField';
import { defaultEvaluation } from './plannedHelpers';
import { usePlanComparison, usePlanner } from './PlannerProvider';

/**
 * 对比面板（functional-spec 第 5 节）：评估日期、计算假设、每位受影响的人一块结果。
 * 结果区域是 `aria-live="polite"`，重算时显示"正在计算"，逐人出结果；只显示最新一次请求的结果。
 * 评估日期默认随勾选的计划更新，用户改过或加过之后就保留用户的日期。
 */
export function PlanComparisonPanel({
  selected,
}: {
  /** 勾选的计划（状态为 planned）。 */
  selected: ReadonlyArray<PlannedTripWithParticipations>;
}) {
  const { t } = useTranslation();
  const { knownThrough } = usePlanner();
  const today = addDays(knownThrough, 1);
  const fallback = React.useMemo(() => defaultEvaluation(selected, today), [selected, today]);
  const [custom, setCustom] = React.useState<string[] | null>(null);
  const dates = React.useMemo(() => custom ?? [fallback.date], [custom, fallback.date]);
  const valid = React.useMemo(() => validEvaluationDates(dates, today), [dates, today]);
  const planIds = React.useMemo<Id[]>(
    () => selected.map((item) => item.plannedTrip.id),
    [selected],
  );
  const comparison = usePlanComparison({ planIds, evaluationDates: valid });
  const params = { planIds, evaluationDates: valid };
  const overlapWarning = Object.values(comparison.results).some((result) =>
    result.comparison.warnings.includes('SELECTED_PLANS_OVERLAP'),
  );

  return (
    <section
      className="grid min-w-0 gap-4 rounded-md border border-border p-4"
      aria-labelledby="plan-compare-title"
      data-testid="plan-compare-panel"
    >
      <h2 id="plan-compare-title" className="text-lg font-semibold">
        {t('planner.compareTitle')}
      </h2>
      <EvaluationDatesField
        dates={dates}
        today={today}
        pastPlanNote={custom === null && fallback.pastPlan}
        onChange={setCustom}
      />
      <PlanAssumptionNotice />
      {overlapWarning ? (
        <p role="status" className="text-sm font-medium" data-testid="plan-overlap-warning">
          {t('planner.overlapWarning')}
        </p>
      ) : null}
      <div className="grid min-w-0 gap-3" aria-live="polite" data-testid="plan-compare-results">
        {comparison.status === 'done' ? <PerfMark name={PERF_MARKS.compareDone} /> : null}
        {comparison.status === 'computing' ? (
          <p data-testid="plan-computing">{t('planner.calculating')}</p>
        ) : null}
        {comparison.status === 'error' ? (
          <p role="alert" data-testid="plan-error">
            {t('planner.calculateFailed', { code: 'PLANNER_FAILED' })}
          </p>
        ) : null}
        {valid.length > 0
          ? comparison.profileIds.map((profileId) => (
              <PersonComparison
                key={profileId}
                profileId={profileId}
                result={comparison.results[profileId]}
                params={params}
              />
            ))
          : null}
      </div>
    </section>
  );
}
