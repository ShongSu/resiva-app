import {
  addDays,
  compareIsoDate,
  sameDayYearsBefore,
  toDayNumber,
  type DayNumber,
  type IsoDate,
} from '../calendar';
import {
  CITIZENSHIP_RULE_ID,
  type PersonFactsSnapshot,
  type PlanColumn,
  type RuleId,
} from '../contracts';
import { hasComplexExclusion } from './citizenshipResidency';
import { DayClassifier, isPermanentResident, statusIntervals } from './days';
import { decide } from './decide';
import { IntervalCursor, type DayInterval } from './intervals';
import { findPrStartDate, firstFiveYearsEndDate } from './prResidency';
import {
  CITIZENSHIP_PRE_PR_CAP_HALF_DAYS,
  CITIZENSHIP_TARGET_DAYS,
  CITIZENSHIP_TARGET_HALF_DAYS,
  PR_RULE_ID,
  PR_TARGET_DAYS,
} from './rules';
import { periodIntervals } from './scan';

/**
 * 规划的快速路径（performance-design 2，NFR6.18、NFR6.19）：
 * 每人只做一次逐日分类（投影口径，不带计划），为每条规则建整数前缀和，
 * 任意窗口的数量 O(1) 取出，状态交给现有的 `decide`（同一个函数，不复制规则）。
 * "出行"一列不再分类：计划的整天在外日子只会把那些日子的"计入"和"未知"清零，
 * 所以在同一份分类结果上屏蔽这些日子就得到同一个结果。
 * 慢路径是带 `projection` 和 `planned` 的 `evaluate*`，测试里逐项对照。
 */

/**
 * 只在测试里导入的钩子（不从 engine/index 导出）：逐日分类的次数，
 * 用来验证"每人一次分类、搜索天数增加时计数不变"（NFR6.19）。
 */
export const plannerTestHooks = {
  classifiedDays: 0,
  reset(): void {
    this.classifiedDays = 0;
  },
};

/** 每天一个 0/1 标记，对应 scanWindow 的各项计数。 */
export const FLAG_KEYS = ['prC', 'prU', 'cPrC', 'cPrU', 'cPreC', 'cPreU'] as const;
export type FlagKey = (typeof FLAG_KEYS)[number];

export interface DayFlags {
  readonly from: DayNumber;
  readonly to: DayNumber;
  readonly flags: Record<FlagKey, Uint8Array>;
}

/**
 * 逐日分类 [from, to]，每天一次。PR 规则（prC、prU）只看 PR 身份；
 * 入籍规则（cPrC 等）还要看临时、受保护人身份，并跳过排除期（与 scanWindow 一致）。
 */
export function classifyDays(
  snapshot: PersonFactsSnapshot,
  knownThrough: IsoDate,
  from: DayNumber,
  to: DayNumber,
): DayFlags {
  const size = Math.max(0, to - from + 1);
  const flags = Object.fromEntries(FLAG_KEYS.map((key) => [key, new Uint8Array(size)])) as Record<
    FlagKey,
    Uint8Array
  >;
  const classifier = new DayClassifier(snapshot, toDayNumber(knownThrough), { projection: true });
  const pr = new IntervalCursor(statusIntervals(snapshot, isPermanentResident));
  const protectedPerson = new IntervalCursor(
    statusIntervals(snapshot, (type) => type === 'protected-person'),
  );
  const temporary = new IntervalCursor(
    statusIntervals(snapshot, (type) => type.startsWith('temporary-')),
  );
  const exclusion = new IntervalCursor(periodIntervals(snapshot.exclusionPeriods));

  for (let day = from; day <= to; day += 1) {
    const index = day - from;
    const state = classifier.stateOf(day);
    plannerTestHooks.classifiedDays += 1;
    const isPr = pr.contains(day);
    const hasPreStatus = !isPr && (protectedPerson.contains(day) || temporary.contains(day));
    const isExcluded = exclusion.contains(day);
    const counted = state === 'in-canada';
    const unknown = state === 'unknown';
    if (isPr) {
      if (counted) flags.prC[index] = 1;
      else if (unknown) flags.prU[index] = 1;
    }
    if (!isExcluded && (isPr || hasPreStatus)) {
      if (counted) (isPr ? flags.cPrC : flags.cPreC)[index] = 1;
      else if (unknown) (isPr ? flags.cPrU : flags.cPreU)[index] = 1;
    }
  }
  return { from, to, flags };
}

/** 任意窗口 [a, b]（日序号，首尾都计入）里某个标记的数量。 */
export type SumFn = (key: FlagKey, a: DayNumber, b: DayNumber) => number;

/** 前缀和；forced 里的日子被屏蔽（按整天在外处理，不计入也不算未知）。 */
export class PrefixSums {
  private readonly prefix: Record<FlagKey, Int32Array>;

  constructor(
    private readonly days: DayFlags,
    forced: ReadonlyArray<DayInterval> = [],
  ) {
    const size = days.to - days.from + 1;
    const mask = new IntervalCursor(forced);
    const hidden = new Uint8Array(Math.max(0, size));
    if (forced.length > 0) {
      for (let day = days.from; day <= days.to; day += 1) {
        if (mask.contains(day)) hidden[day - days.from] = 1;
      }
    }
    this.prefix = Object.fromEntries(
      FLAG_KEYS.map((key) => {
        const values = new Int32Array(Math.max(0, size) + 1);
        const source = days.flags[key];
        for (let index = 0; index < size; index += 1) {
          values[index + 1] = values[index]! + (hidden[index] === 1 ? 0 : source[index]!);
        }
        return [key, values];
      }),
    ) as Record<FlagKey, Int32Array>;
  }

  readonly sum: SumFn = (key, a, b) => {
    const low = Math.max(a, this.days.from);
    const high = Math.min(b, this.days.to);
    if (low > high) return 0;
    const values = this.prefix[key];
    return values[high - this.days.from + 1]! - values[low - this.days.from]!;
  };
}

/** 在已有的前缀和上，再把 [forced.start, forced.end] 当作整天在外（最晚返回日期的二分用）。 */
export function withForcedRange(base: SumFn, forced: DayInterval): SumFn {
  return (key, a, b) =>
    base(key, a, b) -
    (forced.end < forced.start ? 0 : base(key, Math.max(a, forced.start), Math.min(b, forced.end)));
}

/** 两条规则判断前都要知道的、与评估日期无关的信息。 */
export interface RuleContext {
  readonly prStart: IsoDate | null;
  readonly firstFiveEnd: IsoDate | null;
  readonly exclusionPeriods: PersonFactsSnapshot['exclusionPeriods'];
}

export function buildRuleContext(snapshot: PersonFactsSnapshot): RuleContext {
  const prStart = findPrStartDate(snapshot);
  return {
    prStart,
    firstFiveEnd: prStart === null ? null : firstFiveYearsEndDate(prStart),
    exclusionPeriods: snapshot.exclusionPeriods,
  };
}

function evaluatePrFast(context: RuleContext, sums: SumFn, evaluationDate: IsoDate): PlanColumn {
  const { prStart, firstFiveEnd } = context;
  if (prStart === null || firstFiveEnd === null) {
    return { status: 'cannot-calculate', counts: null };
  }
  if (compareIsoDate(evaluationDate, prStart) <= 0) {
    return {
      status: 'not-applicable',
      counts: { confirmedDays: 0, unknownDays: 0, targetDays: PR_TARGET_DAYS },
    };
  }
  const isFirstFiveYears = compareIsoDate(evaluationDate, firstFiveEnd) <= 0;
  const from = toDayNumber(isFirstFiveYears ? prStart : sameDayYearsBefore(evaluationDate, 5));
  const to = toDayNumber(evaluationDate) - 1;
  const confirmed = sums('prC', from, to);
  const unknown = sums('prU', from, to);
  const remaining = isFirstFiveYears
    ? toDayNumber(firstFiveEnd) - toDayNumber(evaluationDate) + 1
    : undefined;
  const status = decide({
    confirmed,
    hasUnknown: unknown > 0,
    target: PR_TARGET_DAYS,
    bestCase: confirmed + unknown,
    ...(remaining !== undefined ? { remaining } : {}),
  });
  return {
    status,
    counts: {
      confirmedDays: confirmed,
      unknownDays: unknown,
      targetDays: PR_TARGET_DAYS,
      ...(remaining !== undefined ? { remainingDays: remaining } : {}),
    },
  };
}

function evaluateCitizenshipFast(
  context: RuleContext,
  sums: SumFn,
  evaluationDate: IsoDate,
): PlanColumn {
  const { prStart } = context;
  if (prStart === null) {
    return { status: 'cannot-calculate', counts: null };
  }
  if (compareIsoDate(evaluationDate, prStart) <= 0) {
    return {
      status: 'not-applicable',
      counts: { confirmedDays: 0, unknownDays: 0, targetDays: CITIZENSHIP_TARGET_DAYS },
    };
  }
  const windowFrom = sameDayYearsBefore(evaluationDate, 5);
  const windowTo = addDays(evaluationDate, -1);
  const from = toDayNumber(windowFrom);
  const to = toDayNumber(windowTo);
  const prHalf = sums('cPrC', from, to) * 2;
  const prUnknown = sums('cPrU', from, to);
  const pre = sums('cPreC', from, to);
  const preUnknown = sums('cPreU', from, to);
  const confirmedHalf = prHalf + Math.min(pre, CITIZENSHIP_PRE_PR_CAP_HALF_DAYS);
  const unknownDays = prUnknown + preUnknown;
  const bestCaseHalf =
    prHalf + 2 * prUnknown + Math.min(pre + preUnknown, CITIZENSHIP_PRE_PR_CAP_HALF_DAYS);
  const counts = {
    confirmedDays: confirmedHalf / 2,
    unknownDays,
    targetDays: CITIZENSHIP_TARGET_DAYS,
  };
  if (
    hasComplexExclusion(
      { exclusionPeriods: context.exclusionPeriods },
      { from: windowFrom, to: windowTo },
    )
  ) {
    return { status: 'needs-review', counts };
  }
  return {
    status: decide({
      confirmed: confirmedHalf,
      hasUnknown: unknownDays > 0,
      target: CITIZENSHIP_TARGET_HALF_DAYS,
      bestCase: bestCaseHalf,
    }),
    counts,
  };
}

/** 快路径：按规则判断顺序，只给状态和数量（与 evaluate* 在同一口径下逐项相同）。 */
export function evaluateFast(
  ruleId: RuleId,
  context: RuleContext,
  sums: SumFn,
  evaluationDate: IsoDate,
): PlanColumn {
  return ruleId === CITIZENSHIP_RULE_ID
    ? evaluateCitizenshipFast(context, sums, evaluationDate)
    : evaluatePrFast(context, sums, evaluationDate);
}

export const PLANNER_RULE_IDS: ReadonlyArray<RuleId> = [PR_RULE_ID, CITIZENSHIP_RULE_ID];
