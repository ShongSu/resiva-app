import { BACKUP_TABLE_NAMES, type BackupTableName, type RawBackupTables } from '@resiva/domain';
import type { Table } from 'dexie';
import type { ResivaDb } from '../db';

/** 13 张数据表，按备份契约的顺序。 */
export function dataTables(db: ResivaDb): ReadonlyArray<Table> {
  return BACKUP_TABLE_NAMES.map((name) => db.table(name));
}

/** 事务要覆盖的全部表：13 张数据表加两张恢复点表。 */
export function allTables(db: ResivaDb): Table[] {
  return [...dataTables(db), db.restorePoints, db.restorePointData];
}

/**
 * 在调用方的事务里，对 13 张数据表各调用一次 `toArray()`，返回原样的行（performance-design 第 1 节）。
 * 只读，不校验；导出、建恢复点和数数都从这里取数。
 */
export async function readAllTables(db: ResivaDb): Promise<RawBackupTables> {
  const entries = await Promise.all(
    BACKUP_TABLE_NAMES.map(
      async (name) => [name, (await db.table(name).toArray()) as unknown[]] as const,
    ),
  );
  return Object.fromEntries(entries) as { [K in BackupTableName]: unknown[] };
}
