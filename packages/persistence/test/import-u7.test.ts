import { describe, expect, it, vi } from 'vitest';
import {
  TripParticipationSchema,
  addDays,
  isStorageFailure,
  parseTripCsv,
  validateImportRows,
  type Id,
  type ImportContext,
  type IsoDate,
  type TripDates,
  type ValidatedImportGroup,
} from '@resiva/domain';
import { buildT2ImportFixture, fixtureId } from '@resiva/test-fixtures';
import {
  MARKER_MAX_RETRIES,
  SCHEMA_VERSION,
  createDataTransaction,
  createTripWriteCore,
} from '../src';
import { TODAY, personInput, setupStorage, tripInput } from './helpers';

type Storage = Awaited<ReturnType<typeof setupStorage>>;

const IMPORT_TODAY = '2026-06-01' as IsoDate;

async function createPerson(storage: Storage, nickname: string): Promise<Id> {
  const created = await storage.facts.createPerson(personInput(nickname));
  if (!created.ok) throw new Error(`person setup failed: ${nickname}`);
  return created.value.id;
}

async function saveTrip(storage: Storage, profileId: Id, from: string, to: string) {
  const saved = await storage.facts.saveTrip(tripInput(profileId, from, to));
  if (!saved.ok) throw new Error('trip setup failed');
  return saved.value;
}

/** 与 apps/web 相同的做法：从存储读人员和已有出行，组成导入检查的上下文。 */
async function readImportContext(storage: Storage): Promise<ImportContext> {
  const people = (await storage.facts.listPeople({ includeArchived: true })).map((person) => ({
    id: person.id,
    nickname: person.nickname,
    archived: person.archived,
  }));
  const existing = new Map<Id, TripDates[]>();
  for (const row of await storage.db.tripParticipations.toArray()) {
    const list = existing.get(row.profileId) ?? [];
    list.push({ id: row.tripId, departureDate: row.departureDate, returnDate: row.returnDate });
    existing.set(row.profileId, list);
  }
  return { today: IMPORT_TODAY, people, existingTripsByProfile: existing };
}

/** 规格 T2：Mom 已有 2026-03-01 至 03-10，Dad 已有 2026-04-01 至 04-10；返回预览用的组。 */
async function setupT2(storage: Storage) {
  const mom = await createPerson(storage, 'Test Mom');
  const dad = await createPerson(storage, 'Test Dad');
  await saveTrip(storage, mom, '2026-03-01', '2026-03-10');
  await saveTrip(storage, dad, '2026-04-01', '2026-04-10');
  const parsed = parseTripCsv(buildT2ImportFixture().csv);
  if (!parsed.ok) throw new Error('fixture csv rejected');
  const checked = validateImportRows(parsed.value, await readImportContext(storage));
  return { mom, dad, groups: checked.groups, preview: checked.preview };
}

/** 两张表的全部行（按 id 排序），用来比较"逐项不变"。 */
async function snapshot(storage: Storage) {
  const byId = <T extends { id: string }>(rows: T[]) =>
    [...rows].sort((a, b) => a.id.localeCompare(b.id));
  return {
    people: byId(await storage.db.people.toArray()),
    trips: byId(await storage.db.trips.toArray()),
    participations: byId(await storage.db.tripParticipations.toArray()),
  };
}

/** 让 bulkAdd 写入前两条之后抛错：用来证明事务把已写的两条也回滚。 */
function failThirdRecord(table: 'trips' | 'tripParticipations', storage: Storage) {
  const target = storage.db[table] as unknown as {
    bulkAdd: (items: unknown[]) => Promise<unknown>;
  };
  const original = target.bulkAdd.bind(target);
  target.bulkAdd = async (items: unknown[]) => {
    await original(items.slice(0, 2));
    throw new Error('INJECTED_WRITE_FAILURE');
  };
}

const group = (
  profileId: Id,
  departureDate: string,
  returnDate: string | null,
  extra: Partial<ValidatedImportGroup> = {},
): ValidatedImportGroup => ({
  departureDate: departureDate as IsoDate,
  returnDate: returnDate as IsoDate | null,
  destinations: ['CN'],
  participants: [{ profileId, rowNumber: 2 }],
  ...extra,
});

describe('U7 存储：importTrips 写入（T3）', () => {
  it('T3：确认 T2 写入 5 条出行、6 条参与记录，同一个 19 字符标记，能通过 Schema，发一条 trip 通知', async () => {
    const storage = await setupStorage();
    const { mom, dad, groups, preview } = await setupT2(storage);
    expect(preview.validRowCount).toBe(6);
    expect(preview.tripCount).toBe(5);
    expect(preview.sharedTripCount).toBe(1);
    const before = await snapshot(storage);
    storage.events.length = 0;

    const result = await storage.dataTransaction.importTrips(groups);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const summary = result.value;
    expect(summary.trips).toBe(5);
    expect(summary.participations).toBe(6);
    expect(summary.batchMarker).toMatch(/^import:[0-9a-f]{12}$/);
    expect(summary.batchMarker).toHaveLength(19);
    expect([...summary.profileIds].sort()).toEqual([mom, dad].sort());

    expect(await storage.db.trips.count()).toBe(before.trips.length + 5);
    expect(await storage.db.tripParticipations.count()).toBe(before.participations.length + 6);
    const imported = (await storage.db.tripParticipations.toArray()).filter(
      (row) => row.source !== undefined,
    );
    expect(imported).toHaveLength(6);
    for (const row of imported) {
      expect(row.source).toBe(summary.batchMarker);
      expect(TripParticipationSchema.safeParse(row).success).toBe(true);
      expect(row.ongoing).toBe(row.returnDate === null);
    }
    // 共享出行：同一条 trip 下有两位参与人。
    const perTrip = new Map<string, number>();
    for (const row of imported) perTrip.set(row.tripId, (perTrip.get(row.tripId) ?? 0) + 1);
    expect([...perTrip.values()].sort()).toEqual([1, 1, 1, 1, 2]);

    expect(storage.events).toHaveLength(1);
    expect(storage.events[0]?.kind).toBe('trip');
    expect([...(storage.events[0]?.profileIds ?? [])].sort()).toEqual([mom, dad].sort());
  });

  it('导入后在总览读到的出行都带原来的字段：目的、备注、目的地按规范化后的值保存', async () => {
    const storage = await setupStorage();
    const { groups } = await setupT2(storage);
    await storage.dataTransaction.importTrips(groups);
    const trips = await storage.db.trips.toArray();
    const shared = trips.find((trip) => trip.purpose === 'Test holiday');
    expect(shared?.destinations).toEqual(['CN', 'JP']);
    expect(trips.find((trip) => trip.notes === 'Test note')?.destinations).toEqual(['FR']);
  });

  it('进行中的组写成 ongoing，且没有返回日期', async () => {
    const storage = await setupStorage();
    const mom = await createPerson(storage, 'Test Mom');
    const result = await storage.dataTransaction.importTrips([group(mom, '2026-05-01', null)]);
    expect(result.ok).toBe(true);
    const rows = await storage.db.tripParticipations.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ returnDate: null, ongoing: true });
  });

  it('默认标记取注入的 newId() 去掉连字符后的前 12 位', async () => {
    const storage = await setupStorage();
    const counter = { n: 0 };
    const services = createDataTransaction({
      db: storage.db,
      bus: storage.bus,
      today: () => TODAY,
      now: () => '2026-12-22T10:00:00.000Z',
      newId: () => `abcdef01-2345-4678-8abc-${(++counter.n).toString(16).padStart(12, '0')}`,
    });
    const mom = await createPerson(storage, 'Test Mom');
    const result = await services.importTrips([group(mom, '2026-05-01', '2026-05-05')]);
    expect(result.ok && result.value.batchMarker).toBe('import:abcdef012345');
  });
});

describe('U7 存储：整体回滚（T4）', () => {
  it('T4：写入第 3 条记录时失败（trips），两张表逐项不变，没有通知', async () => {
    const storage = await setupStorage();
    const { groups } = await setupT2(storage);
    const before = await snapshot(storage);
    storage.events.length = 0;
    failThirdRecord('trips', storage);

    await expect(storage.dataTransaction.importTrips(groups)).rejects.toSatisfy(isStorageFailure);

    expect(await snapshot(storage)).toEqual(before);
    expect(storage.events).toHaveLength(0);
  });

  it('T4：trips 写完、参与记录写到第 3 条失败，trips 也回滚', async () => {
    const storage = await setupStorage();
    const { groups } = await setupT2(storage);
    const before = await snapshot(storage);
    storage.events.length = 0;
    failThirdRecord('tripParticipations', storage);

    await expect(storage.dataTransaction.importTrips(groups)).rejects.toSatisfy(isStorageFailure);

    expect(await snapshot(storage)).toEqual(before);
    expect(storage.events).toHaveLength(0);
  });
});

describe('U7 存储：STALE（T5、T17）', () => {
  it('T5：预览后另一处新建了与有效行重叠的出行，确认返回 STALE，数据不变，没有通知', async () => {
    const storage = await setupStorage();
    const { mom, groups } = await setupT2(storage);
    // 与有效行 Mom 2026-02-01 至 02-10 重叠。
    await saveTrip(storage, mom, '2026-02-05', '2026-02-08');
    const before = await snapshot(storage);
    storage.events.length = 0;

    const result = await storage.dataTransaction.importTrips(groups);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_FAILED');
    expect(result.error.issues).toEqual([{ path: ['import'], code: 'STALE' }]);
    expect(await snapshot(storage)).toEqual(before);
    expect(storage.events).toHaveLength(0);
  });

  it('T17：确认前文件里的某个人被归档，返回 STALE，什么都不写', async () => {
    const storage = await setupStorage();
    const { dad, groups } = await setupT2(storage);
    expect((await storage.facts.setArchived(dad, true)).ok).toBe(true);
    const before = await snapshot(storage);
    storage.events.length = 0;

    const result = await storage.dataTransaction.importTrips(groups);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.issues).toEqual([{ path: ['import'], code: 'STALE' }]);
    expect(await snapshot(storage)).toEqual(before);
    expect(storage.events).toHaveLength(0);
  });

  it('T17：确认前文件里的某个人被删除，返回 STALE', async () => {
    const storage = await setupStorage();
    const { dad, groups } = await setupT2(storage);
    expect((await storage.facts.deletePerson(dad)).ok).toBe(true);
    const before = await snapshot(storage);
    storage.events.length = 0;

    const result = await storage.dataTransaction.importTrips(groups);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.issues).toEqual([{ path: ['import'], code: 'STALE' }]);
    expect(await snapshot(storage)).toEqual(before);
    expect(storage.events).toHaveLength(0);
  });

  it('T17：预览后另一处新建了一条完全相同的出行（DUPLICATE_EXISTING），返回 STALE', async () => {
    const storage = await setupStorage();
    const { mom, groups } = await setupT2(storage);
    await saveTrip(storage, mom, '2026-02-01', '2026-02-10');
    const before = await snapshot(storage);

    const result = await storage.dataTransaction.importTrips(groups);

    expect(result.ok).toBe(false);
    expect(await snapshot(storage)).toEqual(before);
  });

  it('另一处完整导入了同一个文件后再确认：STALE，不会写出重复的出行', async () => {
    const storage = await setupStorage();
    const { groups } = await setupT2(storage);
    expect((await storage.dataTransaction.importTrips(groups)).ok).toBe(true);
    const afterFirst = await snapshot(storage);

    const second = await storage.dataTransaction.importTrips(groups);

    expect(second.ok).toBe(false);
    expect(await snapshot(storage)).toEqual(afterFirst);
  });
});

describe('U7 存储：批次标记', () => {
  async function withUsedMarker(storage: Storage, mom: Id, marker: string) {
    await storage.db.tripParticipations.add({
      id: fixtureId(0x9001),
      tripId: fixtureId(0x9002),
      profileId: mom,
      departureDate: '2020-01-01' as IsoDate,
      returnDate: '2020-01-02' as IsoDate,
      ongoing: false,
      source: marker,
    });
  }

  it('标记已被用过时重新生成：第三次生成的才被使用', async () => {
    const storage = await setupStorage();
    const mom = await createPerson(storage, 'Test Mom');
    await withUsedMarker(storage, mom, 'import:aaaaaaaaaaaa');
    const codes = ['aaaaaaaaaaaa', 'aaaaaaaaaaaa', 'bbbbbbbbbbbb'];
    const factory = vi.fn(() => codes.shift() ?? 'cccccccccccc');

    const result = await storage.dataTransaction.importTrips(
      [group(mom, '2026-05-01', '2026-05-05')],
      { markerFactory: factory },
    );

    expect(result.ok && result.value.batchMarker).toBe('import:bbbbbbbbbbbb');
    expect(factory).toHaveBeenCalledTimes(3);
    const sources = (await storage.db.tripParticipations.toArray()).map((row) => row.source);
    expect(sources.filter((source) => source === 'import:bbbbbbbbbbbb')).toHaveLength(1);
  });

  it('重试用完（第一次加 5 次重试）仍碰撞时失败，整体不写，没有通知', async () => {
    const storage = await setupStorage();
    const mom = await createPerson(storage, 'Test Mom');
    await withUsedMarker(storage, mom, 'import:aaaaaaaaaaaa');
    const before = await snapshot(storage);
    storage.events.length = 0;
    const factory = vi.fn(() => 'aaaaaaaaaaaa');

    await expect(
      storage.dataTransaction.importTrips([group(mom, '2026-05-01', '2026-05-05')], {
        markerFactory: factory,
      }),
    ).rejects.toSatisfy(isStorageFailure);

    expect(factory).toHaveBeenCalledTimes(MARKER_MAX_RETRIES + 1);
    expect(await snapshot(storage)).toEqual(before);
    expect(storage.events).toHaveLength(0);
  });

  it('标记超过 source 的长度上限时失败，不写入', async () => {
    const storage = await setupStorage();
    const mom = await createPerson(storage, 'Test Mom');
    const before = await snapshot(storage);

    await expect(
      storage.dataTransaction.importTrips([group(mom, '2026-05-01', '2026-05-05')], {
        markerFactory: () => 'x'.repeat(26),
      }),
    ).rejects.toSatisfy(isStorageFailure);
    await expect(
      storage.dataTransaction.importTrips([group(mom, '2026-05-01', '2026-05-05')], {
        markerFactory: () => '',
      }),
    ).rejects.toSatisfy(isStorageFailure);

    expect(await snapshot(storage)).toEqual(before);
  });
});

describe('U7 存储：只新增，入口校验', () => {
  it('已有的人员、出行、参与记录导入后逐项不变；不调用 put、update、delete', async () => {
    const storage = await setupStorage();
    const { groups } = await setupT2(storage);
    const before = await snapshot(storage);
    const spies = (['trips', 'tripParticipations', 'people'] as const).flatMap((name) =>
      (['put', 'update', 'delete', 'bulkPut', 'bulkDelete', 'clear'] as const).map((method) =>
        vi.spyOn(storage.db[name], method as 'put'),
      ),
    );

    const result = await storage.dataTransaction.importTrips(groups);

    expect(result.ok).toBe(true);
    const after = await snapshot(storage);
    expect(after.people).toEqual(before.people);
    for (const row of before.trips) expect(after.trips).toContainEqual(row);
    for (const row of before.participations) expect(after.participations).toContainEqual(row);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it('入口校验：返回早于离开、未知目的地、没有参与人都以 VALIDATION_FAILED 拒绝，什么都不写', async () => {
    const storage = await setupStorage();
    const mom = await createPerson(storage, 'Test Mom');
    const before = await snapshot(storage);
    storage.events.length = 0;

    for (const bad of [
      group(mom, '2026-05-10', '2026-05-01'),
      group(mom, '2026-05-01', '2026-05-05', { destinations: ['ZZ'] }),
      group(mom, '2026-05-01', '2026-05-05', { participants: [] }),
    ]) {
      const result = await storage.dataTransaction.importTrips([bad]);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('VALIDATION_FAILED');
    }
    const empty = await storage.dataTransaction.importTrips([]);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error.issues).toEqual([{ path: ['groups'], code: 'REQUIRED' }]);

    expect(await snapshot(storage)).toEqual(before);
    expect(storage.events).toHaveLength(0);
  });

  it('数据库是 15 张表（13 张数据表加两张恢复点表）、数据格式版本是 4', async () => {
    const storage = await setupStorage();
    const { groups } = await setupT2(storage);
    await storage.dataTransaction.importTrips(groups);
    expect(SCHEMA_VERSION).toBe(4);
    expect(storage.db.verno).toBe(4);
    expect(storage.db.tables).toHaveLength(15);
    expect([...storage.db.backendDB().objectStoreNames]).toHaveLength(15);
  });
});

describe('U7 存储：buildTripRecords', () => {
  it('只生成记录：带 source 时每条参与记录都有，不带时没有 source 字段，不写数据库', async () => {
    const storage = await setupStorage();
    const mom = await createPerson(storage, 'Test Mom');
    let n = 0;
    const core = createTripWriteCore({
      db: storage.db,
      today: () => TODAY,
      now: () => '2026-12-22T10:00:00.000Z',
      newId: () => fixtureId(++n),
    });
    const input = {
      purpose: 'Test',
      participants: [
        { profileId: mom, departureDate: '2026-05-01' as IsoDate, returnDate: null },
        { profileId: fixtureId(0x77), departureDate: '2026-05-01' as IsoDate, returnDate: null },
      ],
    };
    const tripsBefore = await storage.db.trips.count();

    const plain = core.buildTripRecords(input);
    const marked = core.buildTripRecords(input, { source: 'import:abcdef012345' });

    expect(plain.participations.every((row) => !('source' in row))).toBe(true);
    expect(marked.participations.every((row) => row.source === 'import:abcdef012345')).toBe(true);
    expect(marked.participations.every((row) => row.tripId === marked.trip.id)).toBe(true);
    expect(marked.participations.every((row) => row.ongoing)).toBe(true);
    expect(await storage.db.trips.count()).toBe(tripsBefore);
  });
});

/** 一个人从 `start` 起每 3 天一条、每条一天的互不重叠的出行。 */
function chain(profileId: Id, start: string, count: number, offset = 0): ValidatedImportGroup[] {
  return Array.from({ length: count }, (_, index) => {
    const departure = addDays(start as IsoDate, offset + 3 * index);
    return group(profileId, departure, addDays(departure, 1), {
      participants: [{ profileId, rowNumber: index + 2 }],
    });
  });
}

describe('U7 存储：调用次数', () => {
  function spiedTransaction(storage: Storage) {
    const base = createTripWriteCore({
      db: storage.db,
      today: () => TODAY,
      now: () => '2026-12-22T10:00:00.000Z',
      newId: () => crypto.randomUUID(),
    });
    const loadPlanContext = vi.fn(base.loadPlanContext);
    const transaction = createDataTransaction({
      db: storage.db,
      bus: storage.bus,
      today: () => TODAY,
      now: () => '2026-12-22T10:00:00.000Z',
      core: { ...base, loadPlanContext },
    });
    const calls = {
      tripsBulkAdd: vi.spyOn(storage.db.trips, 'bulkAdd'),
      participationsBulkAdd: vi.spyOn(storage.db.tripParticipations, 'bulkAdd'),
      tripsAdd: vi.spyOn(storage.db.trips, 'add'),
      participationsAdd: vi.spyOn(storage.db.tripParticipations, 'add'),
      tripsPut: vi.spyOn(storage.db.trips, 'put'),
      participationsPut: vi.spyOn(storage.db.tripParticipations, 'put'),
    };
    return { transaction, loadPlanContext, calls };
  }

  it.each([5, 500])(
    '%i 组：loadPlanContext 1 次，每张表 bulkAdd 1 次，add 和 put 0 次',
    async (count) => {
      const storage = await setupStorage();
      const mom = await createPerson(storage, 'Test Mom');
      const dad = await createPerson(storage, 'Test Dad');
      const { transaction, loadPlanContext, calls } = spiedTransaction(storage);
      const groups = [...chain(mom, '2000-01-01', count), ...chain(dad, '2000-01-01', count)];

      const result = await transaction.importTrips(groups);

      expect(result.ok).toBe(true);
      expect(loadPlanContext).toHaveBeenCalledTimes(1);
      expect(calls.tripsBulkAdd).toHaveBeenCalledTimes(1);
      expect(calls.participationsBulkAdd).toHaveBeenCalledTimes(1);
      expect(calls.tripsAdd).not.toHaveBeenCalled();
      expect(calls.participationsAdd).not.toHaveBeenCalled();
      expect(calls.tripsPut).not.toHaveBeenCalled();
      expect(calls.participationsPut).not.toHaveBeenCalled();
      expect(await storage.db.trips.count()).toBe(2 * count);
    },
  );
});

describe('U7 存储：规模', () => {
  it(
    '5,000 组、同一人已有 1,000 次出行：全部写入，已有记录不变，固定上限 10 秒（含导入前恢复点）',
    { timeout: 30_000 },
    async () => {
      const storage = await setupStorage();
      const mom = await createPerson(storage, 'Test Mom');
      const existingGroups = chain(mom, '1990-01-01', 1000);
      expect((await storage.dataTransaction.importTrips(existingGroups)).ok).toBe(true);
      const before = await snapshot(storage);
      expect(before.trips).toHaveLength(1000);
      storage.events.length = 0;
      const groups = chain(mom, '1990-01-01', 5000, 3 * 1000 + 3);

      const started = performance.now();
      const result = await storage.dataTransaction.importTrips(groups);
      const elapsed = performance.now() - started;

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.trips).toBe(5000);
      expect(result.value.participations).toBe(5000);
      expect(await storage.db.trips.count()).toBe(6000);
      expect(await storage.db.tripParticipations.count()).toBe(6000);
      const after = await snapshot(storage);
      const afterIds = new Set(after.trips.map((row) => row.id));
      for (const row of before.trips) expect(afterIds.has(row.id)).toBe(true);
      expect(storage.events).toHaveLength(1);
      expect(elapsed).toBeLessThan(10_000);
    },
  );
});
