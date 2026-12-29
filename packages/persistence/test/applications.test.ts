import type { ApplicationInput, Id } from '@resiva/domain';
import { describe, expect, it, vi } from 'vitest';
import { personInput, setupStorage } from './helpers';

/**
 * 申请进度的存储层（代码生成计划 Step 7）：保存、冲突、删除、删除人员连带、重置、通知、写入失败。
 * 数据库是 fake-indexeddb；今天固定为 2026-12-22（helpers.TODAY）；只用虚构人物。
 */

type Storage = Awaited<ReturnType<typeof setupStorage>>;

async function twoPeople(): Promise<{ storage: Storage; mom: Id; dad: Id }> {
  const storage = await setupStorage();
  const mom = await storage.facts.createPerson(personInput('Test Mom'));
  const dad = await storage.facts.createPerson(personInput('Test Dad'));
  if (!mom.ok || !dad.ok) throw new Error('person setup failed');
  storage.events.length = 0;
  return { storage, mom: mom.value.id, dad: dad.value.id };
}

const prApplication = (profileId: Id, extra: Partial<ApplicationInput> = {}): ApplicationInput => ({
  profileId,
  kind: 'pr',
  status: 'in-progress',
  steps: [
    { presetKey: 'submitted', date: '2026-06-01' },
    { presetKey: 'biometrics', date: '2026-07-01' },
  ],
  ...extra,
});

async function saveOk(storage: Storage, input: ApplicationInput) {
  const result = await storage.facts.saveApplication(input);
  if (!result.ok) throw new Error(`save failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

describe('saveApplication', () => {
  it('新增：写入一整行，步骤按传入顺序写 position，补上 id 和时间戳，只发一次 application 通知', async () => {
    const { storage, mom } = await twoPeople();
    const saved = await saveOk(
      storage,
      prApplication(mom, {
        notes: ' Test note ',
        steps: [
          { presetKey: 'submitted', date: '2026-06-01', position: 99 },
          { customName: ' Test custom ', date: '2026-06-01' },
        ],
      }),
    );
    expect(saved.id).toMatch(/[0-9a-f-]{36}/);
    expect(saved).toMatchObject({
      profileId: mom,
      kind: 'pr',
      status: 'in-progress',
      endDate: null,
      notes: 'Test note',
    });
    expect(saved.steps).toEqual([
      { presetKey: 'submitted', date: '2026-06-01', position: 0 },
      { customName: 'Test custom', date: '2026-06-01', position: 1 },
    ]);
    expect(saved.createdAt).toBe(saved.updatedAt);
    expect(await storage.db.applications.get(saved.id)).toEqual(saved);
    expect(storage.events.map((event) => [event.kind, event.profileIds])).toEqual([
      ['application', [mom]],
    ]);
  });

  it('编辑：整行替换，createdAt 不变，updatedAt 更新，旧步骤不残留', async () => {
    const { storage, mom } = await twoPeople();
    const first = await saveOk(storage, prApplication(mom));
    storage.events.length = 0;
    const edited = await saveOk(storage, {
      ...prApplication(mom, { steps: [{ presetKey: 'submitted', date: '2026-05-20' }] }),
      id: first.id,
    });
    expect(edited.id).toBe(first.id);
    expect(edited.createdAt).toBe(first.createdAt);
    expect(edited.updatedAt > first.updatedAt).toBe(true);
    expect(edited.steps).toEqual([{ presetKey: 'submitted', date: '2026-05-20', position: 0 }]);
    expect(await storage.db.applications.count()).toBe(1);
    expect(storage.events).toHaveLength(1);
  });

  it('输入本身不合法：返回 VALIDATION_FAILED，不写入，不发通知', async () => {
    const { storage, mom } = await twoPeople();
    const result = await storage.facts.saveApplication(
      prApplication(mom, { steps: [{ presetKey: 'submitted', date: '2027-01-01' }] }),
    );
    expect(result.ok ? null : result.error.code).toBe('VALIDATION_FAILED');
    expect(result.ok ? [] : result.error.issues.map((issue) => issue.code)).toEqual([
      'FUTURE_DATE',
    ]);
    expect(await storage.db.applications.count()).toBe(0);
    expect(storage.events).toEqual([]);
  });

  it('同人同类型已有进行中的申请：被拒绝，指出冲突的那条，不写入，不发通知', async () => {
    const { storage, mom, dad } = await twoPeople();
    const existing = await saveOk(storage, prApplication(mom));
    storage.events.length = 0;
    const result = await storage.facts.saveApplication(prApplication(mom));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.issues).toEqual([
      { path: ['kind'], code: 'APPLICATION_CONFLICT', conflictingId: existing.id },
    ]);
    expect(await storage.db.applications.count()).toBe(1);
    expect(storage.events).toEqual([]);
    // 另一个人可以有自己的进行中 PR 申请。
    expect((await storage.facts.saveApplication(prApplication(dad))).ok).toBe(true);
  });

  it('改回进行中时的冲突：已结束的申请不能改回进行中，如果已有同类型进行中的', async () => {
    const { storage, mom } = await twoPeople();
    const current = await saveOk(storage, prApplication(mom));
    const ended = await saveOk(
      storage,
      prApplication(mom, { status: 'ended', endDate: '2026-03-01', steps: [] }),
    );
    const result = await storage.facts.saveApplication({
      ...prApplication(mom, { steps: [] }),
      id: ended.id,
    });
    expect(result.ok ? null : result.error.issues).toEqual([
      { path: ['kind'], code: 'APPLICATION_CONFLICT', conflictingId: current.id },
    ]);
    expect((await storage.db.applications.get(ended.id))?.status).toBe('ended');
  });

  it('改类型时的冲突：把进行中的入籍申请改成 PR，已有进行中的 PR 时被拒绝', async () => {
    const { storage, mom } = await twoPeople();
    await saveOk(storage, prApplication(mom));
    const citizenship = await saveOk(
      storage,
      prApplication(mom, {
        kind: 'citizenship',
        steps: [{ presetKey: 'submitted', date: '2026-05-01' }],
      }),
    );
    const result = await storage.facts.saveApplication({
      ...prApplication(mom, { steps: [{ presetKey: 'submitted', date: '2026-05-01' }] }),
      id: citizenship.id,
    });
    expect(result.ok).toBe(false);
    expect((await storage.db.applications.get(citizenship.id))?.kind).toBe('citizenship');
  });

  it('"其他"类型按名称比较：去首尾空格、不分大小写；名称不同可以并存', async () => {
    const { storage, mom } = await twoPeople();
    const other = (otherName: string): ApplicationInput => ({
      profileId: mom,
      kind: 'other',
      otherName,
      status: 'in-progress',
      steps: [],
    });
    await saveOk(storage, other('Test Sponsorship'));
    const clash = await storage.facts.saveApplication(other('  test sponsorship '));
    expect(clash.ok ? null : clash.error.issues[0]).toMatchObject({
      path: ['otherName'],
      code: 'APPLICATION_CONFLICT',
    });
    expect((await storage.facts.saveApplication(other('Test Work Permit'))).ok).toBe(true);
    expect(await storage.db.applications.count()).toBe(2);
  });

  it('人员不存在：NOT_FOUND；编辑别人的申请：NOT_FOUND；都不写入、不发通知', async () => {
    const { storage, mom, dad } = await twoPeople();
    const missing = await storage.facts.saveApplication(
      prApplication('00000000-0000-4000-8000-0000000000aa'),
    );
    expect(missing.ok ? null : missing.error.code).toBe('NOT_FOUND');
    const momsApp = await saveOk(storage, prApplication(mom));
    storage.events.length = 0;
    const stolen = await storage.facts.saveApplication({ ...prApplication(dad), id: momsApp.id });
    expect(stolen.ok ? null : stolen.error.code).toBe('NOT_FOUND');
    const unknownId = await storage.facts.saveApplication({
      ...prApplication(dad),
      id: '00000000-0000-4000-8000-0000000000bb',
    });
    expect(unknownId.ok ? null : unknownId.error.code).toBe('NOT_FOUND');
    expect(await storage.db.applications.count()).toBe(1);
    expect((await storage.db.applications.get(momsApp.id))?.profileId).toBe(mom);
    expect(storage.events).toEqual([]);
  });

  it('每人最多 50 个申请：第 51 个被拒绝（TOO_MANY），别人不受影响', async () => {
    const { storage, mom, dad } = await twoPeople();
    for (let index = 0; index < 50; index += 1) {
      await saveOk(storage, {
        profileId: mom,
        kind: 'other',
        otherName: `Test case ${index}`,
        status: 'ended',
        endDate: '2026-01-01',
        steps: [],
      });
    }
    const over = await storage.facts.saveApplication({
      profileId: mom,
      kind: 'other',
      otherName: 'Test case 50',
      status: 'ended',
      endDate: '2026-01-01',
      steps: [],
    });
    expect(over.ok ? null : over.error.issues).toEqual([{ path: [], code: 'TOO_MANY' }]);
    expect(await storage.db.applications.where('profileId').equals(mom).count()).toBe(50);
    expect((await storage.facts.saveApplication(prApplication(dad))).ok).toBe(true);
  });

  it('写入失败：抛出 StorageFailure，没有写入，没有通知，存储层不输出日志', async () => {
    const { storage, mom } = await twoPeople();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(storage.db.applications, 'put').mockRejectedValueOnce(new Error('INJECTED_FAILURE'));
    const failure = await storage.facts
      .saveApplication(prApplication(mom))
      .catch((e: unknown) => e);
    expect(failure).toMatchObject({ name: 'StorageFailure', reason: 'UNKNOWN' });
    // 错误消息只有代码，不带人员、日期或名称（NFR4.1；写入失败的日志由界面层的 save.ts 只输出错误代码）。
    expect((failure as Error).message).toBe('STORAGE_FAILURE: UNKNOWN');
    expect(await storage.db.applications.count()).toBe(0);
    expect(storage.events).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe('deleteApplication', () => {
  it('删除后读不到，发一次 application 通知；删除不存在的申请返回 NOT_FOUND 且不发通知', async () => {
    const { storage, mom } = await twoPeople();
    const saved = await saveOk(storage, prApplication(mom));
    storage.events.length = 0;
    expect((await storage.facts.deleteApplication(saved.id)).ok).toBe(true);
    expect(await storage.db.applications.count()).toBe(0);
    expect(storage.events.map((event) => [event.kind, event.profileIds])).toEqual([
      ['application', [mom]],
    ]);
    storage.events.length = 0;
    const again = await storage.facts.deleteApplication(saved.id);
    expect(again.ok ? null : again.error.code).toBe('NOT_FOUND');
    expect(storage.events).toEqual([]);
  });
});

describe('listApplicationsForProfiles', () => {
  it('一次读多人；空名单返回空；读不出来的行跳过并计数', async () => {
    const { storage, mom, dad } = await twoPeople();
    const a = await saveOk(storage, prApplication(mom));
    const b = await saveOk(storage, prApplication(dad));
    await storage.db.applications.add({
      id: '00000000-0000-4000-8000-0000000000cc',
      profileId: mom,
      corrupt: true,
    } as never);
    const both = await storage.facts.listApplicationsForProfiles([mom, dad, mom]);
    expect(both.applications.map((app) => app.id).sort()).toEqual([a.id, b.id].sort());
    expect(both.skipped).toBe(1);
    expect(await storage.facts.listApplicationsForProfiles([])).toEqual({
      applications: [],
      skipped: 0,
    });
    const onlyDad = await storage.facts.listApplicationsForProfiles([dad]);
    expect(onlyDad.applications.map((app) => app.id)).toEqual([b.id]);
    expect(onlyDad.skipped).toBe(0);
  });

  it('申请不进入人员快照（NFR3.3）', async () => {
    const { storage, mom } = await twoPeople();
    await saveOk(storage, prApplication(mom));
    const snapshot = await storage.facts.getPersonSnapshot(mom);
    expect(snapshot.ok).toBe(true);
    expect(snapshot.ok ? Object.keys(snapshot.value) : []).not.toContain('applications');
  });
});

describe('删除人员和重置', () => {
  it('预览和删除结果的申请数一致；只删这个人的申请，步骤跟着一起删', async () => {
    const { storage, mom, dad } = await twoPeople();
    await saveOk(storage, prApplication(mom));
    await saveOk(storage, {
      profileId: mom,
      kind: 'citizenship',
      status: 'in-progress',
      steps: [{ presetKey: 'submitted', date: '2026-08-01' }],
    });
    const dads = await saveOk(storage, prApplication(dad));
    const preview = await storage.facts.previewDeletePerson(mom);
    expect(preview.ok && preview.value.applications).toBe(2);
    storage.events.length = 0;

    const deleted = await storage.facts.deletePerson(mom);
    expect(deleted.ok && deleted.value.applications).toBe(2);
    expect(deleted.ok && deleted.value).toEqual(preview.ok && preview.value);
    expect(await storage.db.applications.where('profileId').equals(mom).count()).toBe(0);
    expect((await storage.db.applications.toArray()).map((app) => app.id)).toEqual([dads.id]);
    expect(storage.events.filter((event) => event.kind === 'person')).toHaveLength(1);
  });

  it('删除人员失败时整体回滚，申请还在', async () => {
    const { storage, mom } = await twoPeople();
    await saveOk(storage, prApplication(mom));
    vi.spyOn(storage.db.people, 'delete').mockRejectedValueOnce(new Error('INJECTED_FAILURE'));
    await expect(storage.facts.deletePerson(mom)).rejects.toMatchObject({
      name: 'StorageFailure',
    });
    expect(await storage.db.applications.count()).toBe(1);
  });

  it('重置所有数据后申请表为空', async () => {
    const { storage, mom } = await twoPeople();
    await saveOk(storage, prApplication(mom));
    const reset = await storage.dataTransaction.resetAll({
      keepRestorePoint: false,
      language: 'en-CA',
    });
    expect(reset.ok).toBe(true);
    expect(await storage.db.applications.count()).toBe(0);
  });
});
