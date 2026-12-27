import {
  fromDayNumber,
  sameDayYearsAfter,
  toDayNumber,
  type DayNumber,
  type IsoDate,
} from '../calendar';
import {
  EvaluationInputSchema,
  err,
  ok,
  shapeIssues,
  type PersonFactsSnapshot,
  type Result,
} from '../contracts';
import { abroadIntervals, coverageIntervals } from './days';
import { IntervalCursor, type DayInterval } from './intervals';

/**
 * OAS 居住年限参考统计（OAS 居住年限参考统计的 functional-spec W1，BR2.1 到 BR4.4）。
 * 纯函数，不读系统日期（NFR7）；不进现有规则列表（ADR-001），结果也不存储（ADR-003）。
 * 这是用记录到的在加拿大的日子做的保守近似，不是官方认定。
 */

export const OAS_STAT_VERSION = '0.1.0';

/** PRD 资料 S7（Service Canada 的 OAS 资格页）和 S8（OAS 条例第 21 条）。 */
export const OAS_SOURCE_LINKS: readonly string[] = [
  'https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/eligibility.html',
  'https://laws-lois.justice.gc.ca/eng/regulations/C.R.C.%2C_c._1246/section-21.html',
];

/** 住在加拿大一般需要的年数。 */
export const OAS_TEN_YEARS = 10;
/** 住在境外一般需要的年数。 */
export const OAS_TWENTY_YEARS = 20;
/** 全额需要的年数，也是部分养老金参考比例的分母。 */
export const OAS_FORTY_YEARS = 40;
/** 整天在外超过这个天数的一次出行算长时间离境。 */
export const OAS_LONG_ABSENCE_DAYS = 183;

/** 开始计算的年龄。 */
const OAS_START_AGE = 18;

export type OasBirthdayYearOutcome =
  'counted' | 'incomplete-record' | 'long-absence' | 'in-progress';

export interface OasBirthdayYear {
  /** 从 1 开始：第 1 个生日年从 18 岁生日开始。 */
  readonly index: number;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
  /** 365 或 366。 */
  readonly lengthDays: number;
  readonly outcome: OasBirthdayYearOutcome;
}

export interface LongAbsence {
  readonly participationId: string;
  readonly departureDate: IsoDate;
  readonly returnDate: IsoDate | null;
  /** 算到截止日为止。 */
  readonly fullDaysAbroad: number;
  /** 可以为空：整次离境都在 18 岁之前时不扣任何年（审阅 R-06）。 */
  readonly chargedYearIndexes: readonly number[];
}

interface OasResultBase {
  readonly profileId: string;
  readonly evaluationDate: IsoDate;
  /** min(评估日期, knownThrough)。 */
  readonly cutoffDate: IsoDate;
  readonly statVersion: string;
  readonly sourceLinks: readonly string[];
}

export interface OasMissingBirthDateResult extends OasResultBase {
  readonly state: 'missing-birth-date';
}

export interface OasUnderEighteenResult extends OasResultBase {
  readonly state: 'under-eighteen';
  readonly eighteenthBirthday: IsoDate;
}

export interface OasComputedResult extends OasResultBase {
  readonly state: 'computed';
  readonly eighteenthBirthday: IsoDate;
  readonly countedYears: number;
  readonly yearsToTen: number;
  readonly yearsToTwenty: number;
  readonly yearsToForty: number;
  /** min(countedYears, 40)，分母固定为 40。 */
  readonly partialFortieths: number;
  /** 当前生日年里到截止日已确认在加拿大的天数；没有当前生日年时为 0。 */
  readonly currentYearConfirmedDays: number;
  readonly incompleteRecordYears: number;
  readonly longAbsenceYears: number;
  readonly years: readonly OasBirthdayYear[];
  readonly longAbsences: readonly LongAbsence[];
}

export type OasResidenceResult =
  OasMissingBirthDateResult | OasUnderEighteenResult | OasComputedResult;

export interface OasResidenceInput {
  readonly snapshot: PersonFactsSnapshot;
  readonly evaluationDate: IsoDate;
  /** 记录到哪一天（含），通常是今天的前一天。 */
  readonly knownThrough: IsoDate;
}

interface YearSpan {
  readonly index: number;
  readonly start: DayNumber;
  readonly end: DayNumber;
  readonly lengthDays: number;
}

/** 一个区间里的某一段与另一段重叠的天数。 */
function overlapDays(
  aStart: DayNumber,
  aEnd: DayNumber,
  bStart: DayNumber,
  bEnd: DayNumber,
): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart) + 1);
}

/** 第 k 个生日年：第 17+k 次生日当天到第 18+k 次生日的前一天（BR2.2）。 */
function listYears(birthDate: IsoDate, cutoff: DayNumber): YearSpan[] {
  const years: YearSpan[] = [];
  for (let index = 1; ; index += 1) {
    const start = toDayNumber(sameDayYearsAfter(birthDate, OAS_START_AGE - 1 + index));
    if (start > cutoff) break;
    const end = toDayNumber(sameDayYearsAfter(birthDate, OAS_START_AGE + index)) - 1;
    years.push({ index, start, end, lengthDays: end - start + 1 });
  }
  return years;
}

/** 整个生日年的每一天都落在同一个已确认区间里（区间已合并，所以连续覆盖只会在一个区间里）。 */
function isYearCovered(year: YearSpan, covered: ReadonlyArray<DayInterval>): boolean {
  return covered.some((interval) => interval.start <= year.start && interval.end >= year.end);
}

/**
 * 一次长时间离境扣哪些生日年（BR3.4）：超过该年实际天数一半的年都扣；
 * 一年都没超过一半时，扣天数最多的那一年，天数相同取前一年。
 */
function chargedYears(
  absenceStart: DayNumber,
  absenceEnd: DayNumber,
  years: ReadonlyArray<YearSpan>,
): number[] {
  const daysIn = years.map((year) => ({
    index: year.index,
    lengthDays: year.lengthDays,
    days: overlapDays(absenceStart, absenceEnd, year.start, year.end),
  }));
  const majority = daysIn.filter((entry) => entry.days * 2 > entry.lengthDays);
  if (majority.length > 0) {
    return majority.map((entry) => entry.index);
  }
  let best: { index: number; days: number } | null = null;
  for (const entry of daysIn) {
    // 严格大于：天数相同时保留前面（较小）的年。
    if (entry.days > 0 && (best === null || entry.days > best.days)) {
      best = { index: entry.index, days: entry.days };
    }
  }
  return best === null ? [] : [best.index];
}

/** 当前生日年里在已确认覆盖内、且不是整天在外的天数（BR4.3）。 */
function countConfirmedDays(snapshot: PersonFactsSnapshot, from: DayNumber, to: DayNumber): number {
  const covered = new IntervalCursor(coverageIntervals(snapshot));
  const abroad = new IntervalCursor(abroadIntervals(snapshot));
  let confirmed = 0;
  for (let day = from; day <= to; day += 1) {
    // 两个指针都要前进，所以先分别求值。
    const isCovered = covered.contains(day);
    const isAbroad = abroad.contains(day);
    if (isCovered && !isAbroad) confirmed += 1;
  }
  return confirmed;
}

/** 计算一个人在某个评估日期的 OAS 居住年数参考结果。输入不合法时返回失败结果，不抛出。 */
export function evaluateOasResidence(input: OasResidenceInput): Result<OasResidenceResult> {
  const parsed = EvaluationInputSchema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION_FAILED', shapeIssues(parsed.error, input));
  }
  const { snapshot, evaluationDate, knownThrough } = input;
  const cutoff = Math.min(toDayNumber(evaluationDate), toDayNumber(knownThrough));
  const base: OasResultBase = {
    profileId: snapshot.profile.id,
    evaluationDate,
    cutoffDate: fromDayNumber(cutoff),
    statVersion: OAS_STAT_VERSION,
    sourceLinks: [...OAS_SOURCE_LINKS],
  };

  const birthDate = snapshot.profile.birthDate;
  if (birthDate === undefined) {
    return ok({ ...base, state: 'missing-birth-date' });
  }
  const eighteenthBirthday = sameDayYearsAfter(birthDate, OAS_START_AGE);
  if (toDayNumber(eighteenthBirthday) > cutoff) {
    return ok({ ...base, state: 'under-eighteen', eighteenthBirthday });
  }

  const spans = listYears(birthDate, cutoff);
  const covered = coverageIntervals(snapshot);

  // 长时间离境：按参与记录逐条处理，不合并（BR3.2）。整天在外的日子是离开日之后到返回日之前，
  // 进行中或返回日晚于截止日的算到截止日。
  const longAbsences: LongAbsence[] = [];
  for (const participation of snapshot.participations) {
    const start = toDayNumber(participation.departureDate) + 1;
    const end =
      participation.returnDate === null
        ? cutoff
        : Math.min(toDayNumber(participation.returnDate) - 1, cutoff);
    const fullDaysAbroad = Math.max(0, end - start + 1);
    if (fullDaysAbroad > OAS_LONG_ABSENCE_DAYS) {
      longAbsences.push({
        participationId: participation.participationId,
        departureDate: participation.departureDate,
        returnDate: participation.returnDate,
        fullDaysAbroad,
        chargedYearIndexes: chargedYears(start, end, spans),
      });
    }
  }
  const chargedIndexes = new Set(longAbsences.flatMap((absence) => absence.chargedYearIndexes));

  const years: OasBirthdayYear[] = spans.map((span) => {
    let outcome: OasBirthdayYearOutcome;
    if (span.end > cutoff) {
      outcome = 'in-progress';
    } else if (chargedIndexes.has(span.index)) {
      outcome = 'long-absence';
    } else if (!isYearCovered(span, covered)) {
      outcome = 'incomplete-record';
    } else {
      outcome = 'counted';
    }
    return {
      index: span.index,
      startDate: fromDayNumber(span.start),
      endDate: fromDayNumber(span.end),
      lengthDays: span.lengthDays,
      outcome,
    };
  });

  const countOf = (outcome: OasBirthdayYearOutcome): number =>
    years.filter((year) => year.outcome === outcome).length;
  const countedYears = countOf('counted');
  const current = spans.find((span) => span.end > cutoff);

  return ok({
    ...base,
    state: 'computed',
    eighteenthBirthday,
    countedYears,
    yearsToTen: Math.max(0, OAS_TEN_YEARS - countedYears),
    yearsToTwenty: Math.max(0, OAS_TWENTY_YEARS - countedYears),
    yearsToForty: Math.max(0, OAS_FORTY_YEARS - countedYears),
    partialFortieths: Math.min(countedYears, OAS_FORTY_YEARS),
    currentYearConfirmedDays:
      current === undefined ? 0 : countConfirmedDays(snapshot, current.start, cutoff),
    incompleteRecordYears: countOf('incomplete-record'),
    longAbsenceYears: countOf('long-absence'),
    years,
    longAbsences,
  });
}
