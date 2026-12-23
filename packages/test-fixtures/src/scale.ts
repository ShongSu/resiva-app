import type { PersonFactsSnapshot } from '@resiva/domain';
import { buildSnapshot } from './builders';
import { epochDayToIso, isoToEpochDay } from './dates';

/** mulberry32：固定种子的确定性伪随机数（performance-design 5）。 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ScaleOptions {
  readonly seed: number;
  readonly tripCount: number;
  readonly years: number;
  readonly startDate: string;
}

export interface ScaleFixture {
  readonly snapshot: PersonFactsSnapshot;
  /** 数据覆盖的最后一天。 */
  readonly endDate: string;
}

function randomInt(random: () => number, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

/**
 * 生成 1 个虚构人员的规模数据：不重叠的出行（允许"当天回来又走"和当天往返），
 * 两段 PR 身份（中间有空档）和两段覆盖区间（中间有未知空档、一段未声明完整）。
 */
export function generateScaleFixture(options: ScaleOptions): ScaleFixture {
  const random = createSeededRandom(options.seed);
  const start = isoToEpochDay(options.startDate);
  const end = start + Math.round(options.years * 365.25) - 1;
  const trips: Array<readonly [string, string]> = [];
  let cursor = start + 3;
  while (trips.length < options.tripCount) {
    const departure = cursor + randomInt(random, 0, 2);
    const returnDay = departure + randomInt(random, 0, 3);
    if (returnDay > end) {
      throw new RangeError('SCALE_FIXTURE_DOES_NOT_FIT');
    }
    trips.push([epochDayToIso(departure), epochDayToIso(returnDay)]);
    cursor = returnDay;
  }
  const quarter = Math.floor((end - start) / 4);
  const snapshot = buildSnapshot({
    profile: { nickname: 'Test Kid', trackingStartDate: options.startDate },
    pr: [
      { start: epochDayToIso(start + 10), end: epochDayToIso(start + quarter * 2) },
      { start: epochDayToIso(start + quarter * 2 + 40) },
    ],
    coverage: [
      { start: options.startDate, end: epochDayToIso(start + quarter) },
      { start: epochDayToIso(start + quarter + 30), end: epochDayToIso(start + quarter * 3) },
      { start: epochDayToIso(start + quarter * 3 + 1), attested: false },
      { start: epochDayToIso(start + quarter * 3 + 20) },
    ],
    trips,
  });
  return { snapshot, endDate: epochDayToIso(end) };
}
