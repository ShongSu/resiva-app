import { toDayNumber, type IsoDate } from '../calendar';
import type { Id } from '../contracts';

/**
 * 出行重叠检查（functional-spec 第 6 节，FR5.3、Q6），供存储层在写入前调用。
 * A、B 重叠：A.离开 < B.返回 且 B.离开 < A.返回；离开和返回都相同算重复。
 * A 的返回日期等于 B 的离开日期（当天回来又走）不算重叠。
 */
export interface TripDates {
  readonly id: Id;
  readonly departureDate: IsoDate;
  /** null 表示进行中（U3）。 */
  readonly returnDate: IsoDate | null;
}

export interface TripCandidate {
  readonly departureDate: IsoDate;
  readonly returnDate: IsoDate | null;
}

function returnDay(returnDate: IsoDate | null): number {
  return returnDate === null ? Number.POSITIVE_INFINITY : toDayNumber(returnDate);
}

export function tripsOverlap(a: TripCandidate, b: TripCandidate): boolean {
  const aDeparture = toDayNumber(a.departureDate);
  const bDeparture = toDayNumber(b.departureDate);
  const aReturn = returnDay(a.returnDate);
  const bReturn = returnDay(b.returnDate);
  const isDuplicate = aDeparture === bDeparture && aReturn === bReturn;
  return isDuplicate || (aDeparture < bReturn && bDeparture < aReturn);
}

/** 返回第一条冲突的出行（按离开日期），没有冲突时返回 null。编辑时用 excludeId 排除自身。 */
export function findTripOverlap(
  existing: ReadonlyArray<TripDates>,
  candidate: TripCandidate,
  excludeId?: Id,
): TripDates | null {
  const conflicts = existing
    .filter((trip) => trip.id !== excludeId && tripsOverlap(trip, candidate))
    .sort((a, b) => toDayNumber(a.departureDate) - toDayNumber(b.departureDate));
  return conflicts[0] ?? null;
}
