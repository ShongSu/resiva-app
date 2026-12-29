import { Dexie, type EntityTable } from 'dexie';
import type {
  Application,
  CoveragePeriod,
  DocumentMetadata,
  ExclusionPeriod,
  Household,
  Id,
  LocalSettings,
  PersonProfile,
  PlannedParticipation,
  PlannedTrip,
  RawBackupTables,
  RestorePointSummary,
  RuleException,
  Scenario,
  StatusPeriod,
  Trip,
  TripParticipation,
} from '@resiva/domain';
import { guardStorage } from './errors';
import {
  applySchema,
  DATABASE_NAME,
  MIGRATIONS,
  SCHEMA_VERSION,
  type Migration,
} from './migrations';

/** `restorePointData` 表里的一行：恢复点建立时各表的原样行。 */
export interface StoredRestorePointData {
  readonly id: Id;
  readonly tables: RawBackupTables;
}

/** IndexedDB 数据库 resiva（infrastructure-specification"Infrastructure Services"）。 */
export class ResivaDb extends Dexie {
  declare households: EntityTable<Household, 'id'>;
  declare people: EntityTable<PersonProfile, 'id'>;
  declare statusPeriods: EntityTable<StatusPeriod, 'id'>;
  declare coveragePeriods: EntityTable<CoveragePeriod, 'id'>;
  declare trips: EntityTable<Trip, 'id'>;
  declare tripParticipations: EntityTable<TripParticipation, 'id'>;
  declare settings: EntityTable<LocalSettings, 'id'>;
  declare ruleExceptions: EntityTable<RuleException, 'id'>;
  declare exclusionPeriods: EntityTable<ExclusionPeriod, 'id'>;
  declare documents: EntityTable<DocumentMetadata, 'id'>;
  declare scenarios: EntityTable<Scenario, 'id'>;
  declare plannedTrips: EntityTable<PlannedTrip, 'id'>;
  declare plannedParticipations: EntityTable<PlannedParticipation, 'id'>;
  /** 第 5 版：申请（步骤内嵌在行里）。 */
  declare applications: EntityTable<Application, 'id'>;
  /** U6：恢复点元数据（列表只读这张表）。 */
  declare restorePoints: EntityTable<RestorePointSummary, 'id'>;
  /** U6：恢复点内容（原样行），只在恢复或下载时读一条。 */
  declare restorePointData: EntityTable<StoredRestorePointData, 'id'>;

  constructor(name: string = DATABASE_NAME, migrations: ReadonlyArray<Migration> = MIGRATIONS) {
    super(name);
    applySchema(this, migrations);
  }
}

export interface OpenDatabaseOptions {
  readonly name?: string;
  readonly migrations?: ReadonlyArray<Migration>;
  /** 当前时间（ISO 时间戳），由调用方注入；存储层不读系统时间。 */
  readonly now: () => string;
  readonly newId?: () => Id;
  /** 另一个标签页打开了新版本：旧连接已关闭，界面应提示刷新。 */
  readonly onVersionChange?: () => void;
  /** 升级被其他标签页的旧连接挡住。 */
  readonly onBlocked?: () => void;
}

export const defaultNewId = (): Id => crypto.randomUUID();

/** 新的空 Household；首次打开和"重置所有数据"共用（timestamp 是调用方传入的 ISO 时间戳）。 */
export function buildHousehold(timestamp: string, newId: () => Id): Household {
  return {
    id: newId(),
    displayName: '',
    schemaVersion: SCHEMA_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/** 首次打开时自动建立唯一的 Household（functional-spec 第 8 节）。 */
async function ensureHousehold(db: ResivaDb, now: () => string, newId: () => Id): Promise<void> {
  await db.transaction('rw', db.households, async () => {
    if ((await db.households.count()) > 0) {
      return;
    }
    await db.households.add(buildHousehold(now(), newId));
  });
}

/** 打开数据库、执行数据格式升级并建立 Household；失败时抛出 StorageFailure。 */
export async function openDatabase(options: OpenDatabaseOptions): Promise<ResivaDb> {
  const db = new ResivaDb(options.name, options.migrations);
  db.on('versionchange', () => {
    db.close();
    options.onVersionChange?.();
    return false;
  });
  db.on('blocked', () => {
    options.onBlocked?.();
  });
  await guardStorage(async () => {
    await db.open();
    await ensureHousehold(db, options.now, options.newId ?? defaultNewId);
  });
  return db;
}
