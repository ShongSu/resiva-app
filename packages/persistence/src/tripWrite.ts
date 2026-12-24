import {
  PersonProfileSchema,
  TripParticipationSchema,
  err,
  findTripParticipantIssues,
  ok,
  tripIssuesErrorCode,
  type Id,
  type IsoDate,
  type OtherParticipation,
  type Result,
  type Trip,
  type TripInput,
  type TripParticipation,
  type TripPlanContext,
  type TripWithParticipations,
} from '@resiva/domain';
import type { ResivaDb } from './db';
import { parseRow, parseRows, withoutUndefined } from './rows';

/**
 * 出行写入的核心（U3 的 saveTrip 与 U5 的 convertToActual 共用）。
 * 两个函数都必须在调用方已经打开的读写事务里运行（至少包含 people、trips、tripParticipations），
 * 自己不开事务、不发通知；通知由调用方在事务提交后发出。
 */

export interface TripWriteDeps {
  readonly db: ResivaDb;
  readonly today: () => IsoDate;
  readonly now: () => string;
  readonly newId: () => Id;
}

export interface TripWriteCore {
  /**
   * 为 planTripChange、findTripParticipantIssues 查好所需数据（事务内调用）：
   * 人员一次 bulkGet，这些人的全部参与记录一次 anyOf 查询，不按人逐次查询。
   */
  loadPlanContext(ids: ReadonlyArray<Id>): Promise<TripPlanContext>;
  /** 校验全部参与人（存在、未归档、不与已有出行重叠），通过后写入；校验失败在写入之前返回。 */
  writeTripInTx(tripInput: TripInput): Promise<Result<TripWithParticipations>>;
  /**
   * 只生成 Trip 和 TripParticipation 记录（同步，不检查、不写入）。
   * `options.source` 写入每条参与记录的 source（导入的批次标记）；不传则没有 source。
   */
  buildTripRecords(
    tripInput: TripInput,
    options?: { readonly source?: string },
  ): TripWithParticipations;
}

export function createTripWriteCore(deps: TripWriteDeps): TripWriteCore {
  const { db, today, now, newId } = deps;

  async function loadPlanContext(ids: ReadonlyArray<Id>): Promise<TripPlanContext> {
    const unique = [...new Set(ids)];
    const people = await db.people.bulkGet(unique);
    const knownProfileIds = new Set<Id>();
    const archivedProfileIds = new Set<Id>();
    for (const row of people) {
      if (row === undefined) continue;
      const person = parseRow(PersonProfileSchema, row);
      knownProfileIds.add(person.id);
      if (person.archived) archivedProfileIds.add(person.id);
    }
    const rows = parseRows(
      TripParticipationSchema,
      await db.tripParticipations.where('profileId').anyOf(unique).toArray(),
    );
    const byProfile = new Map<Id, OtherParticipation[]>();
    for (const row of rows) {
      const list = byProfile.get(row.profileId) ?? [];
      list.push({
        tripId: row.tripId,
        departureDate: row.departureDate,
        returnDate: row.returnDate,
      });
      byProfile.set(row.profileId, list);
    }
    return {
      today: today(),
      archivedProfileIds,
      knownProfileIds,
      otherParticipationsByProfile: byProfile,
    };
  }

  async function writeTripInTx(tripInput: TripInput): Promise<Result<TripWithParticipations>> {
    const context = await loadPlanContext(tripInput.participants.map((p) => p.profileId));
    const issues = findTripParticipantIssues(
      tripInput.participants.map((participant, index) => ({
        profileId: participant.profileId,
        dates: {
          departureDate: participant.departureDate,
          returnDate: participant.returnDate,
        },
        index,
        isNew: true,
      })),
      context,
      null,
    );
    if (issues.length > 0) {
      return err<TripWithParticipations>(tripIssuesErrorCode(issues), issues);
    }
    const { trip, participations } = buildTripRecords(tripInput);
    await db.trips.add(trip);
    await db.tripParticipations.bulkAdd([...participations]);
    return ok({ trip, participations });
  }

  /** 只生成记录（新 id、时间戳、ongoing、可选 source）：不检查、不读写数据库。 */
  function buildTripRecords(
    tripInput: TripInput,
    options?: { readonly source?: string },
  ): TripWithParticipations {
    const timestamp = now();
    const trip: Trip = withoutUndefined({
      purpose: tripInput.purpose,
      destinations: tripInput.destinations,
      notes: tripInput.notes,
      id: newId(),
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    const source = options?.source;
    const participations: TripParticipation[] = tripInput.participants.map((participant) => ({
      id: newId(),
      tripId: trip.id,
      profileId: participant.profileId,
      departureDate: participant.departureDate,
      returnDate: participant.returnDate,
      ongoing: participant.returnDate === null,
      ...(source === undefined ? {} : { source }),
    }));
    return { trip, participations };
  }

  return { loadPlanContext, writeTripInTx, buildTripRecords };
}
