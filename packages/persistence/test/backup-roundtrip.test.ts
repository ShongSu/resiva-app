import {
  BACKUP_TABLE_NAMES,
  evaluateCitizenshipResidency,
  evaluatePrResidency,
  type BackupPayload,
} from '@resiva/domain';
import {
  BACKUP_FAMILY_IDS,
  BACKUP_FIXTURE_TODAY,
  buildBackupFamily,
  buildBackupV2File,
} from '@resiva/test-fixtures';
import { describe, expect, it } from 'vitest';
import { checkBackupSync, dataToTables } from '../src';
import { setupStorage } from './helpers';

/**
 * 往返契约（规格 T2，PRD T-21）：导出 → 重置 → 恢复之后，14 张表逐行等于导出的 `payload.data`，
 * 每个人在 2026-06-01 的永久居民和入籍结果与导出前完全相等。
 */

type Storage = Awaited<ReturnType<typeof setupStorage>>;

async function readThirteen(storage: Storage): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const name of BACKUP_TABLE_NAMES) out[name] = await storage.db.table(name).toArray();
  return out;
}

/** 每个人（包括已归档的）在评估日的两条规则结果。 */
async function resultsOf(storage: Storage) {
  const results: Record<string, unknown> = {};
  for (const id of [BACKUP_FAMILY_IDS.mom, BACKUP_FAMILY_IDS.dad, BACKUP_FAMILY_IDS.oldKid]) {
    const snapshot = await storage.facts.getPersonSnapshot(id);
    if (!snapshot.ok) throw new Error(`snapshot failed for ${id}`);
    const input = { snapshot: snapshot.value, evaluationDate: BACKUP_FIXTURE_TODAY };
    results[id] = {
      pr: evaluatePrResidency(input),
      citizenship: evaluateCitizenshipResidency(input),
    };
  }
  return results;
}

async function seeded(): Promise<Storage> {
  const storage = await setupStorage();
  const seed = await storage.dataTransaction.replaceAll({
    source: 'file',
    payload: buildBackupFamily().payload,
  });
  expect(seed.ok).toBe(true);
  return storage;
}

describe('备份往返契约（T2）', () => {
  it('导出、重置、恢复：14 张表逐行等于导出的 payload.data', async () => {
    const storage = await seeded();
    const exported = await storage.dataTransaction.exportBackup();
    if (!exported.ok) throw new Error('export failed');
    expect(exported.value.droppedCount).toBe(0);
    const payload = exported.value.payload;

    // 文件文本经过一次序列化再检查，和用户真正保存、选择文件的路径一致。
    const checked = checkBackupSync(JSON.stringify(payload));
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;

    const reset = await storage.dataTransaction.resetAll({
      keepRestorePoint: false,
      language: 'en-CA',
    });
    expect(reset.ok).toBe(true);
    expect(await storage.db.people.count()).toBe(0);

    const restored = await storage.dataTransaction.replaceAll({
      source: 'file',
      payload: checked.payload,
    });
    expect(restored).toEqual({ ok: true, value: { people: 3, trips: 4, plannedTrips: 2 } });

    const expected = dataToTables(payload.data as unknown as Record<string, unknown>);
    expect(await readThirteen(storage)).toEqual(expected);
  });

  it('每个人在 2026-06-01 的永久居民和入籍结果与导出前相等', async () => {
    const storage = await seeded();
    const before = await resultsOf(storage);
    // 防止"两边都是错误"的假相等：夹具里的人都能算出结果。
    for (const entry of Object.values(before) as Array<{ pr: { ok: boolean } }>) {
      expect(entry.pr.ok).toBe(true);
    }

    const exported = await storage.dataTransaction.exportBackup();
    if (!exported.ok) throw new Error('export failed');
    await storage.dataTransaction.resetAll({ keepRestorePoint: false, language: 'zh-Hans' });
    await storage.dataTransaction.replaceAll({ source: 'file', payload: exported.value.payload });

    expect(await resultsOf(storage)).toEqual(before);
  });

  it('再导出一次：除 exportedAt 和 lastBackupAt 外与第一次完全相同（幂等）', async () => {
    const storage = await seeded();
    const first = await storage.dataTransaction.exportBackup();
    if (!first.ok) throw new Error('export failed');
    await storage.dataTransaction.resetAll({ keepRestorePoint: false, language: 'en-CA' });
    await storage.dataTransaction.replaceAll({ source: 'file', payload: first.value.payload });
    const second = await storage.dataTransaction.exportBackup();
    if (!second.ok) throw new Error('export failed');
    expect(second.value.droppedCount).toBe(0);
    const strip = (payload: BackupPayload) => ({
      ...payload.data,
      settings: { ...payload.data.settings, lastBackupAt: null },
    });
    expect(strip(second.value.payload)).toEqual(strip(first.value.payload));
    expect(second.value.payload.exportedAt >= first.value.payload.exportedAt).toBe(true);
  });

  it('出生日期往返：有的保留，没有的仍然没有（BR6.2）', async () => {
    const storage = await seeded();
    const exported = await storage.dataTransaction.exportBackup();
    if (!exported.ok) throw new Error('export failed');
    await storage.dataTransaction.resetAll({ keepRestorePoint: false, language: 'en-CA' });
    const checked = checkBackupSync(JSON.stringify(exported.value.payload));
    if (!checked.ok) throw new Error('check failed');
    await storage.dataTransaction.replaceAll({ source: 'file', payload: checked.payload });
    const dad = await storage.db.people.get(BACKUP_FAMILY_IDS.dad);
    const mom = await storage.db.people.get(BACKUP_FAMILY_IDS.mom);
    expect(dad?.birthDate).toBe('1985-03-04');
    expect(mom?.birthDate).toBeUndefined();
  });

  it('第 4 版以前的旧备份恢复后，出生日期保留（BR6.1）', async () => {
    const storage = await setupStorage();
    // 版本 2 夹具里没有人带出生日期，这里给第一个人加上一个（可选字段，旧格式本来就允许）。
    const v2 = buildBackupV2File();
    const people = [...(v2.data['people'] as Array<Record<string, unknown>>)];
    people[0] = { ...people[0], birthDate: '1982-07-09' };
    const withBirth = { ...v2, data: { ...v2.data, people } };
    const checked = checkBackupSync(JSON.stringify(withBirth));
    if (!checked.ok) throw new Error('check failed');
    const restored = await storage.dataTransaction.replaceAll({
      source: 'file',
      payload: checked.payload,
    });
    expect(restored.ok).toBe(true);
    const expected = checked.payload.data.people.find((p) => p.birthDate !== undefined);
    expect(expected?.birthDate).toBeDefined();
    const row = await storage.db.people.get(expected!.id);
    expect(row?.birthDate).toBe(expected?.birthDate);
  });

  it('保留恢复点的重置之后，用恢复点恢复，结果也与导出前相等', async () => {
    const storage = await seeded();
    const before = await resultsOf(storage);
    const rowsBefore = await readThirteen(storage);
    await storage.dataTransaction.resetAll({ keepRestorePoint: true, language: 'en-CA' });
    const listed = await storage.dataTransaction.listRestorePoints();
    if (!listed.ok) throw new Error('list failed');
    const restored = await storage.dataTransaction.replaceAll({
      source: 'restorePoint',
      id: listed.value[0]!.id,
    });
    expect(restored.ok).toBe(true);
    expect(await readThirteen(storage)).toEqual(rowsBefore);
    expect(await resultsOf(storage)).toEqual(before);
  });
});

describe('备份往返：申请（NFR2.2、NFR2.3）', () => {
  it('两人带申请和步骤：导出、重置、恢复后每个字段一致', async () => {
    const storage = await seeded();
    const momPr = await storage.facts.saveApplication({
      profileId: BACKUP_FAMILY_IDS.mom,
      kind: 'pr',
      status: 'in-progress',
      steps: [
        { presetKey: 'submitted', date: '2026-06-01' },
        { presetKey: 'biometrics', date: '2026-07-01' },
        { customName: 'Test follow-up', date: '2026-07-01' },
      ],
      notes: 'Test note',
    });
    const dadOther = await storage.facts.saveApplication({
      profileId: BACKUP_FAMILY_IDS.dad,
      kind: 'other',
      otherName: 'Test sponsorship',
      status: 'ended',
      endDate: '2026-09-30',
      steps: [{ customName: 'Test filed', date: '2026-03-01' }],
    });
    expect(momPr.ok && dadOther.ok).toBe(true);
    const rowsBefore = await storage.db.applications.toArray();
    expect(rowsBefore).toHaveLength(2);

    const exported = await storage.dataTransaction.exportBackup();
    if (!exported.ok) throw new Error('export failed');
    expect(exported.value.droppedCount).toBe(0);
    expect(exported.value.payload.data.applications).toHaveLength(2);
    const checked = checkBackupSync(JSON.stringify(exported.value.payload));
    if (!checked.ok) throw new Error('check failed');

    await storage.dataTransaction.resetAll({ keepRestorePoint: false, language: 'en-CA' });
    expect(await storage.db.applications.count()).toBe(0);
    const restored = await storage.dataTransaction.replaceAll({
      source: 'file',
      payload: checked.payload,
    });
    expect(restored.ok).toBe(true);
    expect(await storage.db.applications.toArray()).toEqual(rowsBefore);
  });

  it('第 4 版恢复点（没有申请表）升级后能预览和恢复，申请为空', async () => {
    const storage = await seeded();
    const id = '00000000-0000-4000-8000-0000000fe001';
    const { applications: _none, ...v4Tables } = buildBackupFamily().tables;
    const tables = {
      ...v4Tables,
      households: v4Tables.households.map((row) => ({ ...row, schemaVersion: 4 })),
      settings: v4Tables.settings.map((row) => ({ ...row, schemaVersion: 4 })),
    };
    await storage.db.restorePoints.add({
      id,
      createdAt: '2026-06-01T00:00:00.000Z',
      reason: 'before-restore',
      counts: { people: 3, trips: 4, plannedTrips: 2 },
      schemaVersion: 4,
    });
    await storage.db.restorePointData.add({ id, tables: tables as never });
    // 当前库里有一条申请：恢复到第 4 版的点之后它应该没有了。
    await storage.facts.saveApplication({
      profileId: BACKUP_FAMILY_IDS.mom,
      kind: 'citizenship',
      status: 'in-progress',
      steps: [],
    });
    expect(await storage.db.applications.count()).toBe(1);

    const preview = await storage.dataTransaction.getRestorePoint(id);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.value.tables.applications).toEqual([]);
    expect((preview.value.tables.households[0] as { schemaVersion: number }).schemaVersion).toBe(5);

    const restored = await storage.dataTransaction.replaceAll({ source: 'restorePoint', id });
    expect(restored).toEqual({ ok: true, value: { people: 3, trips: 4, plannedTrips: 2 } });
    expect(await storage.db.applications.count()).toBe(0);
    expect((await storage.db.households.toArray())[0]?.schemaVersion).toBe(5);
  });
});
