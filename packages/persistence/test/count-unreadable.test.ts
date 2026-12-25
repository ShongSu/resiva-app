import { BACKUP_TABLE_NAMES, type BackupPayload, type RawBackupTables } from '@resiva/domain';
import { buildBackupFamily, buildCorruptRow } from '@resiva/test-fixtures';
import { describe, expect, it, vi } from 'vitest';
import { countUnreadable, readAllTables, toBackupPayload } from '../src';
import { setupStorage } from './helpers';

/**
 * NFR8.19：`countUnreadable` 与 `toBackupPayload` 同一套校验，只数不剔除；
 * `DataTransaction.countUnreadableRows` 在只读事务里读出 13 张表后数。
 */

const OPTIONS = { exportedAt: '2026-12-22T10:00:00.000Z', appVersion: '0.0.0' } as const;

function familyRaw(): { -readonly [K in keyof RawBackupTables]: unknown[] } {
  const family = buildBackupFamily();
  return Object.fromEntries(
    BACKUP_TABLE_NAMES.map((name) => [name, [...family.tables[name]] as unknown[]]),
  ) as { -readonly [K in keyof RawBackupTables]: unknown[] };
}

function droppedOf(raw: RawBackupTables): number {
  const built = toBackupPayload(raw, OPTIONS);
  if (!built.ok) throw new Error('NO_HOUSEHOLD');
  return built.droppedCount;
}

describe('countUnreadable', () => {
  it('is 0 for a clean family, matching droppedCount', () => {
    const raw = familyRaw();
    expect(countUnreadable(raw)).toBe(0);
    expect(countUnreadable(raw)).toBe(droppedOf(raw));
  });

  it('counts a corrupt row and the rows that depend on it, equal to droppedCount, without changing the input', () => {
    const raw = familyRaw();
    raw.statusPeriods.push(buildCorruptRow('statusPeriods'));
    raw.documents.push(buildCorruptRow('documents'));
    const before = structuredClone(raw);
    expect(countUnreadable(raw)).toBe(2);
    expect(countUnreadable(raw)).toBe(droppedOf(raw));
    expect(raw).toEqual(before);
  });

  it('counts dependents of a corrupt scenario like toBackupPayload does', () => {
    const raw = familyRaw();
    raw.scenarios[0] = { ...(raw.scenarios[0] as object), name: 123 };
    expect(countUnreadable(raw)).toBeGreaterThan(1);
    expect(countUnreadable(raw)).toBe(droppedOf(raw));
  });

  it('counts a settings row that cannot be repaired as 1', () => {
    const raw = familyRaw();
    raw.settings[0] = { ...(raw.settings[0] as object), language: 'xx' };
    expect(countUnreadable(raw)).toBe(1);
    expect(countUnreadable(raw)).toBe(droppedOf(raw));
  });

  it('counts every non-settings row when no household can be read', () => {
    const raw = familyRaw();
    raw.households[0] = { ...(raw.households[0] as object), displayName: 5 };
    const expected =
      raw.households.length +
      raw.people.length +
      raw.statusPeriods.length +
      raw.coveragePeriods.length +
      raw.ruleExceptions.length +
      raw.exclusionPeriods.length +
      raw.documents.length +
      raw.trips.length +
      raw.tripParticipations.length +
      raw.scenarios.length +
      raw.plannedTrips.length +
      raw.plannedParticipations.length;
    expect(countUnreadable(raw)).toBe(expected);
  });

  it('is 0 for an empty store', () => {
    const empty = Object.fromEntries(BACKUP_TABLE_NAMES.map((name) => [name, []])) as never;
    expect(countUnreadable(empty)).toBe(0);
  });
});

describe('DataTransaction.countUnreadableRows', () => {
  async function seeded() {
    const storage = await setupStorage();
    const payload: BackupPayload = buildBackupFamily().payload;
    const replaced = await storage.dataTransaction.replaceAll({ source: 'file', payload });
    if (!replaced.ok) throw new Error('seed failed');
    storage.events.length = 0;
    return storage;
  }

  it('returns 0 for a clean database, and also for an empty one', async () => {
    const empty = await setupStorage();
    expect(await empty.dataTransaction.countUnreadableRows()).toEqual({ ok: true, value: 0 });
    const storage = await seeded();
    expect(await storage.dataTransaction.countUnreadableRows()).toEqual({ ok: true, value: 0 });
  });

  it('returns the number of corrupt rows, equal to exportBackup droppedCount, and writes nothing', async () => {
    const storage = await seeded();
    await storage.db.table('statusPeriods').put(buildCorruptRow('statusPeriods'));
    await storage.db.table('documents').put(buildCorruptRow('documents'));
    await storage.db.table('ruleExceptions').put(buildCorruptRow('ruleExceptions'));
    const writes = BACKUP_TABLE_NAMES.map((name) => vi.spyOn(storage.db.table(name), 'put'));
    const before = await readAllTables(storage.db);
    const counted = await storage.dataTransaction.countUnreadableRows();
    expect(counted).toEqual({ ok: true, value: 3 });
    const exported = await storage.dataTransaction.exportBackup();
    if (!exported.ok) throw new Error('export failed');
    expect(exported.value.droppedCount).toBe(3);
    for (const spy of writes) expect(spy).not.toHaveBeenCalled();
    expect(await readAllTables(storage.db)).toEqual(before);
    expect(storage.events).toEqual([]);
  });
});
