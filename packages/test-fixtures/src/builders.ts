import type {
  CoveragePeriod,
  PersonFactsSnapshot,
  PersonProfile,
  SnapshotParticipation,
  StatusPeriod,
} from '@resiva/domain';
import { fixtureId } from './ids';

/** 只用虚构人物（团队实践 Testing Posture）。 */
export const FICTIONAL_NICKNAMES = ['Test Mom', 'Test Dad', '测试爸爸', '测试妈妈', 'Test Kid'];

export const FIXTURE_HOUSEHOLD_ID = fixtureId(0xffff);
const FIXED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

export function buildProfile(overrides: Partial<PersonProfile> = {}): PersonProfile {
  return {
    id: fixtureId(1),
    householdId: FIXTURE_HOUSEHOLD_ID,
    nickname: 'Test Mom',
    homeCountry: 'CA',
    trackingStartDate: '2015-01-01',
    archived: false,
    createdAt: FIXED_TIMESTAMP,
    updatedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

export interface PeriodSpec {
  readonly start: string;
  readonly end?: string | null;
}

export interface CoverageSpec extends PeriodSpec {
  readonly attested?: boolean;
}

export interface SnapshotSpec {
  readonly profile?: Partial<PersonProfile>;
  /** PR 身份区间。 */
  readonly pr?: ReadonlyArray<PeriodSpec>;
  readonly coverage?: ReadonlyArray<CoverageSpec>;
  /** [离开日期, 返回日期]；返回日期为 null 表示进行中。 */
  readonly trips?: ReadonlyArray<readonly [string, string | null]>;
}

/** 按简短描述建立计算输入快照，类型检查保证与真实结构一致。 */
export function buildSnapshot(spec: SnapshotSpec = {}): PersonFactsSnapshot {
  const profile = buildProfile(spec.profile);
  let sequence = 100;
  const nextId = () => fixtureId((sequence += 1));
  const statusPeriods: StatusPeriod[] = (spec.pr ?? []).map((period) => ({
    id: nextId(),
    profileId: profile.id,
    country: 'CA',
    statusType: 'permanent-resident',
    startDate: period.start,
    endDate: period.end ?? null,
  }));
  const coveragePeriods: CoveragePeriod[] = (spec.coverage ?? []).map((period) => ({
    id: nextId(),
    profileId: profile.id,
    startDate: period.start,
    endDate: period.end ?? null,
    initialLocation: 'CA',
    completenessAttested: period.attested ?? true,
  }));
  const participations: SnapshotParticipation[] = (spec.trips ?? []).map(
    ([departureDate, returnDate]) => ({
      tripId: nextId(),
      participationId: nextId(),
      departureDate,
      returnDate,
      ongoing: returnDate === null,
    }),
  );
  return {
    profile,
    statusPeriods,
    coveragePeriods,
    participations,
    ruleExceptions: [],
    exclusionPeriods: [],
    documents: [],
  };
}
