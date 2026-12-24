import {
  IMPORT_MARKER_PREFIX,
  ValidatedImportGroupSchema,
  checkGroupsAgainstContext,
  err,
  ok,
  shapeIssues,
  type DataChangeBus,
  type DataTransaction,
  type Id,
  type ImportContext,
  type ImportPerson,
  type ImportSummary,
  type IsoDate,
  type TripDates,
  type TripInput,
  type TripParticipation,
  type Trip,
  type ValidatedImportGroup,
} from '@resiva/domain';
import type { ResivaDb } from './db';
import { defaultNewId } from './db';
import { guardStorage, toStorageFailure } from './errors';
import { createTripWriteCore, type TripWriteCore } from './tripWrite';

/**
 * 契约 C6 `DataTransaction` 的 Dexie 实现（U7 只有 importTrips）。
 *
 * 顺序（performance-design 第 3 节）：校验入口 → 一个读写事务里：读上下文（一次 loadPlanContext）、
 * 一次整表扫描收集已用标记、只读的重新检查、生成记录、每张表一次 bulkAdd → 提交后才发 DataChanged。
 * 只新增，不 put、不 update、不 delete；任何抛出都让 Dexie 回滚整个事务。
 */

export interface DataTransactionDeps {
  readonly db: ResivaDb;
  readonly bus: DataChangeBus;
  readonly today: () => IsoDate;
  readonly now: () => string;
  readonly newId?: () => Id;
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
          db.transaction('rw', [db.people, db.trips, db.tripParticipations], async () => {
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
  };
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
