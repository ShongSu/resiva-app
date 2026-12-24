import { toDayNumber } from '../calendar';
import { tripsOverlap, type TripCandidate } from '../engine/overlap';

/**
 * 重叠索引（performance-design 第 2 节）：对每一行回答"有没有别的出行与它重叠"，
 * 不做两两比较，每次查询 O(log m)，建索引 O(m log m)。
 *
 * 与 `tripsOverlap` 完全等价的推导。`tripsOverlap(a, b)` 为真，当且仅当
 *   (a.离开 = b.离开 且 a.返回 = b.返回)  或  (a.离开 < b.返回 且 b.离开 < a.返回)，
 * 进行中的返回日看作正无穷。设候选 c 的离开日是 d、返回日是 r（d <= r），
 * 索引里的另一条出行 t 的离开日是 e、返回日是 f（e <= f）：
 *
 * 1. e < d：不可能是"离开和返回都相同"。c.离开 < t.返回 即 d < f；
 *    t.离开 < c.返回 即 e < r，由 e < d <= r 恒成立。所以重叠 当且仅当 f > d。
 *    因此只要"离开日早于 d 的出行里，最晚返回日 > d"就有重叠（前缀最大值）。
 * 2. e = d：重叠 当且仅当 f = r（重复），或 (d < f 且 d < r)，即 r > d 且 f > d。
 *    所以同一离开日的另一条出行里，有返回日等于 r 的，或者 r > d 且有返回日 > d 的。
 * 3. e > d：不可能"离开相同"。d < f 由 f >= e > d 恒成立；
 *    e < r 才是条件。所以重叠 当且仅当 e < r，只要下一个更晚的离开日 < r 就有重叠。
 *
 * 三种情形覆盖 e 与 d 的全部大小关系，每一种都直接来自上面的定义，所以结果与
 * 两两调用 `tripsOverlap` 相同，并且只取决于数据本身，与行的顺序、相同离开日的先后无关。
 *
 * 纯函数；不读系统日期，不修改输入。
 */

interface DepartureGroup<T> {
  readonly day: number;
  /** 这个离开日的全部出行。 */
  readonly items: T[];
  /** 返回日 -> 这个返回日的出行。 */
  readonly byReturn: Map<number, T[]>;
  /** 返回日晚于离开日的出行数，和其中最前面的两条（用来在排除自身后仍能取到一条）。 */
  afterCount: number;
  readonly afterFirst: T[];
}

export interface OverlapIndex<T extends TripCandidate> {
  /** 按离开日升序、互不相同的离开日。 */
  readonly departures: ReadonlyArray<number>;
  readonly groups: ReadonlyArray<DepartureGroup<T>>;
  /** prefixMax[i]：groups[0..i-1] 里最晚的返回日（没有时为 -Infinity）。 */
  readonly prefixMax: ReadonlyArray<number>;
  /** prefixBest[i]：取得 prefixMax[i] 的那条出行。 */
  readonly prefixBest: ReadonlyArray<T | null>;
}

function returnDay(trip: TripCandidate): number {
  return trip.returnDate === null ? Number.POSITIVE_INFINITY : toDayNumber(trip.returnDate);
}

export function buildOverlapIndex<T extends TripCandidate>(
  trips: ReadonlyArray<T>,
): OverlapIndex<T> {
  const sorted = trips
    .map((trip) => ({ trip, departure: toDayNumber(trip.departureDate) }))
    .sort((a, b) => a.departure - b.departure);
  const groups: DepartureGroup<T>[] = [];
  for (const { trip, departure } of sorted) {
    let group = groups[groups.length - 1];
    if (group === undefined || group.day !== departure) {
      group = { day: departure, items: [], byReturn: new Map(), afterCount: 0, afterFirst: [] };
      groups.push(group);
    }
    const ret = returnDay(trip);
    group.items.push(trip);
    const sameReturn = group.byReturn.get(ret);
    if (sameReturn === undefined) group.byReturn.set(ret, [trip]);
    else sameReturn.push(trip);
    if (ret > departure) {
      group.afterCount += 1;
      if (group.afterFirst.length < 2) group.afterFirst.push(trip);
    }
  }
  const prefixMax: number[] = [Number.NEGATIVE_INFINITY];
  const prefixBest: Array<T | null> = [null];
  let best = Number.NEGATIVE_INFINITY;
  let bestTrip: T | null = null;
  for (const group of groups) {
    for (const trip of group.items) {
      const ret = returnDay(trip);
      if (ret > best) {
        best = ret;
        bestTrip = trip;
      }
    }
    prefixMax.push(best);
    prefixBest.push(bestTrip);
  }
  return { departures: groups.map((group) => group.day), groups, prefixMax, prefixBest };
}

/** 第一个不小于 value 的位置（二分）。 */
function lowerBound(values: ReadonlyArray<number>, value: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((values[middle] as number) < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

function firstOther<T>(items: ReadonlyArray<T> | undefined, self: T | undefined): T | null {
  if (items === undefined) return null;
  for (const item of items) {
    if (item !== self) return item;
  }
  return null;
}

/**
 * 在索引里找一条与候选重叠的出行，没有时返回 null。
 * self：候选本身已在索引里时传入它（它的日期必须与候选相同），查询会排除这一条。
 * 找到的是"某一条"重叠的出行；多条重叠时选哪一条不作保证，也不影响 overlapsAny 的结果。
 */
export function findOverlapInIndex<T extends TripCandidate>(
  index: OverlapIndex<T>,
  candidate: TripCandidate,
  self?: T,
): T | null {
  const d = toDayNumber(candidate.departureDate);
  const r = returnDay(candidate);
  const position = lowerBound(index.departures, d);

  // 情形 1：离开日更早的出行里，最晚的返回日 > d。
  if ((index.prefixMax[position] as number) > d) {
    return index.prefixBest[position] ?? null;
  }

  // 情形 2：同一个离开日。
  let nextPosition = position;
  const same = index.groups[position];
  if (same !== undefined && same.day === d) {
    nextPosition = position + 1;
    const duplicate = firstOther(same.byReturn.get(r), self);
    if (duplicate !== null) return duplicate;
    if (r > d) {
      const later = firstOther(same.afterFirst, self);
      if (later !== null) return later;
    }
  }

  // 情形 3：下一个更晚的离开日早于 r。
  const next = index.groups[nextPosition];
  if (next !== undefined && next.day < r) {
    return next.items[0] ?? null;
  }
  return null;
}

/** 候选与索引里（除 self 以外）的任何一条出行重叠吗？与 `tripsOverlap` 两两比较的结果相同。 */
export function overlapsAny<T extends TripCandidate>(
  index: OverlapIndex<T>,
  candidate: TripCandidate,
  self?: T,
): boolean {
  const d = toDayNumber(candidate.departureDate);
  const r = returnDay(candidate);
  const position = lowerBound(index.departures, d);
  if ((index.prefixMax[position] as number) > d) return true;
  let nextPosition = position;
  const same = index.groups[position];
  if (same !== undefined && same.day === d) {
    nextPosition = position + 1;
    const selfAdjust = self === undefined ? 0 : 1;
    if ((same.byReturn.get(r)?.length ?? 0) - selfAdjust > 0) return true;
    if (r > d && same.afterCount - selfAdjust > 0) return true;
  }
  const next = index.groups[nextPosition];
  return next !== undefined && next.day < r;
}

/** 测试用的参考实现：两两调用 `tripsOverlap`。 */
export function overlapsAnyReference<T extends TripCandidate>(
  trips: ReadonlyArray<T>,
  candidate: TripCandidate,
  self?: T,
): boolean {
  return trips.some((trip) => trip !== self && tripsOverlap(trip, candidate));
}
