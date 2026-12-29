import {
  BACKUP_FORMAT,
  BACKUP_ROW_SCHEMAS,
  BACKUP_TABLE_NAMES,
  type BackupPayload,
  type BackupTableName,
  type BackupTables,
  type Id,
  type LocalSettings,
  type RawBackupTables,
} from '@resiva/domain';
import type { z } from 'zod';
import { SCHEMA_VERSION } from '../migrations';
import { defaultSettings, normalizeSettingsRow } from '../settingsRepository';
import { applicationPresetsValid } from './applicationRows';
import { tablesToData } from './shape';

/**
 * 把库里读出的原样行变成能通过恢复检查的备份对象（performance-design 第 2 节）。
 * 每一行用 strict 结构校验；损坏的行和依赖它的行一起剔除，按依赖图从家庭往下逐层进行。
 * 纯函数，不读系统时间：`exportedAt` 和 `appVersion` 由调用方传入。
 */

export interface PayloadOptions {
  readonly exportedAt: string;
  readonly appVersion: string;
}

export type PayloadResult =
  | {
      readonly ok: true;
      readonly payload: BackupPayload;
      /** 因损坏而没有放进备份的记录数。 */
      readonly droppedCount: number;
    }
  | { readonly ok: false; readonly reason: 'NO_HOUSEHOLD' };

type RowOf<N extends BackupTableName> = z.infer<(typeof BACKUP_ROW_SCHEMAS)[N]>;

/** 校验一张表的每一行，返回通过的行（保持原顺序）。 */
function valid<N extends BackupTableName>(name: N, rows: ReadonlyArray<unknown>): Array<RowOf<N>> {
  const schema = BACKUP_ROW_SCHEMAS[name] as unknown as z.ZodType<RowOf<N>>;
  const kept: Array<RowOf<N>> = [];
  for (const row of rows) {
    const parsed = schema.safeParse(row);
    if (parsed.success) kept.push(parsed.data);
  }
  return kept;
}

const idsOf = (rows: ReadonlyArray<{ readonly id: Id }>): Set<Id> =>
  new Set(rows.map((row) => row.id));

export function toBackupPayload(raw: RawBackupTables, options: PayloadOptions): PayloadResult {
  // 1 households：只留一条。库里正常只有一条；多于一条时（例如旁边多出一条自动建立的空家庭）
  // 留下被最多通过校验的人引用的那条，并列时取 id 最小的。不能取"主键顺序里的第一条"：
  // 主键是随机 UUID，顺序每次不同，会让导出时而丢掉全部成员。一条都没有时导出不可用。
  const validHouseholds = valid('households', raw.households);
  const validPeople = valid('people', raw.people);
  const memberCount = (id: Id): number =>
    validPeople.filter((row) => row.householdId === id).length;
  const household = [...validHouseholds].sort(
    (a, b) => memberCount(b.id) - memberCount(a.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )[0];
  if (household === undefined) return { ok: false, reason: 'NO_HOUSEHOLD' };

  // 2 people。
  const people = validPeople.filter((row) => row.householdId === household.id);
  const peopleIds = idsOf(people);

  // 3 按人的五张表。
  const ofPerson = <
    N extends
      'statusPeriods' | 'coveragePeriods' | 'ruleExceptions' | 'exclusionPeriods' | 'documents',
  >(
    name: N,
  ): Array<RowOf<N>> =>
    valid(name, raw[name]).filter((row) => peopleIds.has((row as { profileId: Id }).profileId));
  const statusPeriods = ofPerson('statusPeriods');
  const coveragePeriods = ofPerson('coveragePeriods');
  const ruleExceptions = ofPerson('ruleExceptions');
  const exclusionPeriods = ofPerson('exclusionPeriods');
  const documents = ofPerson('documents');

  // 4 trips 和 tripParticipations；之后没有参与记录的出行也剔除。
  const validTrips = valid('trips', raw.trips);
  const validTripIds = idsOf(validTrips);
  const tripParticipations = valid('tripParticipations', raw.tripParticipations).filter(
    (row) => validTripIds.has(row.tripId) && peopleIds.has(row.profileId),
  );
  const tripsWithParticipation = new Set<Id>(tripParticipations.map((row) => row.tripId));
  const trips = validTrips.filter((row) => tripsWithParticipation.has(row.id));

  // 5 scenarios → plannedTrips → plannedParticipations。
  const scenarios = valid('scenarios', raw.scenarios);
  const scenarioIds = idsOf(scenarios);
  const plannedTrips = valid('plannedTrips', raw.plannedTrips).filter((row) =>
    scenarioIds.has(row.scenarioId),
  );
  const plannedTripIds = idsOf(plannedTrips);
  const plannedParticipations = valid('plannedParticipations', raw.plannedParticipations).filter(
    (row) =>
      plannedTripIds.has(row.plannedTripId) &&
      scenarioIds.has(row.scenarioId) &&
      peopleIds.has(row.profileId),
  );

  // 5b 申请：属于留下的人，预设标识属于申请的类型（与恢复检查一致，否则导出自检会失败）。
  const applications = valid('applications', raw.applications).filter(
    (row) => peopleIds.has(row.profileId) && applicationPresetsValid(row),
  );

  // 6 settings：先修复可以安全修复的坏值；修复后仍不合法或没有行时用默认值。
  const normalized = BACKUP_ROW_SCHEMAS.settings.safeParse(normalizeSettingsRow(raw.settings[0]));
  const base: LocalSettings = normalized.success ? normalized.data : defaultSettings();
  const settings: LocalSettings = {
    ...base,
    schemaVersion: SCHEMA_VERSION,
    lastBackupAt: options.exportedAt,
  };

  const kept: BackupTables = {
    households: [household],
    people,
    statusPeriods,
    coveragePeriods,
    ruleExceptions,
    exclusionPeriods,
    documents,
    trips,
    tripParticipations,
    scenarios,
    plannedTrips,
    plannedParticipations,
    settings: [settings],
    applications,
  };

  let droppedCount = 0;
  for (const name of BACKUP_TABLE_NAMES) {
    if (name === 'settings') continue;
    droppedCount += raw[name].length - kept[name].length;
  }
  // 旁边多出的、没有成员也没有名字的空家庭（首次打开自动建立的那种）不是损坏，不算剔除。
  droppedCount -= validHouseholds.filter(
    (row) => row.id !== household.id && row.displayName === '' && memberCount(row.id) === 0,
  ).length;
  // settings 的主键固定为 local，最多一行：有行但修复后仍不能用时算一条。
  if (raw.settings.length > 0 && !normalized.success) droppedCount += 1;

  return {
    ok: true,
    payload: {
      format: BACKUP_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: options.exportedAt,
      appVersion: options.appVersion,
      encrypted: false,
      data: tablesToData(kept),
    },
    droppedCount,
  };
}
