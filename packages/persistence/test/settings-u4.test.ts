import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSettingsSchema, type DocumentMetadata } from '@resiva/domain';
import { fixtureId } from '@resiva/test-fixtures';
import { defaultSettings, normalizeSettingsRow } from '../src';
import { setupStorage } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

/** 直接往设置表里写入一行（可能是坏值），绕开仓库的校验。 */
async function putRaw(db: Awaited<ReturnType<typeof setupStorage>>['db'], row: unknown) {
  await db.settings.put(row as never);
}

const goodRow = () => ({ ...defaultSettings(), language: 'zh-Hans' as const });

describe('设置读出规范化（U4 Step 7）', () => {
  it('默认值带提醒范围 180，安全余量 30', () => {
    expect(defaultSettings()).toMatchObject({
      documentReminderDays: 180,
      citizenshipSafetyMarginDays: 30,
    });
  });

  it('没有设置行时返回默认值', async () => {
    const { settings } = await setupStorage();
    expect(await settings.get()).toEqual(defaultSettings());
  });

  // IndexedDB 不会存没有主键的非对象行，所以这里直接测规范化函数。
  it.each([null, undefined, 'text', 42, ['a'], true])('非对象的行 %j 规范化为默认值', (row) => {
    expect(normalizeSettingsRow(row)).toEqual(defaultSettings());
  });

  it('规范化后的非对象行能通过设置结构校验', () => {
    expect(LocalSettingsSchema.safeParse(normalizeSettingsRow('broken')).success).toBe(true);
  });

  it.each([
    ['非数字', 'abc', 30],
    ['空值', null, 30],
    ['缺省', undefined, 30],
    ['非整数', 1.5, 30],
    ['非有限数', Number.POSITIVE_INFINITY, 30],
    ['非数字 NaN', Number.NaN, 30],
    ['小于 0', -1, 0],
    ['大于 365', 366, 365],
    ['很大', 100_000, 365],
    ['边界 0', 0, 0],
    ['边界 365', 365, 365],
    ['正常值', 45, 45],
  ])('安全余量%s读出为 %j → %j', (_name, value, expected) => {
    const normalized = normalizeSettingsRow({ ...goodRow(), citizenshipSafetyMarginDays: value });
    expect(LocalSettingsSchema.parse(normalized).citizenshipSafetyMarginDays).toBe(expected);
  });

  it.each([
    ['缺省', undefined],
    ['非法数字', 100],
    ['字符串', '90'],
    ['空值', null],
  ])('提醒范围%s读出为 180', (_name, value) => {
    const normalized = normalizeSettingsRow({ ...goodRow(), documentReminderDays: value });
    expect(LocalSettingsSchema.parse(normalized).documentReminderDays).toBe(180);
  });

  it.each([90, 180, 365])('合法的提醒范围 %j 原样保留', (value) => {
    const normalized = normalizeSettingsRow({ ...goodRow(), documentReminderDays: value });
    expect(LocalSettingsSchema.parse(normalized).documentReminderDays).toBe(value);
  });

  it('旧版本写入的行（没有提醒范围）读出为 180，其他字段不变', async () => {
    const { settings, db } = await setupStorage();
    const { documentReminderDays: _omit, ...legacy } = goodRow();
    await putRaw(db, { ...legacy, citizenshipSafetyMarginDays: 60 });
    expect(await settings.get()).toMatchObject({
      language: 'zh-Hans',
      citizenshipSafetyMarginDays: 60,
      documentReminderDays: 180,
    });
  });

  it('读出坏值时不改存储；update() 之后存储里是修复后的值', async () => {
    const { settings, db } = await setupStorage();
    await putRaw(db, { ...goodRow(), citizenshipSafetyMarginDays: 999, documentReminderDays: 7 });
    expect((await settings.get()).citizenshipSafetyMarginDays).toBe(365);
    expect((await db.settings.get('local'))?.citizenshipSafetyMarginDays).toBe(999);

    const saved = await settings.update({ theme: 'dark' });
    expect(saved.ok && saved.value).toMatchObject({
      theme: 'dark',
      citizenshipSafetyMarginDays: 365,
      documentReminderDays: 180,
    });
    expect(await db.settings.get('local')).toMatchObject({
      citizenshipSafetyMarginDays: 365,
      documentReminderDays: 180,
    });
  });

  it('其他字段损坏时仍然报 CORRUPT_DATA，不被悄悄修掉', async () => {
    const { settings, db } = await setupStorage();
    await putRaw(db, { ...goodRow(), language: 'fr-CA' });
    await expect(settings.get()).rejects.toMatchObject({ reason: 'CORRUPT_DATA' });
  });

  it.each([-1, 366, 1.5, '30'])('写入时严格校验：安全余量 %j 被拒绝且不写入', async (value) => {
    const { settings, db } = await setupStorage();
    const result = await settings.update({ citizenshipSafetyMarginDays: value as never });
    expect(result.ok ? null : result.error.code).toBe('VALIDATION_FAILED');
    expect(await db.settings.count()).toBe(0);
  });

  it.each([0, 30, 365])('写入时接受安全余量 %j', async (value) => {
    const { settings } = await setupStorage();
    const result = await settings.update({ citizenshipSafetyMarginDays: value });
    expect(result.ok && result.value.citizenshipSafetyMarginDays).toBe(value);
  });

  it.each([100, 0, '90', null])('写入时严格校验：提醒范围 %j 被拒绝', async (value) => {
    const { settings, db } = await setupStorage();
    const result = await settings.update({ documentReminderDays: value as never });
    expect(result.ok ? null : result.error.code).toBe('VALIDATION_FAILED');
    expect(await db.settings.count()).toBe(0);
  });

  it('提醒范围保存后重新读出仍在（T22）', async () => {
    const { settings } = await setupStorage();
    await settings.update({ documentReminderDays: 90 });
    expect((await settings.get()).documentReminderDays).toBe(90);
  });

  it('不接受结果字段（设置里不存计算结果）', async () => {
    const { settings } = await setupStorage();
    const result = await settings.update({ lastResult: 'met' } as never);
    expect(result.ok ? null : result.error.code).toBe('VALIDATION_FAILED');
  });
});

describe('存储结构里没有计算结果（NFR3.7）', () => {
  it('表名集合不含结果表', async () => {
    const { db } = await setupStorage();
    expect(db.tables.map((table) => table.name).sort()).toEqual([
      'applications',
      'coveragePeriods',
      'documents',
      'exclusionPeriods',
      'households',
      'people',
      'plannedParticipations',
      'plannedTrips',
      'restorePointData',
      'restorePoints',
      'ruleExceptions',
      'scenarios',
      'settings',
      'statusPeriods',
      'tripParticipations',
      'trips',
    ]);
  });

  it('LocalSettings 结构没有结果字段', () => {
    const keys = Object.keys(LocalSettingsSchema.shape);
    expect(keys.filter((key) => /result|evaluation|status|eligib/i.test(key))).toEqual([]);
  });
});

describe('listDocumentsForProfiles（U4 Step 7）', () => {
  const documentFor = (profileId: string, sequence: number): DocumentMetadata => ({
    id: fixtureId(sequence),
    profileId,
    documentType: 'passport',
    expiryDate: '2027-01-01',
    nickname: `Document ${sequence}`,
  });

  async function seed(people: number) {
    const storage = await setupStorage();
    const profileIds = Array.from({ length: people }, (_, index) => fixtureId(1000 + index));
    await storage.db.documents.bulkAdd(
      profileIds.flatMap((profileId, index) => [
        documentFor(profileId, 2000 + index * 2),
        documentFor(profileId, 2001 + index * 2),
      ]),
    );
    return { ...storage, profileIds };
  }

  it.each([5, 20])('%j 个人只调用一次 db.documents.where', async (people) => {
    const { db, facts, profileIds } = await seed(people);
    const where = vi.spyOn(db.documents, 'where');
    const result = await facts.listDocumentsForProfiles(profileIds);
    expect(where).toHaveBeenCalledTimes(1);
    expect(result.skipped).toBe(0);
    expect(result.documents).toHaveLength(people * 2);
  });

  it('重复的人员 id 只读一次，没有人员时不访问数据库表', async () => {
    const { db, facts, profileIds } = await seed(2);
    const where = vi.spyOn(db.documents, 'where');
    const same = await facts.listDocumentsForProfiles([profileIds[0]!, profileIds[0]!]);
    expect(same.documents).toHaveLength(2);
    expect(where).toHaveBeenCalledTimes(1);
    where.mockClear();
    expect(await facts.listDocumentsForProfiles([])).toEqual({ documents: [], skipped: 0 });
    expect(where).not.toHaveBeenCalled();
  });

  it('只返回被问到的人的证件', async () => {
    const { facts, profileIds } = await seed(3);
    const result = await facts.listDocumentsForProfiles([profileIds[1]!]);
    expect(result.documents.every((item) => item.profileId === profileIds[1])).toBe(true);
  });

  it('坏行被跳过并计数，好行照常返回，且不输出日志', async () => {
    const { db, facts, profileIds } = await seed(2);
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    await db.documents.put({
      id: fixtureId(9000),
      profileId: profileIds[0]!,
      documentType: 'visa',
      expiryDate: 'not-a-date',
    } as never);
    await db.documents.put({
      id: fixtureId(9001),
      profileId: profileIds[1]!,
      documentType: 'passport',
    } as never);
    const result = await facts.listDocumentsForProfiles(profileIds);
    expect(result.skipped).toBe(2);
    expect(result.documents).toHaveLength(4);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it('数据库关闭时报 DATABASE_UNAVAILABLE', async () => {
    const { db, facts, profileIds } = await seed(1);
    db.close();
    await expect(facts.listDocumentsForProfiles(profileIds)).rejects.toMatchObject({
      reason: 'DATABASE_UNAVAILABLE',
    });
  });
});
