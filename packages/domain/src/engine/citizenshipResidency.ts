import { addDays, compareIsoDate, sameDayYearsBefore } from '../calendar';
import {
  CITIZENSHIP_RULE_ID,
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
import { decide } from './decide';
import { buildEvaluation, coverageGaps, futureAssumptions } from './evaluation';
import { findPrStartDate } from './prResidency';
import {
  CITIZENSHIP_PRE_PR_CAP_HALF_DAYS,
  CITIZENSHIP_RULE_VERSION,
  CITIZENSHIP_TARGET_DAYS,
  CITIZENSHIP_TARGET_HALF_DAYS,
} from './rules';
import { scanWindow } from './scan';

/**
 * 入籍实际居住计算（functional-spec 第 4 节，FR9）。纯函数，不读系统日期。
 * 内部全部用整数半天：PR 期间每天 2，PR 之前（临时或受保护人身份）每天 1 并封顶 730。
 */

/** 半天整数换算成 { whole, half }：1,094.5 天是 { whole: 1094, half: true }。语言处理在 i18n。 */
export function formatHalfDays(halfDays: number): { whole: number; half: boolean } {
  return { whole: Math.floor(halfDays / 2), half: halfDays % 2 !== 0 };
}

/** 是否是"需要人工确认"：状态需要确认，且缺失信息非空、全是 COMPLEX_CASE（不能靠补充记录消除）。 */
export function isManualReview(evaluation: RuleEvaluation): boolean {
  return (
    evaluation.status === 'needs-review' &&
    evaluation.missingInfo.length > 0 &&
    evaluation.missingInfo.every((item) => item.code === 'COMPLEX_CASE')
  );
}

/** 类别为"其他"的入籍排除期只要与窗口相交，就要人工确认（Q4）。 */
export function hasComplexExclusion(
  snapshot: Pick<PersonFactsSnapshot, 'exclusionPeriods'>,
  window: DateRange,
): boolean {
  return snapshot.exclusionPeriods.some(
    (period) =>
      period.exclusionType === 'other' &&
      compareIsoDate(period.startDate, window.to) <= 0 &&
      (period.endDate === null || compareIsoDate(period.endDate, window.from) >= 0),
  );
}

/** 内部入口：输入已经校验过（规划只在需要某一格的完整说明时调用，不再重复校验）。 */
export function evaluateCitizenshipValidated(input: EvaluationInput): RuleEvaluation {
  return evaluateValidated(input);
}

function evaluateValidated(input: EvaluationInput): RuleEvaluation {
  const { snapshot, evaluationDate, knownThrough } = input;
  // 签字日是评估日：窗口是签字日往前五个日历年到签字日前一天，签字日当天不计入（PRD T-11）。
  const window: DateRange = {
    from: sameDayYearsBefore(evaluationDate, 5),
    to: addDays(evaluationDate, -1),
  };
  const common = {
    ruleId: CITIZENSHIP_RULE_ID,
    ruleVersion: CITIZENSHIP_RULE_VERSION,
    evaluationDate,
    window,
  } as const;
  const baseAssumptions: AssumptionCode[] = ['BOUNDARY_RULE_PENDING'];
  const profileId = snapshot.profile.id;

  // 第 1 步：没有任何 PR 身份区间 → 暂时无法计算。
  const prStartDate = findPrStartDate(snapshot);
  if (prStartDate === null) {
    return buildEvaluation({
      ...common,
      status: 'cannot-calculate',
      counts: null,
      missingInfo: [{ code: 'PR_START_DATE_MISSING', profileId, section: 'status' }],
      assumptions: baseAssumptions,
    });
  }

  // 第 2 步：计算日期不晚于 PR 获批日期 → 不适用。
  if (compareIsoDate(evaluationDate, prStartDate) <= 0) {
    return buildEvaluation({
      ...common,
      status: 'not-applicable',
      counts: { confirmedDays: 0, unknownDays: 0, targetDays: CITIZENSHIP_TARGET_DAYS },
      assumptions: baseAssumptions,
    });
  }

  const projection = input.options?.projection === true;
  const scan = scanWindow(snapshot, window, {
    rule: 'citizenship',
    ...(knownThrough !== undefined ? { knownThrough } : {}),
    ...(projection ? { projection: true } : {}),
    ...(input.options?.planned !== undefined ? { planned: input.options.planned } : {}),
  });
  const preCapped = Math.min(scan.preDays, CITIZENSHIP_PRE_PR_CAP_HALF_DAYS);
  const prHalf = scan.prDays * 2;
  const confirmedHalf = prHalf + preCapped;
  const unknownDays = scan.prUnknownDays + scan.preUnknownDays;
  const bestCaseHalf =
    prHalf +
    2 * scan.prUnknownDays +
    Math.min(scan.preDays + scan.preUnknownDays, CITIZENSHIP_PRE_PR_CAP_HALF_DAYS);

  const counts: EvaluationCounts = {
    confirmedDays: confirmedHalf / 2,
    unknownDays,
    targetDays: CITIZENSHIP_TARGET_DAYS,
    citizenship: {
      prHalfDays: prHalf,
      preprHalfDays: preCapped,
      preprRawHalfDays: scan.preDays,
      bestCaseHalfDays: bestCaseHalf,
      excludedDays: scan.excludedDays,
    },
  };
  const hasFutureDays = knownThrough !== undefined && compareIsoDate(window.to, knownThrough) > 0;
  const assumptions: AssumptionCode[] = [
    ...baseAssumptions,
    ...futureAssumptions(snapshot, projection, hasFutureDays),
  ];

  // 第 3 步：复杂情况（类别为"其他"的排除期）→ 需要人工确认，不给结论，但 counts 照常计算。
  if (hasComplexExclusion(snapshot, window)) {
    return buildEvaluation({
      ...common,
      status: 'needs-review',
      counts,
      scan,
      missingInfo: [{ code: 'COMPLEX_CASE', profileId, section: 'special' }],
      assumptions,
    });
  }

  // 第 4、5 步：共用的状态判断（单位：半天）。
  const status = decide({
    confirmed: confirmedHalf,
    hasUnknown: unknownDays > 0,
    target: CITIZENSHIP_TARGET_HALF_DAYS,
    bestCase: bestCaseHalf,
  });
  return buildEvaluation({
    ...common,
    status,
    counts,
    scan,
    missingInfo: status === 'needs-review' ? coverageGaps(scan, profileId) : [],
    assumptions,
  });
}

/** 契约 C2 evaluateCitizenshipResidency。输入未通过检查时返回 VALIDATION_FAILED，不抛异常。 */
export function evaluateCitizenshipResidency(input: EvaluationInput): Result<RuleEvaluation> {
  const parsed = EvaluationInputSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION_FAILED', shapeIssues(parsed.error, input));
  }
  if (
    parsed.data.ruleVersion !== undefined &&
    parsed.data.ruleVersion !== CITIZENSHIP_RULE_VERSION
  ) {
    return err('VALIDATION_FAILED', [{ path: ['ruleVersion'], code: 'UNKNOWN_RULE_VERSION' }]);
  }
  return ok(evaluateValidated(parsed.data));
}
