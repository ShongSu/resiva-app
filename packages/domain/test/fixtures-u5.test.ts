import { describe, expect, it } from 'vitest';
import {
  buildPlannerNewPrPerson,
  buildPlannerPersonA,
  buildPlannerScaleFixture,
  buildPlannerSharedPlan,
  PLANNER_KNOWN_THROUGH,
} from '@resiva/test-fixtures';
import { PersonFactsSnapshotSchema, PlannedParticipationInputSchema, planScenario } from '../src';

/** U5 规划夹具本身的正确性（代码生成计划 Step 6）。 */

describe('planner fixtures', () => {
  it('人物 A、新 PR 人物和共享计划都通过快照和参与记录的结构校验', () => {
    for (const fixture of [
      buildPlannerPersonA(),
      buildPlannerNewPrPerson(),
      buildPlannerSharedPlan(),
    ]) {
      for (const snapshot of fixture.snapshots) {
        expect(PersonFactsSnapshotSchema.safeParse(snapshot).success).toBe(true);
      }
      for (const plan of fixture.plans) {
        for (const participant of plan.participants) {
          expect(PlannedParticipationInputSchema.safeParse(participant).success).toBe(true);
          // 计划全部在记录日之后，不依赖系统日期。
          expect(participant.plannedDepartureDate > PLANNER_KNOWN_THROUGH).toBe(true);
        }
      }
    }
  });

  it('共享计划里两个人的计划日期相同，参与人各不相同', () => {
    const fixture = buildPlannerSharedPlan();
    const shared = fixture.plans[0]!;
    expect(shared.participants).toHaveLength(2);
    const [first, second] = shared.participants;
    expect(first!.profileId).not.toBe(second!.profileId);
    expect(first!.plannedDepartureDate).toBe(second!.plannedDepartureDate);
    expect(first!.plannedReturnDate).toBe(second!.plannedReturnDate);
    const ids = fixture.snapshots.map((snapshot) => snapshot.profile.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('规模夹具：20 人、每人 3 条计划，同一组参数得到完全相同的数据', () => {
    const fixture = buildPlannerScaleFixture(20, 3);
    expect(fixture.snapshots).toHaveLength(20);
    expect(fixture.plans).toHaveLength(60);
    expect(buildPlannerScaleFixture(20, 3)).toEqual(fixture);
    // 每人自己的计划互不重叠。
    for (const snapshot of fixture.snapshots) {
      const mine = fixture.plans
        .flatMap((plan) => plan.participants)
        .filter((item) => item.profileId === snapshot.profile.id)
        .sort((a, b) => a.plannedDepartureDate.localeCompare(b.plannedDepartureDate));
      expect(mine).toHaveLength(3);
      mine.forEach((item, index) => {
        if (index > 0) {
          expect(item.plannedDepartureDate > mine[index - 1]!.plannedReturnDate).toBe(true);
        }
      });
    }
    expect(() => buildPlannerScaleFixture(20, 21)).toThrow(RangeError);
  });

  it('夹具能直接喂给规划计算并得到结果', () => {
    const fixture = buildPlannerPersonA();
    const result = planScenario({
      snapshot: fixture.snapshots[0]!,
      planned: fixture.plans[0]!.participants.slice(),
      knownThrough: fixture.knownThrough,
      evaluationDates: ['2026-09-02'],
    });
    expect(result.ok).toBe(true);
  });
});
