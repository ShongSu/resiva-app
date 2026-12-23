import type {
  DataChangeBus,
  HouseholdFactsRepository,
  Id,
  IsoDate,
  SettingsRepository,
} from '@resiva/domain';
import { createDataChangeBus } from './dataChangeBus';
import type { ResivaDb } from './db';
import { createHouseholdFactsRepository } from './householdFactsRepository';
import { createSettingsRepository } from './settingsRepository';

export { ResivaDb, openDatabase, type OpenDatabaseOptions } from './db';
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
  readonly bus: DataChangeBus;
}

export interface StorageServicesOptions {
  readonly db: ResivaDb;
  readonly today: () => IsoDate;
  readonly bus?: DataChangeBus;
  readonly now: () => string;
  readonly newId?: () => Id;
}

/** 组装存储接口：同一个数据库、同一条改动通知。 */
export function createStorageServices(options: StorageServicesOptions): StorageServices {
  const bus = options.bus ?? createDataChangeBus();
  return {
    bus,
    facts: createHouseholdFactsRepository({ ...options, bus }),
    settings: createSettingsRepository({ db: options.db, bus, now: options.now }),
  };
}
