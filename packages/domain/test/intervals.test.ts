import { describe, expect, it } from 'vitest';
import {
  addDays,
  findArchivedNewParticipants,
  findRangeOverlap,
  findStatusGaps,
  rangesOverlap,
} from '../src';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const range = (n: number, startDate: string, endDate: string | null) => ({
  id: id(n),
  startDate,
  endDate,
});

describe('区间重叠规则', () => {
  it('T1：首尾相接的同一天算重叠', () => {
    expect(
      rangesOverlap(
        { startDate: '2020-01-01', endDate: '2021-03-01' },
        { startDate: '2021-03-01', endDate: null },
      ),
    ).toBe(true);
  });

  it('T2：前一段结束于前一天，不重叠', () => {
    expect(
      rangesOverlap(
        { startDate: '2020-01-01', endDate: '2021-02-28' },
        { startDate: '2021-03-01', endDate: null },
      ),
    ).toBe(false);
  });

  it('T16：结束日期留空视为无限远', () => {
    expect(
      rangesOverlap(
        { startDate: '2025-01-01', endDate: null },
        { startDate: '2026-01-01', endDate: '2026-02-01' },
      ),
    ).toBe(true);
    expect(
      rangesOverlap(
        { startDate: '2025-01-01', endDate: null },
        { startDate: '2024-01-01', endDate: '2024-12-31' },
      ),
    ).toBe(false);
  });

  it('两段都留空结束日期时一定重叠', () => {
    expect(
      rangesOverlap(
        { startDate: '2020-01-01', endDate: null },
        { startDate: '2030-01-01', endDate: null },
      ),
    ).toBe(true);
  });

  it('findRangeOverlap 返回按开始日期排序的第一条冲突，并带回它的 id', () => {
    const existing = [range(2, '2022-01-01', '2022-12-31'), range(1, '2021-01-01', '2021-12-31')];
    const conflict = findRangeOverlap(existing, { startDate: '2021-06-01', endDate: '2022-06-01' });
    expect(conflict?.id).toBe(id(1));
  });

  it('V9：编辑时排除自身，不和自己冲突', () => {
    const existing = [range(1, '2021-01-01', '2021-12-31')];
    expect(
      findRangeOverlap(existing, { startDate: '2021-02-01', endDate: '2021-03-01' }, id(1)),
    ).toBeNull();
    expect(
      findRangeOverlap(existing, { startDate: '2021-02-01', endDate: '2021-03-01' }),
    ).not.toBeNull();
  });

  it('没有冲突时返回 null', () => {
    expect(findRangeOverlap([], { startDate: '2021-02-01', endDate: null })).toBeNull();
  });

  it('50 段首尾相接的区间：与任一段重叠才冲突，空档处不冲突', () => {
    // 每段 10 天，段间留 1 天空档，全部写死日期。
    const existing = Array.from({ length: 50 }, (_, index) => {
      const start = addDays('2020-01-01', index * 11);
      return range(index + 1, start, addDays(start, 9));
    });
    const gapDay = addDays('2020-01-01', 10);
    expect(findRangeOverlap(existing, { startDate: gapDay, endDate: gapDay })).toBeNull();
    const inside = addDays('2020-01-01', 49 * 11 + 3);
    expect(findRangeOverlap(existing, { startDate: inside, endDate: null })?.id).toBe(id(50));
    expect(
      findRangeOverlap(existing, { startDate: addDays('2020-01-01', 5), endDate: gapDay })?.id,
    ).toBe(id(1));
  });
});

describe('身份空档', () => {
  it('T5：两段之间有空档时标出，首尾相接则没有', () => {
    expect(
      findStatusGaps([
        { startDate: '2020-01-31', endDate: null },
        { startDate: '2018-01-01', endDate: '2019-12-31' },
      ]),
    ).toEqual([{ from: '2020-01-01', to: '2020-01-30' }]);
    expect(
      findStatusGaps([
        { startDate: '2018-01-01', endDate: '2019-12-31' },
        { startDate: '2020-01-01', endDate: '2020-06-30' },
      ]),
    ).toEqual([]);
  });

  it('只有一段、没有区间、前一段结束留空时没有空档', () => {
    expect(findStatusGaps([])).toEqual([]);
    expect(findStatusGaps([{ startDate: '2020-01-01', endDate: '2020-02-01' }])).toEqual([]);
    expect(
      findStatusGaps([
        { startDate: '2020-01-01', endDate: null },
        { startDate: '2025-01-01', endDate: null },
      ]),
    ).toEqual([]);
  });

  it('多个空档按顺序全部返回', () => {
    expect(
      findStatusGaps([
        { startDate: '2020-01-01', endDate: '2020-01-10' },
        { startDate: '2020-02-01', endDate: '2020-02-10' },
        { startDate: '2020-03-01', endDate: null },
      ]),
    ).toEqual([
      { from: '2020-01-11', to: '2020-01-31' },
      { from: '2020-02-11', to: '2020-02-29' },
    ]);
  });
});

describe('V10 findArchivedNewParticipants', () => {
  const mom = { profileId: id(1) };
  const dad = { profileId: id(2) };
  const kid = { profileId: id(3) };

  it('只返回本次新加入且已归档的人', () => {
    expect(findArchivedNewParticipants([mom], [mom, dad, kid], new Set([id(2)]))).toEqual([id(2)]);
  });

  it('已有的归档参与人保留，不报错（T21）', () => {
    expect(findArchivedNewParticipants([mom, dad], [mom, dad], new Set([id(2)]))).toEqual([]);
  });

  it('新建出行（原来没有参与人）时所有归档参与人都被报出，且去重', () => {
    expect(findArchivedNewParticipants([], [dad, dad], [id(2)])).toEqual([id(2)]);
  });
});
