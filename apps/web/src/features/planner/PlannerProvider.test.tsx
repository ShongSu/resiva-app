import * as React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PR_RULE_ID, type Id, type IsoDate, type MissingInfo } from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';
import { createTestServices, seedPerson, TODAY } from '../../test/appHarness';
import {
  PlannerProvider,
  usePlanComparison,
  usePlanner,
  type PlannerWorkerLike,
} from './PlannerProvider';
import { runPlanRequest, type PlanRequest, type PlannerMessage } from './plannerRunner';

/** 测试里的 Worker：记录请求，由测试决定回什么消息。 */
class FakeWorker implements PlannerWorkerLike {
  onmessage: ((event: { data: PlannerMessage }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  terminated = false;
  requests: PlanRequest[] = [];
  postMessage(request: PlanRequest) {
    this.requests.push(request);
  }
  terminate() {
    this.terminated = true;
  }
  /** 用真实的执行器算出这个请求的结果，再像 Worker 那样一条条发回。 */
  async respond(request: PlanRequest | undefined = this.requests[0]) {
    await runPlanRequest(request!, { emit: (data) => this.onmessage?.({ data }) });
  }
}

let services: StorageServices;
let momId: Id;
let dadId: Id;
let planIds: Id[];

async function addPlan(profileIds: Id[], departure: string, back: string): Promise<Id> {
  const saved = await services.planner.savePlannedTrip({
    purpose: 'Test trip',
    participants: profileIds.map((profileId) => ({
      profileId,
      plannedDepartureDate: departure,
      plannedReturnDate: back,
    })),
  });
  if (!saved.ok) throw new Error(`PLAN_FAILED ${saved.error.code}`);
  return saved.value.plannedTrip.id;
}

beforeEach(async () => {
  services = await createTestServices();
  momId = await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    prStartDate: '2020-01-01',
    coverage: true,
  });
  dadId = await seedPerson(services, {
    nickname: 'Test Dad',
    trackingStartDate: '2020-01-01',
    prStartDate: '2020-01-01',
    coverage: true,
  });
  planIds = [await addPlan([momId, dadId], '2027-02-01', '2027-02-10')];
});

afterEach(() => vi.restoreAllMocks());

function Probe({
  ids,
  dates,
  onReady,
}: {
  ids: ReadonlyArray<Id>;
  dates: ReadonlyArray<IsoDate>;
  onReady?: (api: ReturnType<typeof usePlanner>) => void;
}) {
  const api = usePlanner();
  React.useEffect(() => onReady?.(api));
  const state = usePlanComparison({ planIds: ids, evaluationDates: dates });
  const first = state.results[state.profileIds[0] as Id];
  return (
    <div>
      <span data-testid="status">{state.status}</span>
      <span data-testid="people">{state.profileIds.length}</span>
      <span data-testid="arrived">{Object.keys(state.results).length}</span>
      <span data-testid="first-date">{first?.comparison.cells[0]?.evaluationDate ?? ''}</span>
    </div>
  );
}

function setup(
  ids: ReadonlyArray<Id>,
  dates: ReadonlyArray<IsoDate>,
  createWorker: () => PlannerWorkerLike,
  onReady?: (api: ReturnType<typeof usePlanner>) => void,
) {
  const tree = (nextIds: ReadonlyArray<Id>, nextDates: ReadonlyArray<IsoDate>) => (
    <PlannerProvider
      planner={services.planner}
      facts={services.facts}
      bus={services.bus}
      today={() => TODAY}
      createWorker={createWorker}
    >
      <Probe ids={nextIds} dates={nextDates} onReady={onReady} />
    </PlannerProvider>
  );
  const view = render(tree(ids, dates));
  return {
    rerender: (nextIds: ReadonlyArray<Id>, nextDates: ReadonlyArray<IsoDate>) =>
      view.rerender(tree(nextIds, nextDates)),
  };
}

const status = () => screen.getByTestId('status').textContent;

describe('PlannerProvider with a worker', () => {
  it('shows each person as soon as the worker sends them', async () => {
    const workers: FakeWorker[] = [];
    setup(planIds, ['2027-03-01'], () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    });
    await waitFor(() => expect(workers[0]?.requests).toHaveLength(1));
    const request = workers[0]!.requests[0]!;
    expect(request.knownThrough).toBe('2026-12-21');
    expect(request.selectedPlanCount).toBe(1);
    expect(screen.getByTestId('people').textContent).toBe('2');
    expect(status()).toBe('computing');
    expect(screen.getByTestId('arrived').textContent).toBe('0');

    // 先到一个人，另一个人仍是"正在计算"。
    const first = request.people[0]!;
    const alone: PlanRequest = { ...request, people: [first] };
    await act(async () => {
      await workers[0]!.respond(alone);
    });
    await waitFor(() => expect(screen.getByTestId('arrived').textContent).toBe('1'));
    expect(status()).toBe('done');
  });

  it('terminates the old worker and builds a new one for every new request', async () => {
    const workers: FakeWorker[] = [];
    const make = () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    };
    const view = setup(planIds, ['2027-03-01'], make);
    await waitFor(() => expect(workers).toHaveLength(1));
    view.rerender(planIds, ['2027-04-01']);
    await waitFor(() => expect(workers).toHaveLength(2));
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[1]!.terminated).toBe(false);
  });

  it('shows only the last of five quick changes and ignores answers to older requests', async () => {
    const workers: FakeWorker[] = [];
    const make = () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    };
    const view = setup(planIds, ['2027-03-01'], make);
    await waitFor(() => expect(workers).toHaveLength(1));
    const staleRequest = workers[0]!.requests[0]!;
    const dates = ['2027-04-01', '2027-05-01', '2027-06-01', '2027-07-01', '2027-08-01'];
    for (const date of dates) view.rerender(planIds, [date]);
    // 中间四次在读快照期间就被后一次作废，根本不会新建 Worker；只有第一个和最后一个。
    await waitFor(() => expect(workers).toHaveLength(2));
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[1]!.requests[0]!.evaluationDates).toEqual(['2027-08-01']);

    // 旧请求的消息即使到达（例如已排队）也不显示。
    await act(async () => {
      await runPlanRequest(staleRequest, {
        emit: (data) => workers[0]!.onmessage?.({ data }),
      });
    });
    expect(screen.getByTestId('arrived').textContent).toBe('0');

    await act(async () => {
      await workers[1]!.respond();
    });
    await waitFor(() => expect(status()).toBe('done'));
    expect(screen.getByTestId('first-date').textContent).toBe('2027-08-01');
    expect(screen.getByTestId('arrived').textContent).toBe('2');
  });

  it('re-requests when plans change in storage', async () => {
    const workers: FakeWorker[] = [];
    setup(planIds, ['2027-03-01'], () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    });
    await waitFor(() => expect(workers).toHaveLength(1));
    await act(async () => {
      await addPlan([momId], '2027-06-01', '2027-06-05');
    });
    await waitFor(() => expect(workers.length).toBeGreaterThanOrEqual(2));
    expect(workers[0]!.terminated).toBe(true);
  });

  it('does not re-request when an application changes', async () => {
    const workers: FakeWorker[] = [];
    setup(planIds, ['2027-03-01'], () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    });
    await waitFor(() => expect(workers).toHaveLength(1));
    await act(async () => {
      services.bus.publish({
        kind: 'application',
        profileIds: [momId],
        occurredAt: '2026-12-22T00:00:00.000Z',
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(workers).toHaveLength(1);
    expect(workers[0]!.terminated).toBe(false);
  });

  it('shows an error and does not fall back when the worker fails after its first message', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const workers: FakeWorker[] = [];
    const make = vi.fn(() => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    });
    setup(planIds, ['2027-03-01'], make);
    await waitFor(() => expect(workers[0]?.requests).toHaveLength(1));
    const worker = workers[0]!;
    const request = worker.requests[0]!;
    const person = await new Promise<PlannerMessage>((resolve) => {
      void runPlanRequest({ ...request, people: [request.people[0]!] }, { emit: resolve });
    });
    await act(async () => {
      worker.onmessage?.({ data: person });
      worker.onerror?.({ message: 'secret 2027-02-01' });
    });
    await waitFor(() => expect(status()).toBe('error'));
    expect(error.mock.calls).toEqual([['RESIVA_ERROR PLANNER_FAILED']]);
    expect(make).toHaveBeenCalledTimes(1);
    expect(worker.terminated).toBe(true);
  });

  it('logs PLANNER_FAILED only, without message text, on a worker error mid-run', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const workers: FakeWorker[] = [];
    setup(planIds, ['2027-03-01'], () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    });
    await waitFor(() => expect(workers[0]?.requests).toHaveLength(1));
    const worker = workers[0]!;
    await act(async () => {
      worker.onmessage?.({ data: { type: 'error', requestId: worker.requests[0]!.requestId } });
    });
    await waitFor(() => expect(status()).toBe('error'));
    expect(error.mock.calls).toEqual([['RESIVA_ERROR PLANNER_FAILED']]);
    expect(worker.terminated).toBe(true);
  });
});

describe('PlannerProvider main-thread fallback', () => {
  it('computes on the main thread when the worker cannot be created', async () => {
    const make = vi.fn(() => {
      throw new Error('no worker');
    });
    setup(planIds, ['2027-03-01'], make);
    await waitFor(() => expect(status()).toBe('done'));
    expect(screen.getByTestId('arrived').textContent).toBe('2');
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('marks the planner path as main when it falls back, and as worker otherwise', async () => {
    const markSpy = vi.spyOn(performance, 'mark');
    const paths = () =>
      markSpy.mock.calls
        .filter(([name]) => name === 'resiva:planner-path')
        .map(([, options]) => (options as { detail?: string } | undefined)?.detail);
    setup(planIds, ['2027-03-01'], () => {
      throw new Error('no worker');
    });
    await waitFor(() => expect(status()).toBe('done'));
    expect(paths()).toEqual(['main']);
  });

  it('marks the planner path as worker when a worker is created', async () => {
    const markSpy = vi.spyOn(performance, 'mark');
    const workers: FakeWorker[] = [];
    setup(planIds, ['2027-03-01'], () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    });
    await waitFor(() => expect(workers[0]?.requests).toHaveLength(1));
    const details = markSpy.mock.calls
      .filter(([name]) => name === 'resiva:planner-path')
      .map(([, options]) => (options as { detail?: string } | undefined)?.detail);
    expect(details).toEqual(['worker']);
  });

  it('falls back and resends the request when the worker errors before its first message', async () => {
    const workers: FakeWorker[] = [];
    const make = vi.fn(() => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = setup(planIds, ['2027-03-01'], make);
    await waitFor(() => expect(workers[0]?.requests).toHaveLength(1));
    await act(async () => {
      workers[0]!.onerror?.({ message: 'cannot load' });
    });
    await waitFor(() => expect(status()).toBe('done'));
    expect(screen.getByTestId('arrived').textContent).toBe('2');
    expect(workers[0]!.terminated).toBe(true);
    expect(error).not.toHaveBeenCalled();

    // 之后的请求直接走主线程，不再新建 Worker。
    view.rerender(planIds, ['2027-05-01']);
    await waitFor(() => expect(screen.getByTestId('first-date').textContent).toBe('2027-05-01'));
    await waitFor(() => expect(status()).toBe('done'));
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('gives the same messages on the main thread as in the worker for the same request', async () => {
    const workers: FakeWorker[] = [];
    setup(planIds, ['2027-03-01'], () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    });
    await waitFor(() => expect(workers[0]?.requests).toHaveLength(1));
    const request = workers[0]!.requests[0]!;
    const viaWorker: PlannerMessage[] = [];
    await runPlanRequest(request, { emit: (m) => viaWorker.push(m) });
    const viaMain: PlannerMessage[] = [];
    await runPlanRequest(request, { emit: (m) => viaMain.push(m), yieldBetweenPeople: true });
    expect(viaMain).toEqual(viaWorker);
  });
});

describe('PlannerProvider missing info and plans', () => {
  it('computes missing info only when asked', async () => {
    let api: ReturnType<typeof usePlanner> | null = null;
    const workers: FakeWorker[] = [];
    setup(
      planIds,
      ['2027-03-01'],
      () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
      (value) => {
        api = value;
      },
    );
    await waitFor(() => expect(workers[0]?.requests).toHaveLength(1));
    // 请求本身没有算任何缺失信息；展开某一格时才算一次。
    let info: MissingInfo[] | null = null;
    await act(async () => {
      info = await api!.loadMissingInfo({
        planIds,
        evaluationDates: ['2027-03-01'],
        profileId: momId,
        ruleId: PR_RULE_ID,
        column: 'plan',
        evaluationDate: '2027-03-01',
      });
    });
    expect(Array.isArray(info)).toBe(true);
  });

  it('returns null for missing info of a person who is not in the selected plans', async () => {
    let api: ReturnType<typeof usePlanner> | null = null;
    setup(
      planIds,
      ['2027-03-01'],
      () => new FakeWorker(),
      (value) => {
        api = value;
      },
    );
    await waitFor(() => expect(api?.plans.loaded).toBe(true));
    let info: MissingInfo[] | null | undefined;
    await act(async () => {
      info = await api!.loadMissingInfo({
        planIds,
        evaluationDates: ['2027-03-01'],
        profileId: 'no-such-person',
        ruleId: PR_RULE_ID,
        column: 'plan',
        evaluationDate: '2027-03-01',
      });
    });
    expect(info).toBeNull();
  });

  it('stays idle with nothing selected and does not create a worker', async () => {
    const make = vi.fn(() => new FakeWorker());
    setup([], ['2027-03-01'], make);
    await waitFor(() => expect(status()).toBe('idle'));
    expect(make).not.toHaveBeenCalled();
  });

  it('throws a clear error outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe ids={[]} dates={[]} />)).toThrow('PLANNER_CONTEXT_MISSING');
  });
});
