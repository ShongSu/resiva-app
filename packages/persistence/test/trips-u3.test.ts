import { describe, expect, it, vi } from 'vitest';
import { StorageFailure, type Id, type Result, type TripChange } from '@resiva/domain';
import { openDatabase } from '../src';
import { basisOf, personInput, setupStorage } from './helpers';

type Storage = Awaited<ReturnType<typeof setupStorage>>;

const codeOf = (result: Result<unknown>) => (result.ok ? null : result.error.code);
const issuesOf = (result: Result<unknown>) => (result.ok ? [] : result.error.issues);

async function addPerson(storage: Storage, nickname: string): Promise<Id> {
  const result = await storage.facts.createPerson(personInput(nickname));
  if (!result.ok) throw new Error('测试准备失败：创建人员');
  return result.value.id;
}

const range = (departureDate: string, returnDate: string | null) => ({ departureDate, returnDate });

async function saveShared(
  storage: Storage,
  people: ReadonlyArray<{ id: Id; dates: [string, string | null] }>,
  extra: { purpose?: string; destinations?: string[]; notes?: string } = {},
) {
  const result = await storage.facts.saveTrip({
    ...extra,
    participants: people.map((person) => ({
      profileId: person.id,
      departureDate: person.dates[0],
      returnDate: person.dates[1],
    })),
  });
  if (!result.ok) throw new Error(`测试准备失败：保存出行 ${result.error.code}`);
  return result.value;
}

/** 一个人 + 两个同行人的标准场景：共用 2025-03-01 至 03-10，第三个人单独日期。 */
async function sharedScenario() {
  const storage = await setupStorage();
  const mom = await addPerson(storage, 'Test Mom');
  const dad = await addPerson(storage, 'Test Dad');
  const kid = await addPerson(storage, 'Test Kid');
  const saved = await saveShared(
    storage,
    [
      { id: mom, dates: ['2025-03-01', '2025-03-10'] },
      { id: dad, dates: ['2025-03-01', '2025-03-10'] },
      { id: kid, dates: ['2025-03-02', '2025-03-09'] },
    ],
    { purpose: 'Family visit', destinations: ['JP'], notes: 'initial' },
  );
  storage.events.length = 0;
  return { storage, mom, dad, kid, tripId: saved.trip.id };
}

const updateAll = (
  tripId: Id,
  profileId: Id,
  basis: string,
  fields: Partial<Extract<TripChange, { scope: 'all-participants' }>> = {},
): TripChange => ({
  kind: 'update',
  scope: 'all-participants',
  tripId,
  profileId,
  basis,
  common: { purpose: 'Family visit', destinations: ['JP'], notes: 'initial' },
  participantIds: [],
  originalShared: range('2025-03-01', '2025-03-10'),
  newShared: range('2025-03-02', '2025-03-12'),
  overrides: [],
  ...fields,
});

describe('U3 存储：saveTrip 多人共享出行', () => {
  it('T2：一次保存多人，每人一条参与记录，只发一条 trip 通知', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, '测试爸爸');
    storage.events.length = 0;
    const saved = await saveShared(storage, [
      { id: mom, dates: ['2025-03-01', '2025-03-10'] },
      { id: dad, dates: ['2025-03-01', '2025-03-08'] },
    ]);
    expect(saved.participations).toHaveLength(2);
    expect(await storage.db.tripParticipations.count()).toBe(2);
    expect(storage.events).toHaveLength(1);
    expect(storage.events[0]?.kind).toBe('trip');
    expect([...(storage.events[0]?.profileIds ?? [])].sort()).toEqual([mom, dad].sort());
  });

  it('T3：返回日期为 null 写入 ongoing: true，出行 updatedAt 用注入的时钟', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const saved = await saveShared(storage, [{ id: mom, dates: ['2026-12-01', null] }], {
      destinations: ['FR', 'IT'],
    });
    expect(saved.participations[0]).toMatchObject({ returnDate: null, ongoing: true });
    expect(saved.trip.updatedAt).toBe(saved.trip.createdAt);
    expect(saved.trip.updatedAt).toMatch(/^2026-12-22T10:00:\d\d\.000Z$/);
    expect(saved.trip.destinations).toEqual(['FR', 'IT']);
  });

  it('T7：与已有出行重叠（含进行中）整体被拒绝，没有半途数据也没有通知', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    await saveShared(storage, [{ id: dad, dates: ['2026-11-01', null] }]);
    storage.events.length = 0;
    const tripsBefore = await storage.db.trips.count();
    const result = await storage.facts.saveTrip({
      participants: [
        { profileId: mom, departureDate: '2025-03-01', returnDate: '2025-03-05' },
        { profileId: dad, departureDate: '2026-12-01', returnDate: '2026-12-05' },
      ],
    });
    expect(codeOf(result)).toBe('TRIP_OVERLAP');
    expect(issuesOf(result)[0]?.path).toEqual(['participants', 1]);
    expect(await storage.db.trips.count()).toBe(tripsBefore);
    expect(await storage.db.tripParticipations.count()).toBe(1);
    expect(storage.events).toEqual([]);
  });

  it('归档的人和不存在的人：返回 PERSON_ARCHIVED、NOT_FOUND，不写入', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    await storage.facts.setArchived(dad, true);
    const archived = await storage.facts.saveTrip({
      participants: [
        { profileId: mom, departureDate: '2025-03-01', returnDate: '2025-03-05' },
        { profileId: dad, departureDate: '2025-03-01', returnDate: '2025-03-05' },
      ],
    });
    expect(codeOf(archived)).toBe('PERSON_ARCHIVED');
    const missing = await storage.facts.saveTrip({
      participants: [
        { profileId: crypto.randomUUID(), departureDate: '2025-03-01', returnDate: '2025-03-05' },
      ],
    });
    expect(codeOf(missing)).toBe('NOT_FOUND');
    expect(await storage.db.trips.count()).toBe(0);
  });

  it('输入错误在写入之前返回：没有参与人、日期顺序、目的地重复', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    expect(codeOf(await storage.facts.saveTrip({ participants: [] }))).toBe('PARTICIPANT_REQUIRED');
    const reversed = await storage.facts.saveTrip({
      participants: [{ profileId: mom, departureDate: '2025-03-10', returnDate: '2025-03-01' }],
    });
    expect(codeOf(reversed)).toBe('VALIDATION_FAILED');
    const duplicated = await storage.facts.saveTrip({
      destinations: ['JP', 'JP'],
      participants: [{ profileId: mom, departureDate: '2025-03-01', returnDate: '2025-03-05' }],
    });
    expect(issuesOf(duplicated).map((issue) => issue.code)).toEqual(['DUPLICATE']);
    expect(await storage.db.trips.count()).toBe(0);
  });

  it('T32：写入中途失败时整个事务回滚，重新打开连接也没有半途数据', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    storage.events.length = 0;
    vi.spyOn(storage.db.tripParticipations, 'bulkAdd').mockRejectedValueOnce(
      new Error('simulated write failure'),
    );
    await expect(
      storage.facts.saveTrip({
        participants: [
          { profileId: mom, departureDate: '2025-03-01', returnDate: '2025-03-05' },
          { profileId: dad, departureDate: '2025-03-01', returnDate: '2025-03-05' },
        ],
      }),
    ).rejects.toBeInstanceOf(StorageFailure);
    expect(storage.events).toEqual([]);
    const reopened = await openDatabase({
      name: storage.db.name,
      now: () => '2026-12-22T10:00:00.000Z',
    });
    expect(await reopened.trips.count()).toBe(0);
    expect(await reopened.tripParticipations.count()).toBe(0);
    reopened.close();
  });
});

describe('U3 存储：previewTripChange 与 applyTripChange', () => {
  it('T10 至 T12：预览不写入也不通知，结果与实际应用逐项相等', async () => {
    const { storage, mom, dad, kid, tripId } = await sharedScenario();
    const guest = await addPerson(storage, 'Test Guest');
    storage.events.length = 0;
    const change = updateAll(tripId, mom, await basisOf(storage.db, tripId), {
      common: { purpose: 'Family reunion', destinations: ['JP', 'KR'], notes: 'initial' },
      participantIds: [mom, dad, guest],
      overrides: [{ profileId: guest, ...range('2025-03-03', '2025-03-05') }],
    });
    const rowsBefore = await storage.db.tripParticipations.toArray();
    const preview = await storage.facts.previewTripChange(change);
    expect(await storage.db.tripParticipations.toArray()).toEqual(rowsBefore);
    expect(storage.events).toEqual([]);
    if (!preview.ok || preview.value.kind !== 'update') throw new Error('预览应成功');

    expect(preview.value.removed).toEqual([{ profileId: kid }]);
    expect(preview.value.added).toEqual([
      { profileId: guest, ...range('2025-03-03', '2025-03-05') },
    ]);
    expect(preview.value.commonChanged).toBe(true);
    expect(preview.value.conflicts).toEqual([]);

    const applied = await storage.facts.applyTripChange(change);
    expect(applied.ok).toBe(true);
    const after = await storage.facts.listTrips({ profileId: 'all' });
    const participations = after[0]?.participations ?? [];
    for (const item of preview.value.changed) {
      expect(participations.find((row) => row.profileId === item.profileId)).toMatchObject(item.to);
    }
    for (const item of preview.value.added) {
      expect(participations.find((row) => row.profileId === item.profileId)).toMatchObject({
        departureDate: item.departureDate,
        returnDate: item.returnDate,
      });
    }
    expect(participations.some((row) => row.profileId === kid)).toBe(false);
    expect(after[0]?.trip).toMatchObject({ purpose: 'Family reunion', destinations: ['JP', 'KR'] });
    expect(storage.events).toHaveLength(1);
    // 通知的人员是改动前后参与人的并集
    expect([...(storage.events[0]?.profileIds ?? [])].sort()).toEqual(
      [mom, dad, kid, guest].sort(),
    );
  });

  it('T29：共用日期改动只作用于日期等于原共用日期的人，单独设置过的保持不变', async () => {
    const { storage, mom, dad, kid, tripId } = await sharedScenario();
    const change = updateAll(tripId, mom, await basisOf(storage.db, tripId), {
      participantIds: [mom, dad, kid],
    });
    const preview = await storage.facts.previewTripChange(change);
    if (!preview.ok || preview.value.kind !== 'update') throw new Error('预览应成功');
    expect(preview.value.changed.map((item) => item.profileId).sort()).toEqual([mom, dad].sort());
    expect(preview.value.unchanged).toEqual([{ profileId: kid, reason: 'individually-set' }]);
    await storage.facts.applyTripChange(change);
    const rows = (await storage.facts.listTrips({ profileId: kid }))[0]?.participations ?? [];
    expect(rows.find((row) => row.profileId === kid)).toMatchObject(
      range('2025-03-02', '2025-03-09'),
    );
    expect(rows.find((row) => row.profileId === mom)).toMatchObject(
      range('2025-03-02', '2025-03-12'),
    );
  });

  it('T10：只改这一个人，其他人和共同内容不变', async () => {
    const { storage, mom, dad, tripId } = await sharedScenario();
    const before = await storage.db.trips.get(tripId);
    const result = await storage.facts.applyTripChange({
      kind: 'update',
      scope: 'this-person',
      tripId,
      profileId: dad,
      basis: await basisOf(storage.db, tripId),
      dates: range('2025-03-01', null),
    });
    expect(result.ok).toBe(true);
    const rows = await storage.db.tripParticipations.where('tripId').equals(tripId).toArray();
    expect(rows.find((row) => row.profileId === dad)).toMatchObject({
      returnDate: null,
      ongoing: true,
    });
    expect(rows.find((row) => row.profileId === mom)).toMatchObject(
      range('2025-03-01', '2025-03-10'),
    );
    const after = await storage.db.trips.get(tripId);
    expect(after).toMatchObject({ purpose: before?.purpose, destinations: before?.destinations });
    expect(after?.updatedAt).not.toBe(before?.updatedAt);
  });

  it('T7、T25：改动与其他出行重叠时，预览列出冲突，应用返回同一份 issues 且不写入', async () => {
    const { storage, mom, dad, tripId } = await sharedScenario();
    await saveShared(storage, [{ id: dad, dates: ['2025-03-11', '2025-03-15'] }]);
    storage.events.length = 0;
    const rowsBefore = await storage.db.tripParticipations.toArray();
    const change = updateAll(tripId, mom, await basisOf(storage.db, tripId), {
      participantIds: [mom, dad],
    });
    const preview = await storage.facts.previewTripChange(change);
    if (!preview.ok || preview.value.kind !== 'update') throw new Error('预览应成功');
    const conflicts = preview.value.conflicts;
    expect(conflicts.map((issue) => issue.code)).toEqual(['TRIP_OVERLAP']);
    const applied = await storage.facts.applyTripChange(change);
    expect(codeOf(applied)).toBe('TRIP_OVERLAP');
    expect(issuesOf(applied)).toEqual(conflicts);
    expect(await storage.db.tripParticipations.toArray()).toEqual(rowsBefore);
    expect(storage.events).toEqual([]);
  });

  it('T27：新加入的已归档的人被拒绝；已有的归档参与人保留', async () => {
    const { storage, mom, dad, tripId } = await sharedScenario();
    const guest = await addPerson(storage, 'Test Guest');
    await storage.facts.setArchived(guest, true);
    await storage.facts.setArchived(dad, true);
    const rejected = await storage.facts.applyTripChange(
      updateAll(tripId, mom, await basisOf(storage.db, tripId), {
        participantIds: [mom, dad, guest],
      }),
    );
    expect(codeOf(rejected)).toBe('PERSON_ARCHIVED');
    const kept = await storage.facts.applyTripChange(
      updateAll(tripId, mom, await basisOf(storage.db, tripId), { participantIds: [mom, dad] }),
    );
    expect(kept.ok).toBe(true);
  });

  it('预览之后另一个连接只改了备注，预览和应用都返回 STALE，不写入', async () => {
    const { storage, mom, tripId } = await sharedScenario();
    const change = updateAll(tripId, mom, await basisOf(storage.db, tripId), {
      participantIds: [mom],
    });
    const other = await openDatabase({
      name: storage.db.name,
      now: () => '2026-12-22T10:00:00.000Z',
    });
    await other.trips.update(tripId, { notes: 'changed elsewhere' });
    other.close();
    storage.events.length = 0;
    const preview = await storage.facts.previewTripChange(change);
    expect(codeOf(preview)).toBe('VALIDATION_FAILED');
    expect(issuesOf(preview)).toEqual([{ path: ['trip'], code: 'STALE' }]);
    const applied = await storage.facts.applyTripChange(change);
    expect(codeOf(applied)).toBe('VALIDATION_FAILED');
    expect(issuesOf(applied)).toEqual([{ path: ['trip'], code: 'STALE' }]);
    expect(await storage.db.tripParticipations.count()).toBe(3);
    expect(storage.events).toEqual([]);
  });

  it('出行已被删除：预览和应用返回 NOT_FOUND', async () => {
    const { storage, mom, tripId } = await sharedScenario();
    const basis = await basisOf(storage.db, tripId);
    await storage.facts.applyTripChange({
      kind: 'delete',
      scope: 'all-participants',
      tripId,
      profileId: mom,
      basis,
    });
    expect(codeOf(await storage.facts.previewTripChange(updateAll(tripId, mom, basis)))).toBe(
      'NOT_FOUND',
    );
    expect(
      codeOf(
        await storage.facts.applyTripChange({
          kind: 'update',
          scope: 'this-person',
          tripId,
          profileId: mom,
          basis,
          dates: range('2025-03-01', '2025-03-02'),
        }),
      ),
    ).toBe('NOT_FOUND');
  });

  it('T32：应用中途失败时回滚，重新打开连接核对数据不变', async () => {
    const { storage, mom, dad, tripId } = await sharedScenario();
    const tripBefore = await storage.db.trips.get(tripId);
    const rowsBefore = await storage.db.tripParticipations.toArray();
    vi.spyOn(storage.db.tripParticipations, 'bulkPut').mockRejectedValueOnce(
      new Error('simulated write failure'),
    );
    const change = updateAll(tripId, mom, await basisOf(storage.db, tripId), {
      common: { purpose: 'Changed', destinations: ['JP'], notes: 'initial' },
      participantIds: [mom, dad],
    });
    await expect(storage.facts.applyTripChange(change)).rejects.toBeInstanceOf(StorageFailure);
    expect(storage.events).toEqual([]);
    const reopened = await openDatabase({
      name: storage.db.name,
      now: () => '2026-12-22T10:00:00.000Z',
    });
    expect(await reopened.trips.get(tripId)).toEqual(tripBefore);
    expect(await reopened.tripParticipations.toArray()).toEqual(rowsBefore);
    reopened.close();
  });
});

describe('U3 存储：删除共享出行', () => {
  const deleteChange = (
    tripId: Id,
    profileId: Id,
    basis: string,
    scope: 'this-person' | 'all-participants',
  ): TripChange => ({ kind: 'delete', scope, tripId, profileId, basis });

  it('T15、T16：只删这一个人，出行和其他人保留；预览与结果一致', async () => {
    const { storage, mom, tripId } = await sharedScenario();
    const change = deleteChange(tripId, mom, await basisOf(storage.db, tripId), 'this-person');
    const preview = await storage.facts.previewTripChange(change);
    if (!preview.ok || preview.value.kind !== 'delete') throw new Error('预览应成功');
    expect(preview.value).toMatchObject({ tripDeleted: false, removed: [{ profileId: mom }] });
    expect(preview.value.kept).toHaveLength(2);
    expect(await storage.db.tripParticipations.count()).toBe(3);
    expect(await storage.facts.applyTripChange(change)).toEqual({ ok: true, value: null });
    expect(await storage.db.trips.count()).toBe(1);
    expect(await storage.db.tripParticipations.count()).toBe(2);
    expect(storage.events).toHaveLength(1);
    expect(storage.events[0]?.profileIds).toHaveLength(3);
  });

  it('T17：删除所有人的参与记录，出行一并删除', async () => {
    const { storage, dad, tripId } = await sharedScenario();
    const change = deleteChange(tripId, dad, await basisOf(storage.db, tripId), 'all-participants');
    const preview = await storage.facts.previewTripChange(change);
    expect(preview.ok && preview.value).toMatchObject({
      kind: 'delete',
      tripDeleted: true,
      kept: [],
    });
    expect((await storage.facts.applyTripChange(change)).ok).toBe(true);
    expect(await storage.db.trips.count()).toBe(0);
    expect(await storage.db.tripParticipations.count()).toBe(0);
  });

  it('T18：删除某人最后一条参与记录时一并删除出行', async () => {
    const { storage, mom, dad, kid, tripId } = await sharedScenario();
    for (const person of [mom, dad, kid]) {
      const result = await storage.facts.applyTripChange(
        deleteChange(tripId, person, await basisOf(storage.db, tripId), 'this-person'),
      );
      expect(result.ok).toBe(true);
    }
    expect(await storage.db.trips.count()).toBe(0);
  });

  it('basis 过期或这个人不在出行里：不删除', async () => {
    const { storage, mom, tripId } = await sharedScenario();
    const stale = await storage.facts.applyTripChange(
      deleteChange(tripId, mom, 'old', 'this-person'),
    );
    expect(issuesOf(stale)).toEqual([{ path: ['trip'], code: 'STALE' }]);
    const outsider = await addPerson(storage, 'Test Guest');
    const notMember = await storage.facts.applyTripChange(
      deleteChange(tripId, outsider, await basisOf(storage.db, tripId), 'this-person'),
    );
    expect(codeOf(notMember)).toBe('NOT_FOUND');
    expect(await storage.db.tripParticipations.count()).toBe(3);
  });
});

describe('U3 存储：listTrips', () => {
  it('T20 至 T23：按人员、时间、状态、国家过滤，并给出 matchedParticipationIds', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    const shared = await saveShared(
      storage,
      [
        { id: mom, dates: ['2025-03-01', '2025-03-10'] },
        { id: dad, dates: ['2025-03-03', '2025-03-08'] },
      ],
      { destinations: ['JP'] },
    );
    await saveShared(storage, [{ id: mom, dates: ['2025-08-01', '2025-08-05'] }], {
      destinations: ['FR'],
    });
    const ongoing = await saveShared(storage, [{ id: dad, dates: ['2026-11-01', null] }], {
      destinations: ['JP'],
    });

    const all = await storage.facts.listTrips();
    expect(all).toHaveLength(3);
    expect(all[0]?.trip.id).toBe(ongoing.trip.id);

    const momOnly = await storage.facts.listTrips({ profileId: mom });
    expect(momOnly).toHaveLength(2);
    const momShared = momOnly.find((item) => item.trip.id === shared.trip.id);
    expect(momShared?.participations).toHaveLength(2);
    expect(momShared?.matchedParticipationIds).toHaveLength(1);

    const march = await storage.facts.listTrips({
      period: { from: '2025-03-09', to: '2025-04-01' },
    });
    expect(march.map((item) => item.trip.id)).toEqual([shared.trip.id]);
    expect(march[0]?.matchedParticipationIds).toHaveLength(1);

    expect(await storage.facts.listTrips({ country: 'JP' })).toHaveLength(2);
    expect(await storage.facts.listTrips({ status: 'ongoing' })).toHaveLength(1);
    expect(await storage.facts.listTrips({ status: 'completed', profileId: dad })).toHaveLength(1);
    expect(await storage.facts.listTrips({ country: 'DE' })).toEqual([]);
  });

  it('进行中算到今天：只在今天之前开始的时间窗内匹配；孤立参与记录被跳过', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    await saveShared(storage, [{ id: mom, dates: ['2026-11-01', null] }]);
    expect(
      await storage.facts.listTrips({ period: { from: '2026-12-20', to: '2026-12-31' } }),
    ).toHaveLength(1);
    expect(await storage.facts.listTrips({ period: { to: '2026-10-31' } })).toEqual([]);
    await storage.db.tripParticipations.add({
      id: crypto.randomUUID(),
      tripId: crypto.randomUUID(),
      profileId: mom,
      departureDate: '2020-01-01',
      returnDate: '2020-01-05',
      ongoing: false,
    });
    expect(await storage.facts.listTrips({ profileId: mom })).toHaveLength(1);
  });

  it('已归档的人的出行在全部家人视图里仍然列出', async () => {
    const storage = await setupStorage();
    const dad = await addPerson(storage, 'Test Dad');
    await saveShared(storage, [{ id: dad, dates: ['2025-03-01', '2025-03-05'] }]);
    await storage.facts.setArchived(dad, true);
    expect(await storage.facts.listTrips({ profileId: 'all' })).toHaveLength(1);
  });
});

describe('U3 存储：规模和查询次数', () => {
  async function seedTrips(storage: Storage, profileId: Id, count: number) {
    const base = Date.UTC(2019, 0, 1);
    const day = (offset: number) => new Date(base + offset * 86_400_000).toISOString().slice(0, 10);
    const trips = [];
    const participations = [];
    for (let index = 0; index < count; index += 1) {
      const id = crypto.randomUUID();
      trips.push({
        id,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      });
      participations.push({
        id: crypto.randomUUID(),
        tripId: id,
        profileId,
        departureDate: day(index * 2),
        returnDate: day(index * 2 + 1),
        ongoing: false,
      });
    }
    await storage.db.trips.bulkAdd(trips);
    await storage.db.tripParticipations.bulkAdd(participations);
  }

  async function countQueries(count: number) {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    await seedTrips(storage, mom, count);
    const bulkGet = vi.spyOn(storage.db.trips, 'bulkGet');
    const where = vi.spyOn(storage.db.tripParticipations, 'where');
    const toArray = vi.spyOn(storage.db.tripParticipations, 'toArray');
    await storage.facts.listTrips({ profileId: mom });
    await storage.facts.listTrips({ profileId: 'all' });
    return {
      bulkGet: bulkGet.mock.calls.length,
      where: where.mock.calls.length,
      toArray: toArray.mock.calls.length,
    };
  }

  it('NFR6.10：100 次和 1,000 次出行下查询次数相同', async () => {
    const small = await countQueries(100);
    const large = await countQueries(1000);
    expect(large).toEqual(small);
    expect(large.bulkGet).toBe(2);
  });

  it('NFR7.3：1,000 次出行下的重叠检查仍然正确', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    await seedTrips(storage, mom, 1000);
    const clash = await storage.facts.saveTrip({
      participants: [{ profileId: mom, departureDate: '2021-01-01', returnDate: '2021-01-03' }],
    });
    expect(codeOf(clash)).toBe('TRIP_OVERLAP');
    const free = await storage.facts.saveTrip({
      participants: [{ profileId: mom, departureDate: '2025-06-01', returnDate: '2025-06-03' }],
    });
    expect(free.ok).toBe(true);
  });

  it('NFR7.3：10 人共享出行的保存、编辑、删除', async () => {
    const storage = await setupStorage();
    const ids: Id[] = [];
    for (let index = 0; index < 10; index += 1)
      ids.push(await addPerson(storage, `Test Person ${index}`));
    const saved = await saveShared(
      storage,
      ids.map((id) => ({ id, dates: ['2025-03-01', '2025-03-10'] as [string, string] })),
    );
    const tripId = saved.trip.id;
    const edited = await storage.facts.applyTripChange(
      updateAll(tripId, ids[0]!, await basisOf(storage.db, tripId), {
        participantIds: ids,
        common: { notes: 'initial' },
      }),
    );
    expect(
      edited.ok && edited.value?.participations.every((row) => row.returnDate === '2025-03-12'),
    ).toBe(true);
    const deleted = await storage.facts.applyTripChange({
      kind: 'delete',
      scope: 'all-participants',
      tripId,
      profileId: ids[0]!,
      basis: await basisOf(storage.db, tripId),
    });
    expect(deleted.ok).toBe(true);
    expect(await storage.db.tripParticipations.count()).toBe(0);
  });
});
