import type { BackupData, BackupTables, RawBackupTables } from '@resiva/domain';

/**
 * 备份文件的 `data`（`household`、`settings` 是单个对象）与表形状（14 个键，每个是行数组）互相转换。
 * 迁移和检查都作用在表形状上，所以备份文件和恢复点共用一套函数（performance-design 第 3 节）。
 */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function rowsOf(value: unknown): unknown[] {
  return Array.isArray(value) ? (value as unknown[]) : [];
}

function singleRow(value: unknown): unknown[] {
  return isPlainObject(value) ? [value] : [];
}

/** 宽松的转换：缺少或类型不对的键变成空数组；结构上的问题由 `prepareBackup` 另外报告。 */
export function dataToTables(data: Record<string, unknown>): RawBackupTables {
  return {
    households: singleRow(data['household']),
    people: rowsOf(data['people']),
    statusPeriods: rowsOf(data['statusPeriods']),
    coveragePeriods: rowsOf(data['coveragePeriods']),
    ruleExceptions: rowsOf(data['ruleExceptions']),
    exclusionPeriods: rowsOf(data['exclusionPeriods']),
    documents: rowsOf(data['documents']),
    trips: rowsOf(data['trips']),
    tripParticipations: rowsOf(data['tripParticipations']),
    scenarios: rowsOf(data['scenarios']),
    plannedTrips: rowsOf(data['plannedTrips']),
    plannedParticipations: rowsOf(data['plannedParticipations']),
    settings: singleRow(data['settings']),
    applications: rowsOf(data['applications']),
  };
}

/** 已经通过检查的表形状转回备份文件的 `data`。`households` 和 `settings` 各恰有一行。 */
export function tablesToData(tables: BackupTables): BackupData {
  const household = tables.households[0];
  const settings = tables.settings[0];
  if (household === undefined || settings === undefined) {
    throw new RangeError('BACKUP_TABLES_INCOMPLETE');
  }
  return {
    household,
    people: [...tables.people],
    statusPeriods: [...tables.statusPeriods],
    coveragePeriods: [...tables.coveragePeriods],
    ruleExceptions: [...tables.ruleExceptions],
    exclusionPeriods: [...tables.exclusionPeriods],
    documents: [...tables.documents],
    trips: [...tables.trips],
    tripParticipations: [...tables.tripParticipations],
    scenarios: [...tables.scenarios],
    plannedTrips: [...tables.plannedTrips],
    plannedParticipations: [...tables.plannedParticipations],
    settings,
    applications: [...tables.applications],
  };
}
