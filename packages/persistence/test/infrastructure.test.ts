import { describe, expect, it, vi } from 'vitest';
import { StorageFailure } from '@resiva/domain';
import {
  MIGRATION_V2,
  MIGRATION_V3,
  MIGRATION_V4,
  MIGRATION_V5,
  ResivaDb,
  applySchema,
  createDataChangeBus,
  getPersistenceStatus,
  openDatabase,
  requestPersistence,
  toStorageFailure,
} from '../src';
import { FIXED_NOW, personInput, setupStorage } from './helpers';

describe('persistence: settings', () => {
  it('returns defaults before anything is saved, then saves patches', async () => {
    const { settings, events } = await setupStorage();
    expect(await settings.get()).toMatchObject({
      language: 'en-CA',
      theme: 'system',
      onboardingCompleted: false,
      backupReminderFrequencyDays: 30,
      schemaVersion: 5,
    });
    const saved = await settings.update({ language: 'zh-Hans', theme: 'dark' });
    expect(saved.ok && saved.value).toMatchObject({ language: 'zh-Hans', theme: 'dark' });
    expect(await settings.get()).toMatchObject({ language: 'zh-Hans', theme: 'dark' });
    expect(events.at(-1)).toMatchObject({ kind: 'settings', profileIds: [] });
  });

  it('rejects invalid patches without writing', async () => {
    const { settings, db } = await setupStorage();
    const result = await settings.update({ language: 'fr-CA' as never });
    expect(result.ok ? null : result.error.code).toBe('VALIDATION_FAILED');
    expect(await db.settings.count()).toBe(0);
  });
});

describe('persistence: schema versions and connections', () => {
  it('rolls back a failed upgrade and leaves version 1 data intact', async () => {
    const name = `resiva-upgrade-${Date.now()}`;
    const v1 = await openDatabase({ name, migrations: [], now: FIXED_NOW });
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
    v1.close();
    const failing = [
      {
        version: 2,
        stores: { settings: 'id, language' },
        upgrade: () => {
          throw new Error('SIMULATED_UPGRADE_FAILURE');
        },
      },
    ];
    await expect(
      openDatabase({ name, migrations: failing, now: FIXED_NOW }),
    ).rejects.toBeInstanceOf(StorageFailure);
    const reopened = await openDatabase({ name, migrations: [], now: FIXED_NOW });
    expect(reopened.verno).toBe(1);
    expect((await reopened.settings.get('local'))?.language).toBe('zh-Hans');
    reopened.close();
  });

  it('closes the old connection and notifies when a newer version opens', async () => {
    const name = `resiva-versionchange-${Date.now()}`;
    const onVersionChange = vi.fn();
    const old = await openDatabase({ name, onVersionChange, now: FIXED_NOW });
    const newer = await openDatabase({
      name,
      now: FIXED_NOW,
      migrations: [
        MIGRATION_V2,
        MIGRATION_V3,
        MIGRATION_V4,
        MIGRATION_V5,
        { version: 6, stores: { settings: 'id' } },
      ],
    });
    expect(onVersionChange).toHaveBeenCalledTimes(1);
    expect(old.isOpen()).toBe(false);
    newer.close();
  });

  it('rejects migrations whose versions do not increase', () => {
    expect(() => applySchema(new ResivaDb('x'), [{ version: 1, stores: {} }])).toThrow(RangeError);
  });

  it('maps Dexie and IndexedDB errors to StorageFailure reasons', () => {
    expect(toStorageFailure({ name: 'QuotaExceededError' }).reason).toBe('QUOTA_EXCEEDED');
    expect(
      toStorageFailure({ name: 'AbortError', inner: { name: 'QuotaExceededError' } }).reason,
    ).toBe('QUOTA_EXCEEDED');
    expect(toStorageFailure({ name: 'DatabaseClosedError' }).reason).toBe('DATABASE_UNAVAILABLE');
    expect(toStorageFailure({ name: 'AbortError' }).reason).toBe('TRANSACTION_ABORTED');
    expect(toStorageFailure(new Error('x')).reason).toBe('UNKNOWN');
    const original = new StorageFailure('CORRUPT_DATA');
    expect(toStorageFailure(original)).toBe(original);
  });

  it('reports DATABASE_UNAVAILABLE when the connection is closed', async () => {
    const { db, facts, settings } = await setupStorage();
    db.close();
    await expect(facts.listPeople()).rejects.toMatchObject({ reason: 'DATABASE_UNAVAILABLE' });
    await expect(settings.get()).rejects.toMatchObject({ reason: 'DATABASE_UNAVAILABLE' });
  });
});

describe('persistence: change bus and storage persistence', () => {
  it('stops notifying after unsubscribe and isolates failing handlers', () => {
    const errors: unknown[] = [];
    const bus = createDataChangeBus({ onHandlerError: (error) => errors.push(error) });
    const received: string[] = [];
    const unsubscribe = bus.subscribe((event) => received.push(event.kind));
    bus.subscribe(() => {
      throw new Error('handler failed');
    });
    const event = { kind: 'trip' as const, profileIds: [], occurredAt: '2026-12-22T00:00:00.000Z' };
    bus.publish(event);
    unsubscribe();
    bus.publish(event);
    expect(received).toEqual(['trip']);
    expect(errors).toHaveLength(2);
  });

  it('reports persistent storage as granted, denied or unsupported', async () => {
    expect(await requestPersistence({ persist: async () => true })).toBe('granted');
    expect(await requestPersistence({ persist: async () => false })).toBe('denied');
    expect(await requestPersistence({})).toBe('unsupported');
    expect(
      await requestPersistence({
        persist: async () => {
          throw new Error('blocked');
        },
      }),
    ).toBe('unsupported');
    expect(await getPersistenceStatus({ persisted: async () => true })).toBe('granted');
    expect(await getPersistenceStatus(undefined)).toBe('unsupported');
  });

  it('does not create people when only settings change', async () => {
    const { settings, facts } = await setupStorage();
    await settings.update({ onboardingCompleted: true });
    expect(await facts.listPeople()).toEqual([]);
    const created = await facts.createPerson(personInput());
    expect(created.ok).toBe(true);
  });
});
