import { describe, expect, it } from 'vitest';
import {
  exceedsDeviationLimit,
  judgeAgainstTarget,
  judgeOverhead,
  judgeU5All,
  median,
  paginationDecision,
  pathsValid,
} from '../../apps/web/perf/judge';

describe('median', () => {
  it('takes the middle of an odd count, the mean of the middle two of an even count', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('judgeAgainstTarget', () => {
  it('passes at or under the target', () => {
    expect(judgeAgainstTarget(250, 250)).toBe('pass');
    expect(judgeAgainstTarget(10, 250)).toBe('pass');
  });

  it('records a known deviation under 20% over, and a failure from 20% over', () => {
    expect(judgeAgainstTarget(299, 250)).toBe('known-deviation');
    expect(judgeAgainstTarget(300, 250)).toBe('fail');
    expect(exceedsDeviationLimit(300, 250)).toBe(true);
    expect(exceedsDeviationLimit(299, 250)).toBe(false);
    expect(exceedsDeviationLimit(null, 250)).toBe(false);
  });

  it('is unmeasured without a median', () => {
    expect(judgeAgainstTarget(null, 250)).toBe('unmeasured');
  });
});

describe('judgeOverhead', () => {
  it('passes within 1.2 times and 150 ms extra', () => {
    // 正好 1.2 倍，多 100 ms。
    expect(judgeOverhead(600, 500)).toBe('pass');
    // 正好多 150 ms，1.15 倍。
    expect(judgeOverhead(1150, 1000)).toBe('pass');
    // 1.05 倍，多 100 ms。
    expect(judgeOverhead(2000, 1900)).toBe('pass');
  });

  it('fails over 1.2 times or over 150 ms extra', () => {
    // 超过 1.2 倍（多出的部分在 150 ms 以内）。
    expect(judgeOverhead(100, 50)).toBe('fail');
    // 1.2 倍以内，但多 160 ms。
    expect(judgeOverhead(1160, 1000)).toBe('fail');
    // 两个条件都不满足。
    expect(judgeOverhead(1201, 1000)).toBe('fail');
    expect(judgeOverhead(1300, 1100)).toBe('fail');
  });

  it('is unmeasured without both medians', () => {
    expect(judgeOverhead(null, 100)).toBe('unmeasured');
    expect(judgeOverhead(100, null)).toBe('unmeasured');
  });
});

describe('judgeU5All', () => {
  it('passes within 1 second', () => {
    expect(judgeU5All(1000, 900)).toBe('pass');
  });

  it('is a known deviation from 1 to 2.5 seconds when the first person appears within 300 ms', () => {
    expect(judgeU5All(1800, 300)).toBe('known-deviation');
    expect(judgeU5All(2500, 120)).toBe('known-deviation');
  });

  it('fails between 1 and 2.5 seconds when the first person is slower than 300 ms', () => {
    expect(judgeU5All(1800, 301)).toBe('fail');
    expect(judgeU5All(1800, null)).toBe('fail');
  });

  it('fails over 2.5 seconds', () => {
    expect(judgeU5All(2501, 100)).toBe('fail');
  });
});

describe('pathsValid', () => {
  it('needs every sample on the expected path', () => {
    expect(pathsValid('main', ['main', 'main'])).toBe(true);
    expect(pathsValid('main', ['main', 'worker'])).toBe(false);
    expect(pathsValid('main', ['main', null])).toBe(false);
    expect(pathsValid('main', [])).toBe(false);
  });
});

describe('paginationDecision', () => {
  it('needs no pagination when the list items pass and the planned tab passes', () => {
    const result = paginationDecision({
      open: 'pass',
      filter: 'pass',
      search: 'pass',
      plannedTab: 'pass',
    });
    expect(result.needed).toBe(false);
    expect(result.text).toContain('不需要分页');
  });

  it('needs pagination when a list item misses its target', () => {
    expect(
      paginationDecision({ open: 'pass', filter: 'fail', search: 'pass', plannedTab: 'pass' })
        .needed,
    ).toBe(true);
    expect(
      paginationDecision({
        open: 'known-deviation',
        filter: 'pass',
        search: 'pass',
        plannedTab: 'pass',
      }).needed,
    ).toBe(true);
  });

  it('follows the same decision for the planned tab', () => {
    expect(
      paginationDecision({ open: 'pass', filter: 'pass', search: 'pass', plannedTab: 'fail' })
        .needed,
    ).toBe(true);
  });

  it('gives no conclusion when something was not measured', () => {
    const result = paginationDecision({
      open: 'pass',
      filter: 'unmeasured',
      search: 'pass',
      plannedTab: 'pass',
    });
    expect(result.needed).toBe(false);
    expect(result.text).toContain('没有测出来');
  });
});
