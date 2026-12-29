import type { PersonFactsSnapshot } from '@resiva/domain';
import { buildSnapshot } from './builders';
import { epochDayToIso, isoToEpochDay } from './dates';
import { fixtureId } from './ids';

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

/** 申请行的形状（备份里的一行，与 `ApplicationSchema` 一致；这里只依赖字符串和数字）。 */
export interface ScaleApplicationRow {
  readonly id: string;
  readonly profileId: string;
  readonly kind: 'pr' | 'citizenship' | 'other';
  readonly otherName?: string;
  readonly status: 'in-progress';
  readonly endDate: null;
  readonly steps: ReadonlyArray<{
    readonly presetKey?: string;
    readonly customName?: string;
    readonly date: string;
    readonly position: number;
  }>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ScaleApplicationsOptions {
  /** 申请的人（profileId）。 */
  readonly profileIds: ReadonlyArray<string>;
  /** 每人几个申请（类型依次为 pr、citizenship、other，之后全是 other）。 */
  readonly perPerson: number;
  /** 每个申请几个步骤（预设步骤先用，其余为自定义步骤）。 */
  readonly stepsPerApplication: number;
  /** 最晚的步骤日期（不晚于今天）。 */
  readonly lastStepDate: string;
  /** id 序号的起点，避免与别的夹具 id 重复。 */
  readonly idBase: number;
}

const APPLICATION_STAMP = '2026-01-01T00:00:00.000Z';
const PRESET_KEYS = {
  pr: ['submitted', 'biometrics', 'medical', 'background', 'ppr', 'copr', 'landing'],
  citizenship: ['submitted', 'test', 'interview', 'oath'],
  other: [],
} as const;

/**
 * 生成规模测试用的申请行：每个申请都在进行中，步骤日期每步隔 3 天，最后一步在 `lastStepDate`。
 * 同人同类型只有一个进行中（"其他"按名称不同），所以直接符合保存时的校验。
 * PR 申请的步骤不含"登陆"（登陆是结束申请的信号，进行中的申请不放它）。
 */
export function generateScaleApplications(
  options: ScaleApplicationsOptions,
): ScaleApplicationRow[] {
  const rows: ScaleApplicationRow[] = [];
  const last = isoToEpochDay(options.lastStepDate);
  options.profileIds.forEach((profileId, p) => {
    for (let a = 0; a < options.perPerson; a += 1) {
      const kind = a === 0 ? 'pr' : a === 1 ? 'citizenship' : 'other';
      const presets = PRESET_KEYS[kind].filter((key) => key !== 'landing');
      const first = last - 3 * (options.stepsPerApplication - 1);
      const steps = Array.from({ length: options.stepsPerApplication }, (_unused, position) => {
        const date = epochDayToIso(first + 3 * position);
        const preset = presets[position];
        return preset !== undefined
          ? { presetKey: preset, date, position }
          : { customName: `Test step ${position + 1}`, date, position };
      });
      rows.push({
        id: fixtureId(options.idBase + p * 1000 + a),
        profileId,
        kind,
        ...(kind === 'other' ? { otherName: `Test application ${a + 1}` } : {}),
        status: 'in-progress',
        endDate: null,
        steps,
        createdAt: APPLICATION_STAMP,
        updatedAt: APPLICATION_STAMP,
      });
    }
  });
  return rows;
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
