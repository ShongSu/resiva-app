import {
  BACKUP_TABLE_NAMES,
  RESTORE_POINT_LIMIT,
  type BackupPayload,
  type DataChanged,
  type Id,
  type ValidatedImportGroup,
} from '@resiva/domain';
import {
  BACKUP_FAMILY_IDS,
  buildBackupFamily,
  buildBackupScaleFixture,
  buildBackupV2File,
  buildCorruptRow,
} from '@resiva/test-fixtures';
import { describe, expect, it, vi } from 'vitest';
import {
  checkBackupSync,
  createDataTransaction,
  createStorageServices,
  dataToTables,
  openDatabase,
  type ResivaDb,
} from '../src';
import { FIXED_NOW, TODAY, personInput, setupStorage, tripInput } from './helpers';

/**
 * U6 存储层（代码生成计划 Step 8）：导出、整体替换、恢复点、重置、带恢复点的导入。
 * 数据库是 fake-indexeddb；注入失败用 `vi.spyOn(表, 方法).mockRejectedValueOnce(...)`，
 * 回滚检查比较 16 张表（14 张数据表加两张恢复点表）逐项相等。
 */

type Storage = Awaited<ReturnType<typeof setupStorage>>;

const ALL_TABLE_NAMES = [...BACKUP_TABLE_NAMES, 'restorePoints', 'restorePointData'] as const;

/** 16 张表的全部行（按主键顺序）。 */
async function dump(db: ResivaDb): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const name of ALL_TABLE_NAMES) out[name] = await db.table(name).toArray();
  return out;
}

/**
 * 注入和计数要包在实现真正调用的那个表对象上。实测（Dexie 4 + fake-indexeddb）：`db.table(name)` 和
 * `db.<name>` 是两个不同的对象，包一个不会拦到另一个。实现里 13 张数据表走 `db.table(name)`
 * （`dataTables`），两张恢复点表走 `db.restorePoints`、`db.restorePointData`。
 */
const RESTORE_TABLES: ReadonlyArray<string> = ['restorePoints', 'restorePointData'];
function tableOf(db: ResivaDb, name: string) {
  return RESTORE_TABLES.includes(name) ? db[name as 'restorePoints'] : db.table(name);
}

async function replaceWith(storage: Storage, payload: BackupPayload) {
  const result = await storage.dataTransaction.replaceAll({ source: 'file', payload });
  if (!result.ok) throw new Error(`replaceAll failed: ${result.error.code}`);
  return result.value;
}

const familyPayload = (): BackupPayload => buildBackupFamily().payload;

/** 把家庭夹具通过 `replaceAll` 写进库（同时留下一个 before-restore 恢复点）。 */
async function seedFamily(storage: Storage): Promise<void> {
  await replaceWith(storage, familyPayload());
  storage.events.length = 0;
}

async function exportOk(storage: Pick<Storage, 'dataTransaction'>) {
  const result = await storage.dataTransaction.exportBackup();
  if (!result.ok) throw new Error(`export failed: ${result.error.code}`);
  return result.value;
}

async function restorePointList(storage: Pick<Storage, 'dataTransaction'>) {
  const listed = await storage.dataTransaction.listRestorePoints();
  if (!listed.ok) throw new Error('list failed');
  return listed.value;
}

const injected = () => new Error('INJECTED_FAILURE');

// ── 导出 ─────────────────────────────────────────────────────────────────────

describe('exportBackup', () => {
  it('每张数据表只读一次（toArray 一次），不写任何表', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const reads = BACKUP_TABLE_NAMES.map((name) => vi.spyOn(storage.db.table(name), 'toArray'));
    const writes = ALL_TABLE_NAMES.flatMap((name) =>
      (['add', 'put', 'bulkAdd', 'bulkPut', 'bulkDelete', 'clear', 'delete'] as const).map(
        (method) => vi.spyOn(tableOf(storage.db, name), method as 'add'),
      ),
    );
    await exportBackup(storage);
    for (const spy of reads) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of writes) expect(spy).not.toHaveBeenCalled();
    expect(storage.events).toEqual([]);
  });

  it('家庭数据原样导出：droppedCount 为 0，通过恢复检查，lastBackupAt 等于 exportedAt', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const exported = await exportOk(storage);
    expect(exported.droppedCount).toBe(0);
    const family = buildBackupFamily().payload;
    expect(exported.payload.format).toBe('resiva-backup');
    expect(exported.payload.schemaVersion).toBe(5);
    expect(exported.payload.encrypted).toBe(false);
    expect(exported.payload.data).toEqual({
      ...family.data,
      settings: { ...family.data.settings, lastBackupAt: exported.payload.exportedAt },
    });
    expect(checkBackupSync(JSON.stringify(exported.payload)).ok).toBe(true);
  });

  it('写进文件的 appVersion 取自注入的参数', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const versioned = createDataTransaction({
      db: storage.db,
      bus: storage.bus,
      today: () => TODAY,
      now: FIXED_NOW,
      appVersion: '1.2.3',
    });
    const exported = await exportOk({ dataTransaction: versioned });
    expect(exported.payload.appVersion).toBe('1.2.3');
    expect(exported.payload.exportedAt).toBe(FIXED_NOW());
  });

  it('空库导出：没有人，家庭和默认设置都在，通过恢复检查', async () => {
    const storage = await setupStorage();
    const exported = await exportOk(storage);
    expect(exported.droppedCount).toBe(0);
    expect(exported.payload.data.people).toEqual([]);
    expect(exported.payload.data.settings.language).toBe('en-CA');
    expect(checkBackupSync(JSON.stringify(exported.payload)).ok).toBe(true);
  });

  /**
   * 每类损坏行：剔除它和依赖它的行；导出的文件仍能通过恢复检查；droppedCount 是实际少掉的行数。
   * 家庭夹具的依赖：
   *   Test Mom：状态、覆盖、例外、证件各 1 条，2 条参与记录（共享出行、自己的出行），2 条计划参与记录；
   *   她的出行 momTrip 只有她一个人，所以跟着剔除；共享出行还有 Test Dad，保留。
   *   情景有 2 条计划和 3 条计划参与记录；共享出行有 2 条参与记录；第一条计划有 2 条计划参与记录。
   */
  it.each<{
    name: string;
    corrupt: (db: ResivaDb) => Promise<void>;
    dropped: number;
    check: (data: BackupPayload['data']) => void;
  }>([
    {
      name: 'scenarios：情景损坏，两条计划和三条计划参与记录一起剔除',
      corrupt: async (db) => {
        await db.table('scenarios').put({ ...(await db.scenarios.toArray())[0], name: 123 });
      },
      dropped: 1 + 2 + 3,
      check: (data) => {
        expect(data.scenarios).toEqual([]);
        expect(data.plannedTrips).toEqual([]);
        expect(data.plannedParticipations).toEqual([]);
        expect(data.trips).toHaveLength(4);
      },
    },
    {
      name: 'people：Test Mom 损坏，她名下的记录和只有她参与的出行一起剔除',
      corrupt: async (db) => {
        await db
          .table('people')
          .put({ ...(await db.people.get(BACKUP_FAMILY_IDS.mom)), nickname: 5 });
      },
      // 人 1 + 状态 1 + 覆盖 1 + 例外 1 + 证件 1 + 参与记录 2 + 只有她的出行 1 + 计划参与记录 2
      dropped: 1 + 1 + 1 + 1 + 1 + 2 + 1 + 2,
      check: (data) => {
        expect(data.people.map((row) => row.nickname)).toEqual(['Test Dad', 'Test Old Kid']);
        expect(data.trips.map((row) => row.id)).not.toContain(BACKUP_FAMILY_IDS.momTrip);
        expect(data.trips.map((row) => row.id)).toContain(BACKUP_FAMILY_IDS.sharedTrip);
      },
    },
    {
      name: 'trips：共享出行损坏，它的两条参与记录一起剔除',
      corrupt: async (db) => {
        await db
          .table('trips')
          .put({ ...(await db.trips.get(BACKUP_FAMILY_IDS.sharedTrip)), createdAt: 'bad' });
      },
      dropped: 1 + 2,
      check: (data) => {
        expect(data.trips.map((row) => row.id)).not.toContain(BACKUP_FAMILY_IDS.sharedTrip);
        expect(data.tripParticipations).toHaveLength(3);
      },
    },
    {
      name: 'plannedTrips：第一条计划损坏，它的两条计划参与记录一起剔除',
      corrupt: async (db) => {
        await db.table('plannedTrips').put({
          ...(await db.plannedTrips.get(BACKUP_FAMILY_IDS.plannedTrip)),
          status: 'unknown-status',
        });
      },
      dropped: 1 + 2,
      check: (data) => {
        expect(data.plannedTrips.map((row) => row.id)).toEqual([BACKUP_FAMILY_IDS.convertedPlan]);
        expect(data.plannedParticipations).toHaveLength(1);
      },
    },
    {
      name: '互不相关的损坏行（夹具生成）：各剔除自己一条',
      corrupt: async (db) => {
        await db.table('statusPeriods').put(buildCorruptRow('statusPeriods'));
        await db.table('documents').put(buildCorruptRow('documents'));
        await db.table('ruleExceptions').put(buildCorruptRow('ruleExceptions'));
      },
      dropped: 3,
      check: (data) => {
        expect(data.statusPeriods).toHaveLength(3);
        expect(data.documents).toHaveLength(2);
      },
    },
  ])('$name', async ({ corrupt, dropped, check }) => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await corrupt(storage.db);
    const before = await dump(storage.db);
    const exported = await exportOk(storage);
    expect(exported.droppedCount).toBe(dropped);
    expect(checkBackupSync(JSON.stringify(exported.payload)).ok).toBe(true);
    check(exported.payload.data);
    // 导出只读：库里的损坏行原样还在。
    expect(await dump(storage.db)).toEqual(before);
  });

  it('settings 里的坏值先修复：安全余量越界被收回范围，不算剔除', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await storage.db.table('settings').put({
      ...(await storage.db.settings.get('local')),
      citizenshipSafetyMarginDays: 9999,
      backupReminderFrequencyDays: 11,
    });
    const exported = await exportOk(storage);
    expect(exported.droppedCount).toBe(0);
    expect(exported.payload.data.settings.citizenshipSafetyMarginDays).toBe(365);
    expect(exported.payload.data.settings.backupReminderFrequencyDays).toBe(30);
  });

  it('settings 修复后仍不合法时用默认设置，算剔除 1 条', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await storage.db
      .table('settings')
      .put({ ...(await storage.db.settings.get('local')), language: 'xx' });
    const exported = await exportOk(storage);
    expect(exported.droppedCount).toBe(1);
    expect(exported.payload.data.settings.language).toBe('en-CA');
    expect(checkBackupSync(JSON.stringify(exported.payload)).ok).toBe(true);
  });

  it('households 只有一行且损坏：导出不可用（NOT_FOUND）', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await storage.db
      .table('households')
      .put({ ...(await storage.db.households.toArray())[0], displayName: 5 });
    const result = await storage.dataTransaction.exportBackup();
    expect(result).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', issues: [{ path: ['households'], code: 'NOT_FOUND' }] },
    });
  });

  /**
   * 原问题：一次冒烟运行里 droppedCount 偶发为 1。
   * 原因：库里除了备份的家庭，旁边多出一条首次打开时自动建立的空 Household（随机 UUID；冒烟时把夹具行
   * 直接写进刚打开的库、没有先清空）。导出取"主键顺序里的第一条"，随机 UUID 排在夹具 id 前面还是后面
   * 决定了留下哪一条：排在后面时留下夹具的家庭，多出的空家庭被当成"剔除 1 条"（droppedCount 为 1，
   * 实际没有任何数据损坏）；排在前面时留下空家庭，全部人员因为 householdId 对不上而被剔除（旧实现下是 26）。
   * 修法：按"被最多通过校验的人引用"选家庭，与主键顺序无关；没有成员也没有名字的多余空家庭不算剔除。
   * 这里用注入的 newId 把两种顺序都固定下来，稳定复现。
   */
  it.each([
    ['多出的家庭 id 排在前面', '00000000-0000-4000-8000-000000000001'],
    ['多出的家庭 id 排在后面', 'ffffffff-ffff-4fff-8fff-ffffffffffff'],
  ])('库里多一条空家庭（%s）：留下有成员的那条，不算剔除', async (_name, strayId) => {
    const db = await openDatabase({
      name: `resiva-stray-${strayId.slice(0, 2)}-${Date.now()}`,
      now: FIXED_NOW,
      newId: () => strayId,
    });
    const services = createStorageServices({ db, today: () => TODAY, now: FIXED_NOW });
    const family = buildBackupFamily();
    for (const name of BACKUP_TABLE_NAMES) {
      await db.table(name).bulkPut([...family.tables[name]] as unknown[]);
    }
    expect(await db.households.count()).toBe(2);

    const exported = await exportOk(services);
    expect(exported.droppedCount).toBe(0);
    expect(exported.payload.data.household.id).toBe(BACKUP_FAMILY_IDS.household);
    expect(exported.payload.data.people).toHaveLength(3);
    expect(checkBackupSync(JSON.stringify(exported.payload)).ok).toBe(true);
    db.close();
  });

  it('多出的家庭有名字时不是自动建立的空家庭：算剔除 1 条', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await storage.db.households.add({
      id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      displayName: 'Another Test Family',
      schemaVersion: 5,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const exported = await exportOk(storage);
    expect(exported.droppedCount).toBe(1);
    expect(exported.payload.data.household.id).toBe(BACKUP_FAMILY_IDS.household);
  });

  it('超过大小上限时返回 FILE_TOO_LARGE，不交出文件（注入缩小的上限）', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const small = createDataTransaction({
      db: storage.db,
      bus: storage.bus,
      today: () => TODAY,
      now: FIXED_NOW,
      maxBackupBytes: 1000,
    });
    expect(await small.exportBackup()).toEqual({
      ok: false,
      error: { code: 'FILE_TOO_LARGE', issues: [] },
    });
    // 同一个库、默认上限时可以导出。
    expect((await storage.dataTransaction.exportBackup()).ok).toBe(true);
  });

  it(
    '规模：20 人每人 1,000 次出行，文件 5 至 15 MB，固定上限 10 秒',
    { timeout: 30_000 },
    async () => {
      const storage = await setupStorage();
      await replaceWith(storage, buildBackupScaleFixture().payload);
      const started = performance.now();
      const exported = await exportOk(storage);
      const elapsed = performance.now() - started;
      const text = JSON.stringify(exported.payload);
      expect(text.length).toBeGreaterThan(5_000_000);
      expect(text.length).toBeLessThan(15_000_000);
      expect(exported.droppedCount).toBe(0);
      expect(exported.payload.data.tripParticipations).toHaveLength(20_000);
      expect(elapsed).toBeLessThan(10_000);
      expect(checkBackupSync(text).ok).toBe(true);
    },
  );
});

/** `exportBackup` 的最小包装，供只关心"调用了导出"的测试使用。 */
async function exportBackup(storage: Pick<Storage, 'dataTransaction'>) {
  return storage.dataTransaction.exportBackup();
}

// ── 整体替换 ─────────────────────────────────────────────────────────────────

describe('replaceAll', () => {
  it('文件路径：13 张表逐行等于文件，返回摘要，通知只发一次', async () => {
    const storage = await setupStorage();
    const peopleBefore = (await storage.db.people.toArray()).map((row) => row.id);
    const summary = await replaceWith(storage, familyPayload());
    expect(summary).toEqual({ people: 3, trips: 4, plannedTrips: 2 });
    const tables = buildBackupFamily().tables;
    for (const name of BACKUP_TABLE_NAMES) {
      expect(await storage.db.table(name).toArray(), name).toEqual(tables[name]);
    }
    expect(storage.events).toHaveLength(1);
    const event = storage.events[0] as DataChanged;
    expect(event.kind).toBe('restore');
    expect(new Set(event.profileIds)).toEqual(
      new Set([...peopleBefore, ...tables.people.map((row) => row.id)]),
    );
  });

  it('恢复点路径：恢复到建立恢复点之前的内容', async () => {
    const storage = await setupStorage();
    await replaceWith(storage, familyPayload());
    const older = checkBackupSync(JSON.stringify(buildBackupV2File()));
    if (!older.ok) throw new Error('fixture check failed');
    await replaceWith(storage, older.payload);
    expect(await storage.db.people.count()).toBe(2);

    // 最新的恢复点是第二次替换之前的内容，也就是家庭夹具。
    const points = await restorePointList(storage);
    storage.events.length = 0;
    const restored = await storage.dataTransaction.replaceAll({
      source: 'restorePoint',
      id: points[0]!.id,
    });
    expect(restored).toEqual({ ok: true, value: { people: 3, trips: 4, plannedTrips: 2 } });
    const tables = buildBackupFamily().tables;
    for (const name of BACKUP_TABLE_NAMES) {
      expect(await storage.db.table(name).toArray(), name).toEqual(tables[name]);
    }
    expect(storage.events.map((event) => event.kind)).toEqual(['restore']);
  });

  it('入口再校验：直接传不合法的对象被拒绝，数据和恢复点都不变，没有通知', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const before = await dump(storage.db);
    const broken = structuredClone(familyPayload());
    (broken.data.people[0] as unknown as Record<string, unknown>)['nickname'] = 5;
    const rejected = await storage.dataTransaction.replaceAll({ source: 'file', payload: broken });
    expect(rejected).toEqual({
      ok: false,
      error: { code: 'VALIDATION_FAILED', issues: [{ path: ['backup'], code: 'INVALID' }] },
    });
    const newer = await storage.dataTransaction.replaceAll({
      source: 'file',
      payload: { ...familyPayload(), schemaVersion: 6 },
    });
    expect(newer.ok ? null : newer.error.code).toBe('NEWER_BACKUP_VERSION');
    const dangling = structuredClone(familyPayload());
    (dangling.data.statusPeriods[0] as { profileId: Id }).profileId = BACKUP_FAMILY_IDS.scenario;
    expect(
      (await storage.dataTransaction.replaceAll({ source: 'file', payload: dangling })).ok,
    ).toBe(false);
    expect(await dump(storage.db)).toEqual(before);
    expect(storage.events).toEqual([]);
  });

  it('恢复点不存在或内容不是 13 张表：返回结果，数据不变', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const before = await dump(storage.db);
    const missing = await storage.dataTransaction.replaceAll({
      source: 'restorePoint',
      id: BACKUP_FAMILY_IDS.household,
    });
    expect(missing).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', issues: [{ path: ['restorePoint'], code: 'NOT_FOUND' }] },
    });
    // 内容被改坏：缺一张表。
    const [point] = await restorePointList(storage);
    const stored = (await storage.db.restorePointData.get(point!.id))!;
    const { trips: _removed, ...rest } = stored.tables;
    await storage.db.table('restorePointData').put({ id: point!.id, tables: rest });
    const broken = await storage.dataTransaction.replaceAll({
      source: 'restorePoint',
      id: point!.id,
    });
    expect(broken).toEqual({
      ok: false,
      error: { code: 'VALIDATION_FAILED', issues: [{ path: ['restorePoint'], code: 'INVALID' }] },
    });
    await storage.db.table('restorePointData').put(stored);
    expect(await dump(storage.db)).toEqual(before);
    expect(storage.events).toEqual([]);
  });

  /**
   * 注入失败：建恢复点、清空、写入三处各失败一次。事务整体回滚，15 张表与之前逐项相等，没有通知。
   * 失败是抛出（StorageFailure），不是返回结果。
   */
  it.each([
    ['建恢复点（restorePoints.add）', (db: ResivaDb) => vi.spyOn(db.restorePoints, 'add')],
    ['建恢复点（restorePointData.add）', (db: ResivaDb) => vi.spyOn(db.restorePointData, 'add')],
    ['清空（trips.clear）', (db: ResivaDb) => vi.spyOn(db.table('trips'), 'clear')],
    ['写入（people.bulkAdd）', (db: ResivaDb) => vi.spyOn(db.table('people'), 'bulkAdd')],
    // 最后一张写入的表：前面 12 张已经写完，回滚要把它们全部撤销。
    [
      '写入（settings.bulkAdd，最后一张）',
      (db: ResivaDb) => vi.spyOn(db.table('settings'), 'bulkAdd'),
    ],
  ])('%s 失败：整体回滚', async (_name, inject) => {
    const storage = await setupStorage();
    await seedFamily(storage);
    // 换一份内容再替换，这样回滚不到位时能看出差别。
    const other = checkBackupSync(JSON.stringify(buildBackupV2File()));
    if (!other.ok) throw new Error('fixture check failed');
    const before = await dump(storage.db);
    const spy = inject(storage.db).mockRejectedValueOnce(injected());
    await expect(
      storage.dataTransaction.replaceAll({ source: 'file', payload: other.payload }),
    ).rejects.toMatchObject({ name: 'StorageFailure' });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await dump(storage.db)).toEqual(before);
    expect(storage.events).toEqual([]);
  });

  it('恢复点路径写入失败：同样整体回滚', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const [point] = await restorePointList(storage);
    const before = await dump(storage.db);
    vi.spyOn(storage.db.table('households'), 'bulkAdd').mockRejectedValueOnce(injected());
    await expect(
      storage.dataTransaction.replaceAll({ source: 'restorePoint', id: point!.id }),
    ).rejects.toMatchObject({ name: 'StorageFailure' });
    expect(await dump(storage.db)).toEqual(before);
    expect(storage.events).toEqual([]);
  });

  it('调用次数：每张数据表 clear 一次、bulkAdd 一次，恢复点两张表各 add 一次，不用 put', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const calls = (method: 'clear' | 'bulkAdd' | 'add' | 'put' | 'bulkPut' | 'bulkDelete') =>
      ALL_TABLE_NAMES.map(
        (name) => [name, vi.spyOn(tableOf(storage.db, name), method as 'add')] as const,
      );
    const clears = calls('clear');
    const bulkAdds = calls('bulkAdd');
    const adds = calls('add');
    const others = [...calls('put'), ...calls('bulkPut'), ...calls('bulkDelete')];

    await replaceWith(storage, familyPayload());

    for (const [name, spy] of clears) {
      expect(spy, `clear ${name}`).toHaveBeenCalledTimes(
        (BACKUP_TABLE_NAMES as ReadonlyArray<string>).includes(name) ? 1 : 0,
      );
    }
    // 家庭夹具里除 applications 以外的 13 张表都有行，各 bulkAdd 一次；空表不调用。
    for (const [name, spy] of bulkAdds) {
      expect(spy, `bulkAdd ${name}`).toHaveBeenCalledTimes(
        (BACKUP_TABLE_NAMES as ReadonlyArray<string>).includes(name) && name !== 'applications'
          ? 1
          : 0,
      );
    }
    for (const [name, spy] of adds) {
      expect(spy, `add ${name}`).toHaveBeenCalledTimes(
        name === 'restorePoints' || name === 'restorePointData' ? 1 : 0,
      );
    }
    // 已有 2 个恢复点（种子加这次），没有超出上限，所以不删除。
    for (const [name, spy] of others) expect(spy, name).not.toHaveBeenCalled();
  });

  it('通知在提交之后才发：收到通知时新数据已经读得到', async () => {
    const storage = await setupStorage();
    let seenPeople = -1;
    storage.bus.subscribe((event) => {
      if (event.kind === 'restore') {
        void storage.db.people.count().then((count) => {
          seenPeople = count;
        });
      }
    });
    await replaceWith(storage, familyPayload());
    await vi.waitFor(() => expect(seenPeople).toBe(3));
  });

  it('低版本恢复点先升级：版本 2 的恢复点恢复后，版本号是 5，三张计划表和申请表为空', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const v2 = buildBackupV2File();
    const tables = dataToTables(v2.data);
    const id = '00000000-0000-4000-8000-0000000fa001';
    await storage.db.restorePoints.add({
      id,
      createdAt: '2026-01-01T00:00:00.000Z',
      reason: 'before-restore',
      counts: { people: 2, trips: 1, plannedTrips: 0 },
      schemaVersion: 2,
    });
    await storage.db.restorePointData.add({ id, tables });

    const restored = await storage.dataTransaction.replaceAll({ source: 'restorePoint', id });
    expect(restored).toEqual({ ok: true, value: { people: 2, trips: 1, plannedTrips: 0 } });
    expect((await storage.db.households.toArray())[0]?.schemaVersion).toBe(5);
    expect((await storage.db.settings.get('local'))?.schemaVersion).toBe(5);
    expect(await storage.db.applications.count()).toBe(0);
    expect(await storage.db.scenarios.count()).toBe(0);
    expect(await storage.db.plannedTrips.count()).toBe(0);
    // 升级后能照常导出并通过检查。
    expect(checkBackupSync(JSON.stringify((await exportOk(storage)).payload)).ok).toBe(true);
  });

  it(
    '规模：恢复 20 人每人 1,000 次出行（含替换前建恢复点），固定上限 15 秒',
    { timeout: 30_000 },
    async () => {
      const storage = await setupStorage();
      const scale = buildBackupScaleFixture().payload;
      await replaceWith(storage, scale);
      // 第二次替换要先把第一次的全部数据存成恢复点，是更重的一次。
      const started = performance.now();
      const summary = await replaceWith(storage, scale);
      const elapsed = performance.now() - started;
      expect(summary).toEqual({ people: 20, trips: 20_000, plannedTrips: 200 });
      expect(await storage.db.tripParticipations.count()).toBe(20_000);
      expect(await storage.db.restorePoints.count()).toBe(2);
      expect(elapsed).toBeLessThan(15_000);
    },
  );
});

// ── 恢复点 ───────────────────────────────────────────────────────────────────

describe('恢复点', () => {
  it('已有 3 个时再建一个，只剩 3 个，两张表同步，最旧的被删', async () => {
    const storage = await setupStorage();
    const seen: Id[] = [];
    for (let round = 0; round < 5; round += 1) {
      await replaceWith(storage, familyPayload());
      const points = await restorePointList(storage);
      seen.push(points[0]!.id);
      expect(points.length).toBe(Math.min(round + 1, RESTORE_POINT_LIMIT));
    }
    const points = await restorePointList(storage);
    expect(points.map((point) => point.id)).toEqual([seen[4], seen[3], seen[2]]);
    expect((await storage.db.restorePoints.toArray()).map((row) => row.id).sort()).toEqual(
      (await storage.db.restorePointData.toArray()).map((row) => row.id).sort(),
    );
    expect(await storage.db.restorePointData.count()).toBe(3);
    // 列表按建立时间，最新的在最前。
    const times = points.map((point) => point.createdAt);
    expect([...times].sort().reverse()).toEqual(times);
    expect(points.every((point) => point.reason === 'before-restore')).toBe(true);
  });

  it('恢复点的元数据：数量和数据格式版本', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await replaceWith(storage, familyPayload());
    const [latest] = await restorePointList(storage);
    expect(latest).toMatchObject({
      reason: 'before-restore',
      counts: { people: 3, trips: 4, plannedTrips: 2 },
      schemaVersion: 5,
    });
  });

  it('恢复到最旧的那个点能完成', async () => {
    const storage = await setupStorage();
    for (let round = 0; round < 4; round += 1) await replaceWith(storage, familyPayload());
    const points = await restorePointList(storage);
    expect(points).toHaveLength(3);
    const oldest = points[points.length - 1]!;
    const restored = await storage.dataTransaction.replaceAll({
      source: 'restorePoint',
      id: oldest.id,
    });
    expect(restored.ok).toBe(true);
    // 恢复本身又建了一个恢复点，仍然只保留 3 个，最旧的那个已经被修剪。
    const after = await restorePointList(storage);
    expect(after).toHaveLength(3);
    expect(after.map((point) => point.id)).not.toContain(oldest.id);
  });

  it('原样保存的损坏行在恢复后回来（规格 T19 的反面）', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const corruptPerson = buildCorruptRow('people');
    await storage.db.table('people').put(corruptPerson);
    // 替换之前的库里有一条损坏行；恢复点原样保存它。
    const other = checkBackupSync(JSON.stringify(buildBackupV2File()));
    if (!other.ok) throw new Error('fixture check failed');
    await replaceWith(storage, other.payload);
    expect(await storage.db.table('people').get(corruptPerson['id'] as string)).toBeUndefined();

    const [point] = await restorePointList(storage);
    const restored = await storage.dataTransaction.replaceAll({
      source: 'restorePoint',
      id: point!.id,
    });
    expect(restored.ok).toBe(true);
    expect(await storage.db.table('people').get(corruptPerson['id'] as string)).toEqual(
      corruptPerson,
    );
    expect(await storage.db.people.count()).toBe(4);
  });

  it('getRestorePoint：返回元数据和原样的行；不存在时 NOT_FOUND', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const [point] = await restorePointList(storage);
    const found = await storage.dataTransaction.getRestorePoint(point!.id);
    expect(found.ok).toBe(true);
    if (found.ok) {
      expect(found.value.summary).toEqual(point);
      // 种子替换前的库是空库：有自动建立的家庭，没有人。
      expect(found.value.tables.households).toHaveLength(1);
      expect(found.value.tables.people).toEqual([]);
    }
    const missing = await storage.dataTransaction.getRestorePoint(BACKUP_FAMILY_IDS.household);
    expect(missing.ok ? null : missing.error.code).toBe('NOT_FOUND');
  });

  it('getRestorePoint：内容的外层结构坏了时抛出 CORRUPT_DATA', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const [point] = await restorePointList(storage);
    await storage.db.table('restorePointData').put({ id: point!.id, tables: { people: 'x' } });
    await expect(storage.dataTransaction.getRestorePoint(point!.id)).rejects.toMatchObject({
      name: 'StorageFailure',
      reason: 'CORRUPT_DATA',
    });
  });

  it('列表只读元数据表：不访问恢复点内容表；坏的元数据行跳过', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await replaceWith(storage, familyPayload());
    await storage.db.table('restorePoints').put({ id: BACKUP_FAMILY_IDS.mom, bad: true });
    const spies = (['get', 'bulkGet', 'toArray', 'each', 'where', 'orderBy', 'count'] as const).map(
      (method) => vi.spyOn(storage.db.restorePointData, method as 'get'),
    );
    const points = await restorePointList(storage);
    expect(points).toHaveLength(2);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

// ── 重置 ─────────────────────────────────────────────────────────────────────

describe('resetAll', () => {
  it.each(['zh-Hans', 'en-CA'] as const)(
    '保留恢复点（语言 %s）：先建 before-reset 恢复点，再清空，写入新家庭和默认设置',
    async (language) => {
      const storage = await setupStorage();
      await seedFamily(storage);
      const oldHousehold = (await storage.db.households.toArray())[0]!;
      const result = await storage.dataTransaction.resetAll({ keepRestorePoint: true, language });
      expect(result).toEqual({ ok: true, value: undefined });

      const points = await restorePointList(storage);
      expect(points[0]).toMatchObject({
        reason: 'before-reset',
        counts: { people: 3, trips: 4, plannedTrips: 2 },
      });
      for (const name of BACKUP_TABLE_NAMES) {
        if (name === 'households' || name === 'settings') continue;
        expect(await storage.db.table(name).count(), name).toBe(0);
      }
      const households = await storage.db.households.toArray();
      expect(households).toHaveLength(1);
      expect(households[0]?.id).not.toBe(oldHousehold.id);
      expect(households[0]?.schemaVersion).toBe(5);
      const settings = await storage.db.settings.get('local');
      expect(settings?.language).toBe(language);
      expect(settings?.onboardingCompleted).toBe(false);
      expect(settings?.backupReminderEnabled).toBe(false);
      expect(settings?.lastBackupAt).toBeNull();
      expect(storage.events.map((event) => event.kind)).toEqual(['reset']);
      expect(new Set(storage.events[0]?.profileIds)).toEqual(
        new Set(buildBackupFamily().tables.people.map((row) => row.id)),
      );
    },
  );

  it('不保留恢复点：恢复点两张表都清空，也不建新的', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await replaceWith(storage, familyPayload());
    expect(await storage.db.restorePoints.count()).toBe(2);
    const result = await storage.dataTransaction.resetAll({
      keepRestorePoint: false,
      language: 'zh-Hans',
    });
    expect(result.ok).toBe(true);
    expect(await storage.db.restorePoints.count()).toBe(0);
    expect(await storage.db.restorePointData.count()).toBe(0);
    expect(await restorePointList(storage)).toEqual([]);
    expect((await storage.db.settings.get('local'))?.language).toBe('zh-Hans');
  });

  it('重置后不重开数据库，直接新建一个人成功；households 恰好一行', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await storage.dataTransaction.resetAll({ keepRestorePoint: false, language: 'en-CA' });
    expect(await storage.db.households.count()).toBe(1);
    const created = await storage.facts.createPerson(personInput('Test Mom'));
    expect(created.ok).toBe(true);
    if (created.ok) {
      const household = (await storage.db.households.toArray())[0]!;
      expect(created.value.householdId).toBe(household.id);
    }
    expect(await storage.db.households.count()).toBe(1);
    expect(await storage.db.people.count()).toBe(1);
  });

  it('重置之后导出的备份仍通过检查，再恢复回重置前的数据', async () => {
    const storage = await setupStorage();
    await seedFamily(storage);
    await storage.dataTransaction.resetAll({ keepRestorePoint: true, language: 'en-CA' });
    const exported = await exportOk(storage);
    expect(exported.droppedCount).toBe(0);
    expect(checkBackupSync(JSON.stringify(exported.payload)).ok).toBe(true);
    const [point] = await restorePointList(storage);
    const restored = await storage.dataTransaction.replaceAll({
      source: 'restorePoint',
      id: point!.id,
    });
    expect(restored).toEqual({ ok: true, value: { people: 3, trips: 4, plannedTrips: 2 } });
  });

  it.each([
    ['households.add', (db: ResivaDb) => vi.spyOn(db.households, 'add')],
    ['settings.add', (db: ResivaDb) => vi.spyOn(db.settings, 'add')],
    ['trips.clear', (db: ResivaDb) => vi.spyOn(db.table('trips'), 'clear')],
  ])('%s 失败：整体回滚，没有通知', async (_name, inject) => {
    const storage = await setupStorage();
    await seedFamily(storage);
    const before = await dump(storage.db);
    inject(storage.db).mockRejectedValueOnce(injected());
    await expect(
      storage.dataTransaction.resetAll({ keepRestorePoint: true, language: 'en-CA' }),
    ).rejects.toMatchObject({ name: 'StorageFailure' });
    expect(await dump(storage.db)).toEqual(before);
    expect(storage.events).toEqual([]);
  });
});

// ── 带恢复点的导入 ───────────────────────────────────────────────────────────

describe('importTrips 与导入前恢复点', () => {
  async function setupImport() {
    const storage = await setupStorage();
    const created = await storage.facts.createPerson(personInput('Test Mom'));
    if (!created.ok) throw new Error('person setup failed');
    const profileId = created.value.id;
    const group = (departureDate: string, returnDate: string): ValidatedImportGroup => ({
      departureDate,
      returnDate,
      destinations: ['JP'],
      participants: [{ profileId, rowNumber: 1 }],
    });
    storage.events.length = 0;
    return { storage, profileId, group };
  }

  it('成功：在同一个事务里建一个 before-import 恢复点，内容是导入之前的库', async () => {
    const { storage, group } = await setupImport();
    const result = await storage.dataTransaction.importTrips([group('2026-03-01', '2026-03-05')]);
    expect(result.ok).toBe(true);
    const points = await restorePointList(storage);
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({
      reason: 'before-import',
      counts: { people: 1, trips: 0, plannedTrips: 0 },
      schemaVersion: 5,
    });
    const content = await storage.dataTransaction.getRestorePoint(points[0]!.id);
    expect(content.ok && content.value.tables.trips).toEqual([]);
    expect(await storage.db.trips.count()).toBe(1);
    expect(storage.events.map((event) => event.kind)).toEqual(['trip']);
  });

  it('连续导入多次：恢复点只保留最近 3 个', async () => {
    const { storage, group } = await setupImport();
    for (let month = 1; month <= 5; month += 1) {
      const day = `2026-0${month}-10`;
      expect((await storage.dataTransaction.importTrips([group(day, day)])).ok).toBe(true);
    }
    const points = await restorePointList(storage);
    expect(points).toHaveLength(RESTORE_POINT_LIMIT);
    expect(points.map((point) => point.counts.trips)).toEqual([4, 3, 2]);
    expect(await storage.db.restorePointData.count()).toBe(RESTORE_POINT_LIMIT);
  });

  it('写入失败：恢复点也不留下，没有出行，没有通知', async () => {
    const { storage, group } = await setupImport();
    const before = await dump(storage.db);
    vi.spyOn(storage.db.trips, 'bulkAdd').mockRejectedValueOnce(injected());
    await expect(
      storage.dataTransaction.importTrips([group('2026-03-01', '2026-03-05')]),
    ).rejects.toMatchObject({ name: 'StorageFailure' });
    expect(await dump(storage.db)).toEqual(before);
    expect(await storage.db.restorePoints.count()).toBe(0);
    expect(await storage.db.restorePointData.count()).toBe(0);
    expect(storage.events).toEqual([]);
  });

  it('预览之后与已有出行重叠（STALE）：返回结果，恢复点也不留下', async () => {
    const { storage, profileId, group } = await setupImport();
    const saved = await storage.facts.saveTrip(tripInput(profileId, '2026-03-01', '2026-03-10'));
    expect(saved.ok).toBe(true);
    storage.events.length = 0;
    const before = await dump(storage.db);
    const result = await storage.dataTransaction.importTrips([group('2026-03-05', '2026-03-06')]);
    expect(result).toEqual({
      ok: false,
      error: { code: 'VALIDATION_FAILED', issues: [{ path: ['import'], code: 'STALE' }] },
    });
    expect(await dump(storage.db)).toEqual(before);
    expect(await storage.db.restorePoints.count()).toBe(0);
    expect(storage.events).toEqual([]);
  });

  it('恢复点建立失败：导入整体失败，没有出行', async () => {
    const { storage, group } = await setupImport();
    vi.spyOn(storage.db.restorePointData, 'add').mockRejectedValueOnce(injected());
    await expect(
      storage.dataTransaction.importTrips([group('2026-03-01', '2026-03-05')]),
    ).rejects.toMatchObject({ name: 'StorageFailure' });
    expect(await storage.db.trips.count()).toBe(0);
    expect(await storage.db.restorePoints.count()).toBe(0);
  });
});
