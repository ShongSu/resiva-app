import { describe, expect, it, vi } from 'vitest';
import { MAX_PLANNED_TRIPS, StorageFailure, type PlannedTripInput } from '@resiva/domain';
import { MIGRATION_V2, MIGRATION_V3, openDatabase } from '../src';
import { FIXED_NOW, personInput, setupStorage, tripInput } from './helpers';

/** U5 存储层（代码生成计划 Step 8）。今天固定为 2026-12-22。 */

type Storage = Awaited<ReturnType<typeof setupStorage>>;

const STAMP = '2026-01-01T00:00:00.000Z';
let uuidCounter = 0;
const uuid = () => `00000000-0000-4000-9000-${(uuidCounter += 1).toString(16).padStart(12, '0')}`;

async function makePerson(storage: Storage, nickname = 'Test Mom'): Promise<string> {
  const created = await storage.facts.createPerson(personInput(nickname));
  if (!created.ok) throw new Error('person setup failed');
  return created.value.id;
}

function plan(
  profileIds: string[],
  departure: string,
  returnDate: string,
  extra: Partial<PlannedTripInput> = {},
): PlannedTripInput {
  return {
    participants: profileIds.map((profileId) => ({
      profileId,
      plannedDepartureDate: departure,
      plannedReturnDate: returnDate,
    })),
    ...extra,
  };
}

async function savePlan(storage: Storage, input: PlannedTripInput) {
  const saved = await storage.planner.savePlannedTrip(input);
  if (!saved.ok) throw new Error(`plan setup failed: ${saved.error.code}`);
  return saved.value;
}

const plannedEvents = (storage: Storage) =>
  storage.events.filter((event) => event.kind === 'planned');

describe('数据格式升级：版本 2 到版本 3', () => {
  it('已有数据逐项保留，只有 schemaVersion 变为 3，共 13 张表，没有结果表', async () => {
    const name = `resiva-v3-${Date.now()}`;
    const v2 = await openDatabase({ name, migrations: [MIGRATION_V2], now: FIXED_NOW });
    const personId = uuid();
    await v2.people.add({
      id: personId,
      householdId: (await v2.households.toCollection().first())!.id,
      nickname: 'Test Mom',
      homeCountry: 'CA',
      trackingStartDate: '2024-01-01',
      archived: false,
      createdAt: STAMP,
      updatedAt: STAMP,
    });
    await v2.documents.add({
      id: uuid(),
      profileId: personId,
      documentType: 'passport',
      expiryDate: '2030-01-01',
    });
    await v2.settings.put({
      id: 'local',
      language: 'zh-Hans',
      theme: 'system',
      citizenshipSafetyMarginDays: 30,
      backupReminderEnabled: false,
      lastBackupAt: null,
      onboardingCompleted: true,
      schemaVersion: 2,
    });
    const before = {
      households: await v2.households.toArray(),
      people: await v2.people.toArray(),
      documents: await v2.documents.toArray(),
      settings: await v2.settings.toArray(),
    };
    v2.close();

    // 这个用例验证 2 → 3 这一步：只登记到版本 3（版本 4 的升级由 U6 的迁移测试覆盖）。
    const v3 = await openDatabase({
      name,
      migrations: [MIGRATION_V2, MIGRATION_V3],
      now: FIXED_NOW,
    });
    expect(v3.verno).toBe(3);
    expect(await v3.people.toArray()).toEqual(before.people);
    expect(await v3.documents.toArray()).toEqual(before.documents);
    expect(await v3.households.toArray()).toEqual(
      before.households.map((row) => ({ ...row, schemaVersion: 3 })),
    );
    expect(await v3.settings.toArray()).toEqual(
      before.settings.map((row) => ({ ...row, schemaVersion: 3 })),
    );
    expect(v3.tables.map((table) => table.name).sort()).toEqual([
      'coveragePeriods',
      'documents',
      'exclusionPeriods',
      'households',
      'people',
      'plannedParticipations',
      'plannedTrips',
      'ruleExceptions',
      'scenarios',
      'settings',
      'statusPeriods',
      'tripParticipations',
      'trips',
    ]);
    expect(await v3.plannedTrips.count()).toBe(0);
    expect(await v3.scenarios.count()).toBe(0);
    v3.close();
  });

  it('升级后再次打开不改动数据', async () => {
    const name = `resiva-v3-again-${Date.now()}`;
    (await openDatabase({ name, migrations: [MIGRATION_V2], now: FIXED_NOW })).close();
    const upTo3 = [MIGRATION_V2, MIGRATION_V3];
    const first = await openDatabase({ name, migrations: upTo3, now: FIXED_NOW });
    const households = await first.households.toArray();
    first.close();
    const second = await openDatabase({ name, migrations: upTo3, now: FIXED_NOW });
    expect(await second.households.toArray()).toEqual(households);
    expect(second.verno).toBe(3);
    second.close();
  });
});

describe('计划增删改查', () => {
  it('新建：建立默认情景，保存计划和参与记录，提交后发一次 planned 通知', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    storage.events.length = 0;
    const saved = await savePlan(
      storage,
      plan([mom, dad], '2027-03-01', '2027-03-10', { purpose: 'Test trip', destinations: ['US'] }),
    );
    expect(saved.plannedTrip.status).toBe('planned');
    expect(saved.plannedTrip.purpose).toBe('Test trip');
    expect(saved.participations).toHaveLength(2);
    const scenarios = await storage.db.scenarios.toArray();
    expect(scenarios).toHaveLength(1);
    expect(scenarios[0]).toMatchObject({
      name: '',
      evaluationDates: [],
      assumptions: ['OUTSIDE_PLAN_IN_CANADA'],
    });
    expect(storage.events).toHaveLength(1);
    expect(storage.events[0]).toMatchObject({ kind: 'planned' });
    expect([...storage.events[0]!.profileIds].sort()).toEqual([mom, dad].sort());
  });

  it('第二条计划复用同一个默认情景', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    await savePlan(storage, plan([mom], '2027-03-01', '2027-03-10'));
    await savePlan(storage, plan([mom], '2027-05-01', '2027-05-10'));
    expect(await storage.db.scenarios.count()).toBe(1);
    expect(await storage.db.plannedTrips.count()).toBe(2);
  });

  it('编辑：保留 id 和创建时间，参与人换了之后通知前后参与人的并集', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    const created = await savePlan(storage, plan([mom], '2027-03-01', '2027-03-10'));
    storage.events.length = 0;
    const edited = await storage.planner.savePlannedTrip({
      ...plan([dad], '2027-04-01', '2027-04-05', { notes: 'edited' }),
      id: created.plannedTrip.id,
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.value.plannedTrip.id).toBe(created.plannedTrip.id);
    expect(edited.value.plannedTrip.createdAt).toBe(created.plannedTrip.createdAt);
    expect(edited.value.plannedTrip.notes).toBe('edited');
    expect(edited.value.participations.map((item) => item.profileId)).toEqual([dad]);
    expect(await storage.db.plannedParticipations.count()).toBe(1);
    expect(await storage.db.plannedTrips.count()).toBe(1);
    expect([...storage.events[0]!.profileIds].sort()).toEqual([mom, dad].sort());
  });

  it('编辑不存在的计划返回 NOT_FOUND', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const result = await storage.planner.savePlannedTrip({
      ...plan([mom], '2027-03-01', '2027-03-10'),
      id: uuid(),
    });
    expect(result.ok ? null : result.error.code).toBe('NOT_FOUND');
  });

  it('校验失败：什么都不写，也不发通知', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    storage.events.length = 0;
    const code = async (input: unknown) => {
      const result = await storage.planner.savePlannedTrip(input as PlannedTripInput);
      return result.ok ? 'ok' : result.error.code;
    };
    expect(await code({ participants: [] })).toBe('PARTICIPANT_REQUIRED');
    expect(await code(plan([mom], '2027-03-10', '2027-03-01'))).toBe('VALIDATION_FAILED');
    expect(await code(plan([mom], '2027-02-30', '2027-03-01'))).toBe('VALIDATION_FAILED');
    // 离开日期早于今天前五年；返回日期晚于今天后五年减一天。
    expect(await code(plan([mom], '2021-12-21', '2021-12-22'))).toBe('VALIDATION_FAILED');
    expect(await code(plan([mom], '2031-12-01', '2031-12-22'))).toBe('VALIDATION_FAILED');
    expect(await code({ participants: [{ profileId: mom }] })).toBe('VALIDATION_FAILED');
    expect(await code(plan([mom, mom], '2027-03-01', '2027-03-02'))).toBe('VALIDATION_FAILED');
    expect(await code(plan([mom], '2027-03-01', '2027-03-02', { destinations: ['ZZ'] }))).toBe(
      'VALIDATION_FAILED',
    );
    expect(await storage.db.plannedTrips.count()).toBe(0);
    expect(await storage.db.scenarios.count()).toBe(0);
    expect(storage.events).toHaveLength(0);
  });

  it('日期范围的边界：今天前五年和今天后五年减一天都可以保存', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    expect(
      (await storage.planner.savePlannedTrip(plan([mom], '2021-12-22', '2021-12-23'))).ok,
    ).toBe(true);
    expect(
      (await storage.planner.savePlannedTrip(plan([mom], '2031-12-20', '2031-12-21'))).ok,
    ).toBe(true);
    expect(
      (await storage.planner.savePlannedTrip(plan([mom], '2031-12-20', '2031-12-22'))).ok,
    ).toBe(false);
  });

  it('不存在的人、已归档的新参与人被拒绝；已有计划里的已归档参与人保留', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    const created = await savePlan(storage, plan([mom, dad], '2027-03-01', '2027-03-10'));

    const missing = await storage.planner.savePlannedTrip(
      plan([uuid()], '2027-03-01', '2027-03-10'),
    );
    expect(missing.ok ? null : missing.error.code).toBe('NOT_FOUND');

    await storage.facts.setArchived(dad, true);
    const kid = await makePerson(storage, 'Test Kid');
    await storage.facts.setArchived(kid, true);
    const archivedNew = await storage.planner.savePlannedTrip(
      plan([kid], '2027-03-01', '2027-03-10'),
    );
    expect(archivedNew.ok ? null : archivedNew.error.code).toBe('PERSON_ARCHIVED');

    const kept = await storage.planner.savePlannedTrip({
      ...plan([mom, dad], '2027-03-02', '2027-03-11'),
      id: created.plannedTrip.id,
    });
    expect(kept.ok).toBe(true);
  });

  it('T4 与本人的实际出行重叠被拒绝并指出那条出行；返回日等于离开日允许', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const actual = await storage.facts.saveTrip(tripInput(mom, '2026-12-01', '2026-12-10'));
    if (!actual.ok) throw new Error('setup');
    const overlap = await storage.planner.savePlannedTrip(plan([mom], '2026-12-05', '2026-12-15'));
    expect(overlap.ok).toBe(false);
    if (!overlap.ok) {
      expect(overlap.error.code).toBe('TRIP_OVERLAP');
      expect(overlap.error.issues[0]).toMatchObject({
        code: 'TRIP_OVERLAP',
        conflictingId: actual.value.trip.id,
      });
    }
    expect(await storage.db.plannedTrips.count()).toBe(0);
    const touching = await storage.planner.savePlannedTrip(plan([mom], '2026-12-10', '2026-12-15'));
    expect(touching.ok).toBe(true);
  });

  it('两条计划之间日期重叠允许保存', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    await savePlan(storage, plan([mom], '2027-03-01', '2027-03-10'));
    const second = await storage.planner.savePlannedTrip(plan([mom], '2027-03-05', '2027-03-15'));
    expect(second.ok).toBe(true);
  });

  it('上限：第 201 条返回 LIMIT_REACHED，编辑第 200 条不受限', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const first = await savePlan(storage, plan([mom], '2027-01-01', '2027-01-02'));
    const scenarioId = first.plannedTrip.scenarioId;
    const rows = Array.from({ length: MAX_PLANNED_TRIPS - 1 }, () => ({
      id: uuid(),
      scenarioId,
      status: 'planned' as const,
      createdAt: STAMP,
      updatedAt: STAMP,
    }));
    await storage.db.plannedTrips.bulkAdd(rows);
    await storage.db.plannedParticipations.bulkAdd(
      rows.map((row) => ({
        id: uuid(),
        plannedTripId: row.id,
        scenarioId,
        profileId: mom,
        plannedDepartureDate: '2027-06-01',
        plannedReturnDate: '2027-06-02',
      })),
    );
    expect(await storage.db.plannedTrips.count()).toBe(MAX_PLANNED_TRIPS);
    storage.events.length = 0;
    const over = await storage.planner.savePlannedTrip(plan([mom], '2027-07-01', '2027-07-02'));
    expect(over.ok ? null : over.error.code).toBe('LIMIT_REACHED');
    expect(await storage.db.plannedTrips.count()).toBe(MAX_PLANNED_TRIPS);
    expect(storage.events).toHaveLength(0);

    const edited = await storage.planner.savePlannedTrip({
      ...plan([mom], '2027-01-03', '2027-01-04'),
      id: rows[MAX_PLANNED_TRIPS - 2]!.id,
    });
    expect(edited.ok).toBe(true);
  });

  it('删除计划：删除参与记录并通知；不存在返回 NOT_FOUND', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const created = await savePlan(storage, plan([mom], '2027-03-01', '2027-03-10'));
    storage.events.length = 0;
    const deleted = await storage.planner.deletePlannedTrip(created.plannedTrip.id);
    expect(deleted.ok).toBe(true);
    expect(await storage.db.plannedTrips.count()).toBe(0);
    expect(await storage.db.plannedParticipations.count()).toBe(0);
    expect(storage.events).toEqual([
      expect.objectContaining({ kind: 'planned', profileIds: [mom] }),
    ]);
    const again = await storage.planner.deletePlannedTrip(created.plannedTrip.id);
    expect(again.ok ? null : again.error.code).toBe('NOT_FOUND');
    expect(storage.events).toHaveLength(1);
  });

  it('列表按离开日期从近到远倒序，读出宽松：坏行、孤立参与记录、没有参与记录的计划跳过并计数', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const early = await savePlan(storage, plan([mom], '2027-02-01', '2027-02-05'));
    const late = await savePlan(storage, plan([mom], '2027-09-01', '2027-09-05'));
    const scenarioId = early.plannedTrip.scenarioId;
    // 坏行：缺少必填字段。
    await storage.db.plannedTrips.put({ id: uuid(), scenarioId } as never);
    // 孤立的参与记录：计划不存在。
    await storage.db.plannedParticipations.add({
      id: uuid(),
      plannedTripId: uuid(),
      scenarioId,
      profileId: mom,
      plannedDepartureDate: '2027-01-01',
      plannedReturnDate: '2027-01-02',
    });
    // 坏的参与记录：日期不是日期。
    await storage.db.plannedParticipations.add({
      id: uuid(),
      plannedTripId: late.plannedTrip.id,
      scenarioId,
      profileId: mom,
      plannedDepartureDate: 'oops',
      plannedReturnDate: '2027-01-02',
    });
    // 只有坏参与记录的计划。
    const lonely = uuid();
    await storage.db.plannedTrips.add({
      id: lonely,
      scenarioId,
      status: 'planned',
      createdAt: STAMP,
      updatedAt: STAMP,
    });
    const listed = await storage.planner.listPlannedTrips();
    expect(listed.items.map((item) => item.plannedTrip.id)).toEqual([
      late.plannedTrip.id,
      early.plannedTrip.id,
    ]);
    // 坏计划行 1 + 孤立 1 + 坏参与记录 1 + 没有参与记录的计划 1。
    expect(listed.skipped).toBe(4);
  });

  it('参与记录指向不存在的人员：跳过并计数；共享计划保留其他人，只属于该人的计划不列出，不删除任何记录', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    const shared = await savePlan(storage, plan([mom, dad], '2027-02-01', '2027-02-05'));
    const dadOnly = await savePlan(storage, plan([dad], '2027-05-01', '2027-05-05'));
    // 模拟回滚到旧版本期间删除了这个人：人员行没有了，参与记录还在。
    await storage.db.people.delete(dad);
    const rowsBefore = {
      trips: await storage.db.plannedTrips.toArray(),
      participations: await storage.db.plannedParticipations.toArray(),
    };

    const listed = await storage.planner.listPlannedTrips();
    expect(listed.items.map((item) => item.plannedTrip.id)).toEqual([shared.plannedTrip.id]);
    expect(listed.items[0]!.participations.map((row) => row.profileId)).toEqual([mom]);
    // 共享计划里的孤立参与记录 1，只属于该人的计划：孤立参与记录 1 加计划 1。
    expect(listed.skipped).toBe(3);

    // 数据原样保留。
    expect(await storage.db.plannedTrips.toArray()).toEqual(rowsBefore.trips);
    expect(await storage.db.plannedParticipations.toArray()).toEqual(rowsBefore.participations);
    expect(await storage.db.plannedTrips.get(dadOnly.plannedTrip.id)).toBeDefined();

    // 情景读取和实际出行快照不因孤立记录出错。
    const scenarios = await storage.planner.listScenarios();
    expect(scenarios.flatMap((s) => s.plannedTrips.map((p) => p.plannedTrip.id))).toEqual([
      shared.plannedTrip.id,
    ]);
    expect(await storage.facts.getPersonSnapshot(mom)).toBeDefined();
  });

  it('listScenarios 返回情景和它的计划；deleteScenario 一并删除计划，不存在返回 NOT_FOUND', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    expect(await storage.planner.listScenarios()).toEqual([]);
    const created = await savePlan(storage, plan([mom], '2027-03-01', '2027-03-10'));
    const scenarios = await storage.planner.listScenarios();
    expect(scenarios).toHaveLength(1);
    expect(scenarios[0]!.plannedTrips.map((item) => item.plannedTrip.id)).toEqual([
      created.plannedTrip.id,
    ]);
    storage.events.length = 0;
    const deleted = await storage.planner.deleteScenario(scenarios[0]!.scenario.id);
    expect(deleted.ok).toBe(true);
    expect(await storage.db.plannedTrips.count()).toBe(0);
    expect(await storage.db.plannedParticipations.count()).toBe(0);
    expect(storage.events).toHaveLength(1);
    const missing = await storage.planner.deleteScenario(uuid());
    expect(missing.ok ? null : missing.error.code).toBe('NOT_FOUND');
  });

  it('保存、编辑、删除计划不改动实际出行的表（T6）', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    await storage.facts.saveTrip(tripInput(mom, '2026-11-01', '2026-11-05'));
    const snapshotBefore = await storage.facts.getPersonSnapshot(mom);
    const created = await savePlan(storage, plan([mom], '2027-03-01', '2027-03-10'));
    await storage.planner.savePlannedTrip({
      ...plan([mom], '2027-04-01', '2027-04-10'),
      id: created.plannedTrip.id,
    });
    await storage.planner.deletePlannedTrip(created.plannedTrip.id);
    expect(await storage.facts.getPersonSnapshot(mom)).toEqual(snapshotBefore);
    expect(await storage.db.trips.count()).toBe(1);
    expect(await storage.db.tripParticipations.count()).toBe(1);
  });
});

describe('转为实际', () => {
  const pastPlan = (profileIds: string[]) =>
    plan(profileIds, '2026-11-01', '2026-11-10', {
      purpose: 'Test trip',
      destinations: ['US'],
      notes: 'n',
    });
  const dates = (profileId: string) => ({
    profileId,
    departureDate: '2026-11-01',
    returnDate: '2026-11-10',
  });

  it('T13 成功：只勾选一人，实际出行只有此人，另一人的参与记录被删除，计划变为已转换', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    const created = await savePlan(storage, pastPlan([mom, dad]));
    storage.events.length = 0;
    const converted = await storage.planner.convertToActual(created.plannedTrip.id, [dates(mom)]);
    expect(converted.ok).toBe(true);
    if (!converted.ok) return;
    expect(converted.value.participations.map((item) => item.profileId)).toEqual([mom]);
    expect(converted.value.trip).toMatchObject({
      purpose: 'Test trip',
      destinations: ['US'],
      notes: 'n',
    });
    const row = await storage.db.plannedTrips.get(created.plannedTrip.id);
    expect(row).toMatchObject({ status: 'converted', convertedTripId: converted.value.trip.id });
    expect(row?.convertedAt).toBeDefined();
    const remaining = await storage.db.plannedParticipations.toArray();
    expect(remaining.map((item) => item.profileId)).toEqual([mom]);
    expect(await storage.db.trips.count()).toBe(1);
    // 提交后各发一次：先 trip（勾选的人），再 planned（全部原参与人）。
    expect(storage.events.map((event) => event.kind)).toEqual(['trip', 'planned']);
    expect(storage.events[0]!.profileIds).toEqual([mom]);
    expect([...storage.events[1]!.profileIds].sort()).toEqual([mom, dad].sort());
  });

  it('实际日期可以和计划不同；"还没回来"成为进行中的出行', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const created = await savePlan(storage, pastPlan([mom]));
    const converted = await storage.planner.convertToActual(created.plannedTrip.id, [
      { profileId: mom, departureDate: '2026-11-02', returnDate: null },
    ]);
    expect(converted.ok && converted.value.participations[0]).toMatchObject({
      departureDate: '2026-11-02',
      returnDate: null,
      ongoing: true,
    });
  });

  it('注入失败后整个事务回滚：没有实际出行，计划和参与记录不变，没有通知', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    const created = await savePlan(storage, pastPlan([mom, dad]));
    storage.events.length = 0;
    const spy = vi
      .spyOn(storage.db.plannedParticipations, 'bulkDelete')
      .mockRejectedValueOnce(new Error('INJECTED_FAILURE'));
    await expect(
      storage.planner.convertToActual(created.plannedTrip.id, [dates(mom)]),
    ).rejects.toBeInstanceOf(StorageFailure);
    spy.mockRestore();
    expect(await storage.db.trips.count()).toBe(0);
    expect(await storage.db.tripParticipations.count()).toBe(0);
    expect((await storage.db.plannedTrips.get(created.plannedTrip.id))?.status).toBe('planned');
    expect(await storage.db.plannedParticipations.count()).toBe(2);
    expect(storage.events).toHaveLength(0);
  });

  it('T11 转换两次，包括同时调用两次：只有一条实际出行', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const created = await savePlan(storage, pastPlan([mom]));
    const id = created.plannedTrip.id;
    const [a, b] = await Promise.all([
      storage.planner.convertToActual(id, [dates(mom)]),
      storage.planner.convertToActual(id, [dates(mom)]),
    ]);
    const codes = [a, b].map((result) => (result.ok ? 'ok' : result.error.code)).sort();
    expect(codes).toEqual(['CONVERSION_ALREADY_DONE', 'ok']);
    expect(await storage.db.trips.count()).toBe(1);
    const third = await storage.planner.convertToActual(id, [dates(mom)]);
    expect(third.ok ? null : third.error.code).toBe('CONVERSION_ALREADY_DONE');
    expect(await storage.db.trips.count()).toBe(1);
  });

  it('T12 与已有实际出行重叠：TRIP_OVERLAP，计划仍是计划中，没有新出行，没有通知', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const created = await savePlan(storage, pastPlan([mom]));
    // 保存计划之后才加入的实际出行不检查计划。
    await storage.facts.saveTrip(tripInput(mom, '2026-11-05', '2026-11-08'));
    storage.events.length = 0;
    const result = await storage.planner.convertToActual(created.plannedTrip.id, [dates(mom)]);
    expect(result.ok ? null : result.error.code).toBe('TRIP_OVERLAP');
    expect((await storage.db.plannedTrips.get(created.plannedTrip.id))?.status).toBe('planned');
    expect(await storage.db.trips.count()).toBe(1);
    expect(storage.events).toHaveLength(0);
  });

  it('已转换的计划不能再编辑（过期的编辑界面）', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const created = await savePlan(storage, pastPlan([mom]));
    await storage.planner.convertToActual(created.plannedTrip.id, [dates(mom)]);
    const edit = await storage.planner.savePlannedTrip({
      ...plan([mom], '2026-11-01', '2026-11-12'),
      id: created.plannedTrip.id,
    });
    expect(edit.ok ? null : edit.error.code).toBe('CONVERSION_ALREADY_DONE');
  });

  it('T20 已归档的人不能计入；计划不存在、勾选的人不在计划里、没勾选人、日期晚于今天都被拒绝且计划不变', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    const created = await savePlan(storage, pastPlan([mom, dad]));
    const id = created.plannedTrip.id;
    await storage.facts.setArchived(dad, true);
    storage.events.length = 0;
    const code = async (planId: string, participants: ReturnType<typeof dates>[]) => {
      const result = await storage.planner.convertToActual(planId, participants);
      return result.ok ? 'ok' : result.error.code;
    };
    expect(await code(id, [dates(dad)])).toBe('PERSON_ARCHIVED');
    expect(await code(uuid(), [dates(mom)])).toBe('NOT_FOUND');
    expect(await code(id, [dates(uuid())])).toBe('VALIDATION_FAILED');
    expect(await code(id, [])).toBe('PARTICIPANT_REQUIRED');
    expect(
      await code(id, [{ profileId: mom, departureDate: '2027-01-01', returnDate: '2027-01-05' }]),
    ).toBe('VALIDATION_FAILED');
    expect((await storage.db.plannedTrips.get(id))?.status).toBe('planned');
    expect(await storage.db.plannedParticipations.count()).toBe(2);
    expect(await storage.db.trips.count()).toBe(0);
    expect(storage.events).toHaveLength(0);
  });

  it('已转换的计划可以从列表移除，不影响实际出行', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const created = await savePlan(storage, pastPlan([mom]));
    await storage.planner.convertToActual(created.plannedTrip.id, [dates(mom)]);
    const removed = await storage.planner.deletePlannedTrip(created.plannedTrip.id);
    expect(removed.ok).toBe(true);
    expect(await storage.db.trips.count()).toBe(1);
    expect(await storage.db.plannedTrips.count()).toBe(0);
  });
});

describe('删除人员时清理计划', () => {
  it('T14 唯一参与人：删除其计划参与记录和空计划，预览与实际数量一致，不写入、不发通知', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    await savePlan(storage, plan([mom], '2027-03-01', '2027-03-10'));
    await savePlan(storage, plan([mom], '2027-05-01', '2027-05-10'));
    storage.events.length = 0;
    const preview = await storage.facts.previewDeletePerson(mom);
    expect(preview.ok && preview.value).toMatchObject({
      plannedParticipations: 2,
      plannedTripsRemoved: 2,
    });
    expect(storage.events).toHaveLength(0);
    expect(await storage.db.plannedTrips.count()).toBe(2);

    const deleted = await storage.facts.deletePerson(mom);
    expect(deleted.ok && deleted.value).toEqual(preview.ok && preview.value);
    expect(await storage.db.plannedTrips.count()).toBe(0);
    expect(await storage.db.plannedParticipations.count()).toBe(0);
    // 默认情景保留。
    expect(await storage.db.scenarios.count()).toBe(1);
    expect(storage.events.map((event) => event.kind)).toEqual(['person', 'planned']);
  });

  it('共享计划：只删此人的参与记录，计划和另一个人保留，通知包含两个人', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    const shared = await savePlan(storage, plan([mom, dad], '2027-03-01', '2027-03-10'));
    storage.events.length = 0;
    const deleted = await storage.facts.deletePerson(mom);
    expect(deleted.ok && deleted.value).toMatchObject({
      plannedParticipations: 1,
      plannedTripsRemoved: 0,
    });
    expect(await storage.db.plannedTrips.count()).toBe(1);
    const remaining = await storage.db.plannedParticipations.toArray();
    expect(remaining.map((item) => item.profileId)).toEqual([dad]);
    const planned = plannedEvents(storage);
    expect(planned).toHaveLength(1);
    expect([...planned[0]!.profileIds].sort()).toEqual([mom, dad].sort());
    expect((await storage.db.plannedTrips.get(shared.plannedTrip.id))?.status).toBe('planned');
  });

  it('已转换的计划同样按规则清理；没有计划的人删除时不发计划通知', async () => {
    const storage = await setupStorage();
    const mom = await makePerson(storage);
    const dad = await makePerson(storage, 'Test Dad');
    const created = await savePlan(storage, plan([mom], '2026-11-01', '2026-11-10'));
    await storage.planner.convertToActual(created.plannedTrip.id, [
      { profileId: mom, departureDate: '2026-11-01', returnDate: '2026-11-10' },
    ]);
    storage.events.length = 0;
    const withoutPlans = await storage.facts.deletePerson(dad);
    expect(withoutPlans.ok && withoutPlans.value).toMatchObject({
      plannedParticipations: 0,
      plannedTripsRemoved: 0,
    });
    expect(plannedEvents(storage)).toHaveLength(0);
    await storage.facts.deletePerson(mom);
    expect(await storage.db.plannedTrips.count()).toBe(0);
    expect(plannedEvents(storage)).toHaveLength(1);
  });
});
