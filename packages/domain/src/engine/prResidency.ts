import {
  addDays,
  compareIsoDate,
  sameDayYearsAfter,
  sameDayYearsBefore,
  toDayNumber,
  type IsoDate,
} from '../calendar';
import {
  EvaluationInputSchema,
  err,
  ok,
  shapeIssues,
  type AssumptionCode,
  type DateRange,
  type EvaluationCounts,
  type EvaluationInput,
  type PersonFactsSnapshot,
  type Result,
  type RuleEvaluation,
} from '../contracts';
import { isPermanentResident } from './days';
import { decide } from './decide';
import { buildEvaluation, coverageGaps, futureAssumptions } from './evaluation';
import { PR_RULE_ID, PR_RULE_VERSION, PR_TARGET_DAYS } from './rules';
import { scanWindow } from './scan';

/**
 * PR 居住义务计算（functional-spec 第 3、5 节，FR8）。纯函数，不读系统日期（NFR13）。
 * 状态判断顺序见 decide.ts 和下面的注释；结果字段与契约 C2 一致。
 */

/** PR 获批日期：所有 PR 身份区间中最早的开始日期。 */
export function findPrStartDate(snapshot: PersonFactsSnapshot): IsoDate | null {
  const starts = snapshot.statusPeriods
    .filter((period) => isPermanentResident(period.statusType))
    .map((period) => period.startDate)
    .sort(compareIsoDate);
  return starts[0] ?? null;
}

/** 首五年截止日：PR 获批日期的"五年后同一天"的前一天。 */
export function firstFiveYearsEndDate(prStartDate: IsoDate): IsoDate {
  return addDays(sameDayYearsAfter(prStartDate, 5), -1);
}

/** 内部入口：输入已经校验过（规划只在需要某一格的完整说明时调用，不再重复校验）。 */
export function evaluatePrValidated(input: EvaluationInput): RuleEvaluation {
  return evaluateValidated(input);
}

function evaluateValidated(input: EvaluationInput): RuleEvaluation {
  const { snapshot, evaluationDate, knownThrough } = input;
  const calcTo = addDays(evaluationDate, -1);
  const prWindow: DateRange = { from: sameDayYearsBefore(evaluationDate, 5), to: calcTo };
  const common = {
    ruleId: PR_RULE_ID,
    ruleVersion: PR_RULE_VERSION,
    evaluationDate,
  } as const;
  const baseAssumptions: AssumptionCode[] = ['BOUNDARY_RULE_PENDING'];

  // 第 1 步：没有任何 PR 身份区间 → 暂时无法计算。
  const prStartDate = findPrStartDate(snapshot);
  if (prStartDate === null) {
    return buildEvaluation({
      ...common,
      status: 'cannot-calculate',
      counts: null,
      window: prWindow,
      missingInfo: [
        { code: 'PR_START_DATE_MISSING', profileId: snapshot.profile.id, section: 'status' },
      ],
      assumptions: baseAssumptions,
    });
  }

  // 第 2 步：评估日不晚于 PR 获批日期 → 不适用。
  if (compareIsoDate(evaluationDate, prStartDate) <= 0) {
    return buildEvaluation({
      ...common,
      status: 'not-applicable',
      counts: { confirmedDays: 0, unknownDays: 0, targetDays: PR_TARGET_DAYS },
      window: prWindow,
      assumptions: baseAssumptions,
    });
  }

  // 是否仍在首五年内，只看评估日是否晚于首五年截止日。
  const firstFiveYearsEnd = firstFiveYearsEndDate(prStartDate);
  const isFirstFiveYears = compareIsoDate(evaluationDate, firstFiveYearsEnd) <= 0;
  const range: DateRange = isFirstFiveYears ? { from: prStartDate, to: calcTo } : prWindow;
  const projection = input.options?.projection === true;
  const scan = scanWindow(snapshot, range, {
    rule: 'pr',
    ...(knownThrough !== undefined ? { knownThrough } : {}),
    ...(projection ? { projection: true } : {}),
    ...(input.options?.planned !== undefined ? { planned: input.options.planned } : {}),
  });
  const remainingDays = isFirstFiveYears
    ? toDayNumber(firstFiveYearsEnd) - toDayNumber(evaluationDate) + 1
    : undefined;
  const counts: EvaluationCounts = {
    confirmedDays: scan.prDays,
    unknownDays: scan.prUnknownDays,
    targetDays: PR_TARGET_DAYS,
    ...(remainingDays !== undefined ? { remainingDays } : {}),
  };

  // 第 4、5 步：共用的状态判断。
  const status = decide({
    confirmed: scan.prDays,
    hasUnknown: scan.prUnknownDays > 0,
    target: PR_TARGET_DAYS,
    bestCase: scan.prDays + scan.prUnknownDays,
    ...(remainingDays !== undefined ? { remaining: remainingDays } : {}),
  });

  const hasFutureDays = knownThrough !== undefined && compareIsoDate(range.to, knownThrough) > 0;
  const assumptions: AssumptionCode[] = [
    ...baseAssumptions,
    ...futureAssumptions(snapshot, projection, hasFutureDays),
    ...(isFirstFiveYears ? (['FUTURE_IN_CANADA'] as const) : []),
  ];

  return buildEvaluation({
    ...common,
    status,
    counts,
    window: range,
    scan,
    missingInfo: status === 'needs-review' ? coverageGaps(scan, snapshot.profile.id) : [],
    assumptions,
    conditionalWithExceptions: scan.creditedDays > 0 ? { creditedDays: scan.creditedDays } : null,
    ...(isFirstFiveYears ? { firstFiveYearsEnd } : {}),
  });
}

/** 契约 C2 evaluatePrResidency。输入未通过检查时返回 VALIDATION_FAILED，不抛异常。 */
export function evaluatePrResidency(input: EvaluationInput): Result<RuleEvaluation> {
  const parsed = EvaluationInputSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION_FAILED', shapeIssues(parsed.error, input));
  }
  if (parsed.data.ruleVersion !== undefined && parsed.data.ruleVersion !== PR_RULE_VERSION) {
    return err('VALIDATION_FAILED', [{ path: ['ruleVersion'], code: 'UNKNOWN_RULE_VERSION' }]);
  }
  return ok(evaluateValidated(parsed.data));
}
