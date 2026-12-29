import type { RawBackupTables } from '@resiva/domain';
import { SCHEMA_VERSION } from './index';

/**
 * 表形状上的数据格式升级（performance-design 第 3 节）：备份文件和恢复点共用。
 * 每一步是纯函数，返回新对象，不修改输入；每一步同时改 `households` 和 `settings` 行的 `schemaVersion`。
 * 与数据库自己的 `MIGRATION_V*`（Dexie 的 versionchange）是同一份约定的两个落点。
 */

/** 能升级的最低版本。版本 1 的备份没有证件、例外等表，不接受。 */
export const MIN_BACKUP_SCHEMA_VERSION = 2;

type Step = (tables: RawBackupTables) => RawBackupTables;

function withVersion(rows: ReadonlyArray<unknown>, version: number): unknown[] {
  return rows.map((row) =>
    row !== null && typeof row === 'object' && !Array.isArray(row)
      ? { ...(row as Record<string, unknown>), schemaVersion: version }
      : row,
  );
}

function bumpVersion(tables: RawBackupTables, version: number): RawBackupTables {
  return {
    ...tables,
    households: withVersion(tables.households, version),
    settings: withVersion(tables.settings, version),
  };
}

/** 2 → 3（U5）：补上情景、计划行程、计划参与记录三张空表。 */
const step2To3: Step = (tables) =>
  bumpVersion({ ...tables, scenarios: [], plannedTrips: [], plannedParticipations: [] }, 3);

/** 3 → 4（U6）：只改版本号（恢复点两张表不进备份）。 */
const step3To4: Step = (tables) => bumpVersion(tables, 4);

/** 4 → 5（申请进度）：补上空的申请表。 */
const step4To5: Step = (tables) => bumpVersion({ ...tables, applications: [] }, 5);

const STEPS: ReadonlyArray<{ readonly from: number; readonly run: Step }> = [
  { from: 2, run: step2To3 },
  { from: 3, run: step3To4 },
  { from: 4, run: step4To5 },
];

/** 把表形状从 `fromVersion` 一步步升到当前版本；已经是当前版本时原样返回。 */
export function migrateTables(tables: RawBackupTables, fromVersion: number): RawBackupTables {
  let current = tables;
  for (const step of STEPS) {
    if (fromVersion <= step.from && step.from < SCHEMA_VERSION) {
      current = step.run(current);
    }
  }
  return current;
}
