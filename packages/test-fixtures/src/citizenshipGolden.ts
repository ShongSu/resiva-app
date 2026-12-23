import type { ExclusionType, PersonFactsSnapshot, StatusType } from '@resiva/domain';
import { buildSnapshot } from './builders';
import { fixtureId } from './ids';

/**
 * 入籍黄金场景（functional-spec 第 12 节）。全部是虚构人物，日期写死。
 * expected 的天数是"已确认天数"（可含 .5）；状态用引擎的状态名。
 */
export interface CitizenshipGoldenCase {
  readonly id: string;
  readonly description: string;
  readonly snapshot: PersonFactsSnapshot;
  /** 签字日（评估日）。 */
  readonly evaluationDate: string;
  readonly expected: {
    readonly status: string;
    readonly confirmedDays: number;
    readonly unknownDays: number;
    readonly excludedDays?: number;
    /** 只有 COMPLEX_CASE 一项缺失信息。 */
    readonly manualReview?: boolean;
  };
}

interface Extra {
  readonly statuses?: ReadonlyArray<{
    readonly type: StatusType;
    readonly start: string;
    readonly end: string | null;
  }>;
  readonly exclusions?: ReadonlyArray<{
    readonly type: ExclusionType;
    readonly start: string;
    readonly end: string | null;
  }>;
}

/** 在 buildSnapshot 的基础上追加临时身份和排除期。 */
function build(spec: Parameters<typeof buildSnapshot>[0], extra: Extra = {}): PersonFactsSnapshot {
  const base = buildSnapshot(spec);
  let sequence = 900;
  const nextId = () => fixtureId((sequence += 1));
  return {
    ...base,
    statusPeriods: [
      ...base.statusPeriods,
      ...(extra.statuses ?? []).map((status) => ({
        id: nextId(),
        profileId: base.profile.id,
        country: 'CA' as const,
        statusType: status.type,
        startDate: status.start,
        endDate: status.end,
      })),
    ],
    exclusionPeriods: (extra.exclusions ?? []).map((period) => ({
      id: nextId(),
      profileId: base.profile.id,
      ruleId: 'CA_CITIZENSHIP_PRESENCE' as const,
      exclusionType: period.type,
      startDate: period.start,
      endDate: period.end,
      reviewState: 'unverified' as const,
    })),
  };
}

const SIGNING_DAY = '2026-06-01';
const FULL_COVERAGE = [{ start: '2021-01-01' }];

/** T1 的基础：PR 从 2024-06-01 起（窗口内 730 天），之前是 2022-06-01 起的临时工作身份。 */
function tOneBase(extra: Extra = {}, preType: StatusType = 'temporary-worker') {
  return build(
    {
      profile: { nickname: 'Test Mom', trackingStartDate: '2021-01-01' },
      pr: [{ start: '2024-06-01' }],
      coverage: FULL_COVERAGE,
    },
    { statuses: [{ type: preType, start: '2022-06-01', end: '2024-05-31' }], ...extra },
  );
}

export const CITIZENSHIP_GOLDEN_CASES: ReadonlyArray<CitizenshipGoldenCase> = [
  {
    id: 'T1',
    description: 'PR 期间 730 天 + PR 之前的临时身份封顶 365 天 = 1,095，达标',
    snapshot: tOneBase(),
    evaluationDate: SIGNING_DAY,
    expected: { status: 'met', confirmedDays: 1095, unknownDays: 0 },
  },
  {
    id: 'T2',
    description: 'PR 期间 729 天，PR 之前 1,000 天以上封顶 365，合计 1,094，低于目标',
    snapshot: build(
      {
        profile: { nickname: 'Test Dad', trackingStartDate: '2021-01-01' },
        pr: [{ start: '2024-06-02' }],
        coverage: FULL_COVERAGE,
      },
      { statuses: [{ type: 'temporary-worker', start: '2021-06-01', end: '2024-06-01' }] },
    ),
    evaluationDate: SIGNING_DAY,
    expected: { status: 'below-target', confirmedDays: 1094, unknownDays: 0 },
  },
  {
    id: 'T3-before',
    description: '签字日提前一天：签字日不计入，PR 期间只有 729 天，合计 1,094，低于目标',
    snapshot: tOneBase(),
    evaluationDate: '2026-05-31',
    expected: { status: 'below-target', confirmedDays: 1094, unknownDays: 0 },
  },
  {
    id: 'T4',
    description: '类别为"其他"的排除期：需要人工确认，不给结论',
    snapshot: tOneBase({
      exclusions: [{ type: 'other', start: '2025-01-01', end: '2025-01-10' }],
    }),
    evaluationDate: SIGNING_DAY,
    expected: { status: 'needs-review', confirmedDays: 1085, unknownDays: 0, manualReview: true },
  },
  {
    id: 'T5',
    description: 'PR 期间一段 40 天的排除期：入籍天数扣除 40',
    snapshot: tOneBase({
      exclusions: [{ type: 'incarceration', start: '2025-01-01', end: '2025-02-09' }],
    }),
    evaluationDate: SIGNING_DAY,
    expected: { status: 'below-target', confirmedDays: 1055, unknownDays: 0, excludedDays: 40 },
  },
  {
    id: 'T9',
    description: 'PR 期间有 60 天未知，已确认 1,035，最好情况 1,095：需要确认',
    snapshot: build(
      {
        profile: { nickname: 'Test Kid', trackingStartDate: '2021-01-01' },
        pr: [{ start: '2024-06-01' }],
        coverage: [{ start: '2021-01-01', end: '2025-01-31' }, { start: '2025-04-02' }],
      },
      { statuses: [{ type: 'temporary-worker', start: '2022-06-01', end: '2024-05-31' }] },
    ),
    evaluationDate: SIGNING_DAY,
    expected: { status: 'needs-review', confirmedDays: 1035, unknownDays: 60 },
  },
  {
    id: 'T10',
    description: '已确认远超目标，另有 60 天未知：已达标（含未确认日期）',
    snapshot: build({
      profile: { nickname: 'Test Mom', trackingStartDate: '2020-01-01' },
      pr: [{ start: '2020-01-01' }],
      coverage: [{ start: '2020-01-01', end: '2023-12-31' }, { start: '2024-03-01' }],
    }),
    evaluationDate: SIGNING_DAY,
    expected: { status: 'met-with-unconfirmed', confirmedDays: 1766, unknownDays: 60 },
  },
  {
    id: 'T11',
    description: '最好情况也不到目标：低于目标',
    snapshot: build({
      profile: { nickname: 'Test Dad', trackingStartDate: '2021-01-01' },
      pr: [{ start: '2025-01-01' }],
      coverage: [{ start: '2021-01-01', end: '2025-02-28' }, { start: '2025-04-30' }],
    }),
    evaluationDate: SIGNING_DAY,
    expected: { status: 'below-target', confirmedDays: 456, unknownDays: 60 },
  },
  {
    id: 'T25',
    description: '受保护人身份按普通的临时身份计，结果与 T1 相同',
    snapshot: tOneBase({}, 'protected-person'),
    evaluationDate: SIGNING_DAY,
    expected: { status: 'met', confirmedDays: 1095, unknownDays: 0 },
  },
];
