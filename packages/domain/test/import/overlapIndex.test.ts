import { describe, expect, it } from 'vitest';
import { createSeededRandom, shiftIso } from '@resiva/test-fixtures';
import {
  buildOverlapIndex,
  findOverlapInIndex,
  overlapsAny,
  tripsOverlap,
  type TripCandidate,
} from '../../src';
import { overlapsAnyReference } from '../../src/import/overlapIndex';
import { randomInt, shuffled } from './importHelpers';

const trip = (departureDate: string, returnDate: string | null): TripCandidate => ({
  departureDate,
  returnDate,
});

/** 对每一条出行（自己排除在外）比较索引和两两比较的参考实现。 */
function compareAll(trips: ReadonlyArray<TripCandidate>): boolean[] {
  const index = buildOverlapIndex(trips);
  return trips.map((candidate) => {
    const fast = overlapsAny(index, candidate, candidate);
    const reference = overlapsAnyReference(trips, candidate, candidate);
    expect(fast, JSON.stringify({ candidate, trips })).toBe(reference);
    const found = findOverlapInIndex(index, candidate, candidate);
    expect(found !== null, JSON.stringify({ candidate, trips })).toBe(reference);
    if (found !== null) {
      expect(found).not.toBe(candidate);
      expect(tripsOverlap(found, candidate)).toBe(true);
    }
    return fast;
  });
}

describe('overlap index: fixed boundary cases (equivalence with tripsOverlap)', () => {
  it('R3 a same-day round trip next to a longer trip on the same day does not overlap', () => {
    // 5/10 到 5/10 与 5/10 到 5/15：tripsOverlap 为假（当天往返不占用整天）。
    expect(
      compareAll([trip('2026-05-10', '2026-05-10'), trip('2026-05-10', '2026-05-15')]),
    ).toEqual([false, false]);
  });

  it('R3 a same-day round trip inside a longer trip overlaps it', () => {
    expect(
      compareAll([trip('2026-05-12', '2026-05-12'), trip('2026-05-10', '2026-05-15')]),
    ).toEqual([true, true]);
  });

  it('R3 same departure day with different return days overlap', () => {
    expect(
      compareAll([trip('2026-05-10', '2026-05-12'), trip('2026-05-10', '2026-05-20')]),
    ).toEqual([true, true]);
  });

  it('R3 a return day equal to another departure day does not overlap', () => {
    expect(
      compareAll([trip('2026-05-01', '2026-05-10'), trip('2026-05-10', '2026-05-20')]),
    ).toEqual([false, false]);
  });

  it('R3 identical trips overlap (duplicate), including identical same-day round trips', () => {
    expect(
      compareAll([trip('2026-05-01', '2026-05-10'), trip('2026-05-01', '2026-05-10')]),
    ).toEqual([true, true]);
    expect(
      compareAll([trip('2026-05-01', '2026-05-01'), trip('2026-05-01', '2026-05-01')]),
    ).toEqual([true, true]);
  });

  it('R3 two ongoing trips overlap, whatever the departure days', () => {
    expect(compareAll([trip('2026-05-01', null), trip('2026-05-20', null)])).toEqual([true, true]);
    expect(compareAll([trip('2026-05-01', null), trip('2026-05-01', null)])).toEqual([true, true]);
  });

  it('R3 an ongoing trip and a finished trip overlap only when the finished one ends after the ongoing departure', () => {
    expect(compareAll([trip('2026-05-10', null), trip('2026-05-01', '2026-05-10')])).toEqual([
      false,
      false,
    ]);
    expect(compareAll([trip('2026-05-10', null), trip('2026-05-01', '2026-05-11')])).toEqual([
      true,
      true,
    ]);
    expect(compareAll([trip('2026-05-10', null), trip('2026-05-20', '2026-05-25')])).toEqual([
      true,
      true,
    ]);
  });

  it('R3 the relation is not transitive: A-B and B-C overlap while A-C do not, and a lone same-day trip stays free', () => {
    const a = trip('2026-05-01', '2026-05-10');
    const b = trip('2026-05-08', '2026-05-15');
    const c = trip('2026-05-12', '2026-05-20');
    const d = trip('2026-06-01', '2026-06-01');
    expect(compareAll([a, b, c, d])).toEqual([true, true, true, false]);
    // 候选不在索引里时不传 self：A 和 C 之间本身不重叠，但都与 B 重叠。
    const index = buildOverlapIndex([a, c]);
    expect(overlapsAny(index, a, a)).toBe(false);
    expect(overlapsAny(index, b)).toBe(true);
  });

  it('R3 an empty index and a candidate before or after everything never overlap', () => {
    expect(overlapsAny(buildOverlapIndex([]), trip('2026-05-01', '2026-05-02'))).toBe(false);
    expect(findOverlapInIndex(buildOverlapIndex([]), trip('2026-05-01', null))).toBeNull();
    const index = buildOverlapIndex([trip('2026-05-10', '2026-05-12')]);
    expect(overlapsAny(index, trip('2026-01-01', '2026-01-05'))).toBe(false);
    expect(overlapsAny(index, trip('2026-09-01', '2026-09-05'))).toBe(false);
  });

  it('building the index does not change the input order or its trips', () => {
    const trips = Object.freeze([
      Object.freeze(trip('2026-05-20', '2026-05-25')),
      Object.freeze(trip('2026-05-01', '2026-05-05')),
    ]);
    const index = buildOverlapIndex(trips);
    expect(trips.map((item) => item.departureDate)).toEqual(['2026-05-20', '2026-05-01']);
    expect(index.departures).toHaveLength(2);
    expect(index.departures[0]).toBeLessThan(index.departures[1] as number);
  });
});

describe('overlap index: randomized comparison with the pairwise reference', () => {
  const BASE = '2026-01-01';
  const SPAN = 10;

  function randomTrip(random: () => number): TripCandidate {
    const departure = randomInt(random, 0, SPAN);
    const ongoing = random() < 0.12;
    const returnOffset = departure + randomInt(random, 0, SPAN - departure);
    return trip(shiftIso(BASE, departure), ongoing ? null : shiftIso(BASE, returnOffset));
  }

  it('R3 200 random sets over a 10-day range give the same answer per row as the pairwise reference (seed 20260601)', () => {
    const seed = 20260601;
    const random = createSeededRandom(seed);
    let overlappingRows = 0;
    let freeRows = 0;
    for (let round = 0; round < 200; round += 1) {
      const count = randomInt(random, 1, 9);
      const trips = Array.from({ length: count }, () => randomTrip(random));
      for (const result of compareAll(trips)) {
        if (result) overlappingRows += 1;
        else freeRows += 1;
      }
    }
    // 范围只有 10 天，两种结果都要经常出现，否则这组随机数据没有测到东西。
    expect(overlappingRows).toBeGreaterThan(300);
    expect(freeRows).toBeGreaterThan(100);
  });

  it('R3 shuffling each set gives the same answer for every trip (seed 77)', () => {
    const seed = 77;
    const random = createSeededRandom(seed);
    for (let round = 0; round < 200; round += 1) {
      const count = randomInt(random, 2, 9);
      const trips = Array.from({ length: count }, () => randomTrip(random));
      const before = compareAll(trips);
      const order = shuffled(
        trips.map((_, position) => position),
        random,
      );
      const mixed = order.map((position) => trips[position] as TripCandidate);
      const after = compareAll(mixed);
      order.forEach((position, newPosition) => {
        expect(after[newPosition], `seed=${seed} round=${round}`).toBe(before[position]);
      });
    }
  });

  it('R3 random external candidates (not in the index) match the reference too (seed 4242)', () => {
    const seed = 4242;
    const random = createSeededRandom(seed);
    for (let round = 0; round < 200; round += 1) {
      const trips = Array.from({ length: randomInt(random, 0, 9) }, () => randomTrip(random));
      const index = buildOverlapIndex(trips);
      for (let probe = 0; probe < 10; probe += 1) {
        const candidate = randomTrip(random);
        const reference = overlapsAnyReference(trips, candidate);
        const detail = `seed=${seed} round=${round} ${JSON.stringify({ candidate, trips })}`;
        expect(overlapsAny(index, candidate), detail).toBe(reference);
        const found = findOverlapInIndex(index, candidate);
        expect(found !== null, detail).toBe(reference);
        if (found !== null) expect(tripsOverlap(found, candidate), detail).toBe(true);
      }
    }
  });

  it('R3 sets with many identical and same-day trips (the hard cases) match the reference (seed 9)', () => {
    const seed = 9;
    const random = createSeededRandom(seed);
    for (let round = 0; round < 200; round += 1) {
      const pool = [
        trip('2026-01-03', '2026-01-03'),
        trip('2026-01-03', '2026-01-06'),
        trip('2026-01-03', null),
      ];
      const trips = Array.from({ length: randomInt(random, 1, 6) }, () =>
        random() < 0.7 ? (pool[randomInt(random, 0, 2)] as TripCandidate) : randomTrip(random),
      ).map((item) => ({ ...item }));
      compareAll(trips);
    }
  });
});
