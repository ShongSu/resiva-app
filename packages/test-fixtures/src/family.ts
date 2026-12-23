import type {
  CoveragePeriod,
  DocumentMetadata,
  ExclusionPeriod,
  PersonFactsSnapshot,
  PersonProfile,
  RuleException,
  SnapshotParticipation,
  StatusPeriod,
} from '@resiva/domain';
import { FIXTURE_HOUSEHOLD_ID } from './builders';
import { shiftIso } from './dates';
import { fixtureId } from './ids';

/** 一家人的规模数据：每人的数量固定，日期写死，不读系统日期（U4 代码生成计划 Step 6）。 */
export const FAMILY_TRACKING_START = '2014-01-01';
/** 记录覆盖的最后一天（十二年）。 */
export const FAMILY_COVERAGE_END = '2025-12-31';
export const FAMILY_MAX_PEOPLE = 50;
export const FAMILY_PER_PERSON = {
  trips: 1000,
  statusPeriods: 50,
  ruleExceptions: 50,
  exclusionPeriods: 50,
  documents: 20,
} as const;

export interface FamilyFixture {
  readonly snapshots: ReadonlyArray<PersonFactsSnapshot>;
  readonly coverageEnd: string;
}

const FIXED_TIMESTAMP = '2026-01-01T00:00:00.000Z';
const TEMPORARY_TYPES = [
  'temporary-visitor',
  'temporary-student',
  'temporary-worker',
  'protected-person',
] as const;
const EXCEPTION_CATEGORIES = [
  'accompanying-citizen',
  'full-time-canadian-business',
  'accompanying-pr-employee',
] as const;
// 不含 other：other 会触发人工确认，规模数据要保持可计算。
const EXCLUSION_TYPES = ['incarceration', 'parole', 'probation'] as const;
const DOCUMENT_TYPES = ['pr-card', 'passport', 'other'] as const;

/**
 * 建立 n 个虚构人员（1 至 50）。每人 1,000 次出行（互不重叠）、十二年记录、
 * 50 段身份（互不重叠，最后一段是进行中的 PR）、50 段例外、50 段排除期（各自不重叠）和 20 个证件。
 * 同一个 n 永远得到完全相同的数据。
 */
export function buildFamily(n: number): FamilyFixture {
  if (!Number.isInteger(n) || n < 1 || n > FAMILY_MAX_PEOPLE) {
    throw new RangeError(`INVALID_FAMILY_SIZE: ${n}`);
  }
  const snapshots: PersonFactsSnapshot[] = [];
  for (let person = 0; person < n; person += 1) {
    snapshots.push(buildPerson(person));
  }
  return { snapshots, coverageEnd: FAMILY_COVERAGE_END };
}

function buildPerson(person: number): PersonFactsSnapshot {
  // 每人一段独立的 id 空间，保证全家范围内 id 不重复。
  const base = (person + 1) * 100_000;
  let sequence = base + 1;
  const nextId = () => fixtureId((sequence += 1));
  const profile: PersonProfile = {
    id: fixtureId(base + 1),
    householdId: FIXTURE_HOUSEHOLD_ID,
    nickname: `Test Person ${person + 1}`,
    homeCountry: 'CA',
    trackingStartDate: FAMILY_TRACKING_START,
    archived: false,
    createdAt: FIXED_TIMESTAMP,
    updatedAt: FIXED_TIMESTAMP,
  };
  const at = (offset: number) => shiftIso(FAMILY_TRACKING_START, offset);

  // 每 4 天一次出行：第 k 次从第 3+4k 天出发，隔 1 天或 2 天返回；最后一次在第 4001 天内返回。
  const participations: SnapshotParticipation[] = [];
  for (let k = 0; k < FAMILY_PER_PERSON.trips; k += 1) {
    const departure = 3 + 4 * k;
    participations.push({
      tripId: nextId(),
      participationId: nextId(),
      departureDate: at(departure),
      returnDate: at(departure + 1 + (k % 2)),
      ongoing: false,
    });
  }

  // 每段 80 天，间隔 7 天；前 40 段是临时身份，后 10 段起是 PR，最后一段进行中。
  const statusPeriods: StatusPeriod[] = [];
  for (let k = 0; k < FAMILY_PER_PERSON.statusPeriods; k += 1) {
    const start = 87 * k;
    const isLast = k === FAMILY_PER_PERSON.statusPeriods - 1;
    statusPeriods.push({
      id: nextId(),
      profileId: profile.id,
      country: 'CA',
      statusType: k >= 40 ? 'permanent-resident' : TEMPORARY_TYPES[k % TEMPORARY_TYPES.length]!,
      startDate: at(start),
      endDate: isLast ? null : at(start + 79),
    });
  }

  // 例外：每 80 天一段，每段 10 天。
  const ruleExceptions: RuleException[] = [];
  for (let k = 0; k < FAMILY_PER_PERSON.ruleExceptions; k += 1) {
    ruleExceptions.push({
      id: nextId(),
      profileId: profile.id,
      ruleId: 'CA_PR_RESIDENCY',
      category: EXCEPTION_CATEGORIES[k % EXCEPTION_CATEGORIES.length]!,
      startDate: at(80 * k + 30),
      endDate: at(80 * k + 39),
      reviewState: 'unverified',
    });
  }

  // 排除期：每 85 天一段，每段 5 天。
  const exclusionPeriods: ExclusionPeriod[] = [];
  for (let k = 0; k < FAMILY_PER_PERSON.exclusionPeriods; k += 1) {
    exclusionPeriods.push({
      id: nextId(),
      profileId: profile.id,
      ruleId: 'CA_CITIZENSHIP_PRESENCE',
      exclusionType: EXCLUSION_TYPES[k % EXCLUSION_TYPES.length]!,
      startDate: at(85 * k + 20),
      endDate: at(85 * k + 24),
      reviewState: 'unverified',
    });
  }

  // 证件：到期日从 2026 年起每 60 天一个，永远在固定的未来。
  const documents: DocumentMetadata[] = [];
  for (let k = 0; k < FAMILY_PER_PERSON.documents; k += 1) {
    documents.push({
      id: nextId(),
      profileId: profile.id,
      documentType: DOCUMENT_TYPES[k % DOCUMENT_TYPES.length]!,
      expiryDate: shiftIso('2026-02-01', 60 * k),
      nickname: `Document ${k + 1}`,
    });
  }

  const coveragePeriods: CoveragePeriod[] = [
    {
      id: nextId(),
      profileId: profile.id,
      startDate: FAMILY_TRACKING_START,
      endDate: FAMILY_COVERAGE_END,
      initialLocation: 'CA',
      completenessAttested: true,
    },
  ];

  return {
    profile,
    statusPeriods,
    coveragePeriods,
    participations,
    ruleExceptions,
    exclusionPeriods,
    documents,
  };
}
