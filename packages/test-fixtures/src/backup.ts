import type {
  BackupFile,
  BackupPayload,
  BackupTableName,
  BackupTables,
  CoveragePeriod,
  DocumentMetadata,
  ExclusionPeriod,
  Household,
  LocalSettings,
  PersonProfile,
  PlannedParticipation,
  PlannedTrip,
  RuleException,
  Scenario,
  StatusPeriod,
  Trip,
  TripParticipation,
} from '@resiva/domain';
import { shiftIso } from './dates';
import { fixtureId } from './ids';
import { createSeededRandom } from './scale';

/**
 * U6 测试数据（代码生成计划 Step 6）：规格 T2 的家庭、版本 2 和 3 的手写备份、规模夹具、
 * 损坏行的生成函数。全部确定性，只用虚构人物，日期写死，不读系统日期。
 * test-fixtures 只依赖 domain 的类型，所以备份格式的常量在这里再写一遍
 * （测试里有检查保证与 domain 一致）。
 */

export const BACKUP_FIXTURE_FORMAT = 'resiva-backup';
/** 夹具生成时的当前数据格式版本。 */
export const BACKUP_FIXTURE_SCHEMA_VERSION = 5;
export const BACKUP_FIXTURE_EXPORTED_AT = '2026-06-01T12:00:00.000Z';
export const BACKUP_FIXTURE_APP_VERSION = '0.6.0';
export const BACKUP_FIXTURE_TODAY = '2026-06-01';

const STAMP = '2026-01-01T00:00:00.000Z';

/** 家庭夹具里各实体的 id（供测试直接引用）。 */
export const BACKUP_FAMILY_IDS = {
  household: fixtureId(0xb0000),
  mom: fixtureId(0xb0001),
  dad: fixtureId(0xb0002),
  oldKid: fixtureId(0xb0003),
  sharedTrip: fixtureId(0xb1001),
  momTrip: fixtureId(0xb1002),
  ongoingTrip: fixtureId(0xb1003),
  oldKidTrip: fixtureId(0xb1004),
  scenario: fixtureId(0xb2001),
  plannedTrip: fixtureId(0xb3001),
  convertedPlan: fixtureId(0xb3002),
} as const;

export interface BackupFixture {
  /** 13 张表的形状（`households` 和 `settings` 也是数组）。 */
  readonly tables: BackupTables;
  /** 同一份数据的备份对象（当前版本）。 */
  readonly payload: BackupPayload;
}

function payloadOf(tables: BackupTables): BackupPayload {
  const household = tables.households[0] as Household;
  const settings = tables.settings[0] as LocalSettings;
  return {
    format: BACKUP_FIXTURE_FORMAT,
    schemaVersion: BACKUP_FIXTURE_SCHEMA_VERSION,
    exportedAt: BACKUP_FIXTURE_EXPORTED_AT,
    appVersion: BACKUP_FIXTURE_APP_VERSION,
    encrypted: false,
    data: {
      household,
      people: [...tables.people],
      statusPeriods: [...tables.statusPeriods],
      coveragePeriods: [...tables.coveragePeriods],
      ruleExceptions: [...tables.ruleExceptions],
      exclusionPeriods: [...tables.exclusionPeriods],
      documents: [...tables.documents],
      trips: [...tables.trips],
      tripParticipations: [...tables.tripParticipations],
      scenarios: [...tables.scenarios],
      plannedTrips: [...tables.plannedTrips],
      plannedParticipations: [...tables.plannedParticipations],
      settings,
      applications: [...tables.applications],
    },
  };
}

/**
 * 规格 T2 的家庭：Test Mom、Test Dad、一个已归档的人（Test Old Kid），
 * 共享出行、各自的出行、一条进行中的出行，一个情景、一条未转换和一条已转换的计划，
 * 状态、覆盖区间、证件、例外和排除期间各有，设置里备份提醒已打开。
 */
export function buildBackupFamily(): BackupFixture {
  const ids = BACKUP_FAMILY_IDS;
  const household: Household = {
    id: ids.household,
    displayName: 'Test Family',
    schemaVersion: BACKUP_FIXTURE_SCHEMA_VERSION,
    createdAt: STAMP,
    updatedAt: STAMP,
  };
  const person = (
    id: string,
    nickname: string,
    extra: Partial<PersonProfile> = {},
  ): PersonProfile => ({
    id,
    householdId: ids.household,
    nickname,
    homeCountry: 'CA',
    trackingStartDate: '2015-01-01',
    archived: false,
    createdAt: STAMP,
    updatedAt: STAMP,
    ...extra,
  });
  const people: PersonProfile[] = [
    person(ids.mom, 'Test Mom', { trackingStartDate: '2018-01-01', notes: 'Test note' }),
    person(ids.dad, 'Test Dad', { trackingStartDate: '2019-06-01', birthDate: '1985-03-04' }),
    person(ids.oldKid, 'Test Old Kid', { archived: true }),
  ];
  const statusPeriods: StatusPeriod[] = [
    {
      id: fixtureId(0xb4001),
      profileId: ids.mom,
      country: 'CA',
      statusType: 'permanent-resident',
      startDate: '2018-01-01',
      endDate: null,
      certainty: 'confirmed',
    },
    {
      id: fixtureId(0xb4002),
      profileId: ids.dad,
      country: 'CA',
      statusType: 'permanent-resident',
      startDate: '2019-06-01',
      endDate: null,
    },
    {
      id: fixtureId(0xb4003),
      profileId: ids.oldKid,
      country: 'CA',
      statusType: 'temporary-visitor',
      startDate: '2015-01-01',
      endDate: '2017-12-31',
      notes: 'Test visitor period',
    },
  ];
  const coveragePeriods: CoveragePeriod[] = [
    {
      id: fixtureId(0xb5001),
      profileId: ids.mom,
      startDate: '2018-01-01',
      endDate: null,
      initialLocation: 'CA',
      completenessAttested: true,
    },
    {
      id: fixtureId(0xb5002),
      profileId: ids.dad,
      startDate: '2019-06-01',
      endDate: null,
      initialLocation: 'CA',
      completenessAttested: true,
    },
    {
      id: fixtureId(0xb5003),
      profileId: ids.oldKid,
      startDate: '2015-01-01',
      endDate: '2017-12-31',
      initialLocation: 'CA',
      completenessAttested: false,
    },
  ];
  const ruleExceptions: RuleException[] = [
    {
      id: fixtureId(0xb6001),
      profileId: ids.mom,
      ruleId: 'CA_PR_RESIDENCY',
      category: 'accompanying-citizen',
      startDate: '2021-01-01',
      endDate: '2021-12-31',
      reviewState: 'unverified',
      evidenceNote: 'Test evidence',
    },
  ];
  const exclusionPeriods: ExclusionPeriod[] = [
    {
      id: fixtureId(0xb7001),
      profileId: ids.dad,
      ruleId: 'CA_CITIZENSHIP_PRESENCE',
      exclusionType: 'probation',
      startDate: '2022-01-01',
      endDate: '2022-06-30',
      reviewState: 'unverified',
    },
  ];
  const documents: DocumentMetadata[] = [
    {
      id: fixtureId(0xb8001),
      profileId: ids.mom,
      documentType: 'pr-card',
      expiryDate: '2027-03-01',
      nickname: 'Test PR card',
    },
    {
      id: fixtureId(0xb8002),
      profileId: ids.dad,
      documentType: 'passport',
      expiryDate: '2030-01-15',
    },
  ];
  const trips: Trip[] = [
    {
      id: ids.sharedTrip,
      purpose: 'Test holiday',
      destinations: ['CN', 'JP'],
      createdAt: STAMP,
      updatedAt: STAMP,
    },
    {
      id: ids.momTrip,
      destinations: ['US'],
      notes: '=Test note, with "quotes"',
      createdAt: STAMP,
      updatedAt: STAMP,
    },
    { id: ids.ongoingTrip, destinations: ['FR'], createdAt: STAMP, updatedAt: STAMP },
    { id: ids.oldKidTrip, purpose: 'Test camp', createdAt: STAMP, updatedAt: STAMP },
  ];
  const participation = (
    sequence: number,
    tripId: string,
    profileId: string,
    departureDate: string,
    returnDate: string | null,
  ): TripParticipation => ({
    id: fixtureId(0xb9000 + sequence),
    tripId,
    profileId,
    departureDate,
    returnDate,
    ongoing: returnDate === null,
  });
  const tripParticipations: TripParticipation[] = [
    participation(1, ids.sharedTrip, ids.mom, '2025-12-20', '2026-01-05'),
    participation(2, ids.sharedTrip, ids.dad, '2025-12-20', '2026-01-05'),
    participation(3, ids.momTrip, ids.mom, '2026-02-01', '2026-02-10'),
    participation(4, ids.ongoingTrip, ids.dad, '2026-05-20', null),
    participation(5, ids.oldKidTrip, ids.oldKid, '2017-06-01', '2017-06-10'),
  ];
  const scenarios: Scenario[] = [
    {
      id: ids.scenario,
      name: 'Default',
      evaluationDates: ['2026-09-01'],
      assumptions: ['FUTURE_IN_CANADA'],
      createdAt: STAMP,
      updatedAt: STAMP,
    },
  ];
  const plannedTrips: PlannedTrip[] = [
    {
      id: ids.plannedTrip,
      scenarioId: ids.scenario,
      purpose: 'Test summer plan',
      destinations: ['CN'],
      status: 'planned',
      createdAt: STAMP,
      updatedAt: STAMP,
    },
    {
      id: ids.convertedPlan,
      scenarioId: ids.scenario,
      status: 'converted',
      convertedTripId: ids.momTrip,
      convertedAt: '2026-02-11T09:00:00.000Z',
      createdAt: STAMP,
      updatedAt: STAMP,
    },
  ];
  const plannedParticipations: PlannedParticipation[] = [
    {
      id: fixtureId(0xba001),
      plannedTripId: ids.plannedTrip,
      scenarioId: ids.scenario,
      profileId: ids.mom,
      plannedDepartureDate: '2026-07-01',
      plannedReturnDate: '2026-07-15',
    },
    {
      id: fixtureId(0xba002),
      plannedTripId: ids.plannedTrip,
      scenarioId: ids.scenario,
      profileId: ids.dad,
      plannedDepartureDate: '2026-07-01',
      plannedReturnDate: '2026-07-15',
    },
    {
      id: fixtureId(0xba003),
      plannedTripId: ids.convertedPlan,
      scenarioId: ids.scenario,
      profileId: ids.mom,
      plannedDepartureDate: '2026-02-01',
      plannedReturnDate: '2026-02-10',
    },
  ];
  const settings: LocalSettings = {
    id: 'local',
    language: 'en-CA',
    theme: 'system',
    citizenshipSafetyMarginDays: 30,
    documentReminderDays: 180,
    backupReminderEnabled: true,
    backupReminderFrequencyDays: 30,
    lastBackupAt: '2026-05-01T12:00:00.000Z',
    backupReminderEnabledAt: '2026-04-01T12:00:00.000Z',
    onboardingCompleted: true,
    schemaVersion: BACKUP_FIXTURE_SCHEMA_VERSION,
  };
  const tables: BackupTables = {
    households: [household],
    people,
    statusPeriods,
    coveragePeriods,
    ruleExceptions,
    exclusionPeriods,
    documents,
    trips,
    tripParticipations,
    scenarios,
    plannedTrips,
    plannedParticipations,
    settings: [settings],
    applications: [],
  };
  return { tables, payload: payloadOf(tables) };
}

// ── 版本 2 和版本 3 的手写备份 ─────────────────────────────────────────────────

const OLD_IDS = {
  household: fixtureId(0xc0000),
  mom: fixtureId(0xc0001),
  dad: fixtureId(0xc0002),
  trip: fixtureId(0xc1001),
} as const;

/** 版本 2 和 3 共有的数据：两个人、一次共享出行；写成 JSON 字面量的形状。 */
function oldData(schemaVersion: number): Record<string, unknown> {
  const person = (id: string, nickname: string) => ({
    id,
    householdId: OLD_IDS.household,
    nickname,
    homeCountry: 'CA',
    trackingStartDate: '2018-01-01',
    archived: false,
    createdAt: STAMP,
    updatedAt: STAMP,
  });
  return {
    household: {
      id: OLD_IDS.household,
      displayName: 'Old Test Family',
      schemaVersion,
      createdAt: STAMP,
      updatedAt: STAMP,
    },
    people: [person(OLD_IDS.mom, 'Test Mom'), person(OLD_IDS.dad, 'Test Dad')],
    statusPeriods: [
      {
        id: fixtureId(0xc2001),
        profileId: OLD_IDS.mom,
        country: 'CA',
        statusType: 'permanent-resident',
        startDate: '2018-01-01',
        endDate: null,
      },
    ],
    coveragePeriods: [
      {
        id: fixtureId(0xc3001),
        profileId: OLD_IDS.mom,
        startDate: '2018-01-01',
        endDate: null,
        initialLocation: 'CA',
        completenessAttested: true,
      },
    ],
    ruleExceptions: [],
    exclusionPeriods: [],
    documents: [],
    trips: [
      {
        id: OLD_IDS.trip,
        purpose: 'Test old trip',
        destinations: ['CN'],
        createdAt: STAMP,
        updatedAt: STAMP,
      },
    ],
    tripParticipations: [
      {
        id: fixtureId(0xc4001),
        tripId: OLD_IDS.trip,
        profileId: OLD_IDS.mom,
        departureDate: '2025-01-01',
        returnDate: '2025-01-10',
        ongoing: false,
      },
      {
        id: fixtureId(0xc4002),
        tripId: OLD_IDS.trip,
        profileId: OLD_IDS.dad,
        departureDate: '2025-01-01',
        returnDate: '2025-01-10',
        ongoing: false,
      },
    ],
    settings: {
      id: 'local',
      language: 'zh-Hans',
      theme: 'light',
      citizenshipSafetyMarginDays: 30,
      backupReminderEnabled: false,
      lastBackupAt: null,
      onboardingCompleted: true,
      schemaVersion,
    },
  };
}

function oldEnvelope(schemaVersion: number, data: Record<string, unknown>): BackupFile {
  return {
    format: BACKUP_FIXTURE_FORMAT,
    schemaVersion,
    exportedAt: '2026-03-01T08:00:00.000Z',
    appVersion: '0.3.0',
    encrypted: false,
    data,
  };
}

/** 手写的版本 2 备份：还没有情景和计划三张表；设置里没有证件提醒和备份提醒的新字段。 */
export function buildBackupV2File(): BackupFile {
  return oldEnvelope(2, oldData(2));
}

/** 手写的版本 3 备份：有情景和计划三张表（有一个情景、一条计划）；设置里没有 U6 的新字段。 */
export function buildBackupV3File(): BackupFile {
  const data = oldData(3);
  const scenarioId = fixtureId(0xc5001);
  const plannedTripId = fixtureId(0xc6001);
  return oldEnvelope(3, {
    ...data,
    scenarios: [
      {
        id: scenarioId,
        name: 'Default',
        evaluationDates: [],
        assumptions: [],
        createdAt: STAMP,
        updatedAt: STAMP,
      },
    ],
    plannedTrips: [
      {
        id: plannedTripId,
        scenarioId,
        purpose: 'Test old plan',
        status: 'planned',
        createdAt: STAMP,
        updatedAt: STAMP,
      },
    ],
    plannedParticipations: [
      {
        id: fixtureId(0xc7001),
        plannedTripId,
        scenarioId,
        profileId: OLD_IDS.mom,
        plannedDepartureDate: '2026-08-01',
        plannedReturnDate: '2026-08-10',
      },
    ],
  });
}

export const BACKUP_V2_COUNTS = { people: 2, trips: 1, plannedTrips: 0 } as const;
export const BACKUP_V3_COUNTS = { people: 2, trips: 1, plannedTrips: 1 } as const;

// ── 规模夹具 ─────────────────────────────────────────────────────────────────

export interface BackupScaleOptions {
  /** 默认 20。 */
  readonly people?: number;
  /** 每人出行数，默认 1,000。 */
  readonly tripsPerPerson?: number;
  /** 计划条数，默认 200。 */
  readonly plannedTrips?: number;
  /** 伪随机种子，默认 6。 */
  readonly seed?: number;
}

/**
 * 规模夹具：默认 20 人、每人 1,000 次出行（一人一次，不共享，不互相重叠），加 200 条计划（一人一条）。
 * 每次出行 1 至 3 天，出行之间至少隔 1 天；计划都在 2030 年以后，不与出行重叠。
 * 同一组参数永远得到完全相同的数据；序列化成紧凑 JSON 约 10 MB。
 */
export function buildBackupScaleFixture(options: BackupScaleOptions = {}): BackupFixture {
  const peopleCount = options.people ?? 20;
  const tripsPerPerson = options.tripsPerPerson ?? 1000;
  const plannedCount = options.plannedTrips ?? 200;
  const random = createSeededRandom(options.seed ?? 6);
  const householdId = fixtureId(0xd0000);
  const scenarioId = fixtureId(0xd0001);
  const people: PersonProfile[] = [];
  const statusPeriods: StatusPeriod[] = [];
  const coveragePeriods: CoveragePeriod[] = [];
  const trips: Trip[] = [];
  const tripParticipations: TripParticipation[] = [];
  for (let p = 0; p < peopleCount; p += 1) {
    const profileId = fixtureId(0xd1000 + p);
    people.push({
      id: profileId,
      householdId,
      nickname: `Scale Person ${String(p + 1).padStart(2, '0')}`,
      homeCountry: 'CA',
      trackingStartDate: '2000-01-01',
      archived: false,
      createdAt: STAMP,
      updatedAt: STAMP,
    });
    statusPeriods.push({
      id: fixtureId(0xd2000 + p),
      profileId,
      country: 'CA',
      statusType: 'permanent-resident',
      startDate: '2000-01-01',
      endDate: null,
    });
    coveragePeriods.push({
      id: fixtureId(0xd3000 + p),
      profileId,
      startDate: '2000-01-01',
      endDate: null,
      initialLocation: 'CA',
      completenessAttested: true,
    });
    let cursor = '2000-01-02';
    for (let j = 0; j < tripsPerPerson; j += 1) {
      const sequence = p * tripsPerPerson + j;
      const tripId = fixtureId(0x1000000 + sequence);
      const returnDate = shiftIso(cursor, Math.floor(random() * 3));
      trips.push({
        id: tripId,
        purpose: `Test trip ${String(sequence + 1).padStart(5, '0')}`,
        destinations: ['CN', 'JP'],
        notes: `Test notes for scale trip ${String(sequence + 1).padStart(5, '0')}`,
        createdAt: STAMP,
        updatedAt: STAMP,
      });
      tripParticipations.push({
        id: fixtureId(0x2000000 + sequence),
        tripId,
        profileId,
        departureDate: cursor,
        returnDate,
        ongoing: false,
        source: 'manual',
        confidence: 'confirmed',
      });
      cursor = shiftIso(returnDate, 2);
    }
  }
  const plannedTrips: PlannedTrip[] = [];
  const plannedParticipations: PlannedParticipation[] = [];
  for (let k = 0; k < plannedCount; k += 1) {
    const plannedTripId = fixtureId(0x3000000 + k);
    const departure = shiftIso('2030-01-01', 3 * Math.floor(k / Math.max(peopleCount, 1)));
    plannedTrips.push({
      id: plannedTripId,
      scenarioId,
      purpose: `Test plan ${k + 1}`,
      destinations: ['FR'],
      status: 'planned',
      createdAt: STAMP,
      updatedAt: STAMP,
    });
    plannedParticipations.push({
      id: fixtureId(0x4000000 + k),
      plannedTripId,
      scenarioId,
      profileId: fixtureId(0xd1000 + (k % Math.max(peopleCount, 1))),
      plannedDepartureDate: departure,
      plannedReturnDate: shiftIso(departure, 1),
    });
  }
  const tables: BackupTables = {
    households: [
      {
        id: householdId,
        displayName: 'Scale Family',
        schemaVersion: BACKUP_FIXTURE_SCHEMA_VERSION,
        createdAt: STAMP,
        updatedAt: STAMP,
      },
    ],
    people,
    statusPeriods,
    coveragePeriods,
    ruleExceptions: [],
    exclusionPeriods: [],
    documents: [],
    trips,
    tripParticipations,
    scenarios: [
      {
        id: scenarioId,
        name: 'Default',
        evaluationDates: [],
        assumptions: [],
        createdAt: STAMP,
        updatedAt: STAMP,
      },
    ],
    plannedTrips,
    plannedParticipations,
    settings: [
      {
        id: 'local',
        language: 'en-CA',
        theme: 'system',
        citizenshipSafetyMarginDays: 30,
        backupReminderEnabled: false,
        lastBackupAt: null,
        onboardingCompleted: true,
        schemaVersion: BACKUP_FIXTURE_SCHEMA_VERSION,
      },
    ],
    applications: [],
  };
  return { tables, payload: payloadOf(tables) };
}

// ── 损坏行 ───────────────────────────────────────────────────────────────────

/**
 * 按表名生成一条不能通过该表结构校验的行：有 id，缺必填字段，另带一个多余字段。
 * 同一个表名每次得到同一条行。`households` 和 `settings` 的行也一样（settings 的 id 仍是 'local'）。
 */
export function buildCorruptRow(table: BackupTableName): Record<string, unknown> {
  const index = BACKUP_FIXTURE_TABLES.indexOf(table);
  if (index < 0) throw new RangeError(`UNKNOWN_BACKUP_TABLE: ${table}`);
  return {
    id: table === 'settings' ? 'local' : fixtureId(0xe0000 + index),
    corrupt: true,
  };
}

/** 夹具认识的 14 张表名，顺序与备份契约相同。 */
export const BACKUP_FIXTURE_TABLES: ReadonlyArray<BackupTableName> = [
  'households',
  'people',
  'statusPeriods',
  'coveragePeriods',
  'ruleExceptions',
  'exclusionPeriods',
  'documents',
  'trips',
  'tripParticipations',
  'scenarios',
  'plannedTrips',
  'plannedParticipations',
  'settings',
  'applications',
];
