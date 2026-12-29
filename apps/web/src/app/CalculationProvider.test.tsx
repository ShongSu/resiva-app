import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import {
  StorageFailure,
  type DataChangeBus,
  type DataChangeHandler,
  type HouseholdFactsRepository,
} from '@resiva/domain';
import { buildSnapshot } from '@resiva/test-fixtures';
import { CalculationProvider, useOasResidence, usePrEvaluation } from './CalculationProvider';

// 包一层间谍：数引擎真正被调用的次数，区分"命中缓存"和"重新计算"。
const oasEngine = vi.hoisted(() => ({ calls: 0 }));
vi.mock('@resiva/domain', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@resiva/domain')>();
  return {
    ...actual,
    evaluateOasResidence: (input: Parameters<typeof actual.evaluateOasResidence>[0]) => {
      oasEngine.calls += 1;
      return actual.evaluateOasResidence(input);
    },
  };
});

/** 计算失败和读取失败分支（U1 代码审阅 R-03）。只用虚构 id 和写死的日期。 */
const bus: DataChangeBus = { subscribe: () => () => undefined } as unknown as DataChangeBus;

function setup(getPersonSnapshot: () => Promise<unknown>) {
  const facts = { getPersonSnapshot } as unknown as HouseholdFactsRepository;
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CalculationProvider facts={facts} bus={bus} today={() => '2026-12-22'}>
      {children}
    </CalculationProvider>
  );
  return renderHook(() => usePrEvaluation('person-test-1', '2026-12-20'), { wrapper });
}

describe('CalculationProvider failure branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports ENGINE_ERROR when the snapshot read returns a failed result', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result } = setup(() =>
      Promise.resolve({ ok: false, error: { code: 'NOT_FOUND', message: '' } }),
    );
    expect(result.current.computing).toBe(true);
    await waitFor(() => expect(result.current.computing).toBe(false));
    expect(result.current.errorCode).toBe('ENGINE_ERROR');
    expect(result.current.evaluation).toBeNull();
    expect(consoleError).toHaveBeenCalledWith('RESIVA_ERROR ENGINE_ERROR');
  });

  it('reports ENGINE_ERROR when the calculation itself throws', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result } = setup(() => Promise.reject(new Error('boom')));
    await waitFor(() => expect(result.current.computing).toBe(false));
    expect(result.current.errorCode).toBe('ENGINE_ERROR');
    expect(consoleError).toHaveBeenCalledWith('RESIVA_ERROR ENGINE_ERROR');
  });

  it('reports the storage failure reason when reading the snapshot fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result } = setup(() => Promise.reject(new StorageFailure('DATABASE_UNAVAILABLE')));
    await waitFor(() => expect(result.current.computing).toBe(false));
    expect(result.current.errorCode).toBe('DATABASE_UNAVAILABLE');
    expect(result.current.evaluation).toBeNull();
    expect(consoleError).toHaveBeenCalledWith('RESIVA_ERROR DATABASE_UNAVAILABLE');
  });

  it('stays in the computing state without a person', () => {
    const { result } = renderHook(() => usePrEvaluation(null, '2026-12-20'), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <CalculationProvider
          facts={{} as HouseholdFactsRepository}
          bus={bus}
          today={() => '2026-12-22'}
        >
          {children}
        </CalculationProvider>
      ),
    });
    expect(result.current.evaluation).toBeNull();
    expect(result.current.computing).toBe(true);
  });

  it('throws when used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => usePrEvaluation(null, '2026-12-20'))).toThrow(
      'CALCULATION_CONTEXT_MISSING',
    );
  });
});

/** OAS 居住年限参考统计的缓存行为（BR5.1）。虚构人物，日期写死。 */
describe('CalculationProvider OAS cache', () => {
  const snapshot = buildSnapshot({
    profile: { birthDate: '2000-01-01' },
    coverage: [{ start: '2010-01-01' }],
  });
  const personId = snapshot.profile.id;

  function setupOas() {
    oasEngine.calls = 0;
    const handlers = new Set<DataChangeHandler>();
    const realBus: DataChangeBus = {
      subscribe: (handler) => {
        handlers.add(handler);
        return () => handlers.delete(handler);
      },
      publish: (event) => handlers.forEach((handler) => handler(event)),
    };
    const getPersonSnapshot = vi.fn(() => Promise.resolve({ ok: true, value: snapshot }));
    const facts = { getPersonSnapshot } as unknown as HouseholdFactsRepository;
    let todayValue = '2026-12-22';
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <CalculationProvider facts={facts} bus={realBus} today={() => todayValue}>
        {children}
      </CalculationProvider>
    );
    const view = renderHook(({ date }: { date: string }) => useOasResidence(personId, date), {
      wrapper,
      initialProps: { date: '2026-12-20' },
    });
    return {
      ...view,
      bus: realBus,
      getPersonSnapshot,
      setToday: (value: string) => {
        todayValue = value;
        act(() => {
          window.dispatchEvent(new Event('focus'));
        });
      },
    };
  }

  it('hits the cache for the same person and evaluation date', async () => {
    const view = setupOas();
    await waitFor(() => expect(view.result.current.result?.state).toBe('computed'));
    expect(oasEngine.calls).toBe(1);
    view.rerender({ date: '2026-12-21' });
    await waitFor(() => expect(view.result.current.computing).toBe(false));
    expect(oasEngine.calls).toBe(2);
    // 回到第一个评估日期：命中缓存，引擎不再被调用。
    view.rerender({ date: '2026-12-20' });
    await waitFor(() => expect(view.result.current.computing).toBe(false));
    expect(view.result.current.result?.evaluationDate).toBe('2026-12-20');
    expect(oasEngine.calls).toBe(2);
  });

  it('recomputes after a data change event for that person', async () => {
    const view = setupOas();
    await waitFor(() => expect(view.result.current.result).not.toBeNull());
    expect(oasEngine.calls).toBe(1);
    act(() => {
      view.bus.publish({
        kind: 'coverage',
        profileIds: [personId],
        occurredAt: '2026-12-22T00:00:00.000Z',
      });
    });
    await waitFor(() => expect(oasEngine.calls).toBe(2));
    await waitFor(() => expect(view.result.current.computing).toBe(false));
    expect(view.getPersonSnapshot).toHaveBeenCalledTimes(2);
  });

  it('drops old entries when knownThrough changes', async () => {
    const view = setupOas();
    await waitFor(() => expect(view.result.current.result).not.toBeNull());
    expect(oasEngine.calls).toBe(1);
    view.setToday('2026-12-23');
    await waitFor(() => expect(oasEngine.calls).toBe(2));
    // 回到旧的今天：旧条目已经被删，所以要重新计算，而不是命中。
    view.setToday('2026-12-22');
    await waitFor(() => expect(oasEngine.calls).toBe(3));
  });

  it('ignores settings changes', async () => {
    const view = setupOas();
    await waitFor(() => expect(view.result.current.result).not.toBeNull());
    act(() => {
      view.bus.publish({
        kind: 'settings',
        profileIds: [],
        occurredAt: '2026-12-22T00:00:00.000Z',
      });
    });
    view.rerender({ date: '2026-12-20' });
    await waitFor(() => expect(view.result.current.computing).toBe(false));
    expect(oasEngine.calls).toBe(1);
    expect(view.getPersonSnapshot).toHaveBeenCalledTimes(1);
  });

  it('ignores application changes', async () => {
    const view = setupOas();
    await waitFor(() => expect(view.result.current.result).not.toBeNull());
    act(() => {
      view.bus.publish({
        kind: 'application',
        profileIds: [personId],
        occurredAt: '2026-12-22T00:00:00.000Z',
      });
    });
    view.rerender({ date: '2026-12-20' });
    await waitFor(() => expect(view.result.current.computing).toBe(false));
    expect(oasEngine.calls).toBe(1);
    expect(view.getPersonSnapshot).toHaveBeenCalledTimes(1);
  });
});
