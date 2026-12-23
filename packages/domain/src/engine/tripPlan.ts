import { compareIsoDate, type IsoDate } from '../calendar';
import {
  err,
  ok,
  tripCommonIssues,
  tripDateIssues,
  type DomainErrorCode,
  type Id,
  type Issue,
  type Result,
  type TripChange,
  type TripChangePreview,
  type TripCommonFields,
  type TripDateRange,
  type TripUnchangedReason,
  type TripUpdateAllParticipants,
  type TripUpdateThisPerson,
  type TripWithParticipations,
} from '../contracts';
import { findTripOverlap } from './overlap';

/**
 * 出行改动的计划和校验（functional-spec WF2、WF3，V1 至 V9；security-design 3）。
 * 全部是纯函数：存储层先把需要的数据查好放进 context，再调用。
 * previewTripChange 只返回计划，applyTripChange 按计划写入，两者用同一个实现（NFR8.5）。
 */

/** 每个受影响的人在这次出行之外的参与记录，由存储层按 profileId 索引查好再传入。 */
export interface OtherParticipation {
  readonly tripId: Id;
  readonly departureDate: IsoDate;
  readonly returnDate: IsoDate | null;
}

export interface TripPlanContext {
  readonly today: IsoDate;
  readonly archivedProfileIds: ReadonlySet<Id>;
  readonly knownProfileIds: ReadonlySet<Id>;
  readonly otherParticipationsByProfile: ReadonlyMap<Id, ReadonlyArray<OtherParticipation>>;
}

type WithProfile<T> = { readonly profileId: Id } & T;

/** 可以交给 planTripChange 的改动。 */
export type PlannableTripChange = TripChange;

export interface TripUpdatePlan {
  readonly kind: 'update';
  readonly changed: ReadonlyArray<{
    readonly profileId: Id;
    readonly from: TripDateRange;
    readonly to: TripDateRange;
  }>;
  readonly unchanged: ReadonlyArray<{
    readonly profileId: Id;
    readonly reason: TripUnchangedReason;
  }>;
  readonly added: ReadonlyArray<WithProfile<TripDateRange>>;
  readonly removed: ReadonlyArray<{ readonly profileId: Id }>;
  readonly commonChanged: boolean;
  readonly issues: ReadonlyArray<Issue>;
  /** 改动之后整次出行的共同内容。 */
  readonly nextCommon: TripCommonFields;
  /** 改动之后的完整参与人名单（原有的按原顺序，新增的在后）。 */
  readonly nextParticipants: ReadonlyArray<WithProfile<TripDateRange>>;
}

export interface TripDeletePlan {
  readonly kind: 'delete';
  readonly removed: ReadonlyArray<{ readonly profileId: Id }>;
  readonly kept: ReadonlyArray<{ readonly profileId: Id }>;
  readonly tripDeleted: boolean;
  readonly issues: ReadonlyArray<Issue>;
}

export type TripChangePlan = TripUpdatePlan | TripDeletePlan;

const sameDates = (a: TripDateRange, b: TripDateRange): boolean =>
  a.departureDate === b.departureDate && a.returnDate === b.returnDate;

const datesOf = (item: { departureDate: IsoDate; returnDate: IsoDate | null }): TripDateRange => ({
  departureDate: item.departureDate,
  returnDate: item.returnDate,
});

/**
 * WF2 第 3 步：原共用日期。全部参与记录按"离开日期加返回日期"分组，取人数最多的一组；
 * 人数相同取离开日期最早的一组；仍相同取返回日期较早的一组，进行中排在有返回日期之后。
 */
export function computeOriginalShared(
  participations: ReadonlyArray<{
    readonly departureDate: IsoDate;
    readonly returnDate: IsoDate | null;
  }>,
): TripDateRange | null {
  const groups = new Map<string, { dates: TripDateRange; count: number }>();
  for (const item of participations) {
    const key = JSON.stringify([item.departureDate, item.returnDate]);
    const group = groups.get(key);
    if (group) {
      group.count += 1;
    } else {
      groups.set(key, { dates: datesOf(item), count: 1 });
    }
  }
  const ranked = [...groups.values()].sort((a, b) => {
    if (a.count !== b.count) return b.count - a.count;
    const byDeparture = compareIsoDate(a.dates.departureDate, b.dates.departureDate);
    if (byDeparture !== 0) return byDeparture;
    if (a.dates.returnDate === b.dates.returnDate) return 0;
    if (a.dates.returnDate === null) return 1;
    if (b.dates.returnDate === null) return -1;
    return compareIsoDate(a.dates.returnDate, b.dates.returnDate);
  });
  return ranked[0]?.dates ?? null;
}

/**
 * 出行内容指纹（security-design 3）：出行 id、updatedAt、目的、目的地、备注，
 * 加按 id 排序的每条参与记录，放进一个数组后用 JSON.stringify 序列化。
 * 用 JSON 是为了字段边界明确：自由文本里的引号和逗号不会让两组不同内容得到同一个指纹。
 */
export function computeTripBasis(existing: TripWithParticipations): string {
  const { trip, participations } = existing;
  const sorted = [...participations].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return JSON.stringify([
    trip.id,
    trip.updatedAt,
    trip.purpose ?? null,
    trip.destinations ?? null,
    trip.notes ?? null,
    sorted.map((item) => [
      item.id,
      item.profileId,
      item.departureDate,
      item.returnDate,
      item.ongoing,
    ]),
  ]);
}

/** 按第一条问题决定顶层错误代码（V9：返回遇到的第一个，其余随 issues 一起返回）。 */
export function tripIssuesErrorCode(issues: ReadonlyArray<Issue>): DomainErrorCode {
  const first = issues[0];
  if (!first) return 'VALIDATION_FAILED';
  if (
    first.code === 'REQUIRED' &&
    first.path.length === 1 &&
    (first.path[0] === 'participants' || first.path[0] === 'participantIds')
  ) {
    return 'PARTICIPANT_REQUIRED';
  }
  if (first.code === 'TRIP_OVERLAP') return 'TRIP_OVERLAP';
  if (first.code === 'PERSON_ARCHIVED') return 'PERSON_ARCHIVED';
  if (first.code === 'NOT_FOUND') return 'NOT_FOUND';
  return 'VALIDATION_FAILED';
}

export interface ParticipantToCheck {
  readonly profileId: Id;
  readonly dates: TripDateRange;
  /** 在结果名单里的位置，用于 issue 的路径。 */
  readonly index: number;
  /** 本次新加入（现有参与记录里没有）；V5 只检查新加入的人。 */
  readonly isNew: boolean;
}

/**
 * V4、V5、V6：对给定的参与人逐个检查（按名单顺序），返回全部问题。
 * saveTrip 和 planTripChange 共用；tripId 是这次出行（编辑时），其他出行的重叠才算冲突。
 */
export function findTripParticipantIssues(
  entries: ReadonlyArray<ParticipantToCheck>,
  context: TripPlanContext,
  tripId: Id | null,
): Issue[] {
  const issues: Issue[] = [];
  for (const entry of entries) {
    const profilePath = ['participants', entry.index, 'profileId'];
    if (!context.knownProfileIds.has(entry.profileId)) {
      issues.push({ path: profilePath, code: 'NOT_FOUND' });
      continue;
    }
    if (entry.isNew && context.archivedProfileIds.has(entry.profileId)) {
      issues.push({ path: profilePath, code: 'PERSON_ARCHIVED' });
      continue;
    }
    const others = (context.otherParticipationsByProfile.get(entry.profileId) ?? [])
      .filter((item) => item.tripId !== tripId)
      .map((item) => ({
        id: item.tripId,
        departureDate: item.departureDate,
        returnDate: item.returnDate,
      }));
    const conflict = findTripOverlap(others, entry.dates);
    if (conflict) {
      issues.push({
        path: ['participants', entry.index],
        code: 'TRIP_OVERLAP',
        conflictingId: conflict.id,
      });
    }
  }
  return issues;
}

function emptyUpdatePlan(existing: TripWithParticipations, issues: Issue[]): TripUpdatePlan {
  return {
    kind: 'update',
    changed: [],
    unchanged: [],
    added: [],
    removed: [],
    commonChanged: false,
    issues,
    nextCommon: commonOf(existing),
    nextParticipants: existing.participations.map((item) => ({
      profileId: item.profileId,
      ...datesOf(item),
    })),
  };
}

function commonOf(existing: TripWithParticipations): TripCommonFields {
  const { purpose, destinations, notes } = existing.trip;
  return {
    ...(purpose !== undefined ? { purpose } : {}),
    ...(destinations !== undefined ? { destinations } : {}),
    ...(notes !== undefined ? { notes } : {}),
  };
}

function normalizeCommon(common: TripCommonFields): TripCommonFields {
  return {
    ...(common.purpose ? { purpose: common.purpose } : {}),
    ...(common.destinations !== undefined ? { destinations: [...common.destinations] } : {}),
    ...(common.notes ? { notes: common.notes } : {}),
  };
}

function commonDiffers(before: TripCommonFields, after: TripCommonFields): boolean {
  const a = before.destinations ?? [];
  const b = after.destinations ?? [];
  return (
    (before.purpose ?? '') !== (after.purpose ?? '') ||
    (before.notes ?? '') !== (after.notes ?? '') ||
    a.length !== b.length ||
    a.some((code, index) => code !== b[index])
  );
}

const staleIssue: Issue = { path: ['trip'], code: 'STALE' };

/**
 * 计算一次改动的结果和全部问题；不读存储、不写入。
 * 先看 basis（STALE），再做输入校验（V1、V3、V7、V8），通过后才检查 V4 至 V6。
 * 只检查日期有改动的人和新加入的人的重叠，未改动的人不重新检查。
 */
export function planTripChange(
  existing: TripWithParticipations,
  change: PlannableTripChange,
  context: TripPlanContext,
): TripChangePlan {
  if (change.kind === 'delete') {
    return planDelete(existing, change);
  }
  if (change.basis !== computeTripBasis(existing)) {
    return emptyUpdatePlan(existing, [staleIssue]);
  }
  return change.scope === 'this-person'
    ? planUpdateThisPerson(existing, change, context)
    : planUpdateAll(existing, change, context);
}

function planDelete(
  existing: TripWithParticipations,
  change: Extract<PlannableTripChange, { kind: 'delete' }>,
): TripDeletePlan {
  const base = { kind: 'delete' as const, removed: [], kept: [], tripDeleted: false };
  if (change.basis !== computeTripBasis(existing)) {
    return { ...base, issues: [staleIssue] };
  }
  const own = existing.participations.find((item) => item.profileId === change.profileId);
  if (!own) {
    return { ...base, issues: [{ path: ['profileId'], code: 'NOT_FOUND' }] };
  }
  const removed =
    change.scope === 'all-participants'
      ? existing.participations.map((item) => ({ profileId: item.profileId }))
      : [{ profileId: own.profileId }];
  const kept =
    change.scope === 'all-participants'
      ? []
      : existing.participations
          .filter((item) => item.id !== own.id)
          .map((item) => ({ profileId: item.profileId }));
  return { kind: 'delete', removed, kept, tripDeleted: kept.length === 0, issues: [] };
}

function planUpdateThisPerson(
  existing: TripWithParticipations,
  change: TripUpdateThisPerson,
  context: TripPlanContext,
): TripUpdatePlan {
  const ownIndex = existing.participations.findIndex((item) => item.profileId === change.profileId);
  if (ownIndex < 0) {
    return emptyUpdatePlan(existing, [{ path: ['profileId'], code: 'NOT_FOUND' }]);
  }
  const invalid = tripDateIssues(['dates'], change.dates, context.today);
  if (invalid.length > 0) {
    return emptyUpdatePlan(existing, invalid);
  }
  const own = existing.participations[ownIndex]!;
  const differs = !sameDates(datesOf(own), change.dates);
  const issues = differs
    ? findTripParticipantIssues(
        [{ profileId: own.profileId, dates: change.dates, index: ownIndex, isNew: false }],
        context,
        existing.trip.id,
      )
    : [];
  return {
    kind: 'update',
    changed: differs
      ? [{ profileId: own.profileId, from: datesOf(own), to: { ...change.dates } }]
      : [],
    unchanged: existing.participations
      .filter((item) => !differs || item.id !== own.id)
      .map((item) => ({ profileId: item.profileId, reason: 'not-affected' as const })),
    added: [],
    removed: [],
    commonChanged: false,
    issues,
    nextCommon: commonOf(existing),
    nextParticipants: existing.participations.map((item) => ({
      profileId: item.profileId,
      ...(item.id === own.id ? change.dates : datesOf(item)),
    })),
  };
}

function planUpdateAll(
  existing: TripWithParticipations,
  change: TripUpdateAllParticipants,
  context: TripPlanContext,
): TripUpdatePlan {
  const { participations } = existing;
  const invalid: Issue[] = [];
  if (!participations.some((item) => item.profileId === change.profileId)) {
    invalid.push({ path: ['profileId'], code: 'NOT_FOUND' });
  }
  if (change.participantIds.length === 0) {
    invalid.push({ path: ['participantIds'], code: 'REQUIRED' });
  }
  const seen = new Set<Id>();
  change.participantIds.forEach((profileId, index) => {
    if (seen.has(profileId)) invalid.push({ path: ['participantIds', index], code: 'DUPLICATE' });
    seen.add(profileId);
  });
  invalid.push(...tripDateIssues(['newShared'], change.newShared, context.today));
  const overrides = new Map<Id, TripDateRange>();
  change.overrides.forEach((override, index) => {
    invalid.push(...tripDateIssues(['overrides', index], override, context.today));
    if (!seen.has(override.profileId)) {
      invalid.push({ path: ['overrides', index, 'profileId'], code: 'INVALID' });
    }
    overrides.set(override.profileId, datesOf(override));
  });
  invalid.push(...tripCommonIssues(change.common, ['common']));
  if (invalid.length > 0) {
    return emptyUpdatePlan(existing, invalid);
  }

  const wanted = new Set(change.participantIds);
  const changed: Array<{ profileId: Id; from: TripDateRange; to: TripDateRange }> = [];
  const unchanged: Array<{ profileId: Id; reason: TripUnchangedReason }> = [];
  const removed: Array<{ profileId: Id }> = [];
  const nextParticipants: Array<WithProfile<TripDateRange>> = [];
  const toCheck: ParticipantToCheck[] = [];

  for (const item of participations) {
    if (!wanted.has(item.profileId)) {
      removed.push({ profileId: item.profileId });
      continue;
    }
    const current = datesOf(item);
    const override = overrides.get(item.profileId);
    // WF2 第 3 步：单独日期；否则日期与原共用日期相同的改成新共用日期；否则保持不变。
    const isOriginalShared = sameDates(current, change.originalShared);
    const target = override ?? (isOriginalShared ? datesOf(change.newShared) : current);
    const index = nextParticipants.length;
    nextParticipants.push({ profileId: item.profileId, ...target });
    if (!sameDates(current, target)) {
      changed.push({ profileId: item.profileId, from: current, to: target });
      toCheck.push({ profileId: item.profileId, dates: target, index, isNew: false });
    } else if (
      override === undefined &&
      !isOriginalShared &&
      !sameDates(current, change.newShared)
    ) {
      unchanged.push({ profileId: item.profileId, reason: 'individually-set' });
    } else {
      unchanged.push({ profileId: item.profileId, reason: 'not-affected' });
    }
  }

  const existingIds = new Set(participations.map((item) => item.profileId));
  const added: Array<WithProfile<TripDateRange>> = [];
  for (const profileId of change.participantIds) {
    if (existingIds.has(profileId)) continue;
    const dates = overrides.get(profileId) ?? datesOf(change.newShared);
    const index = nextParticipants.length;
    added.push({ profileId, ...dates });
    nextParticipants.push({ profileId, ...dates });
    toCheck.push({ profileId, dates, index, isNew: true });
  }

  const nextCommon = normalizeCommon(change.common);
  return {
    kind: 'update',
    changed,
    unchanged,
    added,
    removed,
    commonChanged: commonDiffers(commonOf(existing), nextCommon),
    issues: findTripParticipantIssues(toCheck, context, existing.trip.id),
    nextCommon,
    nextParticipants,
  };
}

/** 能在预览里显示的冲突；其余问题（STALE、NOT_FOUND、输入错误）让预览整体失败。 */
const CONFLICT_CODES: ReadonlySet<string> = new Set(['TRIP_OVERLAP', 'PERSON_ARCHIVED']);

/**
 * 计划转成预览：只有冲突（重叠、新加入的已归档的人）会放进 conflicts 并保留改动明细；
 * 其他问题返回错误，issues 与 applyTripChange 失败时相同。
 */
export function toTripChangePreview(plan: TripChangePlan): Result<TripChangePreview> {
  if (plan.issues.some((issue) => !CONFLICT_CODES.has(issue.code))) {
    return err(tripIssuesErrorCode(plan.issues), plan.issues);
  }
  if (plan.kind === 'delete') {
    return ok({
      kind: 'delete',
      removed: plan.removed,
      kept: plan.kept,
      tripDeleted: plan.tripDeleted,
    });
  }
  return ok({
    kind: 'update',
    changed: plan.changed,
    unchanged: plan.unchanged,
    added: plan.added,
    removed: plan.removed,
    commonChanged: plan.commonChanged,
    conflicts: plan.issues,
  });
}
