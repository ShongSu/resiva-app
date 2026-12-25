import { expect, test, type Page } from '@playwright/test';
import { FIXTURE_FILES } from './fixtures';
import {
  arm,
  finishMark,
  instrument,
  MARK,
  openComparison,
  openPlannedTab,
  readPlannerPath,
  removeWorker,
  seed,
  setThrottle,
  THROTTLE_RATE,
} from './helpers';
import { recordMeta } from './results';

/**
 * 自检（security-design 10）：测量方式本身是否可信。
 * 1. 4 倍降速生效：同一段固定计算降速后耗时至少是不降速的 2 倍；`performance.now()` 与标记时间线一致。
 * 2. 路径标记：删掉 `window.Worker` 时规划路径标记是 `main`，不删时是 `worker`。
 * 自检失败时，测量项不运行（`perf.config.ts` 里测量项依赖自检）。
 */

test.setTimeout(900_000);

const BURN = () => {
  const start = performance.now();
  let total = 0;
  for (let index = 0; index < 12_000_000; index += 1) total += Math.sqrt(index);
  return { elapsed: performance.now() - start, total };
};

async function medianBurn(page: Page, runs: number): Promise<number> {
  const times: number[] = [];
  for (let run = 0; run < runs; run += 1) times.push((await page.evaluate(BURN)).elapsed);
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)] as number;
}

test('CPU throttling slows a fixed computation by at least 2x', async ({ page, browser }) => {
  recordMeta({
    browserName: browser.browserType().name(),
    browserVersion: browser.version(),
    repeats: Number(process.env['PERF_REPEATS'] ?? '5'),
    smoke: process.env['PERF_SMOKE'] === '1',
    only: process.env['PERF_ONLY'] ?? '',
  });
  await instrument(page.context());
  await page.goto('/');
  await setThrottle(page, 1);
  const normal = await medianBurn(page, 3);
  await setThrottle(page, THROTTLE_RATE);
  const throttled = await medianBurn(page, 3);
  await setThrottle(page, 1);
  const ratio = throttled / normal;
  recordMeta({ selfcheckThrottleRatio: Math.round(ratio * 10) / 10 });
  expect(
    ratio,
    `throttled ${Math.round(throttled)} ms vs normal ${Math.round(normal)} ms`,
  ).toBeGreaterThanOrEqual(2);

  const drift = await page.evaluate(() => {
    const before = performance.now();
    performance.mark('perf-selfcheck');
    const markTime = performance.getEntriesByName('perf-selfcheck')[0]?.startTime ?? -1;
    return Math.abs(markTime - before);
  });
  expect(drift, 'performance.now() and mark timeline differ').toBeLessThan(50);
});

async function plannerPathAfterCompare(page: Page): Promise<string | null> {
  await seed(page, FIXTURE_FILES.single);
  await openPlannedTab(page, 'Scale Person 01');
  await arm(page);
  await openComparison(page, [0]);
  await finishMark(page, MARK.compareDone);
  return readPlannerPath(page);
}

test('the planner path mark is main when window.Worker is removed', async ({ page }) => {
  await instrument(page.context());
  await removeWorker(page.context());
  const path = await plannerPathAfterCompare(page);
  recordMeta({ selfcheckPathWithoutWorker: path ?? 'none' });
  expect(path).toBe('main');
});

test('the planner path mark is worker when window.Worker is present', async ({ page }) => {
  await instrument(page.context());
  const path = await plannerPathAfterCompare(page);
  recordMeta({ selfcheckPathWithWorker: path ?? 'none' });
  expect(path).toBe('worker');
});
