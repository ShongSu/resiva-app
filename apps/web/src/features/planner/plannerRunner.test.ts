import { afterEach, describe, expect, it, vi } from 'vitest';
import { PR_RULE_ID, planScenario } from '@resiva/domain';
import { buildPlannerSharedPlan, PLANNER_KNOWN_THROUGH } from '@resiva/test-fixtures';
import {
  computeMissingInfo,
  groupByPerson,
  runPlanRequest,
  type PlanRequest,
  type PlannerMessage,
} from './plannerRunner';

const fixture = buildPlannerSharedPlan();

function buildRequest(overrides: Partial<PlanRequest> = {}): PlanRequest {
  const participations = fixture.plans.flatMap((plan) => plan.participants);
  const groups = groupByPerson(participations);
  return {
    requestId: 7,
    people: fixture.snapshots.map((snapshot) => ({
      snapshot,
      planned: groups.get(snapshot.profile.id) ?? [],
    })),
    knownThrough: PLANNER_KNOWN_THROUGH,
    evaluationDates: ['2026-12-01', '2027-03-01'],
    selectedPlanCount: fixture.plans.length,
    ...overrides,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('runPlanRequest', () => {
  it('emits one result per person in order, then done, with the request number', async () => {
    const messages: PlannerMessage[] = [];
    await runPlanRequest(buildRequest(), { emit: (message) => messages.push(message) });
    expect(messages.map((message) => message.type)).toEqual(['person', 'person', 'done']);
    expect(messages.every((message) => message.requestId === 7)).toBe(true);
    const ids = messages.flatMap((message) =>
      message.type === 'person' ? [message.result.profileId] : [],
    );
    expect(ids).toEqual(fixture.snapshots.map((snapshot) => snapshot.profile.id));
  });

  it('produces the same result as calling planScenario directly', async () => {
    const request = buildRequest();
    const messages: PlannerMessage[] = [];
    await runPlanRequest(request, { emit: (message) => messages.push(message) });
    const first = request.people[0]!;
    const expected = planScenario({
      snapshot: first.snapshot,
      planned: [...first.planned],
      knownThrough: request.knownThrough,
      evaluationDates: [...request.evaluationDates],
      selectedPlanCount: request.selectedPlanCount,
    });
    expect(expected.ok).toBe(true);
    const got = messages[0];
    expect(got?.type === 'person' && got.result).toEqual(expected.ok && expected.value);
  });

  it('yields to the event loop between people in main-thread mode', async () => {
    const order: string[] = [];
    setTimeout(() => order.push('tick'), 0);
    await runPlanRequest(buildRequest(), {
      yieldBetweenPeople: true,
      emit: (message) => order.push(message.type),
    });
    expect(order).toEqual(['person', 'tick', 'person', 'done']);
  });

  it('stops without a done message once the request is no longer current', async () => {
    let current = true;
    const messages: PlannerMessage[] = [];
    await runPlanRequest(buildRequest(), {
      yieldBetweenPeople: true,
      isCurrent: () => current,
      emit: (message) => {
        messages.push(message);
        current = false;
      },
    });
    expect(messages.map((message) => message.type)).toEqual(['person']);
  });

  it('does not emit anything when the request is already stale', async () => {
    const emit = vi.fn();
    await runPlanRequest(buildRequest(), { emit, isCurrent: () => false });
    expect(emit).not.toHaveBeenCalled();
  });

  it('emits a bare error message when the input does not validate', async () => {
    const messages: PlannerMessage[] = [];
    await runPlanRequest(buildRequest({ evaluationDates: [] }), {
      emit: (message) => messages.push(message),
    });
    expect(messages).toEqual([{ type: 'error', requestId: 7 }]);
  });

  it('computes missing info for one cell only on demand', () => {
    const request = buildRequest();
    const info = computeMissingInfo({
      person: request.people[0]!,
      knownThrough: request.knownThrough,
      evaluationDates: request.evaluationDates,
      selectedPlanCount: request.selectedPlanCount,
      ruleId: PR_RULE_ID,
      column: 'plan',
      evaluationDate: '2027-03-01',
    });
    expect(Array.isArray(info)).toBe(true);
  });

  it('returns null for missing info when the input does not validate', () => {
    const request = buildRequest();
    expect(
      computeMissingInfo({
        person: request.people[0]!,
        knownThrough: 'not-a-date',
        evaluationDates: request.evaluationDates,
        selectedPlanCount: 1,
        ruleId: PR_RULE_ID,
        column: 'baseline',
        evaluationDate: '2027-03-01',
      }),
    ).toBeNull();
  });
});

describe('groupByPerson', () => {
  it('keeps the order of first appearance', () => {
    const groups = groupByPerson([
      { profileId: 'b', plannedDepartureDate: '2027-01-01', plannedReturnDate: '2027-01-05' },
      { profileId: 'a', plannedDepartureDate: '2027-02-01', plannedReturnDate: '2027-02-05' },
      { profileId: 'b', plannedDepartureDate: '2027-03-01', plannedReturnDate: '2027-03-05' },
    ]);
    expect([...groups.keys()]).toEqual(['b', 'a']);
    expect(groups.get('b')).toHaveLength(2);
  });
});
