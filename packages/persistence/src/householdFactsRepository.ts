import {
  CITIZENSHIP_RULE_ID,
  CoveragePeriodSchema,
  DocumentMetadataSchema,
  ExclusionPeriodSchema,
  HouseholdSchema,
  PR_RULE_EXCEPTION_RULE_ID,
  PersonProfileSchema,
  RuleExceptionSchema,
  StatusPeriodSchema,
  TripParticipationSchema,
  TripSchema,
  err,
  findRangeOverlap,
  findTripParticipantIssues,
  ok,
  planTripChange,
  toTripChangePreview,
  tripIssuesErrorCode,
  validateCoveragePeriodInput,
  validateCreatePersonWithInitialFactsInput,
  validateDocumentInput,
  validateExclusionPeriodInput,
  validatePersonInput,
  validateRuleExceptionInput,
  validateStatusPeriodInput,
  validateTripInput,
  type CoveragePeriod,
  type CoveragePeriodInput,
  type CreatePersonWithInitialFactsInput,
  type DataChangeBus,
  type DataChangeKind,
  type DeletePersonSummary,
  type DocumentMetadata,
  type ExclusionPeriod,
  type HouseholdFactsRepository,
  type RuleException,
  type SpecialRecordKind,
  type Id,
  type IsoDate,
  type OtherParticipation,
  type PersonFactsSnapshot,
  type PersonInput,
  type PersonProfile,
  type Result,
  type StatusPeriod,
  type StatusPeriodInput,
  type Trip,
  type TripChange,
  type TripChangePreview,
  type TripFilter,
  type TripInput,
  type TripListItem,
  type TripParticipation,
  type TripPlanContext,
  type TripWithParticipations,
} from '@resiva/domain';
import type { EntityTable, Table } from 'dexie';
import type { z } from 'zod';
import type { ResivaDb } from './db';
import { defaultNewId } from './db';
import { guardStorage } from './errors';
import { parseRow, parseRows, withoutUndefined } from './rows';

/**
 * 契约 C1 的 Dexie 实现（U1 子集）。每个写方法：先校验 → 在一个 rw 事务里写入 →
 * 成功后发布 DataChanged。Dexie 错误包装为 StorageFailure；读出时再校验；不重试。
 */

export interface HouseholdFactsRepositoryDeps {
  readonly db: ResivaDb;
  readonly bus: DataChangeBus;
  /** 设备当地的"今天"，用于"不能是将来的日期"校验（由界面层注入）。 */
  readonly today: () => IsoDate;
  /** 当前时间（ISO 时间戳），由调用方注入；存储层不读系统时间。 */
  readonly now: () => string;
  readonly newId?: () => Id;
}

/** 人员切换器和列表上的颜色圆点。 */
export const DISPLAY_COLORS = ['#0f766e', '#7c3aed', '#c2410c', '#1d4ed8', '#be185d', '#4d7c0f'];

const notFound = <T>(path: string): Result<T> =>
  err('NOT_FOUND', [{ path: [path], code: 'NOT_FOUND' }]);

export function createHouseholdFactsRepository(
  deps: HouseholdFactsRepositoryDeps,
): HouseholdFactsRepository {
  const { db, bus, today, now } = deps;
  const newId = deps.newId ?? defaultNewId;

  function publish(kind: DataChangeKind, profileIds: ReadonlyArray<Id>): void {
    bus.publish({ kind, profileIds: [...new Set(profileIds)], occurredAt: now() });
  }

  /** 事务成功提交且结果成功时才发布通知（契约 C3）。 */
  async function write<T>(
    tables: Table[],
    body: () => Promise<Result<T>>,
    notify: (value: T) => { kind: DataChangeKind; profileIds: ReadonlyArray<Id> },
  ): Promise<Result<T>> {
    const result = await guardStorage(() => db.transaction('rw', tables, body));
    if (result.ok) {
      const { kind, profileIds } = notify(result.value);
      publish(kind, profileIds);
    }
    return result;
  }

  async function readPerson(id: Id): Promise<PersonProfile | null> {
    const row = await db.people.get(id);
    return row === undefined ? null : parseRow(PersonProfileSchema, row);
  }

  async function readHouseholdId(): Promise<Id> {
    const row = await db.households.toCollection().first();
    return parseRow(HouseholdSchema, row).id;
  }

  async function buildPerson(input: PersonInput): Promise<PersonProfile> {
    const timestamp = now();
    const peopleCount = await db.people.count();
    return withoutUndefined({
      ...input,
      id: newId(),
      householdId: await readHouseholdId(),
      displayColor: input.displayColor ?? DISPLAY_COLORS[peopleCount % DISPLAY_COLORS.length],
      archived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  async function participationsOf(profileId: Id): Promise<TripParticipation[]> {
    const rows = await db.tripParticipations.where('profileId').equals(profileId).toArray();
    return parseRows(TripParticipationSchema, rows);
  }

  /**
   * 为 planTripChange、findTripParticipantIssues 查好所需数据（事务内调用）：
   * 人员一次 bulkGet，这些人的全部参与记录一次 anyOf 查询，不按人逐次查询。
   */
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

  async function tripWithParticipations(tripId: Id): Promise<TripWithParticipations | null> {
    const tripRow = await db.trips.get(tripId);
    if (tripRow === undefined) {
      return null;
    }
    const participations = await db.tripParticipations.where('tripId').equals(tripId).toArray();
    return {
      trip: parseRow(TripSchema, tripRow),
      participations: parseRows(TripParticipationSchema, participations),
    };
  }

  /** 例外和排除期共用：先确认人员存在，再检查同一个人的区间不重叠（V5、V7、V9）。 */
  async function saveRange<
    Row extends { id: Id; profileId: Id; startDate: IsoDate; endDate: IsoDate | null },
  >(
    entityTable: EntityTable<Row, 'id'>,
    schema: z.ZodType<Row>,
    make: (id: Id) => Row,
    input: { id?: Id; profileId: Id; startDate: IsoDate; endDate: IsoDate | null },
  ): Promise<Result<Row>> {
    const table = entityTable as unknown as Table<Row, Id>;
    if (!(await readPerson(input.profileId))) return notFound<Row>('profileId');
    if (input.id !== undefined) {
      const existing = await table.get(input.id);
      if (!existing || parseRow(schema, existing).profileId !== input.profileId) {
        return notFound<Row>('id');
      }
    }
    const siblings = parseRows(
      schema,
      await table.where('profileId').equals(input.profileId).toArray(),
    );
    const conflict = findRangeOverlap(siblings, input, input.id);
    if (conflict) {
      return err<Row>('SPECIAL_OVERLAP', [
        { path: ['startDate'], code: 'SPECIAL_OVERLAP', conflictingId: conflict.id },
      ]);
    }
    const row = make(input.id ?? newId());
    await table.put(row);
    return ok(row);
  }

  /** 一次改动涉及的所有人：原参与人，加上改后名单里新加入的人。 */
  function loadChangeContext(
    existing: TripWithParticipations,
    change: TripChange,
  ): Promise<TripPlanContext> {
    const ids = existing.participations.map((item) => item.profileId);
    if (change.kind === 'update' && change.scope === 'all-participants') {
      ids.push(...change.participantIds);
    }
    return loadPlanContext(ids);
  }

  /** 这个人的各类记录数量，供预览和删除后核对（批量读取，不按出行逐次查询）。 */
  async function countPersonRecords(profileId: Id): Promise<{
    summary: DeletePersonSummary;
    tripIds: Id[];
    otherProfileIds: Id[];
  }> {
    const [statusPeriods, coveragePeriods, ruleExceptions, exclusionPeriods, documents, own] =
      await Promise.all([
        db.statusPeriods.where('profileId').equals(profileId).count(),
        db.coveragePeriods.where('profileId').equals(profileId).count(),
        db.ruleExceptions.where('profileId').equals(profileId).count(),
        db.exclusionPeriods.where('profileId').equals(profileId).count(),
        db.documents.where('profileId').equals(profileId).count(),
        participationsOf(profileId),
      ]);
    const tripIds = [...new Set(own.map((participation) => participation.tripId))];
    const related = parseRows(
      TripParticipationSchema,
      await db.tripParticipations.where('tripId').anyOf(tripIds).toArray(),
    );
    const others = related.filter((participation) => participation.profileId !== profileId);
    const tripsWithOthers = new Set(others.map((participation) => participation.tripId));
    return {
      summary: {
        statusPeriods,
        coveragePeriods,
        ruleExceptions,
        exclusionPeriods,
        documents,
        participations: own.length,
        tripsRemoved: tripIds.filter((tripId) => !tripsWithOthers.has(tripId)).length,
      },
      tripIds,
      otherProfileIds: [...new Set(others.map((participation) => participation.profileId))],
    };
  }

  function tripFields(input: TripInput): Pick<Trip, 'purpose' | 'destinations' | 'notes'> {
    return { purpose: input.purpose, destinations: input.destinations, notes: input.notes };
  }

  return {
    async createPerson(input) {
      const validated = validatePersonInput(input, today());
      if (!validated.ok) return validated;
      return write(
        [db.people, db.households],
        async () => {
          const person = await buildPerson(validated.value);
          await db.people.add(person);
          return ok(person);
        },
        (person) => ({ kind: 'person', profileIds: [person.id] }),
      );
    },

    async createPersonWithInitialFacts(input: CreatePersonWithInitialFactsInput) {
      const validated = validateCreatePersonWithInitialFactsInput(input, today());
      if (!validated.ok) return validated;
      const { person: personInput, prStartDate, coverageFromTrackingStart } = validated.value;
      return write(
        [db.people, db.households, db.statusPeriods, db.coveragePeriods],
        async () => {
          const person = await buildPerson(personInput);
          await db.people.add(person);
          if (prStartDate) {
            await db.statusPeriods.add({
              id: newId(),
              profileId: person.id,
              country: 'CA',
              statusType: 'permanent-resident',
              startDate: prStartDate,
              endDate: null,
            });
          }
          if (coverageFromTrackingStart) {
            await db.coveragePeriods.add({
              id: newId(),
              profileId: person.id,
              startDate: person.trackingStartDate,
              endDate: null,
              initialLocation: 'CA',
              completenessAttested: true,
            });
          }
          return ok(person);
        },
        (person) => ({ kind: 'person', profileIds: [person.id] }),
      );
    },

    async updatePerson(id, input) {
      const validated = validatePersonInput(input, today());
      if (!validated.ok) return validated;
      return write(
        [db.people],
        async () => {
          const existing = await readPerson(id);
          if (!existing) return notFound<PersonProfile>('id');
          const updated: PersonProfile = withoutUndefined({
            ...validated.value,
            id: existing.id,
            householdId: existing.householdId,
            displayColor: validated.value.displayColor ?? existing.displayColor,
            archived: existing.archived,
            createdAt: existing.createdAt,
            updatedAt: now(),
          });
          await db.people.put(updated);
          return ok(updated);
        },
        (person) => ({ kind: 'person', profileIds: [person.id] }),
      );
    },

    async listPeople(options = {}) {
      return guardStorage(async () => {
        const people = parseRows(PersonProfileSchema, await db.people.toArray());
        return people
          .filter((person) => options.includeArchived || !person.archived)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
      });
    },

    async saveStatusPeriod(input: StatusPeriodInput) {
      const validated = validateStatusPeriodInput(input, today());
      if (!validated.ok) return validated;
      const { id, ...fields } = validated.value;
      return write(
        [db.people, db.statusPeriods],
        async () => {
          if (!(await readPerson(fields.profileId))) return notFound<StatusPeriod>('profileId');
          if (id !== undefined) {
            const existing = await db.statusPeriods.get(id);
            if (
              !existing ||
              parseRow(StatusPeriodSchema, existing).profileId !== fields.profileId
            ) {
              return notFound<StatusPeriod>('id');
            }
          }
          const siblings = parseRows(
            StatusPeriodSchema,
            await db.statusPeriods.where('profileId').equals(fields.profileId).toArray(),
          );
          const conflict = findRangeOverlap(siblings, fields, id);
          if (conflict) {
            return err<StatusPeriod>('STATUS_OVERLAP', [
              { path: ['startDate'], code: 'STATUS_OVERLAP', conflictingId: conflict.id },
            ]);
          }
          const period: StatusPeriod = withoutUndefined({ ...fields, id: id ?? newId() });
          await db.statusPeriods.put(period);
          return ok(period);
        },
        (period) => ({ kind: 'status', profileIds: [period.profileId] }),
      );
    },

    async deleteStatusPeriod(id) {
      let profileId: Id = '';
      return write(
        [db.statusPeriods],
        async () => {
          const row = await db.statusPeriods.get(id);
          if (!row) return notFound<void>('id');
          profileId = parseRow(StatusPeriodSchema, row).profileId;
          await db.statusPeriods.delete(id);
          return ok(undefined);
        },
        () => ({ kind: 'status', profileIds: [profileId] }),
      );
    },

    async saveCoveragePeriod(input: CoveragePeriodInput) {
      const validated = validateCoveragePeriodInput(input, today());
      if (!validated.ok) return validated;
      const { id, ...fields } = validated.value;
      return write(
        [db.people, db.coveragePeriods],
        async () => {
          if (!(await readPerson(fields.profileId))) return notFound<CoveragePeriod>('profileId');
          if (id !== undefined) {
            const existing = await db.coveragePeriods.get(id);
            if (
              !existing ||
              parseRow(CoveragePeriodSchema, existing).profileId !== fields.profileId
            ) {
              return notFound<CoveragePeriod>('id');
            }
          }
          const period: CoveragePeriod = withoutUndefined({ ...fields, id: id ?? newId() });
          await db.coveragePeriods.put(period);
          return ok(period);
        },
        (period) => ({ kind: 'coverage', profileIds: [period.profileId] }),
      );
    },

    async deleteCoveragePeriod(id) {
      let profileId: Id = '';
      return write(
        [db.coveragePeriods],
        async () => {
          const row = await db.coveragePeriods.get(id);
          if (!row) return notFound<void>('id');
          profileId = parseRow(CoveragePeriodSchema, row).profileId;
          await db.coveragePeriods.delete(id);
          return ok(undefined);
        },
        () => ({ kind: 'coverage', profileIds: [profileId] }),
      );
    },

    async saveTrip(input) {
      const validated = validateTripInput(input, today());
      if (!validated.ok) return validated;
      const tripInput = validated.value;
      return write(
        [db.people, db.trips, db.tripParticipations],
        async () => {
          // 先读取并校验全部参与人，通过后才写；校验失败在写入之前返回。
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
          const timestamp = now();
          const trip: Trip = withoutUndefined({
            ...tripFields(tripInput),
            id: newId(),
            createdAt: timestamp,
            updatedAt: timestamp,
          });
          const participations: TripParticipation[] = tripInput.participants.map((participant) => ({
            id: newId(),
            tripId: trip.id,
            profileId: participant.profileId,
            departureDate: participant.departureDate,
            returnDate: participant.returnDate,
            ongoing: participant.returnDate === null,
          }));
          await db.trips.add(trip);
          await db.tripParticipations.bulkAdd(participations);
          return ok({ trip, participations });
        },
        (saved) => ({
          kind: 'trip',
          profileIds: saved.participations.map((participation) => participation.profileId),
        }),
      );
    },

    async applyTripChange(change: TripChange) {
      let affected: Id[] = [];
      return write<TripWithParticipations | null>(
        [db.people, db.trips, db.tripParticipations],
        async () => {
          // 事务内重新读取：出行已不存在为 NOT_FOUND；basis 不一致由 planTripChange 返回 STALE。
          const existing = await tripWithParticipations(change.tripId);
          if (!existing) return notFound<TripWithParticipations | null>('tripId');
          const plan = planTripChange(existing, change, await loadChangeContext(existing, change));
          if (plan.issues.length > 0) {
            return err<TripWithParticipations | null>(tripIssuesErrorCode(plan.issues), [
              ...plan.issues,
            ]);
          }
          const before = existing.participations.map((item) => item.profileId);

          if (plan.kind === 'delete') {
            const removedIds = new Set(plan.removed.map((item) => item.profileId));
            await db.tripParticipations.bulkDelete(
              existing.participations
                .filter((item) => removedIds.has(item.profileId))
                .map((item) => item.id),
            );
            if (plan.tripDeleted) {
              await db.trips.delete(existing.trip.id);
            }
            affected = before;
            return ok(null);
          }

          const nextByProfile = new Map(
            plan.nextParticipants.map((item) => [item.profileId, item]),
          );
          const kept: TripParticipation[] = [];
          const dropped: Id[] = [];
          for (const item of existing.participations) {
            const next = nextByProfile.get(item.profileId);
            if (!next) {
              dropped.push(item.id);
              continue;
            }
            kept.push({
              ...item,
              departureDate: next.departureDate,
              returnDate: next.returnDate,
              ongoing: next.returnDate === null,
            });
          }
          const existingProfiles = new Set(before);
          const added: TripParticipation[] = plan.nextParticipants
            .filter((item) => !existingProfiles.has(item.profileId))
            .map((item) => ({
              id: newId(),
              tripId: existing.trip.id,
              profileId: item.profileId,
              departureDate: item.departureDate,
              returnDate: item.returnDate,
              ongoing: item.returnDate === null,
            }));
          const { purpose: _p, destinations: _d, notes: _n, ...base } = existing.trip;
          const trip: Trip = withoutUndefined({
            ...base,
            ...plan.nextCommon,
            updatedAt: now(),
          });
          await db.trips.put(trip);
          await db.tripParticipations.bulkDelete(dropped);
          await db.tripParticipations.bulkPut([...kept, ...added]);
          affected = [...before, ...added.map((item) => item.profileId)];
          return ok({ trip, participations: [...kept, ...added] });
        },
        () => ({ kind: 'trip', profileIds: affected }),
      );
    },

    async previewTripChange(change: TripChange) {
      return guardStorage(() =>
        db.transaction('r', [db.people, db.trips, db.tripParticipations], async () => {
          const existing = await tripWithParticipations(change.tripId);
          if (!existing) return notFound<TripChangePreview>('tripId');
          const plan = planTripChange(existing, change, await loadChangeContext(existing, change));
          return toTripChangePreview(plan);
        }),
      );
    },

    /**
     * 查询次数固定，不随出行条数增长（performance-design 1）：
     * 候选参与记录一次查询，出行一次 bulkGet，这些出行的全部参与记录一次 anyOf。
     */
    async listTrips(filter: TripFilter = {}): Promise<TripListItem[]> {
      return guardStorage(async () => {
        const todayValue = today();
        const candidateRows =
          filter.profileId === undefined || filter.profileId === 'all'
            ? await db.tripParticipations.toArray()
            : await db.tripParticipations.where('profileId').equals(filter.profileId).toArray();
        const { period, status, country } = filter;
        const matched = parseRows(TripParticipationSchema, candidateRows).filter((item) => {
          if (status === 'ongoing' && !item.ongoing) return false;
          if (status === 'completed' && item.ongoing) return false;
          const end = item.returnDate ?? todayValue;
          if (period?.from !== undefined && end < period.from) return false;
          if (period?.to !== undefined && item.departureDate > period.to) return false;
          return true;
        });
        const tripIds = [...new Set(matched.map((item) => item.tripId))];
        // bulkGet 对不存在的出行返回 undefined：孤立参与记录直接跳过。
        const trips = new Map<Id, Trip>();
        for (const row of await db.trips.bulkGet(tripIds)) {
          if (row === undefined) continue;
          const trip = parseRow(TripSchema, row);
          if (country !== undefined && !(trip.destinations ?? []).includes(country)) continue;
          trips.set(trip.id, trip);
        }
        const allRows = parseRows(
          TripParticipationSchema,
          await db.tripParticipations
            .where('tripId')
            .anyOf([...trips.keys()])
            .toArray(),
        );
        const participationsByTrip = new Map<Id, TripParticipation[]>();
        for (const row of allRows) {
          const list = participationsByTrip.get(row.tripId) ?? [];
          list.push(row);
          participationsByTrip.set(row.tripId, list);
        }
        const matchedByTrip = new Map<Id, TripParticipation[]>();
        for (const row of matched) {
          if (!trips.has(row.tripId)) continue;
          const list = matchedByTrip.get(row.tripId) ?? [];
          list.push(row);
          matchedByTrip.set(row.tripId, list);
        }
        const sortKey = (tripId: Id) => {
          const rows = matchedByTrip.get(tripId) ?? [];
          return {
            ongoing: rows.some((row) => row.ongoing),
            latest: rows.reduce(
              (max, row) => (row.departureDate > max ? row.departureDate : max),
              '',
            ),
          };
        };
        return [...trips.values()]
          .map((trip) => ({ trip, key: sortKey(trip.id) }))
          .sort(
            (a, b) =>
              Number(b.key.ongoing) - Number(a.key.ongoing) ||
              b.key.latest.localeCompare(a.key.latest) ||
              a.trip.id.localeCompare(b.trip.id),
          )
          .map(({ trip }) => ({
            trip,
            participations: participationsByTrip.get(trip.id) ?? [],
            matchedParticipationIds: (matchedByTrip.get(trip.id) ?? []).map((row) => row.id),
          }));
      });
    },

    async setArchived(id, archived) {
      return write(
        [db.people],
        async () => {
          const existing = await readPerson(id);
          if (!existing) return notFound<PersonProfile>('id');
          const updated: PersonProfile = { ...existing, archived, updatedAt: now() };
          await db.people.put(updated);
          return ok(updated);
        },
        (person) => ({ kind: 'person', profileIds: [person.id] }),
      );
    },

    async previewDeletePerson(id) {
      return guardStorage(async () => {
        if (!(await readPerson(id))) return notFound<DeletePersonSummary>('id');
        return ok((await countPersonRecords(id)).summary);
      });
    },

    async deletePerson(id) {
      let affected: Id[] = [id];
      return write(
        [
          db.people,
          db.statusPeriods,
          db.coveragePeriods,
          db.ruleExceptions,
          db.exclusionPeriods,
          db.documents,
          db.tripParticipations,
          db.trips,
        ],
        async () => {
          if (!(await readPerson(id))) return notFound<DeletePersonSummary>('id');
          const { summary, tripIds, otherProfileIds } = await countPersonRecords(id);
          affected = [id, ...otherProfileIds];
          await db.statusPeriods.where('profileId').equals(id).delete();
          await db.coveragePeriods.where('profileId').equals(id).delete();
          await db.ruleExceptions.where('profileId').equals(id).delete();
          await db.exclusionPeriods.where('profileId').equals(id).delete();
          await db.documents.where('profileId').equals(id).delete();
          await db.tripParticipations.where('profileId').equals(id).delete();
          // 先收集出行，再删参与记录，最后检查这些出行是否还有参与人。
          const remaining = await db.tripParticipations.where('tripId').anyOf(tripIds).toArray();
          const stillUsed = new Set(remaining.map((participation) => participation.tripId));
          const emptyTrips = tripIds.filter((tripId) => !stillUsed.has(tripId));
          await db.trips.bulkDelete(emptyTrips);
          await db.people.delete(id);
          return ok({ ...summary, tripsRemoved: emptyTrips.length });
        },
        () => ({ kind: 'person', profileIds: affected }),
      );
    },

    async saveRuleException(input) {
      const validated = validateRuleExceptionInput(input, today());
      if (!validated.ok) return validated;
      const fields = validated.value;
      return write(
        [db.people, db.ruleExceptions],
        () =>
          saveRange<RuleException>(
            db.ruleExceptions,
            RuleExceptionSchema,
            (id) =>
              withoutUndefined({
                id,
                profileId: fields.profileId,
                ruleId: PR_RULE_EXCEPTION_RULE_ID,
                category: fields.category,
                startDate: fields.startDate,
                endDate: fields.endDate,
                reviewState: 'unverified' as const,
                evidenceNote: fields.evidenceNote,
              }),
            fields,
          ),
        (saved) => ({ kind: 'special', profileIds: [saved.profileId] }),
      );
    },

    async saveExclusionPeriod(input) {
      const validated = validateExclusionPeriodInput(input, today());
      if (!validated.ok) return validated;
      const fields = validated.value;
      return write(
        [db.people, db.exclusionPeriods],
        () =>
          saveRange<ExclusionPeriod>(
            db.exclusionPeriods,
            ExclusionPeriodSchema,
            (id) =>
              withoutUndefined({
                id,
                profileId: fields.profileId,
                ruleId: CITIZENSHIP_RULE_ID,
                exclusionType: fields.exclusionType,
                startDate: fields.startDate,
                endDate: fields.endDate,
                reviewState: 'unverified' as const,
                notes: fields.notes,
              }),
            fields,
          ),
        (saved) => ({ kind: 'special', profileIds: [saved.profileId] }),
      );
    },

    async saveDocument(input) {
      const validated = validateDocumentInput(input, today());
      if (!validated.ok) return validated;
      const { id, ...fields } = validated.value;
      return write(
        [db.people, db.documents],
        async () => {
          if (!(await readPerson(fields.profileId))) return notFound<DocumentMetadata>('profileId');
          if (id !== undefined) {
            const existing = await db.documents.get(id);
            if (
              !existing ||
              parseRow(DocumentMetadataSchema, existing).profileId !== fields.profileId
            ) {
              return notFound<DocumentMetadata>('id');
            }
          }
          const document: DocumentMetadata = withoutUndefined({ ...fields, id: id ?? newId() });
          await db.documents.put(document);
          return ok(document);
        },
        (saved) => ({ kind: 'document', profileIds: [saved.profileId] }),
      );
    },

    async deleteSpecialRecord(kind: SpecialRecordKind, id) {
      let profileId: Id = '';
      type WithProfile = { id: Id; profileId: Id };
      const tables: Record<
        SpecialRecordKind,
        [EntityTable<WithProfile, 'id'>, z.ZodType<WithProfile>]
      > = {
        'rule-exception': [
          db.ruleExceptions as unknown as EntityTable<WithProfile, 'id'>,
          RuleExceptionSchema,
        ],
        'exclusion-period': [
          db.exclusionPeriods as unknown as EntityTable<WithProfile, 'id'>,
          ExclusionPeriodSchema,
        ],
        document: [
          db.documents as unknown as EntityTable<WithProfile, 'id'>,
          DocumentMetadataSchema,
        ],
      };
      const [table, schema] = tables[kind];
      return write(
        [table],
        async () => {
          const row = await table.get(id);
          if (!row) return notFound<void>('id');
          profileId = parseRow(schema, row).profileId;
          await table.delete(id);
          return ok(undefined);
        },
        () => ({ kind: kind === 'document' ? 'document' : 'special', profileIds: [profileId] }),
      );
    },

    // 一次 anyOf 读取，坏行跳过并计数；存储层不记录日志，由界面层记录 skipped。
    async listDocumentsForProfiles(profileIds) {
      return guardStorage(async () => {
        const unique = [...new Set(profileIds)];
        if (unique.length === 0) return { documents: [], skipped: 0 };
        const rows = await db.documents.where('profileId').anyOf(unique).toArray();
        const documents: DocumentMetadata[] = [];
        let skipped = 0;
        for (const row of rows) {
          const parsed = DocumentMetadataSchema.safeParse(row);
          if (parsed.success) documents.push(parsed.data);
          else skipped += 1;
        }
        return { documents, skipped };
      });
    },

    async getPersonSnapshot(profileId) {
      return guardStorage(async () => {
        const profile = await readPerson(profileId);
        if (!profile) return notFound<PersonFactsSnapshot>('profileId');
        const [
          statusRows,
          coverageRows,
          participations,
          exceptionRows,
          exclusionRows,
          documentRows,
        ] = await Promise.all([
          db.statusPeriods.where('profileId').equals(profileId).toArray(),
          db.coveragePeriods.where('profileId').equals(profileId).toArray(),
          participationsOf(profileId),
          db.ruleExceptions.where('profileId').equals(profileId).toArray(),
          db.exclusionPeriods.where('profileId').equals(profileId).toArray(),
          db.documents.where('profileId').equals(profileId).toArray(),
        ]);
        const byStart = (a: { startDate: string }, b: { startDate: string }) =>
          a.startDate.localeCompare(b.startDate);
        return ok({
          profile,
          statusPeriods: parseRows(StatusPeriodSchema, statusRows).sort(byStart),
          coveragePeriods: parseRows(CoveragePeriodSchema, coverageRows).sort(byStart),
          ruleExceptions: parseRows(RuleExceptionSchema, exceptionRows).sort(byStart),
          exclusionPeriods: parseRows(ExclusionPeriodSchema, exclusionRows).sort(byStart),
          documents: parseRows(DocumentMetadataSchema, documentRows).sort((a, b) =>
            a.expiryDate.localeCompare(b.expiryDate),
          ),
          participations: participations
            .map((participation) => ({
              tripId: participation.tripId,
              participationId: participation.id,
              departureDate: participation.departureDate,
              returnDate: participation.returnDate,
              ongoing: participation.ongoing,
            }))
            .sort((a, b) => a.departureDate.localeCompare(b.departureDate)),
        });
      });
    },
  };
}
