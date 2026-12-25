import { compareIsoDate, type IsoDate } from '../calendar';
import type {
  CoveragePeriod,
  DateRange,
  ExclusionPeriod,
  Id,
  PersonFactsSnapshot,
  RuleEvaluation,
  RuleException,
  StatusPeriod,
  Trip,
} from '../contracts';

/**
 * 打印报告的事实清单（functional-spec 第 8 节，R11、R12）。纯函数：只筛选和排序，
 * 不重新判断规则，不读系统日期。规则结果由调用方（CalculationProvider.computeReport）算好后传入。
 */

/** 报告里的规则：与总览的 PR、入籍两张卡对应。 */
export type ReportRule = 'pr' | 'citizenship';

export interface ReportRuleResult {
  readonly rule: ReportRule;
  readonly result: RuleEvaluation;
}

/** 报告里的一次实际出行（只含这个人的参与记录；目的地、目的和备注来自出行本身）。 */
export interface ReportTripRow {
  readonly tripId: Id;
  readonly departureDate: IsoDate;
  /** 进行中为 null。 */
  readonly returnDate: IsoDate | null;
  readonly destinations: ReadonlyArray<string>;
  readonly purpose?: string;
  readonly notes?: string;
}

export interface ReportFacts {
  readonly nickname: string;
  readonly trackingStartDate: IsoDate;
  readonly statusPeriods: ReadonlyArray<StatusPeriod>;
  readonly coveragePeriods: ReadonlyArray<CoveragePeriod>;
  readonly ruleExceptions: ReadonlyArray<RuleException>;
  readonly exclusionPeriods: ReadonlyArray<ExclusionPeriod>;
  /** 所选规则窗口的并集（最早的开始到最晚的结束）；没有任何规则结果时为 null。 */
  readonly dateRange: DateRange | null;
  /** 与 dateRange 有交集的实际出行，按离开、返回日期排序；dateRange 为 null 时为空。 */
  readonly trips: ReadonlyArray<ReportTripRow>;
  /** 任一条所选规则的结果为 needs-review（"需要确认"）：每页印"未完成"（AC6.3.1）。 */
  readonly incomplete: boolean;
}

function byStart<T extends { readonly startDate: IsoDate }>(rows: ReadonlyArray<T>): T[] {
  return [...rows].sort((a, b) => compareIsoDate(a.startDate, b.startDate));
}

/** 规则窗口的并集：最早的 from 到最晚的 to。 */
function unionOfWindows(results: ReadonlyArray<ReportRuleResult>): DateRange | null {
  let from: IsoDate | null = null;
  let to: IsoDate | null = null;
  for (const { result } of results) {
    if (from === null || compareIsoDate(result.window.from, from) < 0) from = result.window.from;
    if (to === null || compareIsoDate(result.window.to, to) > 0) to = result.window.to;
  }
  return from === null || to === null ? null : { from, to };
}

/**
 * @param snapshot 与总览相同的计算输入快照（只含实际出行，不含计划）
 * @param results 所选规则的结果
 * @param trips 这个人出行的详情（目的地、目的、备注）；快照里没有，缺少时对应项为空
 */
export function buildReportFacts(
  snapshot: PersonFactsSnapshot,
  results: ReadonlyArray<ReportRuleResult>,
  trips: ReadonlyArray<Trip> = [],
): ReportFacts {
  const dateRange = unionOfWindows(results);
  const tripsById = new Map<Id, Trip>();
  for (const trip of trips) tripsById.set(trip.id, trip);

  const rows: ReportTripRow[] = [];
  if (dateRange !== null) {
    for (const participation of snapshot.participations) {
      const departsInTime = compareIsoDate(participation.departureDate, dateRange.to) <= 0;
      const returnsInTime =
        participation.returnDate === null ||
        compareIsoDate(participation.returnDate, dateRange.from) >= 0;
      if (!departsInTime || !returnsInTime) continue;
      const detail = tripsById.get(participation.tripId);
      rows.push({
        tripId: participation.tripId,
        departureDate: participation.departureDate,
        returnDate: participation.returnDate,
        destinations: detail?.destinations ?? [],
        ...(detail?.purpose === undefined ? {} : { purpose: detail.purpose }),
        ...(detail?.notes === undefined ? {} : { notes: detail.notes }),
      });
    }
    rows.sort(
      (a, b) =>
        compareIsoDate(a.departureDate, b.departureDate) ||
        (a.returnDate === null ? 1 : 0) - (b.returnDate === null ? 1 : 0) ||
        (a.returnDate !== null && b.returnDate !== null
          ? compareIsoDate(a.returnDate, b.returnDate)
          : 0),
    );
  }

  return {
    nickname: snapshot.profile.nickname,
    trackingStartDate: snapshot.profile.trackingStartDate,
    statusPeriods: byStart(snapshot.statusPeriods),
    coveragePeriods: byStart(snapshot.coveragePeriods),
    ruleExceptions: byStart(snapshot.ruleExceptions),
    exclusionPeriods: byStart(snapshot.exclusionPeriods),
    dateRange,
    trips: rows,
    incomplete: results.some(({ result }) => result.status === 'needs-review'),
  };
}
