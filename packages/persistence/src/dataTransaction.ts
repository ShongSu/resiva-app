import {
  BACKUP_MAX_FILE_BYTES,
  BACKUP_TABLE_NAMES,
  IMPORT_MARKER_PREFIX,
  RESTORE_POINT_LIMIT,
  RestorePointSchema,
  StorageFailure,
  ValidatedImportGroupSchema,
  checkGroupsAgainstContext,
  err,
  ok,
  shapeIssues,
  type DataChangeBus,
  type DataTransaction,
  type ExportBackupResult,
  type Id,
  type ImportContext,
  type ImportPerson,
  type ImportSummary,
  type IsoDate,
  type RawBackupTables,
  type RestorePointContent,
  type RestorePointReason,
  type RestorePointSummary,
  type RestoreSummary,
  type TripDates,
  type TripInput,
  type TripParticipation,
  type Trip,
  type ValidatedImportGroup,
} from '@resiva/domain';
import { checkBackupValue } from './backup/checkBackup';
import { countUnreadable } from './backup/countUnreadable';
import { toBackupPayload } from './backup/payload';
import { allTables, dataTables, readAllTables } from './backup/readAll';
import { dataToTables } from './backup/shape';
import type { ResivaDb } from './db';
import { buildHousehold, defaultNewId } from './db';
import { guardStorage, toStorageFailure } from './errors';
import { SCHEMA_VERSION } from './migrations';
import { migrateTables } from './migrations/backup';
import { parseRow } from './rows';
import { defaultSettings } from './settingsRepository';
import { createTripWriteCore, type TripWriteCore } from './tripWrite';

/**
 * 契约 C6 `DataTransaction` 的 Dexie 实现：U7 的 `importTrips`，U6 的导出、整体替换、重置和恢复点。
 *
 * `importTrips`（performance-design 第 3 节）：校验入口 → 一个读写事务里：先建 `before-import` 恢复点、
 * 读上下文（一次 loadPlanContext）、一次整表扫描收集已用标记、只读的重新检查、生成记录、
 * 每张表一次 bulkAdd → 提交后才发 DataChanged。导入只新增记录；恢复点的写入和修剪在同一个事务里，
 * 任何抛出都让 Dexie 回滚整个事务（包括恢复点）。
 *
 * `replaceAll`、`resetAll`、`importTrips` 的事务都覆盖 16 张表（14 张数据表加两张恢复点表）。
 */

export interface DataTransactionDeps {
  readonly db: ResivaDb;
  readonly bus: DataChangeBus;
  readonly today: () => IsoDate;
  readonly now: () => string;
  readonly newId?: () => Id;
  /** 写进备份文件的应用版本；缺省 '0.0.0'。 */
  readonly appVersion?: string;
  /** 只给测试：导出文件的大小上限（字节），缺省 50 MB。 */
  readonly maxBackupBytes?: number;
  /** 只给测试：换成统计调用次数的写入核心。默认用自己的。 */
  readonly core?: TripWriteCore;
}

/** 重新检查发现预览已经过时（内部错误，事务外换成 STALE）。 */
export class StaleImportError extends Error {
  constructor() {
    super('STALE_IMPORT');
    this.name = 'StaleImportError';
  }
}

/** 批次标记重试用完等写入前的失败（内部错误，事务外换成存储错误）。 */
export class ImportWriteError extends Error {
  constructor(message: string) {
    super(`IMPORT_WRITE: ${message}`);
    this.name = 'ImportWriteError';
  }
}

/** 碰撞后最多重新生成的次数（第一次不算）。 */
export const MARKER_MAX_RETRIES = 5;
/** source 最长 32 个字符，减去前缀后短码最多这么长。 */
const MARKER_CODE_MAX = 32 - IMPORT_MARKER_PREFIX.length;

/** 默认的短码：注入的 newId() 去掉连字符后的前 12 位。 */
const defaultMarkerCode = (newId: () => Id): string => newId().replace(/-/g, '').slice(0, 12);

export function createDataTransaction(deps: DataTransactionDeps): DataTransaction {
  const { db, bus, today, now } = deps;
  const newId = deps.newId ?? defaultNewId;
  const core = deps.core ?? createTripWriteCore({ db, today, now, newId });
  const appVersion = deps.appVersion ?? '0.0.0';
  const maxBackupBytes = deps.maxBackupBytes ?? BACKUP_MAX_FILE_BYTES;

  /** 整表扫描，收集已经被用过的 `import:` 标记。 */
  async function usedMarkers(): Promise<Set<string>> {
    const used = new Set<string>();
    await db.tripParticipations.each((row) => {
      const source = (row as { source?: unknown }).source;
      if (typeof source === 'string' && source.startsWith(IMPORT_MARKER_PREFIX)) {
        used.add(source);
      }
    });
    return used;
  }

  function freshMarker(used: ReadonlySet<string>, factory: () => string): string {
    for (let attempt = 0; attempt <= MARKER_MAX_RETRIES; attempt += 1) {
      const code = factory();
      if (code.length === 0 || code.length > MARKER_CODE_MAX) {
        throw new ImportWriteError('INVALID_MARKER');
      }
      const marker = `${IMPORT_MARKER_PREFIX}${code}`;
      if (!used.has(marker)) return marker;
    }
    throw new ImportWriteError('MARKER_COLLISION');
  }

  /** 把一次读取的上下文换成导入检查用的 ImportContext（昵称在重新检查里用不到）。 */
  function toImportContext(plan: Awaited<ReturnType<TripWriteCore['loadPlanContext']>>) {
    const people: ImportPerson[] = [...plan.knownProfileIds].map((id) => ({
      id,
      nickname: '',
      archived: plan.archivedProfileIds.has(id),
    }));
    const existing = new Map<Id, TripDates[]>();
    for (const [profileId, rows] of plan.otherParticipationsByProfile) {
      existing.set(
        profileId,
        rows.map((row) => ({
          id: row.tripId,
          departureDate: row.departureDate,
          returnDate: row.returnDate,
        })),
      );
    }
    const context: ImportContext = {
      today: plan.today,
      people,
      existingTripsByProfile: existing,
    };
    return context;
  }

  const uniqueProfiles = (groups: ReadonlyArray<ValidatedImportGroup>): Id[] => {
    const seen = new Set<Id>();
    for (const group of groups) {
      for (const participant of group.participants) seen.add(participant.profileId);
    }
    return [...seen];
  };

  return {
    async importTrips(groups, options) {
      const parsed = ValidatedImportGroupSchema.array().safeParse(groups);
      if (!parsed.success) {
        return err<ImportSummary>('VALIDATION_FAILED', shapeIssues(parsed.error, groups));
      }
      const checked: ValidatedImportGroup[] = parsed.data;
      if (checked.length === 0) {
        return err<ImportSummary>('VALIDATION_FAILED', [{ path: ['groups'], code: 'REQUIRED' }]);
      }
      const profileIds = uniqueProfiles(checked);
      const factory = options?.markerFactory ?? (() => defaultMarkerCode(newId));

      let summary: ImportSummary;
      try {
        summary = await guardStorage(() =>
          db.transaction('rw', allTables(db), async () => {
            // 0 先建 before-import 恢复点（原样读出 13 张表，只保留最近 3 个）。
            await snapshotToRestorePoint('before-import');
            // 1 读上下文（一次 bulkGet、一次 anyOf）。
            const plan = await core.loadPlanContext(profileIds);
            // 2 已用标记（整表扫描）并生成不碰撞的标记。
            const marker = freshMarker(await usedMarkers(), factory);
            // 3 只读的重新检查：预览确认过的组是否仍然通过。
            if (!checkGroupsAgainstContext(checked, toImportContext(plan)).ok) {
              throw new StaleImportError();
            }
            // 4 生成记录（同步，不检查、不写）。
            const trips: Trip[] = [];
            const participations: TripParticipation[] = [];
            for (const group of checked) {
              const tripInput: TripInput = {
                ...(group.purpose === undefined ? {} : { purpose: group.purpose }),
                destinations: [...group.destinations],
                ...(group.notes === undefined ? {} : { notes: group.notes }),
                participants: group.participants.map((participant) => ({
                  profileId: participant.profileId,
                  departureDate: group.departureDate,
                  returnDate: group.returnDate,
                })),
              };
              const built = core.buildTripRecords(tripInput, { source: marker });
              trips.push(built.trip);
              participations.push(...built.participations);
            }
            // 5 每张表一次 bulkAdd。
            await db.trips.bulkAdd(trips);
            await db.tripParticipations.bulkAdd(participations);
            return {
              batchMarker: marker,
              trips: trips.length,
              participations: participations.length,
              profileIds,
            };
          }),
        );
      } catch (error) {
        if (unwrapInner(error) instanceof StaleImportError) {
          return err<ImportSummary>('VALIDATION_FAILED', [{ path: ['import'], code: 'STALE' }]);
        }
        // 其余都已经是 StorageFailure（guardStorage 换算过，ImportWriteError 为 UNKNOWN）。
        throw toStorageFailure(error);
      }

      // 事务已提交，才发通知；失败的路径都在上面返回或抛出，不会走到这里。
      bus.publish({ kind: 'trip', profileIds, occurredAt: now() });
      return ok(summary);
    },

    async exportBackup() {
      // 一个只读事务读出 13 张表（每张一次 toArray）；剔除和自检在事务外。
      const raw = await guardStorage(() =>
        db.transaction('r', [...dataTables(db)], () => readAllTables(db)),
      );
      const built = toBackupPayload(raw, { exportedAt: now(), appVersion });
      if (!built.ok) {
        return err<ExportBackupResult>('NOT_FOUND', [{ path: ['households'], code: 'NOT_FOUND' }]);
      }
      // 自检：导出的文件一定能通过恢复检查；不通过说明剔除规则有遗漏，不交出文件。
      if (!checkBackupValue(built.payload).ok) {
        throw new StorageFailure('UNKNOWN', { cause: new Error('BACKUP_SELF_CHECK_FAILED') });
      }
      if (utf8ByteLength(JSON.stringify(built.payload)) > maxBackupBytes) {
        return err<ExportBackupResult>('FILE_TOO_LARGE');
      }
      return ok({ payload: built.payload, droppedCount: built.droppedCount });
    },

    async countUnreadableRows() {
      const raw = await guardStorage(() =>
        db.transaction('r', [...dataTables(db)], () => readAllTables(db)),
      );
      return ok(countUnreadable(raw));
    },

    async replaceAll(input) {
      let fileTables: RawBackupTables | null = null;
      if (input.source === 'file') {
        // 入口再校验（NFR8.20）：不信任调用方已经检查过。
        const checked = checkBackupValue(input.payload);
        if (!checked.ok) {
          return checked.reason === 'NEWER_BACKUP_VERSION'
            ? err<RestoreSummary>('NEWER_BACKUP_VERSION')
            : err<RestoreSummary>('VALIDATION_FAILED', [{ path: ['backup'], code: 'INVALID' }]);
        }
        fileTables = dataToTables(checked.payload.data);
      }

      let outcome: { readonly before: ReadonlyArray<Id>; readonly written: RawBackupTables };
      try {
        outcome = await guardStorage(() =>
          db.transaction('rw', allTables(db), async () => {
            let tables = fileTables;
            if (tables === null) {
              if (input.source !== 'restorePoint') throw new RestoreInputError('INVALID');
              tables = await loadRestorePointTables(input.id);
            }
            // 1 先建恢复点（读出原样行）；2 清空；3 写入。
            const before = await snapshotToRestorePoint('before-restore');
            await writeAllTables(tables);
            if (input.source === 'restorePoint' && tables.households.length === 0) {
              // 恢复点建立时家庭记录已经读不出来：补一条空的，应用才能继续使用。
              await db.households.add(buildHousehold(now(), newId));
            }
            return { before: before.peopleIds, written: tables };
          }),
        );
      } catch (error) {
        const inner = findCause(error, RestoreInputError);
        if (inner !== null) {
          return inner.code === 'NOT_FOUND'
            ? err<RestoreSummary>('NOT_FOUND', [{ path: ['restorePoint'], code: 'NOT_FOUND' }])
            : err<RestoreSummary>('VALIDATION_FAILED', [
                { path: ['restorePoint'], code: 'INVALID' },
              ]);
        }
        throw toStorageFailure(error);
      }

      // 事务已提交，才发通知；profileIds 是恢复前后全部人员的并集。
      const after = idsOfRows(outcome.written.people);
      bus.publish({
        kind: 'restore',
        profileIds: [...new Set([...outcome.before, ...after])],
        occurredAt: now(),
      });
      return ok({
        people: outcome.written.people.length,
        trips: outcome.written.trips.length,
        plannedTrips: outcome.written.plannedTrips.length,
      });
    },

    async resetAll(options) {
      const before = await guardStorage(() =>
        db.transaction('rw', allTables(db), async () => {
          let peopleIds: Id[];
          if (options.keepRestorePoint) {
            peopleIds = (await snapshotToRestorePoint('before-reset')).peopleIds;
          } else {
            peopleIds = idsOfRows(await db.people.toArray());
            await db.restorePoints.clear();
            await db.restorePointData.clear();
          }
          for (const table of dataTables(db)) await table.clear();
          // 新的 Household 和默认设置，重置后不重开数据库也能直接新建人员。
          await db.households.add(buildHousehold(now(), newId));
          await db.settings.add({ ...defaultSettings(), language: options.language });
          return peopleIds;
        }),
      );
      bus.publish({ kind: 'reset', profileIds: before, occurredAt: now() });
      return ok(undefined);
    },

    async listRestorePoints() {
      // 只读元数据表；坏的元数据行跳过。
      const rows = await guardStorage(() =>
        db.restorePoints.orderBy('createdAt').reverse().toArray(),
      );
      const summaries: RestorePointSummary[] = [];
      for (const row of rows) {
        const parsed = RestorePointSchema.safeParse(row);
        if (parsed.success) summaries.push(parsed.data);
      }
      return ok<ReadonlyArray<RestorePointSummary>>(summaries);
    },

    async getRestorePoint(id) {
      const found = await guardStorage(() =>
        db.transaction('r', [db.restorePoints, db.restorePointData], async () => ({
          meta: await db.restorePoints.get(id),
          data: await db.restorePointData.get(id),
        })),
      );
      if (found.meta === undefined || found.data === undefined) {
        return err<RestorePointContent>('NOT_FOUND', [
          { path: ['restorePoint'], code: 'NOT_FOUND' },
        ]);
      }
      const summary = parseRow(RestorePointSchema, found.meta);
      // 先按恢复点的版本升级，再检查外层结构（旧恢复点没有申请表）。
      const tables = restorePointTablesOf(found.data.tables, summary.schemaVersion);
      if (tables === null) throw new StorageFailure('CORRUPT_DATA');
      return ok({ summary, tables });
    },
  };

  /** 读出全部 13 张表的原样行，存成一个恢复点，只保留最近 3 个。在调用方的 rw 事务里调用。 */
  async function snapshotToRestorePoint(
    reason: RestorePointReason,
  ): Promise<{ readonly peopleIds: Id[] }> {
    const raw = await readAllTables(db);
    const id = newId();
    await db.restorePoints.add({
      id,
      createdAt: now(),
      reason,
      counts: {
        people: raw.people.length,
        trips: raw.trips.length,
        plannedTrips: raw.plannedTrips.length,
      },
      schemaVersion: SCHEMA_VERSION,
    });
    await db.restorePointData.add({ id, tables: raw });
    // 刚建的永远保留；其余按建立时间从旧到新，超出的最旧几个两张表一起删。
    const others = (await db.restorePoints.orderBy('createdAt').primaryKeys()).filter(
      (key) => key !== id,
    );
    const excess = others.length + 1 - RESTORE_POINT_LIMIT;
    if (excess > 0) {
      const doomed = others.slice(0, excess);
      await db.restorePoints.bulkDelete(doomed);
      await db.restorePointData.bulkDelete(doomed);
    }
    return { peopleIds: idsOfRows(raw.people) };
  }

  /** 读出恢复点的内容，必要时先升级到当前版本；只检查外层结构（行原样保存）。 */
  async function loadRestorePointTables(id: Id): Promise<RawBackupTables> {
    const meta = await db.restorePoints.get(id);
    const data = await db.restorePointData.get(id);
    if (meta === undefined || data === undefined) throw new RestoreInputError('NOT_FOUND');
    const summary = RestorePointSchema.safeParse(meta);
    if (!summary.success) throw new RestoreInputError('INVALID');
    const tables = restorePointTablesOf(data.tables, summary.data.schemaVersion);
    if (tables === null) throw new RestoreInputError('INVALID');
    return tables;
  }

  /** 每张数据表 `clear` 一次，再 `bulkAdd` 一次（空数组跳过）。 */
  async function writeAllTables(tables: RawBackupTables): Promise<void> {
    for (const table of dataTables(db)) await table.clear();
    for (const name of BACKUP_TABLE_NAMES) {
      const rows = tables[name];
      if (rows.length > 0) await db.table(name).bulkAdd(rows as unknown[]);
    }
  }
}

/** 恢复入口的内部错误（事务内抛出以回滚，事务外换成结果）。 */
class RestoreInputError extends Error {
  readonly code: 'NOT_FOUND' | 'INVALID';
  constructor(code: 'NOT_FOUND' | 'INVALID') {
    super(`RESTORE_INPUT: ${code}`);
    this.name = 'RestoreInputError';
    this.code = code;
  }
}

function findCause<T extends Error>(error: unknown, ctor: new (...args: never[]) => T): T | null {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    if (current instanceof ctor) return current;
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

function idsOfRows(rows: ReadonlyArray<unknown>): Id[] {
  const ids: Id[] = [];
  for (const row of rows) {
    const id = (row as { id?: unknown } | null)?.id;
    if (typeof id === 'string') ids.push(id);
  }
  return ids;
}

/**
 * 恢复点内容先升级再检查：版本低于当前版本的恢复点没有后来新增的表，
 * 先补上空表（让外层结构检查通过），再调用升级步骤；版本不低于当前版本的原样检查。
 */
function restorePointTablesOf(value: unknown, version: number): RawBackupTables | null {
  if (version >= SCHEMA_VERSION) return rawTablesOf(value);
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const base = rawTablesOf(
    record['applications'] === undefined ? { ...record, applications: [] } : record,
  );
  return base === null ? null : migrateTables(base, version);
}

/** 恢复点内容的外层结构：14 个键，每个是数组，每行是带字符串 `id` 的对象。 */
function rawTablesOf(value: unknown): RawBackupTables | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  for (const name of BACKUP_TABLE_NAMES) {
    const rows = record[name];
    if (!Array.isArray(rows)) return null;
    for (const row of rows as unknown[]) {
      if (
        row === null ||
        typeof row !== 'object' ||
        Array.isArray(row) ||
        typeof (row as { id?: unknown }).id !== 'string'
      ) {
        return null;
      }
    }
  }
  return value as RawBackupTables;
}

/** UTF-8 字节数（不用 TextEncoder：存储层不依赖浏览器接口）。 */
function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      index += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** guardStorage 把意外错误包成 StorageFailure（cause 保留原错误）；这里取回原错误来判断类型。 */
function unwrapInner(error: unknown): unknown {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    if (current instanceof StaleImportError) return current;
    current = (current as { cause?: unknown }).cause;
  }
  return error;
}
