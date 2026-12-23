import { isStorageFailure, type Id, type Issue } from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';
import { logErrorCode } from '../../lib/logErrorCode';

/** 一条冲突：谁、与哪条出行重叠（那个人在那条出行里的日期，进行中时 to 为 null）。 */
export interface ConflictInfo {
  readonly kind: 'overlap' | 'archived';
  readonly profileId: Id;
  /** 冲突的那条出行；PERSON_ARCHIVED 时为空字符串。 */
  readonly tripId: Id;
  readonly from: string;
  readonly to: string | null;
}

/**
 * 把存储接口返回的 TRIP_OVERLAP 和 PERSON_ARCHIVED 问题转成可显示的冲突。
 * 问题路径里的序号对应结果名单的顺序，由调用方用 profileAt 换成人。
 * 读取冲突出行失败时只记错误代码，冲突仍然返回（没有日期）。
 */
export async function describeConflicts(
  services: StorageServices,
  issues: ReadonlyArray<Issue>,
  profileAt: (index: number) => Id | undefined,
): Promise<ConflictInfo[]> {
  const found: ConflictInfo[] = [];
  const cache = new Map<Id, Awaited<ReturnType<StorageServices['facts']['listTrips']>>>();
  for (const issue of issues) {
    if (issue.code !== 'TRIP_OVERLAP' && issue.code !== 'PERSON_ARCHIVED') continue;
    const index = issue.path[1];
    const profileId = typeof index === 'number' ? profileAt(index) : undefined;
    if (!profileId) continue;
    if (issue.code === 'PERSON_ARCHIVED') {
      found.push({ kind: 'archived', profileId, tripId: '', from: '', to: null });
      continue;
    }
    let from = '';
    let to: string | null = null;
    try {
      let trips = cache.get(profileId);
      if (!trips) {
        trips = await services.facts.listTrips({ profileId });
        cache.set(profileId, trips);
      }
      const own = trips
        .find((item) => item.trip.id === issue.conflictingId)
        ?.participations.find((item) => item.profileId === profileId);
      if (own) {
        from = own.departureDate;
        to = own.returnDate;
      }
    } catch (error) {
      logErrorCode(isStorageFailure(error) ? error.reason : 'STORAGE_OPEN_FAILED');
    }
    found.push({ kind: 'overlap', profileId, tripId: issue.conflictingId ?? '', from, to });
  }
  return found;
}
