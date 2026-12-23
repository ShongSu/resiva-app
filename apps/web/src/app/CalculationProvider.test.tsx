import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { StorageFailure, type DataChangeBus, type HouseholdFactsRepository } from '@resiva/domain';
import { CalculationProvider, usePrEvaluation } from './CalculationProvider';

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
