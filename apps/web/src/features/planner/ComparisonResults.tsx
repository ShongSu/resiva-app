import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ArrowDown, ArrowUp, Equal, Info } from 'lucide-react';
import {
  PR_RULE_ID,
  type EvaluationStatus,
  type Id,
  type IsoDate,
  type MissingInfo,
  type PersonPlanResult,
  type PlanColumn,
  type PlanComparisonCell,
  type RuleId,
  type SearchOutcome,
} from '@resiva/domain';
import { formatDays } from '@resiva/i18n';
import { Button } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { useDisplayDate, useLanguage } from '../../lib/useLanguage';
import { MissingInfoList } from '../overview/MissingInfoList';
import { STATE_ICONS, STATE_TONES } from '../overview/RuleResultCard';
import { useTripLabels } from '../trips/tripRows';
import { usePlanner, type PlanRunParams } from './PlannerProvider';

/**
 * 对比结果（frontend-components 2）：每位受影响的人一块，里面是对比表和两个日期。
 * 需要确认或暂时无法计算的格子不显示天数和差值，只在用户展开时才取缺失信息（performance-design 5）。
 */

const ruleLabelKey = (ruleId: RuleId) =>
  ruleId === PR_RULE_ID ? 'planner.ruleNamePr' : 'planner.ruleNameCitizenship';

const UNSURE: ReadonlyArray<EvaluationStatus> = ['needs-review', 'cannot-calculate'];
const NO_NUMBERS: ReadonlyArray<EvaluationStatus> = [...UNSURE, 'not-applicable'];

/** 所选计划的提示：计算假设、不代表保证安全、边界规则待核实。不可关闭，放在结果之前。 */
export function PlanAssumptionNotice() {
  const { t } = useTranslation();
  return (
    <section
      className="grid gap-1 rounded-md border border-border bg-secondary/40 p-3 text-sm"
      aria-labelledby="plan-assumption-title"
      data-testid="plan-assumptions"
    >
      <h3 id="plan-assumption-title" className="flex items-center gap-2 font-medium">
        <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t('planner.assumptionTitle')}
      </h3>
      <p data-testid="plan-assumption-outside">{t('planner.assumptionOutside')}</p>
      <p>{t('planner.assumptionRecords')}</p>
      <p>{t('planner.assumptionBoundary')}</p>
      <p className="font-medium" data-testid="plan-not-guaranteed">
        {t('planner.notGuaranteed')}
      </p>
    </section>
  );
}

interface CellContext extends PlanRunParams {
  readonly profileId: Id;
}

/** 需要确认的格子：展开时才为这一格做一次完整计算，取缺失信息。 */
function MissingToggle({
  context,
  ruleId,
  column,
  evaluationDate,
}: {
  context: CellContext;
  ruleId: RuleId;
  column: 'baseline' | 'plan';
  evaluationDate: IsoDate;
}) {
  const { t } = useTranslation();
  const { allPeople } = useApp();
  const { loadMissingInfo } = usePlanner();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<ReadonlyArray<MissingInfo> | null | undefined>(
    undefined,
  );
  const person = allPeople.find((candidate) => candidate.id === context.profileId);
  const panelId = `missing-${context.profileId}-${ruleId}-${column}-${evaluationDate}`;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && items === undefined) {
      setItems(
        await loadMissingInfo({
          planIds: context.planIds,
          evaluationDates: context.evaluationDates,
          profileId: context.profileId,
          ruleId,
          column,
          evaluationDate,
        }),
      );
    }
  }

  return (
    <div className="grid gap-1">
      <Button
        variant="link"
        size="sm"
        className="h-auto justify-self-start whitespace-normal px-0 text-left"
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="plan-missing-toggle"
        onClick={toggle}
      >
        {t(open ? 'planner.hideMissing' : 'planner.showMissing')}
      </Button>
      <div id={panelId} hidden={!open} data-testid="plan-missing-panel">
        {open && items === undefined ? <p role="status">{t('planner.calculating')}</p> : null}
        {open && items === null ? (
          <p role="alert">{t('planner.calculateFailed', { code: 'PLANNER_FAILED' })}</p>
        ) : null}
        {open && items && person ? <MissingInfoList person={person} items={items} /> : null}
      </div>
    </div>
  );
}

function ColumnCell({
  column,
  context,
  ruleId,
  which,
  evaluationDate,
}: {
  column: PlanColumn;
  context: CellContext;
  ruleId: RuleId;
  which: 'baseline' | 'plan';
  evaluationDate: IsoDate;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const Icon = STATE_ICONS[column.status];
  const showNumbers = column.counts !== null && !NO_NUMBERS.includes(column.status);
  return (
    <div className="grid gap-1" data-testid={`plan-cell-${which}`} data-status={column.status}>
      <p className={`flex items-start gap-2 font-medium ${STATE_TONES[column.status] ?? ''}`}>
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">{t(`result.state.${column.status}`)}</span>
      </p>
      {showNumbers && column.counts ? (
        <p className="break-words" data-testid="plan-cell-days">
          {t('result.countedDays', {
            confirmed: formatDays(column.counts.confirmedDays, language),
            target: formatDays(column.counts.targetDays, language),
          })}
        </p>
      ) : null}
      {UNSURE.includes(column.status) ? (
        <>
          <p className="text-muted-foreground" data-testid="plan-cell-unsure">
            {t('planner.cellNeedsConfirm')}
          </p>
          <MissingToggle
            context={context}
            ruleId={ruleId}
            column={which}
            evaluationDate={evaluationDate}
          />
        </>
      ) : null}
    </div>
  );
}

function DeltaCell({ cell }: { cell: PlanComparisonCell }) {
  const { t } = useTranslation();
  const delta = cell.deltaDays;
  if (delta === null) {
    return (
      <p data-testid="plan-cell-delta">
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t('planner.cellNeedsConfirm')}</span>
      </p>
    );
  }
  const Icon = delta > 0 ? ArrowUp : delta < 0 ? ArrowDown : Equal;
  const sign = delta > 0 ? '+' : delta < 0 ? '-' : '';
  return (
    <div className="grid gap-1">
      <p className="flex items-center gap-2 font-medium" data-testid="plan-cell-delta">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t('planner.delta', { sign, count: Math.abs(delta) })}
      </p>
      {cell.beforePlanStart ? (
        <p className="text-muted-foreground" data-testid="plan-cell-before-start">
          {t('planner.beforePlanStart')}
        </p>
      ) : null}
    </div>
  );
}

/** 原生表格：行是"查看日期 x 规则"，列是"不出行""出行"和差值；640 px 以下纵向排列。 */
function ComparisonTable({
  name,
  cells,
  context,
}: {
  name: string;
  cells: ReadonlyArray<PlanComparisonCell>;
  context: CellContext;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const label = (key: string) => <span className="font-medium sm:hidden">{t(key)}：</span>;
  return (
    <div className="min-w-0 max-w-full">
      <table className="w-full min-w-0 text-left text-sm" data-testid="plan-compare-table">
        <caption className="sr-only">{t('planner.personResults', { name })}</caption>
        <thead className="max-sm:sr-only">
          <tr className="border-b border-border">
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('planner.columnDate')}
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('planner.columnRule')}
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('planner.columnWithoutTrip')}
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('planner.columnWithTrip')}
            </th>
            <th scope="col" className="py-2 font-medium">
              {t('planner.columnDifference')}
            </th>
          </tr>
        </thead>
        <tbody>
          {cells.map((cell) => (
            <tr
              key={`${cell.evaluationDate}-${cell.ruleId}`}
              className="border-b border-border align-top max-sm:grid max-sm:gap-2 max-sm:py-3"
              data-testid="plan-compare-row"
            >
              <th scope="row" className="py-2 pr-3 font-medium max-sm:py-0">
                {label('planner.columnDate')}
                {display(cell.evaluationDate)}
              </th>
              <td className="py-2 pr-3 max-sm:py-0">
                {label('planner.columnRule')}
                {t(ruleLabelKey(cell.ruleId))}
              </td>
              <td className="py-2 pr-3 max-sm:py-0">
                {label('planner.columnWithoutTrip')}
                <ColumnCell
                  column={cell.withoutTrip}
                  context={context}
                  ruleId={cell.ruleId}
                  which="baseline"
                  evaluationDate={cell.evaluationDate}
                />
              </td>
              <td className="py-2 pr-3 max-sm:py-0">
                {label('planner.columnWithTrip')}
                <ColumnCell
                  column={cell.withTrip}
                  context={context}
                  ruleId={cell.ruleId}
                  which="plan"
                  evaluationDate={cell.evaluationDate}
                />
              </td>
              <td className="py-2 max-sm:py-0">
                {label('planner.columnDifference')}
                <DeltaCell cell={cell} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function acceptedText(t: TFunction, status: EvaluationStatus): string {
  if (status === 'first-five-years-achievable') return t('planner.acceptedFirstFive');
  if (status === 'met-with-unconfirmed') return t('planner.acceptedMetWithUnconfirmed');
  return t(`result.state.${status}`);
}

function MilestoneLine({
  outcome,
  kind,
  firstDate,
  profileId,
}: {
  outcome: SearchOutcome;
  kind: 'earliest' | 'latest';
  firstDate: IsoDate;
  profileId: Id;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const { allPeople } = useApp();
  const person = allPeople.find((candidate) => candidate.id === profileId);
  const rule = t(ruleLabelKey(outcome.ruleId));
  const testId = `plan-${kind}-${outcome.ruleId}`;

  if (outcome.found) {
    const headline = outcome.alreadyMet
      ? t('planner.earliestAlreadyMet', { rule })
      : kind === 'latest' && outcome.reachesEvaluationDate
        ? t('planner.latestReachesDate', { rule, date: display(firstDate) })
        : t(kind === 'earliest' ? 'planner.earliestFound' : 'planner.latestFound', {
            rule,
            date: display(outcome.date),
          });
    return (
      <li className="grid gap-1" data-testid={testId} data-found="true">
        <p className="font-medium">{headline}</p>
        {!outcome.alreadyMet ? (
          <p className="text-sm">{acceptedText(t, outcome.acceptedStatus)}</p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          {t(kind === 'earliest' ? 'planner.earliestAssumption' : 'planner.latestAssumption')}
        </p>
      </li>
    );
  }

  if (kind === 'latest' && outcome.reason === 'NOT_REACHABLE_WITHIN_5_YEARS') {
    return (
      <li className="grid gap-1" data-testid={testId} data-found="false">
        <p className="font-medium">{t('planner.latestNotReachable', { rule })}</p>
      </li>
    );
  }

  const reason =
    outcome.reason === 'INCOMPLETE_INFO'
      ? outcome.blockingDate
        ? t('planner.reason.INCOMPLETE_INFO', { date: display(outcome.blockingDate) })
        : t('planner.reason.INCOMPLETE_INFO_NO_DATE')
      : outcome.reason === 'NOT_APPLICABLE'
        ? t(`planner.reason.${outcome.cause ?? 'NOT_APPLICABLE'}`)
        : t(`planner.reason.${outcome.reason}`);
  return (
    <li className="grid gap-1" data-testid={testId} data-found="false">
      <p className="font-medium">{t('planner.unknown', { rule })}</p>
      <p className="text-sm" data-testid={`${testId}-reason`}>
        {reason}
      </p>
      {person && outcome.missingInfo && outcome.missingInfo.length > 0 ? (
        <MissingInfoList person={person} items={outcome.missingInfo} />
      ) : null}
    </li>
  );
}

/** 最早达标日期和最晚返回日期，PR 和入籍各一行。 */
export function MilestoneRows({
  result,
  firstDate,
}: {
  result: PersonPlanResult;
  firstDate: IsoDate;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-3" data-testid="plan-milestones">
      <section className="grid gap-2">
        <h4 className="font-medium">{t('planner.earliestTitle')}</h4>
        <ul className="grid gap-2">
          {result.earliestMet.map((outcome) => (
            <MilestoneLine
              key={outcome.ruleId}
              outcome={outcome}
              kind="earliest"
              firstDate={firstDate}
              profileId={result.profileId}
            />
          ))}
        </ul>
      </section>
      <section className="grid gap-2">
        <h4 className="font-medium">{t('planner.latestTitle')}</h4>
        <ul className="grid gap-2">
          {result.latestReturn.map((outcome) => (
            <MilestoneLine
              key={outcome.ruleId}
              outcome={outcome}
              kind="latest"
              firstDate={firstDate}
              profileId={result.profileId}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}

/** 一个人的对比：结果还没到时显示"正在计算"。 */
export function PersonComparison({
  profileId,
  result,
  params,
}: {
  profileId: Id;
  result: PersonPlanResult | undefined;
  params: PlanRunParams;
}) {
  const { t, personName } = useTripLabels();
  const name = personName(profileId);
  const context: CellContext = { ...params, profileId };
  return (
    <section
      className="grid min-w-0 gap-3 rounded-md border border-border p-3"
      aria-labelledby={`plan-person-${profileId}`}
      aria-busy={!result}
      data-testid={`plan-person-${profileId}`}
    >
      <h3 id={`plan-person-${profileId}`} className="text-base font-semibold">
        {t('planner.personResults', { name })}
      </h3>
      {result ? (
        <>
          <PerfMark name={PERF_MARKS.compareFirstPerson} />
          <ComparisonTable name={name} cells={result.comparison.cells} context={context} />
          <MilestoneRows result={result} firstDate={params.evaluationDates[0] as IsoDate} />
        </>
      ) : (
        <p role="status" data-testid={`plan-person-${profileId}-computing`}>
          {t('planner.calculatingPerson', { name })}
        </p>
      )}
    </section>
  );
}
