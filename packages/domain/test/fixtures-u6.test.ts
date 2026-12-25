import { describe, expect, it } from 'vitest';
import {
  BACKUP_FAMILY_IDS,
  BACKUP_FIXTURE_FORMAT,
  BACKUP_FIXTURE_TABLES,
  BACKUP_V2_COUNTS,
  BACKUP_V3_COUNTS,
  buildBackupFamily,
  buildBackupScaleFixture,
  buildBackupV2File,
  buildBackupV3File,
  buildCorruptRow,
} from '@resiva/test-fixtures';
import {
  BACKUP_FORMAT,
  BACKUP_MAX_PLANNED_TRIPS,
  BACKUP_ROW_SCHEMAS,
  BACKUP_TABLE_NAMES,
  BackupFileSchema,
  BackupPayloadSchema,
  type BackupTables,
} from '../src';

/** U6 备份夹具本身的正确性（代码生成计划 Step 6）。 */

const MB = 1024 * 1024;

function expectEveryRowStrictValid(tables: BackupTables): void {
  for (const name of BACKUP_TABLE_NAMES) {
    const schema = BACKUP_ROW_SCHEMAS[name];
    for (const row of tables[name]) {
      expect(schema.safeParse(row).success, `${name} row`).toBe(true);
    }
  }
}

describe('buildBackupFamily (T2)', () => {
  const family = buildBackupFamily();

  it('the payload passes the strict backup schema and every row passes its table schema', () => {
    expect(BackupPayloadSchema.safeParse(family.payload).success).toBe(true);
    expectEveryRowStrictValid(family.tables);
    expect(BACKUP_FIXTURE_FORMAT).toBe(BACKUP_FORMAT);
    expect([...BACKUP_FIXTURE_TABLES]).toEqual([...BACKUP_TABLE_NAMES]);
  });

  it('has Test Mom, Test Dad and one archived person; a shared, an ongoing and a plain trip; plans and settings', () => {
    const { tables } = family;
    expect(tables.people.map((person) => [person.nickname, person.archived])).toEqual([
      ['Test Mom', false],
      ['Test Dad', false],
      ['Test Old Kid', true],
    ]);
    const shared = tables.tripParticipations.filter(
      (row) => row.tripId === BACKUP_FAMILY_IDS.sharedTrip,
    );
    expect(shared.map((row) => row.profileId)).toEqual([
      BACKUP_FAMILY_IDS.mom,
      BACKUP_FAMILY_IDS.dad,
    ]);
    expect(tables.tripParticipations.filter((row) => row.returnDate === null)).toHaveLength(1);
    expect(tables.plannedTrips.map((plan) => plan.status).sort()).toEqual(['converted', 'planned']);
    expect(tables.households).toHaveLength(1);
    expect(tables.settings[0]?.backupReminderEnabled).toBe(true);
    expect(
      tables.documents.length + tables.ruleExceptions.length + tables.exclusionPeriods.length,
    ).toBeGreaterThanOrEqual(4);
  });

  it('is deterministic, and every reference points at a row that exists', () => {
    expect(buildBackupFamily()).toEqual(family);
    const tripIds = new Set(family.tables.trips.map((trip) => trip.id));
    const profileIds = new Set(family.tables.people.map((person) => person.id));
    for (const row of family.tables.tripParticipations) {
      expect(tripIds.has(row.tripId)).toBe(true);
      expect(profileIds.has(row.profileId)).toBe(true);
    }
    const planIds = new Set(family.tables.plannedTrips.map((plan) => plan.id));
    for (const row of family.tables.plannedParticipations) {
      expect(planIds.has(row.plannedTripId)).toBe(true);
      expect(profileIds.has(row.profileId)).toBe(true);
    }
  });
});

describe('hand-written version 2 and 3 backups', () => {
  it('both pass the envelope schema; version 2 has no plan tables and neither has the U6 settings fields', () => {
    const v2 = buildBackupV2File();
    const v3 = buildBackupV3File();
    expect(BackupFileSchema.safeParse(v2).success).toBe(true);
    expect(BackupFileSchema.safeParse(v3).success).toBe(true);
    expect([v2.schemaVersion, v3.schemaVersion]).toEqual([2, 3]);
    for (const key of ['scenarios', 'plannedTrips', 'plannedParticipations']) {
      expect(v2.data).not.toHaveProperty(key);
      expect(v3.data).toHaveProperty(key);
    }
    for (const file of [v2, v3]) {
      const settings = file.data.settings as Record<string, unknown>;
      expect(settings).not.toHaveProperty('backupReminderFrequencyDays');
      expect(settings).not.toHaveProperty('backupReminderEnabledAt');
      expect(settings.schemaVersion).toBe(file.schemaVersion);
      expect((file.data.household as Record<string, unknown>).schemaVersion).toBe(
        file.schemaVersion,
      );
    }
    expect(v2.data.people).toHaveLength(BACKUP_V2_COUNTS.people);
    expect(v3.data.people).toHaveLength(BACKUP_V3_COUNTS.people);
    expect(v3.data.plannedTrips).toHaveLength(BACKUP_V3_COUNTS.plannedTrips);
  });

  it('are fresh objects on every call, so a test can change one without touching the next', () => {
    const first = buildBackupV3File();
    (first.data.people as unknown[]).length = 0;
    expect(buildBackupV3File().data.people).toHaveLength(2);
    expect(buildBackupV2File()).toEqual(buildBackupV2File());
  });
});

describe('buildBackupScaleFixture', () => {
  const scale = buildBackupScaleFixture();

  it(
    'has 20 people with 1,000 trips each and 200 plans, passes the strict schema, and is 5 to 15 MB of compact JSON',
    { timeout: 30_000 },
    () => {
      expect(scale.tables.people).toHaveLength(20);
      expect(scale.tables.trips).toHaveLength(20_000);
      expect(scale.tables.tripParticipations).toHaveLength(20_000);
      expect(scale.tables.plannedTrips).toHaveLength(BACKUP_MAX_PLANNED_TRIPS);
      expect(scale.tables.plannedParticipations).toHaveLength(BACKUP_MAX_PLANNED_TRIPS);
      expect(BackupPayloadSchema.safeParse(scale.payload).success).toBe(true);
      const bytes = new TextEncoder().encode(JSON.stringify(scale.payload)).length;
      expect(bytes).toBeGreaterThan(5 * MB);
      expect(bytes).toBeLessThan(15 * MB);
    },
  );

  it('is deterministic, the trips of one person never overlap, and smaller sizes can be asked for', () => {
    expect(buildBackupScaleFixture()).toEqual(scale);
    const first = scale.tables.tripParticipations.filter(
      (row) => row.profileId === scale.tables.people[0]?.id,
    );
    expect(first).toHaveLength(1000);
    for (let i = 1; i < first.length; i += 1) {
      expect(first[i]!.departureDate > first[i - 1]!.returnDate!).toBe(true);
    }
    const small = buildBackupScaleFixture({ people: 2, tripsPerPerson: 3, plannedTrips: 4 });
    expect(small.tables.trips).toHaveLength(6);
    expect(small.tables.plannedTrips).toHaveLength(4);
    expect(BackupPayloadSchema.safeParse(small.payload).success).toBe(true);
  });
});

describe('buildCorruptRow', () => {
  it("gives, for every table, a row that fails that table's strict schema, always the same one", () => {
    for (const name of BACKUP_TABLE_NAMES) {
      const row = buildCorruptRow(name);
      expect(BACKUP_ROW_SCHEMAS[name].safeParse(row).success, name).toBe(false);
      expect(buildCorruptRow(name)).toEqual(row);
    }
    expect(buildCorruptRow('people')).not.toEqual(buildCorruptRow('trips'));
  });

  it('rejects a table name the fixtures do not know', () => {
    expect(() => buildCorruptRow('nope' as never)).toThrow('UNKNOWN_BACKUP_TABLE');
  });
});
