import { describe, expect, it, vi } from 'vitest';
import { MIGRATION_V2, ResivaDb, openDatabase } from '../src';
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
