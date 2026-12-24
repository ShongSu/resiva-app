import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { DataChangeKind, Id } from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';
import { AppContext, type AppContextValue } from '../../app/AppContext';
import { createTestServices, seedPerson } from '../../test/appHarness';
import { useCalendarData } from './useCalendarData';

/**
 * 日历数据钩子（performance-design 第 4 节）：快照和计划各读一次，按 DataChanged 的 kind 重读。
 * 钩子单独挂在只提供存储接口的 AppContext 里，不受页面上其他组件重读的影响。
 * 只用虚构人物，日期写死。
 */
afterEach(() => {
  vi.restoreAllMocks();
});

function wrapperFor(services: StorageServices) {
  const value = { services } as unknown as AppContextValue;
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
  };
}

async function setup() {
  const services = await createTestServices();
  const mom = await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2026-01-01' });
  const dad = await seedPerson(services, { nickname: 'Test Dad', trackingStartDate: '2026-01-01' });
  const snapshotSpy = vi.spyOn(services.facts, 'getPersonSnapshot');
  const plannedSpy = vi.spyOn(services.planner, 'listPlannedTrips');
  return { services, mom, dad, snapshotSpy, plannedSpy };
}

async function mount(services: StorageServices, personId: Id) {
  const view = renderHook(({ id }) => useCalendarData(id), {
    wrapper: wrapperFor(services),
    initialProps: { id: personId },
  });
  await waitFor(() => {
    expect(view.result.current.snapshot).not.toBeNull();
    expect(view.result.current.planned).not.toBeNull();
  });
  return view;
}

function publish(services: StorageServices, kind: DataChangeKind, profileIds: Id[]) {
  act(() => {
    services.bus.publish({ kind, profileIds, occurredAt: '2026-06-01T10:00:00.000Z' });
  });
}

describe('useCalendarData: loading (US4.10)', () => {
  it('reads the snapshot of the person and the plans once each on mount', async () => {
    const { services, mom, snapshotSpy, plannedSpy } = await setup();
    const { result } = await mount(services, mom);
    expect(snapshotSpy).toHaveBeenCalledTimes(1);
    expect(snapshotSpy).toHaveBeenCalledWith(mom);
    expect(plannedSpy).toHaveBeenCalledTimes(1);
    expect(result.current.snapshot?.profile.nickname).toBe('Test Mom');
    expect(result.current.planned).toEqual([]);
    expect(result.current.failed).toBe(false);
  });

  it('shows no snapshot for the new person until it is read, and does not re-read the plans on a switch', async () => {
    const { services, mom, dad, snapshotSpy, plannedSpy } = await setup();
    const view = await mount(services, mom);
    view.rerender({ id: dad });
    // 换人的这一刻，旧人的快照不能被当成新人的。
    expect(view.result.current.snapshot).toBeNull();
    await waitFor(() => expect(view.result.current.snapshot?.profile.nickname).toBe('Test Dad'));
    expect(snapshotSpy).toHaveBeenCalledTimes(2);
    expect(plannedSpy).toHaveBeenCalledTimes(1);
  });
});

describe('useCalendarData: re-reading by kind (US4.10)', () => {
  it.each(['person', 'status', 'coverage', 'trip', 'special'] as const)(
    'reads the snapshot again for a %s change that names this person, and not the plans',
    async (kind) => {
      const { services, mom, snapshotSpy, plannedSpy } = await setup();
      await mount(services, mom);
      publish(services, kind, [mom]);
      await waitFor(() => expect(snapshotSpy).toHaveBeenCalledTimes(2));
      expect(plannedSpy).toHaveBeenCalledTimes(1);
    },
  );

  it('ignores a fact change that only names another person', async () => {
    const { services, mom, dad, snapshotSpy, plannedSpy } = await setup();
    await mount(services, mom);
    publish(services, 'trip', [dad]);
    publish(services, 'status', [dad]);
    await Promise.resolve();
    expect(snapshotSpy).toHaveBeenCalledTimes(1);
    expect(plannedSpy).toHaveBeenCalledTimes(1);
  });

  it.each(['document', 'settings'] as const)(
    'does not read anything again for a %s change',
    async (kind) => {
      const { services, mom, snapshotSpy, plannedSpy } = await setup();
      await mount(services, mom);
      publish(services, kind, [mom]);
      await Promise.resolve();
      expect(snapshotSpy).toHaveBeenCalledTimes(1);
      expect(plannedSpy).toHaveBeenCalledTimes(1);
    },
  );

  it('reads only the plans again for a planned change, whoever it names', async () => {
    const { services, mom, dad, snapshotSpy, plannedSpy } = await setup();
    await mount(services, mom);
    publish(services, 'planned', [dad]);
    await waitFor(() => expect(plannedSpy).toHaveBeenCalledTimes(2));
    expect(snapshotSpy).toHaveBeenCalledTimes(1);
  });

  it.each(['restore', 'reset'] as const)('reads both again for a %s change', async (kind) => {
    const { services, mom, snapshotSpy, plannedSpy } = await setup();
    await mount(services, mom);
    publish(services, kind, []);
    await waitFor(() => {
      expect(snapshotSpy).toHaveBeenCalledTimes(2);
      expect(plannedSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('shows a trip saved after mounting, then stops listening once unmounted', async () => {
    const { services, mom, snapshotSpy } = await setup();
    const view = await mount(services, mom);
    const saved = await services.facts.saveTrip({
      participants: [{ profileId: mom, departureDate: '2026-02-01', returnDate: '2026-02-05' }],
    });
    expect(saved.ok).toBe(true);
    await waitFor(() => expect(view.result.current.snapshot?.participations).toHaveLength(1));
    view.unmount();
    const before = snapshotSpy.mock.calls.length;
    publish(services, 'trip', [mom]);
    await Promise.resolve();
    expect(snapshotSpy.mock.calls.length).toBe(before);
  });
});

describe('useCalendarData: failures (US4.10)', () => {
  it('logs only the error code and reports failure when the snapshot read is refused, then recovers on retry', async () => {
    const { services, mom, snapshotSpy } = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    snapshotSpy.mockResolvedValueOnce({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Test Mom secret detail' },
    } as never);
    const view = renderHook(() => useCalendarData(mom), { wrapper: wrapperFor(services) });
    await waitFor(() => expect(view.result.current.failed).toBe(true));
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR CALENDAR_FAILED']]);
    act(() => view.result.current.retry());
    expect(view.result.current.failed).toBe(false);
    await waitFor(() => expect(view.result.current.snapshot).not.toBeNull());
    expect(view.result.current.failed).toBe(false);
  });

  it('reports failure when the snapshot read throws', async () => {
    const { services, mom, snapshotSpy } = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    snapshotSpy.mockRejectedValueOnce(new Error('boom Test Mom'));
    const view = renderHook(() => useCalendarData(mom), { wrapper: wrapperFor(services) });
    await waitFor(() => expect(view.result.current.failed).toBe(true));
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR CALENDAR_FAILED']]);
    expect(view.result.current.snapshot).toBeNull();
  });

  it('reports failure when the plan read throws, and retry reads again', async () => {
    const { services, mom, plannedSpy } = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    plannedSpy.mockRejectedValueOnce(new Error('boom'));
    const view = renderHook(() => useCalendarData(mom), { wrapper: wrapperFor(services) });
    await waitFor(() => expect(view.result.current.failed).toBe(true));
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR CALENDAR_FAILED']]);
    act(() => view.result.current.retry());
    await waitFor(() => expect(view.result.current.planned).toEqual([]));
    expect(view.result.current.failed).toBe(false);
  });
});
