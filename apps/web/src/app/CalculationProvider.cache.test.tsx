import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import {
  StorageFailure,
  evaluateCitizenshipResidency,
  evaluatePrResidency,
  ok,
  type DataChanged,
  type DataChangeBus,
  type HouseholdFactsRepository,
  type PersonFactsSnapshot,
} from '@resiva/domain';
import { buildSnapshot, fixtureId } from '@resiva/test-fixtures';
import {
  CalculationProvider,
  useCitizenshipEvaluation,
  usePrEvaluation,
} from './CalculationProvider';
import { suggestedCitizenshipDays } from '../lib/safetyMargin';

// 只给引擎函数加调用记录，行为不变。
vi.mock('@resiva/domain', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@resiva/domain')>();
  return {
    ...actual,
    evaluatePrResidency: vi.fn(actual.evaluatePrResidency),
    evaluateCitizenshipResidency: vi.fn(actual.evaluateCitizenshipResidency),
  };
});

/** 缓存和跨日行为。只用虚构 id、写死的日期和注入的 today。 */
const PERSON = fixtureId(1);
const DATE_A = '2026-12-20';
const DATE_B = '2026-12-10';

function snapshotWith(trips: ReadonlyArray<readonly [string, string | null]> = []) {
  return buildSnapshot({
    pr: [{ start: '2020-01-01' }],
    coverage: [{ start: '2020-01-01' }],
    trips,
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createBus() {
  const handlers = new Set<(event: DataChanged) => void>();
  const bus: DataChangeBus = {
    subscribe: (handler) => {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    publish: (event) => handlers.forEach((handler) => handler(event)),
  };
  return bus;
}

function dataChanged(kind: DataChanged['kind']): DataChanged {
  return { kind, profileIds: [PERSON], occurredAt: '2026-12-22T10:00:00.000Z' };
}

type Reader = () => Promise<unknown>;

function setup<Props, Value>(
  readers: Reader[] | Reader,
  hook: (props: Props) => Value,
  initialProps: Props,
  todayRef: { value: string } = { value: '2026-12-22' },
) {
  const queue = Array.isArray(readers) ? [...readers] : null;
  const getPersonSnapshot = vi.fn(() => {
    const next = queue ? queue.shift() : (readers as Reader);
    if (!next) throw new Error('NO_MORE_READERS');
    return next();
  });
  const facts = { getPersonSnapshot } as unknown as HouseholdFactsRepository;
  const bus = createBus();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CalculationProvider facts={facts} bus={bus} today={() => todayRef.value}>
      {children}
    </CalculationProvider>
  );
  const view = renderHook(hook, { wrapper, initialProps });
  return { ...view, getPersonSnapshot, bus, todayRef };
}

const okSnapshot =
  (snapshot: PersonFactsSnapshot = snapshotWith()) =>
  () =>
    Promise.resolve(ok(snapshot));

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.mocked(evaluatePrResidency).mockClear();
  vi.mocked(evaluateCitizenshipResidency).mockClear();
  // logErrorCode 经 console.error 输出错误代码，这里不需要看到。
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  consoleError.mockRestore();
});

describe('CalculationProvider snapshot cache', () => {
  it('reads the snapshot once when two cards start cold', async () => {
    const { result, getPersonSnapshot } = setup(
      okSnapshot(),
      ({ date }: { date: string }) => ({
        pr: usePrEvaluation(PERSON, date),
        citizenship: useCitizenshipEvaluation(PERSON, date),
      }),
      { date: DATE_A },
    );
    await waitFor(() => {
      expect(result.current.pr.computing).toBe(false);
      expect(result.current.citizenship.computing).toBe(false);
    });
    expect(getPersonSnapshot).toHaveBeenCalledTimes(1);
    expect(result.current.pr.evaluation?.ruleId).toBe('CA_PR_RESIDENCY');
    expect(result.current.citizenship.evaluation?.ruleId).toBe('CA_CITIZENSHIP_PRESENCE');
  });

  it('does not re-read snapshots when only the evaluation date changes', async () => {
    const { result, rerender, getPersonSnapshot } = setup(
      okSnapshot(),
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
    );
    await waitFor(() => expect(result.current.computing).toBe(false));
    rerender({ date: DATE_B });
    await waitFor(() => expect(result.current.evaluation?.evaluationDate).toBe(DATE_B));
    expect(getPersonSnapshot).toHaveBeenCalledTimes(1);
    expect(evaluatePrResidency).toHaveBeenCalledTimes(2);
  });

  it('serves a repeated request from the result cache without calling the engine', async () => {
    const { result, rerender } = setup(
      okSnapshot(),
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
    );
    await waitFor(() => expect(result.current.computing).toBe(false));
    rerender({ date: DATE_B });
    await waitFor(() => expect(result.current.evaluation?.evaluationDate).toBe(DATE_B));
    rerender({ date: DATE_A });
    await waitFor(() => expect(result.current.evaluation?.evaluationDate).toBe(DATE_A));
    expect(evaluatePrResidency).toHaveBeenCalledTimes(2);
  });

  it('does not let an in-flight old read write back after DataChanged', async () => {
    const oldRead = deferred<unknown>();
    const { result, rerender, bus, getPersonSnapshot } = setup(
      [
        () => oldRead.promise,
        () => Promise.reject(new StorageFailure('DATABASE_UNAVAILABLE')),
        okSnapshot(),
      ],
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
    );
    expect(getPersonSnapshot).toHaveBeenCalledTimes(1);

    // 旧读取还在途时数据变了：重新读取，这次失败。
    act(() => bus.publish(dataChanged('trip')));
    await waitFor(() => expect(result.current.errorCode).toBe('DATABASE_UNAVAILABLE'));
    expect(getPersonSnapshot).toHaveBeenCalledTimes(2);

    // 旧读取这时才回来：它的结果不能写进缓存。
    await act(async () => {
      oldRead.resolve(ok(snapshotWith([['2026-01-01', '2026-02-01']])));
      await oldRead.promise;
    });
    expect(evaluatePrResidency).toHaveBeenCalledTimes(1);

    // 换一个日期再换回来：如果旧结果被写进了缓存，回来时会直接命中，不再调用引擎。
    rerender({ date: DATE_B });
    await waitFor(() => expect(result.current.evaluation?.evaluationDate).toBe(DATE_B));
    rerender({ date: DATE_A });
    await waitFor(() => expect(result.current.evaluation?.evaluationDate).toBe(DATE_A));
    expect(evaluatePrResidency).toHaveBeenCalledTimes(3);
    // 失败的读取已经从缓存里删掉，日期 B 的那次重新读取了一次。
    expect(getPersonSnapshot).toHaveBeenCalledTimes(3);
  });

  it('retries a failed read on the next request', async () => {
    const { result, rerender, getPersonSnapshot } = setup(
      [() => Promise.reject(new StorageFailure('DATABASE_UNAVAILABLE')), okSnapshot()],
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
    );
    await waitFor(() => expect(result.current.errorCode).toBe('DATABASE_UNAVAILABLE'));
    rerender({ date: DATE_B });
    await waitFor(() => expect(result.current.evaluation?.evaluationDate).toBe(DATE_B));
    expect(getPersonSnapshot).toHaveBeenCalledTimes(2);
  });

  it('retries after a read that returns a failed result', async () => {
    const { result, rerender, getPersonSnapshot } = setup(
      [
        () => Promise.resolve({ ok: false, error: { code: 'NOT_FOUND', message: '' } }),
        okSnapshot(),
      ],
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
    );
    await waitFor(() => expect(result.current.errorCode).toBe('ENGINE_ERROR'));
    rerender({ date: DATE_B });
    await waitFor(() => expect(result.current.evaluation?.evaluationDate).toBe(DATE_B));
    expect(getPersonSnapshot).toHaveBeenCalledTimes(2);
  });

  it('drops the snapshot and results of the affected person on DataChanged', async () => {
    const { result, bus, getPersonSnapshot } = setup(
      okSnapshot(),
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
    );
    await waitFor(() => expect(result.current.computing).toBe(false));
    act(() => bus.publish(dataChanged('coverage')));
    await waitFor(() => expect(getPersonSnapshot).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(evaluatePrResidency).toHaveBeenCalledTimes(2));
  });

  it('ignores settings changes', async () => {
    const { result, bus, getPersonSnapshot } = setup(
      okSnapshot(),
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
    );
    await waitFor(() => expect(result.current.computing).toBe(false));
    act(() => bus.publish(dataChanged('settings')));
    expect(getPersonSnapshot).toHaveBeenCalledTimes(1);
    expect(evaluatePrResidency).toHaveBeenCalledTimes(1);
  });
});

describe('CalculationProvider result cache', () => {
  it('passes knownThrough = the day before today on every engine call', async () => {
    const { result } = setup(
      okSnapshot(),
      ({ date }: { date: string }) => ({
        pr: usePrEvaluation(PERSON, date),
        citizenship: useCitizenshipEvaluation(PERSON, date),
      }),
      { date: DATE_A },
    );
    await waitFor(() => expect(result.current.citizenship.computing).toBe(false));
    expect(vi.mocked(evaluatePrResidency).mock.calls[0]?.[0].knownThrough).toBe('2026-12-21');
    expect(vi.mocked(evaluateCitizenshipResidency).mock.calls[0]?.[0].knownThrough).toBe(
      '2026-12-21',
    );
  });

  it('does not call the engine when only the safety margin changes', async () => {
    const { result, rerender } = setup(
      okSnapshot(),
      ({ margin }: { margin: number }) => ({
        state: useCitizenshipEvaluation(PERSON, DATE_A),
        suggested: suggestedCitizenshipDays({ targetDays: 1095 }, margin),
      }),
      { margin: 30 },
    );
    await waitFor(() => expect(result.current.state.computing).toBe(false));
    expect(result.current.suggested).toBe(1125);
    rerender({ margin: 60 });
    expect(result.current.suggested).toBe(1155);
    expect(evaluateCitizenshipResidency).toHaveBeenCalledTimes(1);
  });

  it('recomputes after today changes and a window focus event, and drops old entries', async () => {
    const todayRef = { value: '2026-12-22' };
    const { result, getPersonSnapshot } = setup(
      okSnapshot(),
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
      todayRef,
    );
    await waitFor(() => expect(result.current.computing).toBe(false));
    expect(evaluatePrResidency).toHaveBeenCalledTimes(1);

    // 过了午夜：注入的 today 变了，窗口获得焦点时重新读取。
    todayRef.value = '2026-12-23';
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    await waitFor(() => expect(evaluatePrResidency).toHaveBeenCalledTimes(2));
    expect(vi.mocked(evaluatePrResidency).mock.calls[1]?.[0].knownThrough).toBe('2026-12-22');
    await waitFor(() => expect(result.current.computing).toBe(false));
    expect(getPersonSnapshot).toHaveBeenCalledTimes(1);

    // 今天变回去：旧 knownThrough 的条目已经清掉，所以要重新计算而不是命中缓存。
    todayRef.value = '2026-12-22';
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    await waitFor(() => expect(evaluatePrResidency).toHaveBeenCalledTimes(3));
    expect(vi.mocked(evaluatePrResidency).mock.calls[2]?.[0].knownThrough).toBe('2026-12-21');
  });

  it('keeps the cache when focus fires but the day has not changed', async () => {
    const { result } = setup(
      okSnapshot(),
      ({ date }: { date: string }) => usePrEvaluation(PERSON, date),
      { date: DATE_A },
    );
    await waitFor(() => expect(result.current.computing).toBe(false));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(evaluatePrResidency).toHaveBeenCalledTimes(1);
  });
});
