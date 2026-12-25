import { afterEach, describe, expect, it, vi } from 'vitest';
import { mark, PERF_MARKS } from './perfMarks';

/** 性能标记（security-design 10）：没有 performance.mark 时什么都不做。 */
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('mark', () => {
  it('writes the fixed name, with a short detail when given', () => {
    const spy = vi.spyOn(performance, 'mark');
    mark(PERF_MARKS.overviewReady);
    mark(PERF_MARKS.plannerPath, 'main');
    expect(spy).toHaveBeenNthCalledWith(1, 'resiva:overview-ready');
    expect(spy).toHaveBeenNthCalledWith(2, 'resiva:planner-path', { detail: 'main' });
  });

  it('does nothing and does not throw when performance.mark is missing', () => {
    vi.stubGlobal('performance', {});
    expect(() => mark(PERF_MARKS.overviewReady)).not.toThrow();
    vi.stubGlobal('performance', undefined);
    expect(() => mark(PERF_MARKS.plannerPath, 'worker')).not.toThrow();
  });

  it('does not throw when performance.mark itself throws', () => {
    vi.spyOn(performance, 'mark').mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => mark(PERF_MARKS.reportPreviewReady)).not.toThrow();
  });
});
