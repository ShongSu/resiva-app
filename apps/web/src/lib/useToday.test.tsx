import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { TODAY_POLL_INTERVAL_MS, useToday } from './useToday';

/** 只假装间隔计时器；不假装 setTimeout、Promise 和 queueMicrotask（NFR 设计审阅）。 */
let current: string;
const source = () => current;

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
}

beforeEach(() => {
  current = '2026-12-22';
  setVisibility('visible');
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
});

afterEach(() => {
  vi.useRealTimers();
  // 还原成 jsdom 自带的取值。
  delete (document as unknown as Record<string, unknown>)['visibilityState'];
});

describe('useToday', () => {
  it('starts from the injected today()', () => {
    const { result } = renderHook(() => useToday(source));
    expect(result.current).toBe('2026-12-22');
  });

  it('picks up a new day on the 60-second poll', () => {
    const { result } = renderHook(() => useToday(source));
    current = '2026-12-23';
    act(() => {
      vi.advanceTimersByTime(TODAY_POLL_INTERVAL_MS - 1);
    });
    expect(result.current).toBe('2026-12-22');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('2026-12-23');
  });

  it('re-reads on window focus and pageshow', () => {
    const { result } = renderHook(() => useToday(source));
    current = '2026-12-23';
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current).toBe('2026-12-23');
    current = '2026-12-24';
    act(() => {
      window.dispatchEvent(new Event('pageshow'));
    });
    expect(result.current).toBe('2026-12-24');
  });

  it('does not poll while the page is hidden, and re-reads when it becomes visible', () => {
    const { result } = renderHook(() => useToday(source));
    setVisibility('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    current = '2026-12-23';
    act(() => {
      vi.advanceTimersByTime(TODAY_POLL_INTERVAL_MS * 3);
    });
    expect(result.current).toBe('2026-12-22');

    setVisibility('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe('2026-12-23');
    // 重新可见后轮询恢复。
    current = '2026-12-24';
    act(() => {
      vi.advanceTimersByTime(TODAY_POLL_INTERVAL_MS);
    });
    expect(result.current).toBe('2026-12-24');
  });

  it('starts without polling when the page is already hidden', () => {
    setVisibility('hidden');
    const { result } = renderHook(() => useToday(source));
    current = '2026-12-23';
    act(() => {
      vi.advanceTimersByTime(TODAY_POLL_INTERVAL_MS * 2);
    });
    expect(result.current).toBe('2026-12-22');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the timer and the listeners on unmount', () => {
    const { result, unmount } = renderHook(() => useToday(source));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    current = '2026-12-23';
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(result.current).toBe('2026-12-22');
  });

  it('throws without a source and without AppContext', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useToday())).toThrow('APP_CONTEXT_MISSING');
    consoleError.mockRestore();
  });
});
