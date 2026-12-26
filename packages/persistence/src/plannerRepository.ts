import {
  MAX_PLANNED_TRIPS,
  PlannedParticipationSchema,
  PlannedTripInputSchema,
  PlannedTripSchema,
  ScenarioSchema,
  addDays,
  err,
  findTripParticipantIssues,
  isValidIsoDate,
  ok,
  sameDayYearsAfter,
  sameDayYearsBefore,
  shapeIssues,
  tripCommonIssues,
  tripIssuesErrorCode,
  validateTripInput,
  type DataChangeBus,
  type DataChangeKind,
  type Id,
  type Issue,
  type IsoDate,
  type PlannedParticipation,
  type PlannedTrip,
  type PlannedTripInput,
  type PlannedTripWithParticipations,
  type PlannerRepository,
  type Result,
  type Scenario,
  type ScenarioWithPlannedTrips,
  type TripInput,
  type TripParticipantInput,
  type TripWithParticipations,
} from '@resiva/domain';
import type { Table } from 'dexie';
import type { ResivaDb } from './db';
import { defaultNewId } from './db';
import { guardStorage } from './errors';
import { withoutUndefined } from './rows';
import { createTripWriteCore } from './tripWrite';

/**
 * 契约 C4 规划存储的 Dexie 实现（U5）。每个写方法：先校验 → 在一个 rw 事务里写入 →
 * 事务提交后才发布 DataChanged（kind `planned`；转为实际时另发 `trip`）。
 * 计划永远不写入实际出行的表，唯一的例外是 convertToActual。
 */

export interface PlannerRepositoryDeps {
  readonly db: ResivaDb;
  readonly bus: DataChangeBus;
  /** 设备当地的"今天"，用于计划日期范围和实际出行的"不晚于今天"校验。 */
  readonly today: () => IsoDate;
  /** 当前时间（ISO 时间戳），由调用方注入；存储层不读系统时间。 */
  readonly now: () => string;
  readonly newId?: () => Id;
}

interface Notification {
  readonly kind: DataChangeKind;
  readonly profileIds: ReadonlyArray<Id>;
}

const notFound = <T>(path: string): Result<T> =>
  err('NOT_FOUND', [{ path: [path], code: 'NOT_FOUND' }]);

export function createPlannerRepository(deps: PlannerRepositoryDeps): PlannerRepository {
  const { db, bus, today, now } = deps;
  const newId = deps.newId ?? defaultNewId;
  const { loadPlanContext, writeTripInTx } = createTripWriteCore({ db, today, now, newId });

  /** 提交后依次发布通知；失败的结果不发。 */
  function publishAll(notifications: ReadonlyArray<Notification>): void {
    for (const { kind, profileIds } of notifications) {
      bus.publish({ kind, profileIds: [...new Set(profileIds)], occurredAt: now() });
    }
  }

  /** 一个读写事务；事务成功提交且结果成功时才发布通知（契约 C3）。 */
  async function write<T>(
    tables: Table[],
    body: () => Promise<Result<T>>,
    notify: (value: T) => ReadonlyArray<Notification>,
  ): Promise<Result<T>> {
    const result = await guardStorage(() => db.transaction('rw', tables, body));
    if (result.ok) {
      publishAll(notify(result.value));
    }
    return result;
  }

  /** 计划日期规则：离开不早于今天前五年，返回不晚于今天后五年减一天。 */
  function validatePlannedInput(input: unknown): Result<PlannedTripInput> {
    const parsed = PlannedTripInputSchema.safeParse(input);
    if (!parsed.success) {
      return err('VALIDATION_FAILED', shapeIssues(parsed.error, input));
    }
    const value = parsed.data;
    if (value.participants.length === 0) {
      return err('PARTICIPANT_REQUIRED', [{ path: ['participants'], code: 'REQUIRED' }]);
    }
    const todayValue = today();
    const earliest = sameDayYearsBefore(todayValue, 5);
    const latest = addDays(sameDayYearsAfter(todayValue, 5), -1);
    const issues: Issue[] = [];
    const seen = new Set<Id>();
    value.participants.forEach((participant, index) => {
      const base = ['participants', index];
      const { plannedDepartureDate: departure, plannedReturnDate: returnDate } = participant;
      if (seen.has(participant.profileId)) {
        issues.push({ path: [...base, 'profileId'], code: 'DUPLICATE' });
      }
      seen.add(participant.profileId);
      const departureOk = isValidIsoDate(departure);
      const returnOk = isValidIsoDate(returnDate);
      if (!departureOk)
        issues.push({ path: [...base, 'plannedDepartureDate'], code: 'INVALID_DATE' });
      if (!returnOk) issues.push({ path: [...base, 'plannedReturnDate'], code: 'INVALID_DATE' });
      if (!departureOk || !returnOk) return;
      if (returnDate < departure) {
        issues.push({ path: [...base, 'plannedReturnDate'], code: 'RETURN_BEFORE_DEPARTURE' });
      }
      if (departure < earliest) {
        issues.push({ path: [...base, 'plannedDepartureDate'], code: 'INVALID' });
      }
      if (returnDate > latest) {
        issues.push({ path: [...base, 'plannedReturnDate'], code: 'INVALID' });
      }
    });
    issues.push(...tripCommonIssues(value, []));
    return issues.length > 0 ? err('VALIDATION_FAILED', issues) : ok(value);
  }

  /** 默认情景：没有就建（事务内调用）。 */
  async function ensureDefaultScenario(): Promise<Scenario> {
    const rows = await db.scenarios.toArray();
    for (const row of rows) {
      const parsed = ScenarioSchema.safeParse(row);
      if (parsed.success) return parsed.data;
    }
    const timestamp = now();
    const scenario: Scenario = {
      id: newId(),
      name: '',
      evaluationDates: [],
      assumptions: ['OUTSIDE_PLAN_IN_CANADA'],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await db.scenarios.add(scenario);
    return scenario;
  }

  /** 读出宽松：解析失败的行、孤立的参与记录、没有有效参与记录的计划跳过并计数。 */
  async function readPlanned(): Promise<{
    items: PlannedTripWithParticipations[];
    skipped: number;
  }> {
    const [tripRows, participationRows, personKeys] = await Promise.all([
      db.plannedTrips.toArray(),
      db.plannedParticipations.toArray(),
      db.people.toCollection().primaryKeys(),
    ]);
    const personIds = new Set<Id>(personKeys.map(String));
    let skipped = 0;
    const trips = new Map<Id, PlannedTrip>();
    for (const row of tripRows) {
      const parsed = PlannedTripSchema.safeParse(row);
      if (parsed.success) trips.set(parsed.data.id, parsed.data);
      else skipped += 1;
    }
    const byTrip = new Map<Id, PlannedParticipation[]>();
    for (const row of participationRows) {
      const parsed = PlannedParticipationSchema.safeParse(row);
      // 没有对应人员的参与记录（例如回滚到旧版本期间删除了人员）：跳过并计数，不删除。
      if (
        !parsed.success ||
        !trips.has(parsed.data.plannedTripId) ||
        !personIds.has(parsed.data.profileId)
      ) {
        skipped += 1;
        continue;
      }
      const list = byTrip.get(parsed.data.plannedTripId) ?? [];
      list.push(parsed.data);
      byTrip.set(parsed.data.plannedTripId, list);
    }
    const items: PlannedTripWithParticipations[] = [];
    for (const plannedTrip of trips.values()) {
      const participations = byTrip.get(plannedTrip.id) ?? [];
      if (participations.length === 0) {
        skipped += 1;
        continue;
      }
      items.push({
        plannedTrip,
        participations: participations.sort(
          (a, b) =>
            a.plannedDepartureDate.localeCompare(b.plannedDepartureDate) ||
            a.id.localeCompare(b.id),
        ),
      });
    }
    const earliest = (item: PlannedTripWithParticipations) =>
      item.participations.reduce(
        (min, row) => (row.plannedDepartureDate < min ? row.plannedDepartureDate : min),
        item.participations[0]!.plannedDepartureDate,
      );
    // 离开日期从近到远倒序，同一天按创建时间、再按 id（functional-spec 第 4 节）。
    items.sort(
      (a, b) =>
        earliest(b).localeCompare(earliest(a)) ||
        a.plannedTrip.createdAt.localeCompare(b.plannedTrip.createdAt) ||
        a.plannedTrip.id.localeCompare(b.plannedTrip.id),
    );
    return { items, skipped };
  }

  const profileIdsOf = (rows: ReadonlyArray<{ profileId: Id }>): Id[] =>
    rows.map((row) => row.profileId);

  return {
    async savePlannedTrip(input) {
      const validated = validatePlannedInput(input);
      if (!validated.ok) return validated;
      const plannedInput = validated.value;
      let before: Id[] = [];
      return write<PlannedTripWithParticipations>(
        [db.people, db.tripParticipations, db.scenarios, db.plannedTrips, db.plannedParticipations],
        async () => {
          let existing: PlannedTrip | undefined;
          let existingParticipations: PlannedParticipation[] = [];
          if (plannedInput.id !== undefined) {
            const row = await db.plannedTrips.get(plannedInput.id);
            if (row === undefined) return notFound<PlannedTripWithParticipations>('id');
            existing = PlannedTripSchema.parse(row);
            // 已转换的计划不能再编辑（过期的编辑界面）。
            if (existing.status === 'converted') {
              return err<PlannedTripWithParticipations>('CONVERSION_ALREADY_DONE', [
                { path: ['id'], code: 'INVALID' },
              ]);
            }
            existingParticipations = (
              await db.plannedParticipations.where('plannedTripId').equals(existing.id).toArray()
            ).flatMap((item) => {
              const parsed = PlannedParticipationSchema.safeParse(item);
              return parsed.success ? [parsed.data] : [];
            });
            before = profileIdsOf(existingParticipations);
          } else if ((await db.plannedTrips.count()) >= MAX_PLANNED_TRIPS) {
            // 上限只在新建时检查，且和写入在同一个事务里，并发的两次新建不会越过上限。
            return err<PlannedTripWithParticipations>('LIMIT_REACHED');
          }

          const existingProfiles = new Set(before);
          const context = await loadPlanContext(
            plannedInput.participants.map((participant) => participant.profileId),
          );
          const issues = findTripParticipantIssues(
            plannedInput.participants.map((participant, index) => ({
              profileId: participant.profileId,
              dates: {
                departureDate: participant.plannedDepartureDate,
                returnDate: participant.plannedReturnDate,
              },
              index,
              // 已有计划里的已归档参与人保留；只有新加入的人才检查归档。
              isNew: !existingProfiles.has(participant.profileId),
            })),
            context,
            null,
          );
          if (issues.length > 0) {
            return err<PlannedTripWithParticipations>(tripIssuesErrorCode(issues), issues);
          }

          const scenarioId = existing?.scenarioId ?? (await ensureDefaultScenario()).id;
          const timestamp = now();
          const plannedTrip: PlannedTrip = withoutUndefined({
            id: existing?.id ?? newId(),
            scenarioId,
            purpose: plannedInput.purpose,
            destinations: plannedInput.destinations,
            notes: plannedInput.notes,
            status: 'planned' as const,
            createdAt: existing?.createdAt ?? timestamp,
            updatedAt: timestamp,
          });
          const oldIdByProfile = new Map(
            existingParticipations.map((item) => [item.profileId, item.id]),
          );
          const participations: PlannedParticipation[] = plannedInput.participants.map(
            (participant) => ({
              id: oldIdByProfile.get(participant.profileId) ?? newId(),
              plannedTripId: plannedTrip.id,
              scenarioId,
              profileId: participant.profileId,
              plannedDepartureDate: participant.plannedDepartureDate,
              plannedReturnDate: participant.plannedReturnDate,
            }),
          );
          if (existing) {
            await db.plannedParticipations.bulkDelete(
              existingParticipations.map((item) => item.id),
            );
          }
          await db.plannedTrips.put(plannedTrip);
          await db.plannedParticipations.bulkPut(participations);
          return ok({ plannedTrip, participations });
        },
        (saved) => [
          { kind: 'planned', profileIds: [...before, ...profileIdsOf(saved.participations)] },
        ],
      );
    },

    async deletePlannedTrip(id) {
      let affected: Id[] = [];
      return write<void>(
        [db.plannedTrips, db.plannedParticipations],
        async () => {
          if ((await db.plannedTrips.get(id)) === undefined) return notFound<void>('id');
          const rows = await db.plannedParticipations.where('plannedTripId').equals(id).toArray();
          affected = rows.map((row) => row.profileId);
          await db.plannedParticipations.bulkDelete(rows.map((row) => row.id));
          await db.plannedTrips.delete(id);
          return ok(undefined);
        },
        () => [{ kind: 'planned', profileIds: affected }],
      );
    },

    async listPlannedTrips() {
      return guardStorage(readPlanned);
    },

    async listScenarios(): Promise<ScenarioWithPlannedTrips[]> {
      return guardStorage(async () => {
        const { items } = await readPlanned();
        const scenarios: Scenario[] = [];
        for (const row of await db.scenarios.toArray()) {
          const parsed = ScenarioSchema.safeParse(row);
          if (parsed.success) scenarios.push(parsed.data);
        }
        return scenarios
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
          .map((scenario) => ({
            scenario,
            plannedTrips: items.filter((item) => item.plannedTrip.scenarioId === scenario.id),
          }));
      });
    },

    async deleteScenario(id) {
      let affected: Id[] = [];
      return write<void>(
        [db.scenarios, db.plannedTrips, db.plannedParticipations],
        async () => {
          if ((await db.scenarios.get(id)) === undefined) return notFound<void>('id');
          const tripIds = (await db.plannedTrips.where('scenarioId').equals(id).toArray()).map(
            (row) => row.id,
          );
          const rows =
            tripIds.length === 0
              ? []
              : await db.plannedParticipations.where('plannedTripId').anyOf(tripIds).toArray();
          affected = rows.map((row) => row.profileId);
          await db.plannedParticipations.bulkDelete(rows.map((row) => row.id));
          await db.plannedTrips.bulkDelete(tripIds);
          await db.scenarios.delete(id);
          return ok(undefined);
        },
        () => [{ kind: 'planned', profileIds: affected }],
      );
    },

    async convertToActual(plannedTripId, participants: TripParticipantInput[]) {
      let planProfiles: Id[] = [];
      return write<TripWithParticipations>(
        [db.people, db.trips, db.tripParticipations, db.plannedTrips, db.plannedParticipations],
        async () => {
          const row = await db.plannedTrips.get(plannedTripId);
          if (row === undefined) return notFound<TripWithParticipations>('plannedTripId');
          const planned = PlannedTripSchema.parse(row);
          // 事务开始时检查状态：已转换就不再新建出行（FR7.3）。
          if (planned.status === 'converted') {
            return err<TripWithParticipations>('CONVERSION_ALREADY_DONE');
          }
          const plannedRows = (
            await db.plannedParticipations.where('plannedTripId').equals(planned.id).toArray()
          ).flatMap((item) => {
            const parsed = PlannedParticipationSchema.safeParse(item);
            return parsed.success ? [parsed.data] : [];
          });
          planProfiles = profileIdsOf(plannedRows);
          const inPlan = new Set(planProfiles);

          const tripInput = validateTripInput(
            withoutUndefined({
              purpose: planned.purpose,
              destinations: planned.destinations,
              notes: planned.notes,
              participants,
            }),
            today(),
          );
          if (!tripInput.ok) return tripInput;
          const outside: Issue[] = tripInput.value.participants.flatMap((participant, index) =>
            inPlan.has(participant.profileId)
              ? []
              : [{ path: ['participants', index, 'profileId'], code: 'INVALID' as const }],
          );
          if (outside.length > 0) {
            return err<TripWithParticipations>('VALIDATION_FAILED', outside);
          }

          // 日期规则和重叠检查与 saveTrip 完全相同；失败在写入之前返回，计划不变。
          const created = await writeTripInTx(tripInput.value as TripInput);
          if (!created.ok) return created;

          const chosen = new Set(participants.map((participant) => participant.profileId));
          const timestamp = now();
          await db.plannedTrips.put({
            ...planned,
            status: 'converted',
            convertedTripId: created.value.trip.id,
            convertedAt: timestamp,
            updatedAt: timestamp,
          });
          await db.plannedParticipations.bulkDelete(
            plannedRows.filter((item) => !chosen.has(item.profileId)).map((item) => item.id),
          );
          return created;
        },
        (created) => [
          { kind: 'trip', profileIds: profileIdsOf(created.participations) },
          { kind: 'planned', profileIds: planProfiles },
        ],
      );
    },
  };
}
