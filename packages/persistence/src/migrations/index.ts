import type { Dexie, Transaction } from 'dexie';

/**
 * 数据格式升级框架（契约 C7、performance-design 6）。
 * Dexie 版本号即数据格式版本；Household 和 LocalSettings 的 schemaVersion 写入时与它一致。
 * U1 只有版本 1；U2 加版本 2；U5 加版本 3；U6 加版本 4。以后的单元每加一个版本，就在 MIGRATIONS 中加一项，
 * 并为 upgrade 写测试。Dexie 把所有升级放在同一个 versionchange 事务里，
 * 任何一步抛错，整个升级回滚，原有数据不变。
 */

export const DATABASE_NAME = 'resiva';

export const STORES_V1 = {
  households: 'id',
  people: 'id, householdId',
  statusPeriods: 'id, profileId',
  coveragePeriods: 'id, profileId',
  trips: 'id',
  tripParticipations: 'id, tripId, profileId',
  settings: 'id',
} as const;

export interface Migration {
  /** 升级后的版本号，必须大于 1 且严格递增。 */
  readonly version: number;
  /** 这一版的表和索引变化；null 表示删除表。 */
  readonly stores: Record<string, string | null>;
  readonly upgrade?: (transaction: Transaction) => Promise<void> | void;
}

/**
 * 版本 2（U2）：新建例外、排除期、证件三张表，每张都有 profileId 索引。
 * upgrade 只把 households 和 settings 记录的 schemaVersion 改为 2，不动其他数据。
 */
export const MIGRATION_V2: Migration = {
  version: 2,
  stores: {
    ruleExceptions: 'id, profileId',
    exclusionPeriods: 'id, profileId',
    documents: 'id, profileId',
  },
  async upgrade(transaction) {
    await transaction.table('households').toCollection().modify({ schemaVersion: 2 });
    await transaction.table('settings').toCollection().modify({ schemaVersion: 2 });
  },
};

/**
 * 版本 3（U5）：新建情景、计划行程、计划参与记录三张表。
 * upgrade 只把 households 和 settings 记录的 schemaVersion 改为 3，不动其他数据。
 */
export const MIGRATION_V3: Migration = {
  version: 3,
  stores: {
    scenarios: 'id',
    plannedTrips: 'id, scenarioId, status',
    plannedParticipations: 'id, plannedTripId, profileId',
  },
  async upgrade(transaction) {
    await transaction.table('households').toCollection().modify({ schemaVersion: 3 });
    await transaction.table('settings').toCollection().modify({ schemaVersion: 3 });
  },
};

/**
 * 版本 4（U6）：新建恢复点的两张表。`restorePoints` 只放元数据（列表只读它），
 * `restorePointData` 放原样的行（只在恢复或下载时读一条）。
 * upgrade 只把 households 和 settings 记录的 schemaVersion 改为 4，不动其他数据。
 * 本地共 15 张表：13 张数据表加这两张；恢复点不进备份文件。
 */
export const MIGRATION_V4: Migration = {
  version: 4,
  stores: {
    restorePoints: 'id, createdAt',
    restorePointData: 'id',
  },
  async upgrade(transaction) {
    await transaction.table('households').toCollection().modify({ schemaVersion: 4 });
    await transaction.table('settings').toCollection().modify({ schemaVersion: 4 });
  },
};

/**
 * 版本 5（申请进度）：新建申请表，带 profileId 索引（按人查询和删除连带）。
 * upgrade 只把 households 和 settings 记录的 schemaVersion 改为 5，不动其他数据。
 * 本地共 16 张表：14 张数据表加两张恢复点表。
 */
export const MIGRATION_V5: Migration = {
  version: 5,
  stores: {
    applications: 'id, profileId',
  },
  async upgrade(transaction) {
    await transaction.table('households').toCollection().modify({ schemaVersion: 5 });
    await transaction.table('settings').toCollection().modify({ schemaVersion: 5 });
  },
};

export const MIGRATIONS: ReadonlyArray<Migration> = [
  MIGRATION_V2,
  MIGRATION_V3,
  MIGRATION_V4,
  MIGRATION_V5,
];

export function latestSchemaVersion(migrations: ReadonlyArray<Migration> = MIGRATIONS): number {
  return migrations.reduce((latest, migration) => Math.max(latest, migration.version), 1);
}

export const SCHEMA_VERSION = latestSchemaVersion();

/** 按版本依次登记表结构和升级步骤。 */
export function applySchema(db: Dexie, migrations: ReadonlyArray<Migration> = MIGRATIONS): void {
  db.version(1).stores(STORES_V1);
  let previous = 1;
  for (const migration of migrations) {
    if (!Number.isInteger(migration.version) || migration.version <= previous) {
      throw new RangeError(`INVALID_MIGRATION_VERSION: ${migration.version}`);
    }
    const version = db.version(migration.version).stores(migration.stores);
    if (migration.upgrade) {
      version.upgrade(migration.upgrade);
    }
    previous = migration.version;
  }
}
