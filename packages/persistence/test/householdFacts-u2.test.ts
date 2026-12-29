import { describe, expect, it, vi } from 'vitest';
import type { Id, Result } from '@resiva/domain';
import { basisOf, personInput, setupStorage, tripInput } from './helpers';

type Storage = Awaited<ReturnType<typeof setupStorage>>;

const codeOf = (result: Result<unknown>) => (result.ok ? null : result.error.code);
const issueCodes = (result: Result<unknown>) =>
  result.ok ? [] : result.error.issues.map((issue) => issue.code);

async function addPerson(storage: Storage, nickname: string): Promise<Id> {
  const result = await storage.facts.createPerson(personInput(nickname));
  if (!result.ok) throw new Error('createPerson failed');
  return result.value.id;
}

/** 共享出行的界面在 U3，测试里直接写入存储。 */
async function addSharedTrip(storage: Storage, profileIds: Id[]): Promise<Id> {
  const tripId = crypto.randomUUID();
  await storage.db.trips.add({
    id: tripId,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  for (const profileId of profileIds) {
    await storage.db.tripParticipations.add({
      id: crypto.randomUUID(),
      tripId,
      profileId,
      departureDate: '2025-03-01',
      returnDate: '2025-03-10',
      ongoing: false,
    });
  }
  return tripId;
}

const status = (
  profileId: Id,
  statusType: 'permanent-resident' | 'temporary-worker',
  startDate: string,
  endDate: string | null,
  id?: Id,
) => ({ ...(id ? { id } : {}), profileId, country: 'CA' as const, statusType, startDate, endDate });

async function countEightTables(storage: Storage, profileId: Id) {
  const { db } = storage;
  return {
    people: await db.people.where('id').equals(profileId).count(),
    status: await db.statusPeriods.where('profileId').equals(profileId).count(),
    coverage: await db.coveragePeriods.where('profileId').equals(profileId).count(),
    exceptions: await db.ruleExceptions.where('profileId').equals(profileId).count(),
    exclusions: await db.exclusionPeriods.where('profileId').equals(profileId).count(),
    documents: await db.documents.where('profileId').equals(profileId).count(),
    participations: await db.tripParticipations.where('profileId').equals(profileId).count(),
    trips: await db.trips.count(),
  };
}

describe('身份区间（U2 存储）', () => {
  it('T1：与已有 PR 区间重叠被拒绝，conflictingId 指向冲突的一段', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    const pr = await storage.facts.saveStatusPeriod(
      status(id, 'permanent-resident', '2021-03-01', null),
    );
    const overlap = await storage.facts.saveStatusPeriod(
      status(id, 'temporary-worker', '2020-01-01', '2021-03-01'),
    );
    expect(codeOf(overlap)).toBe('STATUS_OVERLAP');
    expect(!overlap.ok && overlap.error.issues[0]?.conflictingId).toBe(pr.ok && pr.value.id);
    expect(await storage.db.statusPeriods.count()).toBe(1);
  });

  it('T2：前一天结束可以保存；不同人的区间互不影响', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    await storage.facts.saveStatusPeriod(status(mom, 'permanent-resident', '2021-03-01', null));
    expect(
      (
        await storage.facts.saveStatusPeriod(
          status(mom, 'temporary-worker', '2020-01-01', '2021-02-28'),
        )
      ).ok,
    ).toBe(true);
    expect(
      (await storage.facts.saveStatusPeriod(status(dad, 'permanent-resident', '2021-03-01', null)))
        .ok,
    ).toBe(true);
  });

  it('V9：编辑自己时不和自己冲突，通知为 status', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    const saved = await storage.facts.saveStatusPeriod(
      status(id, 'temporary-worker', '2018-06-01', '2021-02-28'),
    );
    if (!saved.ok) throw new Error('save failed');
    const edited = await storage.facts.saveStatusPeriod({
      ...status(id, 'temporary-worker', '2018-06-01', '2021-02-28', saved.value.id),
      certainty: 'estimated',
    });
    expect(edited.ok && edited.value.certainty).toBe('estimated');
    expect(storage.events.at(-1)).toMatchObject({ kind: 'status', profileIds: [id] });
  });

  it('T18：开始日期是将来被拒绝，并且不发通知', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    const before = storage.events.length;
    const result = await storage.facts.saveStatusPeriod(
      status(id, 'permanent-resident', '2027-01-01', null),
    );
    expect(issueCodes(result)).toEqual(['FUTURE_DATE']);
    expect(storage.events.length).toBe(before);
  });
});

describe('PR 境外例外、入籍排除期、证件（U2 存储）', () => {
  it('T7：两段例外重叠，第二段被拒绝为 SPECIAL_OVERLAP', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    const first = await storage.facts.saveRuleException({
      profileId: id,
      category: 'accompanying-citizen',
      startDate: '2022-01-01',
      endDate: '2022-06-30',
    });
    const second = await storage.facts.saveRuleException({
      profileId: id,
      category: 'full-time-canadian-business',
      startDate: '2022-06-30',
      endDate: '2022-12-31',
    });
    expect(codeOf(second)).toBe('SPECIAL_OVERLAP');
    expect(!second.ok && second.error.issues[0]?.conflictingId).toBe(first.ok && first.value.id);
    expect(first.ok && first.value).toMatchObject({
      ruleId: 'CA_PR_RESIDENCY',
      reviewState: 'unverified',
    });
  });

  it('T16：第一段排除期仍在持续，第二段被拒绝；T17：将来的结束日期可以保存', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Dad');
    await storage.facts.saveExclusionPeriod({
      profileId: id,
      exclusionType: 'probation',
      startDate: '2025-01-01',
      endDate: null,
    });
    const second = await storage.facts.saveExclusionPeriod({
      profileId: id,
      exclusionType: 'parole',
      startDate: '2026-01-01',
      endDate: '2026-02-01',
    });
    expect(codeOf(second)).toBe('SPECIAL_OVERLAP');

    const other = await addPerson(storage, 'Test Kid');
    const future = await storage.facts.saveExclusionPeriod({
      profileId: other,
      exclusionType: 'probation',
      startDate: '2026-01-01',
      endDate: '2027-06-30',
    });
    expect(future.ok && future.value).toMatchObject({
      ruleId: 'CA_CITIZENSHIP_PRESENCE',
      endDate: '2027-06-30',
    });
  });

  it('T15：例外的日期顺序和将来的开始日期被拒绝', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    const base = { profileId: id, category: 'accompanying-citizen' as const };
    expect(
      issueCodes(
        await storage.facts.saveRuleException({
          ...base,
          startDate: '2022-01-01',
          endDate: '2021-01-01',
        }),
      ),
    ).toEqual(['END_BEFORE_START']);
    expect(
      issueCodes(
        await storage.facts.saveRuleException({ ...base, startDate: '2027-01-01', endDate: null }),
      ),
    ).toEqual(['FUTURE_DATE']);
    expect(await storage.db.ruleExceptions.count()).toBe(0);
  });

  it('编辑例外时排除自身；人员不存在返回 NOT_FOUND；通知为 special', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    const saved = await storage.facts.saveRuleException({
      profileId: id,
      category: 'accompanying-citizen',
      startDate: '2022-01-01',
      endDate: null,
    });
    if (!saved.ok) throw new Error('save failed');
    const edited = await storage.facts.saveRuleException({
      id: saved.value.id,
      profileId: id,
      category: 'accompanying-pr-employee',
      startDate: '2022-01-01',
      endDate: '2022-12-31',
      evidenceNote: '测试备注',
    });
    expect(edited.ok && edited.value.category).toBe('accompanying-pr-employee');
    expect(storage.events.at(-1)).toMatchObject({ kind: 'special', profileIds: [id] });
    const missing = await storage.facts.saveRuleException({
      profileId: crypto.randomUUID(),
      category: 'accompanying-citizen',
      startDate: '2022-01-01',
      endDate: null,
    });
    expect(codeOf(missing)).toBe('NOT_FOUND');
  });

  it('T8：证件只填类型和到期日即可保存；T19 的错误不写入', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    const saved = await storage.facts.saveDocument({
      profileId: id,
      documentType: 'pr-card',
      expiryDate: '2030-05-01',
    });
    expect(saved.ok).toBe(true);
    expect(storage.events.at(-1)).toMatchObject({ kind: 'document', profileIds: [id] });
    const tooLong = await storage.facts.saveDocument({
      profileId: id,
      documentType: 'passport',
      expiryDate: '2030-05-01',
      nickname: 'n'.repeat(41),
    });
    expect(issueCodes(tooLong)).toEqual(['TOO_LONG']);
    expect(await storage.db.documents.count()).toBe(1);
  });

  it('deleteSpecialRecord 删除三类记录，通知类型正确；不存在返回 NOT_FOUND', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    const exception = await storage.facts.saveRuleException({
      profileId: id,
      category: 'accompanying-citizen',
      startDate: '2022-01-01',
      endDate: null,
    });
    const exclusion = await storage.facts.saveExclusionPeriod({
      profileId: id,
      exclusionType: 'other',
      startDate: '2020-01-01',
      endDate: '2020-02-01',
    });
    const document = await storage.facts.saveDocument({
      profileId: id,
      documentType: 'other',
      expiryDate: '2029-01-01',
    });
    if (!exception.ok || !exclusion.ok || !document.ok) throw new Error('setup failed');
    expect((await storage.facts.deleteSpecialRecord('rule-exception', exception.value.id)).ok).toBe(
      true,
    );
    expect(storage.events.at(-1)?.kind).toBe('special');
    expect(
      (await storage.facts.deleteSpecialRecord('exclusion-period', exclusion.value.id)).ok,
    ).toBe(true);
    expect((await storage.facts.deleteSpecialRecord('document', document.value.id)).ok).toBe(true);
    expect(storage.events.at(-1)?.kind).toBe('document');
    expect(codeOf(await storage.facts.deleteSpecialRecord('document', crypto.randomUUID()))).toBe(
      'NOT_FOUND',
    );
  });

  it('getPersonSnapshot 包含例外、排除期和证件', async () => {
    const storage = await setupStorage();
    const id = await addPerson(storage, 'Test Mom');
    await storage.facts.saveRuleException({
      profileId: id,
      category: 'accompanying-citizen',
      startDate: '2022-01-01',
      endDate: null,
    });
    await storage.facts.saveDocument({
      profileId: id,
      documentType: 'passport',
      expiryDate: '2030-01-01',
    });
    const snapshot = await storage.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.ruleExceptions).toHaveLength(1);
    expect(snapshot.ok && snapshot.value.exclusionPeriods).toHaveLength(0);
    expect(snapshot.ok && snapshot.value.documents).toHaveLength(1);
  });
});

describe('归档和 V10（U2 存储）', () => {
  it('T9：归档后默认不列出，includeArchived 时列出，恢复后回来', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    const archived = await storage.facts.setArchived(dad, true);
    expect(archived.ok && archived.value.archived).toBe(true);
    expect(storage.events.at(-1)).toMatchObject({ kind: 'person', profileIds: [dad] });
    expect((await storage.facts.listPeople()).map((p) => p.id)).toEqual([mom]);
    expect((await storage.facts.listPeople({ includeArchived: true })).map((p) => p.id)).toEqual([
      mom,
      dad,
    ]);
    await storage.facts.setArchived(dad, false);
    expect(await storage.facts.listPeople()).toHaveLength(2);
    expect(codeOf(await storage.facts.setArchived(crypto.randomUUID(), true))).toBe('NOT_FOUND');
  });

  it('T20：为已归档的人新建出行被拒绝为 PERSON_ARCHIVED，不写入', async () => {
    const storage = await setupStorage();
    const dad = await addPerson(storage, 'Test Dad');
    await storage.facts.setArchived(dad, true);
    const result = await storage.facts.saveTrip(tripInput(dad, '2025-03-01', '2025-03-10'));
    expect(codeOf(result)).toBe('PERSON_ARCHIVED');
    expect(issueCodes(result)).toEqual(['PERSON_ARCHIVED']);
    expect(await storage.db.trips.count()).toBe(0);
  });

  it('T21：已归档的人已有的出行仍可编辑', async () => {
    const storage = await setupStorage();
    const dad = await addPerson(storage, 'Test Dad');
    const trip = await storage.facts.saveTrip(tripInput(dad, '2025-03-01', '2025-03-10'));
    if (!trip.ok) throw new Error('trip failed');
    await storage.facts.setArchived(dad, true);
    const edited = await storage.facts.applyTripChange({
      kind: 'update',
      tripId: trip.value.trip.id,
      scope: 'this-person',
      profileId: dad,
      basis: await basisOf(storage.db, trip.value.trip.id),
      dates: { departureDate: '2025-03-01', returnDate: '2025-03-12' },
    });
    expect(edited.ok && edited.value?.participations[0]?.returnDate).toBe('2025-03-12');
  });
});

describe('永久删除（U2 存储）', () => {
  it('预览数量与删除结果一致，预览不写入也不发通知', async () => {
    const storage = await setupStorage();
    const dad = await addPerson(storage, 'Test Dad');
    await storage.facts.saveStatusPeriod(status(dad, 'permanent-resident', '2021-03-01', null));
    await storage.facts.saveCoveragePeriod({
      profileId: dad,
      startDate: '2024-01-01',
      endDate: null,
      initialLocation: 'CA',
      completenessAttested: true,
    });
    await storage.facts.saveRuleException({
      profileId: dad,
      category: 'accompanying-citizen',
      startDate: '2022-01-01',
      endDate: '2022-06-30',
    });
    await storage.facts.saveExclusionPeriod({
      profileId: dad,
      exclusionType: 'probation',
      startDate: '2023-01-01',
      endDate: null,
    });
    await storage.facts.saveDocument({
      profileId: dad,
      documentType: 'passport',
      expiryDate: '2030-01-01',
    });
    await storage.facts.saveTrip(tripInput(dad, '2025-03-01', '2025-03-10'));
    const eventsBefore = storage.events.length;

    const preview = await storage.facts.previewDeletePerson(dad);
    expect(preview.ok && preview.value).toEqual({
      statusPeriods: 1,
      coveragePeriods: 1,
      ruleExceptions: 1,
      exclusionPeriods: 1,
      documents: 1,
      applications: 0,
      participations: 1,
      tripsRemoved: 1,
      plannedParticipations: 0,
      plannedTripsRemoved: 0,
    });
    expect(storage.events.length).toBe(eventsBefore);
    expect((await countEightTables(storage, dad)).people).toBe(1);

    const deleted = await storage.facts.deletePerson(dad);
    expect(deleted.ok && deleted.value).toEqual(preview.ok && preview.value);
    expect(await countEightTables(storage, dad)).toEqual({
      people: 0,
      status: 0,
      coverage: 0,
      exceptions: 0,
      exclusions: 0,
      documents: 0,
      participations: 0,
      trips: 0,
    });
    expect(storage.events.length).toBe(eventsBefore + 1);
  });

  it('T10：共享出行删除一人后，其他人的参与记录和出行保留；通知含同行的人', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    const me = await addPerson(storage, '测试我');
    const tripId = await addSharedTrip(storage, [mom, dad, me]);
    const deleted = await storage.facts.deletePerson(dad);
    expect(deleted.ok && deleted.value).toMatchObject({ participations: 1, tripsRemoved: 0 });
    expect(await storage.db.trips.get(tripId)).toBeDefined();
    expect(await storage.db.tripParticipations.where('tripId').equals(tripId).count()).toBe(2);
    const event = storage.events.at(-1);
    expect(event?.kind).toBe('person');
    expect([...(event?.profileIds ?? [])].sort()).toEqual([dad, mom, me].sort());
  });

  it('T11：只有他一人的出行整条删除，其他出行保留', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    await addSharedTrip(storage, [dad]);
    const kept = await addSharedTrip(storage, [mom, dad]);
    const deleted = await storage.facts.deletePerson(dad);
    expect(deleted.ok && deleted.value).toMatchObject({ participations: 2, tripsRemoved: 1 });
    expect(await storage.db.trips.count()).toBe(1);
    expect(await storage.db.trips.get(kept)).toBeDefined();
  });

  it('T14：事务中途失败，所有数据不变，不发通知', async () => {
    const storage = await setupStorage();
    const mom = await addPerson(storage, 'Test Mom');
    const dad = await addPerson(storage, 'Test Dad');
    await storage.facts.saveStatusPeriod(status(dad, 'permanent-resident', '2021-03-01', null));
    await addSharedTrip(storage, [dad]);
    await addSharedTrip(storage, [mom, dad]);
    const before = await countEightTables(storage, dad);
    const eventsBefore = storage.events.length;
    // 参与记录删除之后，让下一步抛错。
    vi.spyOn(storage.db.trips, 'bulkDelete').mockRejectedValueOnce(new Error('SIMULATED_FAILURE'));
    await expect(storage.facts.deletePerson(dad)).rejects.toMatchObject({ name: 'StorageFailure' });
    expect(await countEightTables(storage, dad)).toEqual(before);
    expect(storage.events.length).toBe(eventsBefore);
  });

  it('T12：只预览不删除时，所有表的数据都不变；人员不存在返回 NOT_FOUND', async () => {
    const storage = await setupStorage();
    const dad = await addPerson(storage, 'Test Dad');
    await addSharedTrip(storage, [dad]);
    const before = await countEightTables(storage, dad);
    await storage.facts.previewDeletePerson(dad);
    expect(await countEightTables(storage, dad)).toEqual(before);
    expect(codeOf(await storage.facts.previewDeletePerson(crypto.randomUUID()))).toBe('NOT_FOUND');
    expect(codeOf(await storage.facts.deletePerson(crypto.randomUUID()))).toBe('NOT_FOUND');
  });
});
