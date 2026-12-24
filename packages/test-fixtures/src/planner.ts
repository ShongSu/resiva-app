import type { PersonFactsSnapshot, PlannedParticipationInput } from '@resiva/domain';
import { buildSnapshot } from './builders';
import { buildFamily } from './family';
import { shiftIso } from './dates';
import { fixtureId } from './ids';

/** 规划的共同前提：今天 2026-06-01，记录到 2026-05-31（functional-spec 第 11 节）。 */
export const PLANNER_TODAY = '2026-06-01';
export const PLANNER_KNOWN_THROUGH = '2026-05-31';

/** 一条计划里每个人的日期（与存储层的写入输入同形）。 */
export interface PlannedTripFixture {
  readonly purpose: string;
  readonly participants: ReadonlyArray<PlannedParticipationInput>;
}

export interface PlannerFixture {
  readonly snapshots: ReadonlyArray<PersonFactsSnapshot>;
  readonly plans: ReadonlyArray<PlannedTripFixture>;
  readonly knownThrough: string;
  readonly today: string;
}

/** 人物 A：PR 自 2018-01-01，记录自 2018-01-01 起开放，2021-01-01 至 2023-01-01 在外；一条 2026-07-01 至 2026-09-01 的计划。 */
export function buildPlannerPersonA(): PlannerFixture {
  const snapshot = buildSnapshot({
    profile: { id: fixtureId(1), nickname: 'Test Mom' },
    pr: [{ start: '2018-01-01' }],
    coverage: [{ start: '2018-01-01' }],
    trips: [['2021-01-01', '2023-01-01']],
  });
  return {
    snapshots: [snapshot],
    plans: [
      {
        purpose: 'Test summer trip',
        participants: [
          {
            profileId: snapshot.profile.id,
            plannedDepartureDate: '2026-07-01',
            plannedReturnDate: '2026-09-01',
          },
        ],
      },
    ],
    knownThrough: PLANNER_KNOWN_THROUGH,
    today: PLANNER_TODAY,
  };
}

/** 新 PR 人物：PR 自 2025-01-01（仍在首五年），一条 2026-07-01 至 2026-07-15 的计划。 */
export function buildPlannerNewPrPerson(): PlannerFixture {
  const snapshot = buildSnapshot({
    profile: { id: fixtureId(2), nickname: 'Test Kid', trackingStartDate: '2025-01-01' },
    pr: [{ start: '2025-01-01' }],
    coverage: [{ start: '2025-01-01' }],
  });
  return {
    snapshots: [snapshot],
    plans: [
      {
        purpose: 'Test short trip',
        participants: [
          {
            profileId: snapshot.profile.id,
            plannedDepartureDate: '2026-07-01',
            plannedReturnDate: '2026-07-15',
          },
        ],
      },
    ],
    knownThrough: PLANNER_KNOWN_THROUGH,
    today: PLANNER_TODAY,
  };
}

/** 两个人共享一条计划（日期相同），再加一条只有第一个人的计划。 */
export function buildPlannerSharedPlan(): PlannerFixture {
  const mom = buildSnapshot({
    profile: { id: fixtureId(3), nickname: 'Test Mom' },
    pr: [{ start: '2018-01-01' }],
    coverage: [{ start: '2018-01-01' }],
  });
  const dad = buildSnapshot({
    profile: { id: fixtureId(4), nickname: 'Test Dad' },
    pr: [{ start: '2019-01-01' }],
    coverage: [{ start: '2019-01-01' }],
  });
  const both = (profileId: string): PlannedParticipationInput => ({
    profileId,
    plannedDepartureDate: '2026-08-01',
    plannedReturnDate: '2026-08-20',
  });
  return {
    snapshots: [mom, dad],
    plans: [
      { purpose: 'Test family trip', participants: [both(mom.profile.id), both(dad.profile.id)] },
      {
        purpose: 'Test solo trip',
        participants: [
          {
            profileId: mom.profile.id,
            plannedDepartureDate: '2026-11-01',
            plannedReturnDate: '2026-11-10',
          },
        ],
      },
    ],
    knownThrough: PLANNER_KNOWN_THROUGH,
    today: PLANNER_TODAY,
  };
}

/**
 * 规模夹具：buildFamily(n) 加每人 plansPerPerson 条互不重叠的计划（从 2026-07-01 起，每条 10 天，间隔 20 天）。
 * 同一组参数永远得到完全相同的数据。
 */
export function buildPlannerScaleFixture(n = 20, plansPerPerson = 3): PlannerFixture {
  if (!Number.isInteger(plansPerPerson) || plansPerPerson < 0 || plansPerPerson > 20) {
    throw new RangeError(`INVALID_PLANS_PER_PERSON: ${plansPerPerson}`);
  }
  const family = buildFamily(n);
  const plans: PlannedTripFixture[] = [];
  for (const snapshot of family.snapshots) {
    for (let k = 0; k < plansPerPerson; k += 1) {
      const departure = shiftIso('2026-07-01', 30 * k);
      plans.push({
        purpose: `Test plan ${snapshot.profile.nickname} ${k + 1}`,
        participants: [
          {
            profileId: snapshot.profile.id,
            plannedDepartureDate: departure,
            plannedReturnDate: shiftIso(departure, 9),
          },
        ],
      });
    }
  }
  return {
    snapshots: family.snapshots,
    plans,
    knownThrough: PLANNER_KNOWN_THROUGH,
    today: PLANNER_TODAY,
  };
}
