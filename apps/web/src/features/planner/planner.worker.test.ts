import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPlannerPersonA, PLANNER_KNOWN_THROUGH } from '@resiva/test-fixtures';
import type { PlanRequest, PlannerMessage } from './plannerRunner';

afterEach(() => vi.restoreAllMocks());

describe('planner.worker', () => {
  it('only forwards the request to the runner and posts its messages back', async () => {
    const posted: PlannerMessage[] = [];
    const spy = vi.spyOn(self, 'postMessage').mockImplementation(((message: PlannerMessage) => {
      posted.push(message);
    }) as typeof self.postMessage);
    await import('./planner.worker');
    const fixture = buildPlannerPersonA();
    const request: PlanRequest = {
      requestId: 3,
      people: [{ snapshot: fixture.snapshots[0]!, planned: fixture.plans[0]!.participants }],
      knownThrough: PLANNER_KNOWN_THROUGH,
      evaluationDates: ['2026-12-01'],
      selectedPlanCount: 1,
    };
    const handler = (self as unknown as { onmessage: (event: { data: PlanRequest }) => void })
      .onmessage;
    expect(typeof handler).toBe('function');
    handler({ data: request });
    await vi.waitFor(() =>
      expect(posted.map((message) => message.type)).toEqual(['person', 'done']),
    );
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
