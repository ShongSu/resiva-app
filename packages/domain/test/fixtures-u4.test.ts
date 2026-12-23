import { describe, expect, it } from 'vitest';
import {
  CITIZENSHIP_GOLDEN_CASES,
  FAMILY_COVERAGE_END,
  FAMILY_PER_PERSON,
  buildFamily,
  isoToEpochDay,
} from '@resiva/test-fixtures';
import { PersonFactsSnapshotSchema, isManualReview } from '../src';
import { evalCit } from './helpers';

/** 夹具本身的正确性（U4 代码生成计划 Step 6）。 */
type Range = readonly [number, number];

function ranges(items: ReadonlyArray<{ startDate: string; endDate: string | null }>): Range[] {
  return items.map((item) => [
    isoToEpochDay(item.startDate),
    item.endDate === null ? Number.POSITIVE_INFINITY : isoToEpochDay(item.endDate),
  ]);
}

function overlaps(list: Range[]): boolean {
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  return sorted.some((range, index) => index > 0 && range[0] <= sorted[index - 1]![1]);
}

describe('buildFamily', () => {
  it('每人的数量固定，且通过快照结构校验', () => {
    const { snapshots } = buildFamily(3);
    expect(snapshots).toHaveLength(3);
    for (const snapshot of snapshots) {
      expect(PersonFactsSnapshotSchema.safeParse(snapshot).success).toBe(true);
      expect(snapshot.participations).toHaveLength(FAMILY_PER_PERSON.trips);
      expect(snapshot.statusPeriods).toHaveLength(FAMILY_PER_PERSON.statusPeriods);
      expect(snapshot.ruleExceptions).toHaveLength(FAMILY_PER_PERSON.ruleExceptions);
      expect(snapshot.exclusionPeriods).toHaveLength(FAMILY_PER_PERSON.exclusionPeriods);
      expect(snapshot.documents).toHaveLength(FAMILY_PER_PERSON.documents);
    }
  });

  it('同一个 n 得到完全相同的数据，且都是虚构人物', () => {
    expect(buildFamily(2)).toEqual(buildFamily(2));
    for (const snapshot of buildFamily(5).snapshots) {
      expect(snapshot.profile.nickname).toMatch(/^Test Person \d+$/);
    }
  });

  it('每人的出行、身份、例外和排除期都互不重叠，且在记录覆盖区间之内', () => {
    const end = isoToEpochDay(FAMILY_COVERAGE_END);
    for (const snapshot of buildFamily(2).snapshots) {
      const trips = snapshot.participations.map(
        (trip) => [isoToEpochDay(trip.departureDate), isoToEpochDay(trip.returnDate!)] as Range,
      );
      expect(overlaps(trips)).toBe(false);
      expect(trips.every((range) => range[1] <= end)).toBe(true);
      expect(overlaps(ranges(snapshot.statusPeriods))).toBe(false);
      expect(overlaps(ranges(snapshot.ruleExceptions))).toBe(false);
      expect(overlaps(ranges(snapshot.exclusionPeriods))).toBe(false);
    }
  });

  it('全家范围内所有 id 不重复', () => {
    const ids = buildFamily(4).snapshots.flatMap((snapshot) => [
      snapshot.profile.id,
      ...snapshot.participations.flatMap((item) => [item.tripId, item.participationId]),
      ...snapshot.statusPeriods.map((item) => item.id),
      ...snapshot.ruleExceptions.map((item) => item.id),
      ...snapshot.exclusionPeriods.map((item) => item.id),
      ...snapshot.documents.map((item) => item.id),
      ...snapshot.coveragePeriods.map((item) => item.id),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('人数不合法时抛出 RangeError', () => {
    for (const n of [0, -1, 1.5, 51]) {
      expect(() => buildFamily(n)).toThrow(RangeError);
    }
  });

  it('一个人的数据可以被入籍引擎正常计算', () => {
    const { snapshots } = buildFamily(1);
    const result = evalCit(snapshots[0]!, '2026-06-01');
    expect(result.counts).not.toBeNull();
    expect(result.status).not.toBe('cannot-calculate');
  });
});

describe('入籍黄金场景夹具', () => {
  it.each(CITIZENSHIP_GOLDEN_CASES.map((item) => [item.id, item] as const))(
    '%s 的快照合法，引擎结果符合期望',
    (_id, golden) => {
      expect(PersonFactsSnapshotSchema.safeParse(golden.snapshot).success).toBe(true);
      const result = evalCit(golden.snapshot, golden.evaluationDate);
      expect(result.status).toBe(golden.expected.status);
      expect(result.counts?.confirmedDays).toBe(golden.expected.confirmedDays);
      expect(result.counts?.unknownDays).toBe(golden.expected.unknownDays);
      if (golden.expected.excludedDays !== undefined) {
        expect(result.counts?.citizenship?.excludedDays).toBe(golden.expected.excludedDays);
      }
      expect(isManualReview(result)).toBe(golden.expected.manualReview === true);
    },
  );

  it('场景编号不重复', () => {
    const ids = CITIZENSHIP_GOLDEN_CASES.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
