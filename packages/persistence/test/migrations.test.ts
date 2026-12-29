import { BACKUP_TABLE_NAMES } from '@resiva/domain';
import { buildBackupFamily } from '@resiva/test-fixtures';
import { describe, expect, it, vi } from 'vitest';
import {
  MIGRATION_V2,
  MIGRATION_V3,
  MIGRATION_V4,
  MIGRATION_V5,
  MIGRATIONS,
  ResivaDb,
  SCHEMA_VERSION,
  openDatabase,
} from '../src';
import { FIXED_NOW } from './helpers';

const PERSON_ID = '00000000-0000-4000-8000-000000000001';
const HOUSEHOLD_ID = '00000000-0000-4000-8000-0000000000ff';
const TRIP_ID = '00000000-0000-4000-8000-000000000010';
const STAMP = '2026-01-01T00:00:00.000Z';

let counter = 0;
const newName = () => `resiva-migration-${(counter += 1)}-${Date.now()}`;

/** 用版本 1（不登记任何升级步骤）建库，写入虚构数据，schemaVersion 写成 1。 */
async function seedVersion1(name: string): Promise<void> {
  const v1 = await openDatabase({ name, migrations: [], now: FIXED_NOW });
  await v1.households.clear();
  await v1.households.add({
    id: HOUSEHOLD_ID,
    displayName: '',
    schemaVersion: 1,
    createdAt: STAMP,
    updatedAt: STAMP,
  });
  await v1.settings.put({
    id: 'local',
    language: 'zh-Hans',
    theme: 'system',
    citizenshipSafetyMarginDays: 30,
    backupReminderEnabled: false,
    lastBackupAt: null,
    onboardingCompleted: true,
    schemaVersion: 1,
  });
  await v1.people.add({
    id: PERSON_ID,
    householdId: HOUSEHOLD_ID,
    nickname: 'Test Mom',
    homeCountry: 'CA',
    trackingStartDate: '2024-01-01',
    archived: false,
    createdAt: STAMP,
    updatedAt: STAMP,
  });
  await v1.statusPeriods.add({
    id: '00000000-0000-4000-8000-000000000002',
    profileId: PERSON_ID,
    country: 'CA',
    statusType: 'permanent-resident',
    startDate: '2021-03-01',
    endDate: null,
  });
  await v1.coveragePeriods.add({
    id: '00000000-0000-4000-8000-000000000003',
    profileId: PERSON_ID,
    startDate: '2024-01-01',
    endDate: null,
    initialLocation: 'CA',
    completenessAttested: true,
  });
  await v1.trips.add({ id: TRIP_ID, createdAt: STAMP, updatedAt: STAMP });
  await v1.tripParticipations.add({
    id: '00000000-0000-4000-8000-000000000011',
    tripId: TRIP_ID,
    profileId: PERSON_ID,
    departureDate: '2025-03-01',
    returnDate: '2025-03-10',
    ongoing: false,
  });
  v1.close();
}

describe('数据格式升级：版本 1 到版本 2（T22）', () => {
  it('已有数据全部保留，三张新表存在，schemaVersion 改为 2', async () => {
    const name = newName();
    await seedVersion1(name);
    const v2 = await openDatabase({ name, migrations: [MIGRATION_V2], now: FIXED_NOW });
    expect(v2.verno).toBe(2);
    expect(await v2.people.count()).toBe(1);
    expect((await v2.people.get(PERSON_ID))?.nickname).toBe('Test Mom');
    expect(await v2.statusPeriods.count()).toBe(1);
    expect(await v2.coveragePeriods.count()).toBe(1);
    expect(await v2.trips.count()).toBe(1);
    expect(await v2.tripParticipations.count()).toBe(1);
    expect((await v2.settings.get('local'))?.language).toBe('zh-Hans');
    expect((await v2.settings.get('local'))?.schemaVersion).toBe(2);
    expect((await v2.households.get(HOUSEHOLD_ID))?.schemaVersion).toBe(2);
    expect(v2.tables.map((table) => table.name)).toEqual(
      expect.arrayContaining(['ruleExceptions', 'exclusionPeriods', 'documents']),
    );
    expect(await v2.ruleExceptions.count()).toBe(0);
    expect(await v2.exclusionPeriods.where('profileId').equals(PERSON_ID).count()).toBe(0);
    expect(await v2.documents.count()).toBe(0);
    v2.close();
  });

  it('升级后再次打开不再改动数据，也不重复建立 Household', async () => {
    const name = newName();
    await seedVersion1(name);
    (await openDatabase({ name, migrations: [MIGRATION_V2], now: FIXED_NOW })).close();
    const again = await openDatabase({ name, migrations: [MIGRATION_V2], now: FIXED_NOW });
    expect(await again.households.count()).toBe(1);
    expect(await again.people.count()).toBe(1);
    again.close();
  });

  it('版本 2 的数据库被只登记版本 1 的实例打开：记录 Dexie 的实际行为', async () => {
    const name = newName();
    await seedVersion1(name);
    const v2 = await openDatabase({ name, migrations: [MIGRATION_V2], now: FIXED_NOW });
    await v2.documents.add({
      id: '00000000-0000-4000-8000-000000000020',
      profileId: PERSON_ID,
      documentType: 'passport',
      expiryDate: '2030-01-01',
    });
    v2.close();

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const old = new ResivaDb(name, []);
    let outcome: 'opened' | 'rejected';
    let errorName = '';
    try {
      await old.open();
      outcome = 'opened';
    } catch (error) {
      outcome = 'rejected';
      errorName = (error as { name?: string }).name ?? '';
    }
    // 实际行为（Dexie 4 + fake-indexeddb）见下面的断言，结果写入 code-summary.md 的回滚说明。
    expect({ outcome, errorName }).toEqual({ outcome: 'opened', errorName: '' });
    if (outcome === 'opened') {
      // 版本 1 实例能读到版本 1 已知表里的数据；它并不知道新表。
      expect(await old.people.count()).toBe(1);
      expect(old.tables.map((table) => table.name)).not.toContain('documents');
      old.close();
    }
    warn.mockRestore();

    // 打开之后，数据库本身仍是版本 2，新表里的数据没有丢。
    const reopened = await openDatabase({ name, migrations: [MIGRATION_V2], now: FIXED_NOW });
    expect(reopened.verno).toBe(2);
    expect(await reopened.documents.count()).toBe(1);
    reopened.close();
  });

  it('升级被另一个连接挡住时触发 onBlocked，旧连接关闭后升级完成', async () => {
    const name = newName();
    await seedVersion1(name);
    const holder = new ResivaDb(name, []);
    // 返回 false：旧连接不自动关闭，升级因此被挡住。
    holder.on('versionchange', () => false);
    await holder.open();

    const onBlocked = vi.fn();
    const upgrading = openDatabase({ name, migrations: [MIGRATION_V2], onBlocked, now: FIXED_NOW });
    await vi.waitFor(() => expect(onBlocked).toHaveBeenCalled());
    holder.close();
    const v2 = await upgrading;
    expect(v2.verno).toBe(2);
    expect(await v2.people.count()).toBe(1);
    v2.close();
  });
});

// ── 版本 4（U6） ─────────────────────────────────────────────────────────────

const V3_MIGRATIONS = [MIGRATION_V2, MIGRATION_V3];
/** 申请表之前（版本 4）的升级步骤；U6 的升级测试固定用它，不随最新版本变。 */
const V4_MIGRATIONS = [MIGRATION_V2, MIGRATION_V3, MIGRATION_V4];
/** 版本 4 时的 13 张数据表（没有申请表）。 */
const V4_DATA_TABLES = BACKUP_TABLE_NAMES.filter((table) => table !== 'applications');

/** 版本 3 的数据库表，行带 schemaVersion 3（家庭夹具里版本 4 时就有的 13 张表）。 */
async function seedVersion3(name: string): Promise<void> {
  const v3 = await openDatabase({ name, migrations: V3_MIGRATIONS, now: FIXED_NOW });
  const tables = buildBackupFamily().tables;
  await v3.households.clear();
  for (const table of V4_DATA_TABLES) {
    const rows = tables[table].map((row) =>
      table === 'households' || table === 'settings' ? { ...row, schemaVersion: 3 } : row,
    );
    await v3.table(table).bulkPut(rows as unknown[]);
  }
  v3.close();
}

async function readThirteen(db: ResivaDb): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const table of V4_DATA_TABLES) out[table] = await db.table(table).toArray();
  return out;
}

describe('数据格式升级：版本 3 到版本 4（U6）', () => {
  it('升级后除 schemaVersion 外逐项相等，共 15 张表，两张恢复点表为空', async () => {
    const name = newName();
    await seedVersion3(name);
    const expected = buildBackupFamily().tables;
    // 夹具现在是第 5 版：households 和 settings 的版本在这里按 4 比较。
    const withVersion4 = (table: 'households' | 'settings') =>
      expected[table].map((row) => ({ ...row, schemaVersion: 4 }));

    const v4 = await openDatabase({ name, migrations: V4_MIGRATIONS, now: FIXED_NOW });
    expect(v4.verno).toBe(4);
    expect(v4.tables).toHaveLength(15);
    expect(v4.tables.map((table) => table.name)).toEqual(
      expect.arrayContaining(['restorePoints', 'restorePointData']),
    );
    const after = await readThirteen(v4);
    for (const table of V4_DATA_TABLES) {
      const wanted =
        table === 'households' || table === 'settings' ? withVersion4(table) : expected[table];
      expect(after[table], table).toEqual(wanted);
    }
    expect((await v4.households.toArray())[0]?.schemaVersion).toBe(4);
    expect((await v4.settings.get('local'))?.schemaVersion).toBe(4);
    expect(await v4.restorePoints.count()).toBe(0);
    expect(await v4.restorePointData.count()).toBe(0);
    // 新表的索引：按 createdAt 排序可用。
    expect(await v4.restorePoints.orderBy('createdAt').toArray()).toEqual([]);
    v4.close();
  });

  it('升级后再次打开不再改动数据，也不重复建立 Household', async () => {
    const name = newName();
    await seedVersion3(name);
    (await openDatabase({ name, migrations: V4_MIGRATIONS, now: FIXED_NOW })).close();
    const again = await openDatabase({ name, migrations: V4_MIGRATIONS, now: FIXED_NOW });
    expect(await again.households.count()).toBe(1);
    expect(await again.people.count()).toBe(3);
    again.close();
  });

  it('upgrade 抛错：整个升级回滚，用版本 3 的定义仍能原样打开', async () => {
    const name = newName();
    await seedVersion3(name);
    const before = await (async () => {
      const db = await openDatabase({ name, migrations: V3_MIGRATIONS, now: FIXED_NOW });
      const rows = await readThirteen(db);
      db.close();
      return rows;
    })();

    const failing = {
      ...MIGRATION_V4,
      async upgrade(transaction: Parameters<NonNullable<typeof MIGRATION_V4.upgrade>>[0]) {
        // 先做真实的改动，再抛错：回滚要把这一步也撤销。
        await transaction.table('households').toCollection().modify({ schemaVersion: 4 });
        throw new Error('INJECTED_UPGRADE_FAILURE');
      },
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(
      openDatabase({ name, migrations: [MIGRATION_V2, MIGRATION_V3, failing], now: FIXED_NOW }),
    ).rejects.toMatchObject({ name: 'StorageFailure' });
    warn.mockRestore();

    const reopened = await openDatabase({ name, migrations: V3_MIGRATIONS, now: FIXED_NOW });
    expect(reopened.verno).toBe(3);
    expect(reopened.tables.map((table) => table.name)).not.toContain('restorePoints');
    expect(await readThirteen(reopened)).toEqual(before);
    expect((await reopened.households.toArray())[0]?.schemaVersion).toBe(3);
    reopened.close();

    // 之后用正确的升级仍能升到 4。
    const upgraded = await openDatabase({ name, migrations: V4_MIGRATIONS, now: FIXED_NOW });
    expect(upgraded.verno).toBe(4);
    expect((await upgraded.households.toArray())[0]?.schemaVersion).toBe(4);
    upgraded.close();
  });

  /**
   * 回滚实测（代码生成计划 Step 8，不进入发布代码）：数据库已升级到版本 4、写入了一个恢复点之后，
   * 用只声明到版本 3 的表定义（旧代码）再打开同一个数据库。
   * 实测（Dexie 4.4.7 + fake-indexeddb）：能打开，连接的版本号显示为 3；旧表定义下的 13 张表照常读写；
   * `restorePoints`、`restorePointData` 两个对象仓库仍留在数据库里（没有被删除，数据完好），
   * 只是版本 3 的表定义不认识它们；再用版本 4 的代码打开，恢复点完好。
   * 这只是 fake-indexeddb 上的行为；真实浏览器的 IndexedDB 另由发布前人工核对。
   */
  it('回滚实测：用版本 3 的定义打开已升级到 4 的库', async () => {
    const name = newName();
    await seedVersion3(name);
    const v4 = await openDatabase({ name, migrations: V4_MIGRATIONS, now: FIXED_NOW });
    const id = '00000000-0000-4000-8000-0000000fb001';
    await v4.restorePoints.add({
      id,
      createdAt: '2026-06-01T00:00:00.000Z',
      reason: 'before-restore',
      counts: { people: 3, trips: 4, plannedTrips: 2 },
      schemaVersion: 4,
    });
    await v4.restorePointData.add({ id, tables: (await readThirteen(v4)) as never });
    v4.close();

    const old = await openDatabase({ name, migrations: V3_MIGRATIONS, now: FIXED_NOW });
    expect(old.isOpen()).toBe(true);
    expect(old.verno).toBe(3);
    expect(old.tables.map((table) => table.name)).not.toContain('restorePoints');
    expect(await old.people.count()).toBe(3);
    expect(await old.trips.count()).toBe(4);
    expect(await old.plannedTrips.count()).toBe(2);
    expect([...old.backendDB().objectStoreNames]).toEqual(
      expect.arrayContaining(['restorePoints', 'restorePointData']),
    );
    // 旧定义下写入也能成功。
    await old.people.update(BACKUP_FAMILY_PERSON_ID, { nickname: 'Test Mom (old code)' });
    old.close();

    const again = await openDatabase({ name, migrations: V4_MIGRATIONS, now: FIXED_NOW });
    expect(again.verno).toBe(4);
    expect(await again.restorePoints.count()).toBe(1);
    expect(await again.restorePointData.count()).toBe(1);
    expect((await again.people.get(BACKUP_FAMILY_PERSON_ID))?.nickname).toBe('Test Mom (old code)');
    again.close();
  });
});

// ── 版本 5（申请进度） ───────────────────────────────────────────────────────

const RESTORE_POINT_ID = '00000000-0000-4000-8000-0000000fc001';

/** 版本 4 的数据库：13 张数据表都有行（households 和 settings 带 schemaVersion 4），另有一个恢复点。 */
async function seedVersion4(name: string): Promise<Record<string, unknown[]>> {
  const v4 = await openDatabase({ name, migrations: V4_MIGRATIONS, now: FIXED_NOW });
  const tables = buildBackupFamily().tables;
  await v4.households.clear();
  for (const table of V4_DATA_TABLES) {
    const rows = tables[table].map((row) =>
      table === 'households' || table === 'settings' ? { ...row, schemaVersion: 4 } : row,
    );
    await v4.table(table).bulkPut(rows as unknown[]);
  }
  const snapshot = await readThirteen(v4);
  await v4.restorePoints.add({
    id: RESTORE_POINT_ID,
    createdAt: '2026-06-01T00:00:00.000Z',
    reason: 'before-restore',
    counts: { people: 3, trips: 4, plannedTrips: 2 },
    schemaVersion: 4,
  });
  await v4.restorePointData.add({ id: RESTORE_POINT_ID, tables: snapshot as never });
  v4.close();
  return snapshot;
}

describe('数据格式升级：版本 4 到版本 5（申请进度）', () => {
  it('当前版本是 5，MIGRATIONS 以 MIGRATION_V5 结尾', () => {
    expect(SCHEMA_VERSION).toBe(5);
    expect(MIGRATIONS.map((migration) => migration.version)).toEqual([2, 3, 4, 5]);
    expect(MIGRATIONS[3]).toBe(MIGRATION_V5);
  });

  it('升级后原有 13 张数据表行数和内容不变，申请表为空，共 16 张表，版本改为 5', async () => {
    const name = newName();
    const before = await seedVersion4(name);
    const expected = buildBackupFamily().tables;

    const v5 = await openDatabase({ name, now: FIXED_NOW });
    expect(v5.verno).toBe(5);
    expect(v5.tables).toHaveLength(16);
    expect(v5.tables.map((table) => table.name)).toEqual(
      expect.arrayContaining(['applications', 'restorePoints', 'restorePointData']),
    );
    const after = await readThirteen(v5);
    for (const table of V4_DATA_TABLES) {
      expect(after[table], table).toEqual(
        table === 'households' || table === 'settings' ? expected[table] : before[table],
      );
      expect(after[table]?.length, table).toBe(before[table]?.length);
    }
    expect(await v5.applications.count()).toBe(0);
    expect((await v5.households.toArray())[0]?.schemaVersion).toBe(5);
    expect((await v5.settings.get('local'))?.schemaVersion).toBe(5);
    // 恢复点原样保留，仍是版本 4。
    expect((await v5.restorePoints.get(RESTORE_POINT_ID))?.schemaVersion).toBe(4);
    expect(await v5.restorePointData.count()).toBe(1);
    v5.close();
  });

  it('申请表的 profileId 索引可用', async () => {
    const name = newName();
    await seedVersion4(name);
    const v5 = await openDatabase({ name, now: FIXED_NOW });
    const stamp = '2026-06-01T00:00:00.000Z';
    await v5.applications.bulkAdd([
      {
        id: '00000000-0000-4000-8000-0000000fd001',
        profileId: BACKUP_FAMILY_PERSON_ID,
        kind: 'pr',
        status: 'in-progress',
        endDate: null,
        steps: [],
        createdAt: stamp,
        updatedAt: stamp,
      },
      {
        id: '00000000-0000-4000-8000-0000000fd002',
        profileId: '00000000-0000-4000-8000-0000000fd0ff',
        kind: 'citizenship',
        status: 'in-progress',
        endDate: null,
        steps: [],
        createdAt: stamp,
        updatedAt: stamp,
      },
    ]);
    const own = await v5.applications.where('profileId').equals(BACKUP_FAMILY_PERSON_ID).toArray();
    expect(own.map((row) => row.id)).toEqual(['00000000-0000-4000-8000-0000000fd001']);
    v5.close();
  });

  it('升级后再次打开不再改动数据，也不重复建立 Household', async () => {
    const name = newName();
    await seedVersion4(name);
    (await openDatabase({ name, now: FIXED_NOW })).close();
    const again = await openDatabase({ name, now: FIXED_NOW });
    expect(await again.households.count()).toBe(1);
    expect(await again.people.count()).toBe(3);
    expect(await again.applications.count()).toBe(0);
    again.close();
  });

  it('upgrade 抛错：整个升级回滚，用版本 4 的定义仍能原样打开', async () => {
    const name = newName();
    const before = await seedVersion4(name);
    const failing = {
      ...MIGRATION_V5,
      async upgrade(transaction: Parameters<NonNullable<typeof MIGRATION_V5.upgrade>>[0]) {
        await transaction.table('households').toCollection().modify({ schemaVersion: 5 });
        throw new Error('INJECTED_UPGRADE_FAILURE');
      },
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(
      openDatabase({ name, migrations: [...V4_MIGRATIONS, failing], now: FIXED_NOW }),
    ).rejects.toMatchObject({ name: 'StorageFailure' });
    warn.mockRestore();

    const reopened = await openDatabase({ name, migrations: V4_MIGRATIONS, now: FIXED_NOW });
    expect(reopened.verno).toBe(4);
    expect(reopened.tables.map((table) => table.name)).not.toContain('applications');
    expect(await readThirteen(reopened)).toEqual(before);
    reopened.close();
  });
});

const BACKUP_FAMILY_PERSON_ID = buildBackupFamily().tables.people[0]!.id;
