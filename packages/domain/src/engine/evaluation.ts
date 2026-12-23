import type { IsoDate } from '../calendar';
import type {
  AssumptionCode,
  DateRange,
  EvaluationCounts,
  EvaluationStatus,
  MissingInfo,
  RuleEvaluation,
  RuleId,
} from '../contracts';
import type { ScanResult } from './scan';
import { sourceRefs } from './rules';

/** 两条规则共用：把判断结果和扫描结果装配成 RuleEvaluation。 */
export interface BuildArgs {
  readonly ruleId: RuleId;
  readonly ruleVersion: string;
  readonly evaluationDate: IsoDate;
  readonly status: EvaluationStatus;
  readonly counts: EvaluationCounts | null;
  readonly window: DateRange;
  readonly missingInfo?: MissingInfo[];
  readonly scan?: ScanResult;
  readonly assumptions: AssumptionCode[];
  readonly firstFiveYearsEnd?: IsoDate;
  readonly conditionalWithExceptions?: { readonly creditedDays: number } | null;
}

export function buildEvaluation(args: BuildArgs): RuleEvaluation {
  return {
    ruleId: args.ruleId,
    ruleVersion: args.ruleVersion,
    evaluationDate: args.evaluationDate,
    status: args.status,
    counts: args.counts,
    window: args.window,
    missingInfo: args.missingInfo ?? [],
    conditionalWithExceptions: args.conditionalWithExceptions ?? null,
    explanation: {
      countedRanges: args.scan?.countedRanges ?? [],
      excludedRanges: args.scan?.excludedRanges ?? [],
      unknownRanges: args.scan?.unknownRanges ?? [],
      assumptions: args.assumptions,
      sourceRefs: sourceRefs(args.ruleId),
      estimatedRanges: args.scan?.estimatedRanges ?? [],
      ...(args.firstFiveYearsEnd ? { firstFiveYearsEnd: args.firstFiveYearsEnd } : {}),
    },
  };
}

/** 未知日子里用户能补充记录的部分，每段一条 COVERAGE_GAP（将来的日子不列）。 */
export function coverageGaps(scan: ScanResult, profileId: string): MissingInfo[] {
  return scan.fillableUnknownRanges.map((range) => ({
    code: 'COVERAGE_GAP',
    profileId,
    section: 'coverage',
    range,
  }));
}
