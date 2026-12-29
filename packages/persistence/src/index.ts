import type {
  DataChangeBus,
  DataTransaction,
  HouseholdFactsRepository,
  Id,
  IsoDate,
  PlannerRepository,
  SettingsRepository,
} from '@resiva/domain';
import { createDataChangeBus } from './dataChangeBus';
import { createDataTransaction } from './dataTransaction';
import type { ResivaDb } from './db';
import { createHouseholdFactsRepository } from './householdFactsRepository';
import { createPlannerRepository } from './plannerRepository';
import { createSettingsRepository } from './settingsRepository';

export { createPlannerRepository, type PlannerRepositoryDeps } from './plannerRepository';
export {
  createDataTransaction,
  ImportWriteError,
  MARKER_MAX_RETRIES,
  StaleImportError,
  type DataTransactionDeps,
} from './dataTransaction';
export { createTripWriteCore, type TripWriteCore, type TripWriteDeps } from './tripWrite';
export {
  ResivaDb,
  buildHousehold,
  openDatabase,
  type OpenDatabaseOptions,
  type StoredRestorePointData,
} from './db';
export {
  checkBackupSync,
  checkBackupValue,
  checkRelations,
  createValidationState,
  finishBackupCheck,
  findConflicts,
  isValidationDone,
  parseBackupText,
  parseBackupValue,
  prepareBackup,
  validateRows,
  type ParsedBackup,
  type PreparedBackup,
  type ValidationState,
} from './backup/checkBackup';
export { toBackupPayload, type PayloadOptions, type PayloadResult } from './backup/payload';
export { countUnreadable } from './backup/countUnreadable';
export { allTables, dataTables, readAllTables } from './backup/readAll';
export { dataToTables, tablesToData } from './backup/shape';
export { MIN_BACKUP_SCHEMA_VERSION, migrateTables } from './migrations/backup';
export { createDataChangeBus, type DataChangeBusOptions } from './dataChangeBus';
export { toStorageFailure } from './errors';
export {
  createHouseholdFactsRepository,
  DISPLAY_COLORS,
  type HouseholdFactsRepositoryDeps,
} from './householdFactsRepository';
export {
  createSettingsRepository,
  defaultSettings,
  normalizeSettingsRow,
} from './settingsRepository';
export {
  getPersistenceStatus,
  requestPersistence,
  type PersistenceStatus,
  type StorageManagerLike,
} from './storagePersistence';
export {
  DATABASE_NAME,
  MIGRATION_V2,
  MIGRATION_V3,
  MIGRATION_V4,
  MIGRATION_V5,
  MIGRATIONS,
  SCHEMA_VERSION,
  STORES_V1,
  applySchema,
  latestSchemaVersion,
  type Migration,
} from './migrations';

export interface StorageServices {
  readonly facts: HouseholdFactsRepository;
  readonly settings: SettingsRepository;
  readonly planner: PlannerRepository;
  readonly dataTransaction: DataTransaction;
  readonly bus: DataChangeBus;
}

export interface StorageServicesOptions {
  readonly db: ResivaDb;
  readonly today: () => IsoDate;
  readonly bus?: DataChangeBus;
  readonly now: () => string;
  readonly newId?: () => Id;
  /** 写进备份文件的应用版本；缺省 '0.0.0'。 */
  readonly appVersion?: string;
  /** 只给测试：导出文件的大小上限（字节）。 */
  readonly maxBackupBytes?: number;
}

/** 组装存储接口：同一个数据库、同一条改动通知。 */
export function createStorageServices(options: StorageServicesOptions): StorageServices {
  const bus = options.bus ?? createDataChangeBus();
  return {
    bus,
    facts: createHouseholdFactsRepository({ ...options, bus }),
    settings: createSettingsRepository({ db: options.db, bus, now: options.now }),
    planner: createPlannerRepository({ ...options, bus }),
    dataTransaction: createDataTransaction({ ...options, bus }),
  };
}
