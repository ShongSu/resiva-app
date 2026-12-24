import {
  addDays,
  compareIsoDate,
  sameDayYearsAfter,
  tripsOverlap,
  type Id,
  type IsoDate,
  type PlannedTripWithParticipations,
  type TripListItem,
} from '@resiva/domain';

/**
 * 计划标签用到的纯函数：排序、日期区间、重叠提醒和默认评估日期。
 * 不读系统时间；"今天"由调用方传入。
 */

export interface PlannedRange {
  readonly from: IsoDate;
  readonly to: IsoDate;
}

/** 一条计划的日期区间；传入人员且他在计划里时用他自己的日期，否则取全体参与人的最早离开和最晚返回。 */
export function plannedRange(item: PlannedTripWithParticipations, profileId?: Id): PlannedRange {
  const own = profileId
    ? item.participations.filter((participation) => participation.profileId === profileId)
    : [];
  const rows = own.length > 0 ? own : item.participations;
  let from = rows[0]?.plannedDepartureDate ?? '';
  let to = rows[0]?.plannedReturnDate ?? '';
  for (const row of rows) {
    if (compareIsoDate(row.plannedDepartureDate, from) < 0) from = row.plannedDepartureDate;
    if (compareIsoDate(row.plannedReturnDate, to) > 0) to = row.plannedReturnDate;
  }
  return { from, to };
}

/** 按离开日期从近到远倒序；同一天按创建时间，再按 id（functional-spec 第 4 节）。 */
export function sortPlanned(
  items: ReadonlyArray<PlannedTripWithParticipations>,
  profileId?: Id,
): PlannedTripWithParticipations[] {
  return items
    .map((item) => ({ item, from: plannedRange(item, profileId).from }))
    .sort(
      (a, b) =>
        b.from.localeCompare(a.from) ||
        a.item.plannedTrip.createdAt.localeCompare(b.item.plannedTrip.createdAt) ||
        a.item.plannedTrip.id.localeCompare(b.item.plannedTrip.id),
    )
    .map(({ item }) => item);
}

export interface OverlapFlags {
  /** 与同一个人的另一条（未转换的）计划重叠。 */
  readonly plan: boolean;
  /** 与同一个人的实际出行重叠。 */
  readonly actual: boolean;
}

/** 每条未转换的计划的重叠提醒（functional-spec 2.2）；只看"整天在外"的日子是否相交。 */
export function overlapFlags(
  planned: ReadonlyArray<PlannedTripWithParticipations>,
  actual: ReadonlyArray<TripListItem>,
): Map<Id, OverlapFlags> {
  const open = planned.filter((item) => item.plannedTrip.status === 'planned');
  const flags = new Map<Id, OverlapFlags>();
  for (const item of open) {
    let plan = false;
    let real = false;
    for (const mine of item.participations) {
      const candidate = {
        departureDate: mine.plannedDepartureDate,
        returnDate: mine.plannedReturnDate,
      };
      for (const other of open) {
        if (other.plannedTrip.id === item.plannedTrip.id) continue;
        plan ||= other.participations.some(
          (theirs) =>
            theirs.profileId === mine.profileId &&
            tripsOverlap(candidate, {
              departureDate: theirs.plannedDepartureDate,
              returnDate: theirs.plannedReturnDate,
            }),
        );
      }
      for (const trip of actual) {
        real ||= trip.participations.some(
          (theirs) => theirs.profileId === mine.profileId && tripsOverlap(candidate, theirs),
        );
      }
    }
    flags.set(item.plannedTrip.id, { plan, actual: real });
  }
  return flags;
}

export interface DefaultEvaluation {
  readonly date: IsoDate;
  /** 所选计划都已结束，按今天对比。 */
  readonly pastPlan: boolean;
}

/**
 * 默认评估日期（R5）：所选计划里最晚返回日期的后一天和今天中较晚的那个，不超过今天后五年。
 * 所选计划都在过去时就是今天，并注明"计划已结束，按今天对比"。
 */
export function defaultEvaluation(
  selected: ReadonlyArray<PlannedTripWithParticipations>,
  today: IsoDate,
): DefaultEvaluation {
  let latest: IsoDate | null = null;
  for (const item of selected) {
    const { to } = plannedRange(item);
    if (latest === null || compareIsoDate(to, latest) > 0) latest = to;
  }
  const limit = evaluationLimit(today);
  if (latest === null) return { date: today, pastPlan: false };
  const next = addDays(latest, 1);
  const date = compareIsoDate(next, today) > 0 ? next : today;
  return {
    date: compareIsoDate(date, limit) > 0 ? limit : date,
    pastPlan: compareIsoDate(latest, today) < 0,
  };
}

/** 评估日期的上限：今天后五年。 */
export function evaluationLimit(today: IsoDate): IsoDate {
  return sameDayYearsAfter(today, 5);
}
