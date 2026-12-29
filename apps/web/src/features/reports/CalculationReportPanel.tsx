import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Printer } from 'lucide-react';
import {
  CITIZENSHIP_RULE_ID,
  PR_RULE_ID,
  buildReportFacts,
  isStorageFailure,
  sameDayYearsAfter,
  type Id,
  type IsoDate,
  type PersonProfile,
  type ReportFacts,
  type ReportRule,
  type ReportRuleResult,
  type RuleId,
} from '@resiva/domain';
import { Button, DateField, Label, Select } from '@resiva/ui';
import { useApp, useCurrentPerson } from '../../app/AppContext';
import { useComputeReport } from '../../app/CalculationProvider';
import {
  EARLIEST_CALCULATION_DATE,
  parseCalculationDate,
  type CalculationDateError,
} from '../../lib/calculationDate';
import { logErrorCode, type ErrorCode } from '../../lib/logErrorCode';
import { nowTimestamp } from '../../lib/today';
import { useToday } from '../../lib/useToday';
import { ReportDocument } from './ReportDocument';

const RAW = { interpolation: { escapeValue: false } } as const;

type RuleChoice = 'both' | 'pr' | 'citizenship';

const RULES: Readonly<Record<RuleChoice, ReadonlyArray<readonly [ReportRule, RuleId]>>> = {
  both: [
    ['pr', PR_RULE_ID],
    ['citizenship', CITIZENSHIP_RULE_ID],
  ],
  pr: [['pr', PR_RULE_ID]],
  citizenship: [['citizenship', CITIZENSHIP_RULE_ID]],
};

const RULE_LABEL_KEYS: Readonly<Record<RuleChoice, string>> = {
  both: 'reports.report.ruleBoth',
  pr: 'reports.report.rulePr',
  citizenship: 'reports.report.ruleCitizenship',
};

const DATE_ERROR_KEYS: Readonly<Record<CalculationDateError, string>> = {
  INVALID_DATE: 'reports.report.evaluationDateInvalid',
  BEFORE_1900: 'result.calcDate.tooEarly',
  TOO_FAR_IN_FUTURE: 'result.calcDate.tooLate',
};

type ReportState =
  | { readonly phase: 'computing' }
  | {
      readonly phase: 'ready';
      readonly facts: ReportFacts;
      readonly results: ReadonlyArray<ReportRuleResult>;
      readonly evaluationDate: IsoDate;
      readonly generatedAt: string;
    }
  | { readonly phase: 'error'; readonly code: ErrorCode };

/** 一次计算失败：`computeReport` 返回失败结果。 */
class ReportComputeError extends Error {}

/**
 * 计算报告（functional-spec 第 8 节）：选人员、规则和评估日期，预览后用浏览器打印。
 * 结果只经 `useComputeReport()`，这里不调用引擎。选项改变后重新计算；计算完成前不能打印。
 */
export function CalculationReportPanel() {
  const { t } = useTranslation();
  const { services, allPeople } = useApp();
  const current = useCurrentPerson();
  const today = useToday();
  const computeReport = useComputeReport();
  const [personChoice, setPersonChoice] = React.useState<Id | null>(current?.id ?? null);
  const [ruleChoice, setRuleChoice] = React.useState<RuleChoice>('both');
  const [draft, setDraft] = React.useState<string>(today);
  const [evaluationDate, setEvaluationDate] = React.useState<IsoDate>(today);
  const [dateError, setDateError] = React.useState<CalculationDateError | null>(null);
  const [state, setState] = React.useState<ReportState>({ phase: 'computing' });
  const [tick, setTick] = React.useState(0);

  const person: PersonProfile | null =
    allPeople.find((candidate) => candidate.id === personChoice) ?? current ?? allPeople[0] ?? null;
  const personId = person?.id ?? null;

  // 数据有改动（出行、人员、恢复、重置）时重新计算；设置改动不影响规则结果。
  React.useEffect(
    () =>
      services.bus.subscribe((event) => {
        if (event.kind !== 'settings' && event.kind !== 'application') setTick((n) => n + 1);
      }),
    [services],
  );

  React.useEffect(() => {
    if (personId === null) return;
    let active = true;
    setState({ phase: 'computing' });
    void (async () => {
      try {
        const pairs = RULES[ruleChoice];
        const computed = await computeReport(
          personId,
          evaluationDate,
          pairs.map(([, ruleId]) => ruleId),
        );
        if (!computed.ok) throw new ReportComputeError();
        const items = await services.facts.listTrips({ profileId: personId });
        const results: ReportRuleResult[] = computed.value.results.map((result, index) => ({
          rule: (pairs[index] as readonly [ReportRule, RuleId])[0],
          result,
        }));
        const facts = buildReportFacts(
          computed.value.snapshot,
          results,
          items.map((item) => item.trip),
        );
        if (active) {
          setState({ phase: 'ready', facts, results, evaluationDate, generatedAt: nowTimestamp() });
        }
      } catch (error) {
        if (!active) return;
        const code: ErrorCode = isStorageFailure(error) ? error.reason : 'REPORT_FAILED';
        logErrorCode(code);
        setState({ phase: 'error', code });
      }
    })();
    return () => {
      active = false;
    };
  }, [computeReport, services, personId, ruleChoice, evaluationDate, tick]);

  function changeDate(next: string) {
    setDraft(next);
    const parsed = parseCalculationDate(next, today);
    if (parsed.ok) {
      setDateError(null);
      setEvaluationDate(parsed.value);
    } else {
      setDateError(parsed.error);
    }
  }

  const ready = state.phase === 'ready';

  return (
    <section
      className="grid min-w-0 gap-3"
      data-testid="calculation-report-panel"
      aria-labelledby="report-panel-title"
    >
      <div className="report-screen-only grid min-w-0 gap-3">
        <h2 id="report-panel-title" className="text-xl font-semibold">
          {t('reports.report.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('reports.report.description')}</p>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="report-person">{t('reports.report.person')}</Label>
            <Select
              id="report-person"
              value={personId ?? ''}
              data-testid="report-person-select"
              onChange={(event) => setPersonChoice(event.target.value)}
            >
              {allPeople.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.archived
                    ? t('trips.archivedName', { name: candidate.nickname, ...RAW })
                    : candidate.nickname}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="report-rules">{t('reports.report.rules')}</Label>
            <Select
              id="report-rules"
              value={ruleChoice}
              data-testid="report-rules-select"
              onChange={(event) => setRuleChoice(event.target.value as RuleChoice)}
            >
              {(Object.keys(RULES) as RuleChoice[]).map((choice) => (
                <option key={choice} value={choice}>
                  {t(RULE_LABEL_KEYS[choice])}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="max-w-xs min-w-0">
          <DateField
            id="report-evaluation-date-field"
            label={t('reports.report.evaluationDate')}
            value={draft}
            onChange={changeDate}
            testId="report-evaluation-date-field"
            min={EARLIEST_CALCULATION_DATE}
            max={sameDayYearsAfter(today, 5)}
            maxMessage={t('result.calcDate.tooLate')}
            error={dateError ? t(DATE_ERROR_KEYS[dateError]) : undefined}
          />
        </div>

        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              className="min-h-11 min-w-11"
              disabled={!ready}
              aria-describedby={ready ? undefined : 'report-print-hint'}
              data-testid="report-print-button"
              onClick={() => window.print()}
            >
              <Printer aria-hidden="true" />
              {t('reports.report.print')}
            </Button>
          </div>
          {ready ? null : (
            <p id="report-print-hint" className="text-sm text-muted-foreground">
              {t('reports.report.printDisabled')}
            </p>
          )}
        </div>

        {state.phase === 'computing' ? (
          <p role="status" data-testid="report-computing">
            {t('reports.report.computing')}
          </p>
        ) : null}
        {state.phase === 'error' ? (
          <p role="alert" className="text-destructive" data-testid="report-error">
            {t('reports.report.failed', { code: state.code })}
          </p>
        ) : null}
      </div>

      {state.phase === 'ready' ? (
        <div
          className="report-preview min-w-0 overflow-x-auto rounded-md border border-border p-3"
          role="region"
          tabIndex={0}
          aria-label={t('reports.report.previewLabel')}
          data-testid="report-preview"
        >
          <ReportDocument
            facts={state.facts}
            results={state.results}
            evaluationDate={state.evaluationDate}
            generatedAt={state.generatedAt}
          />
        </div>
      ) : null}
    </section>
  );
}
