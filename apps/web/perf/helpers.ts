import { expect, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import { shiftIso } from '@resiva/test-fixtures';
import { PERF_TODAY } from './fixtures';
import type { PlannerPath } from './judge';
import { recordResult, type RawResult } from './results';

/** 性能标记名（与 `apps/web/src/lib/perfMarks.ts` 一致；这里不引用应用代码，只在页面里按名字读）。 */
export const MARK = {
  overviewReady: 'resiva:overview-ready',
  tripsListReady: 'resiva:trips-list-ready',
  personDetailReady: 'resiva:person-detail-ready',
  compareFirstPerson: 'resiva:compare-first-person',
  compareDone: 'resiva:compare-done',
  plannerPath: 'resiva:planner-path',
  importPreviewReady: 'resiva:import-preview-ready',
  restorePreviewReady: 'resiva:restore-preview-ready',
  reportPreviewReady: 'resiva:report-preview-ready',
  calendarGridUpdated: 'resiva:calendar-grid-updated',
} as const;

export const THROTTLE_RATE = 4;
export const REPEATS = Number(process.env['PERF_REPEATS'] ?? '5');
export const IS_SMOKE = process.env['PERF_SMOKE'] === '1';
const LONG_TIMEOUT = 600_000;

interface PerfWindow {
  __t0?: number;
  __tDone?: number;
  __armed?: boolean;
  __watch?: MutationObserver;
  __longTasks: Array<{ start: number; duration: number }>;
  __eventTimings: Array<{ name: string; start: number; duration: number }>;
}

/** 页面里要等的条件（只用选择器，不用函数，因为页面有 CSP，不能 eval）。 */
export type Cond =
  | { kind: 'present'; selector: string }
  | { kind: 'countNot'; selector: string; n: number }
  | { kind: 'countEq'; selector: string; n: number }
  | { kind: 'countAtLeast'; selector: string; n: number }
  | { kind: 'textNot'; selector: string; text: string };

// ── 页面里的计时器 ──────────────────────────────────────────────────────────

/**
 * 在每个页面里装三样东西：用户操作事件的时间戳（点击、输入、选文件的第一个事件）、
 * 长任务记录、事件耗时记录。要在第一次导航之前调用。
 */
export async function instrument(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const w = window as unknown as PerfWindow;
    w.__longTasks = [];
    w.__eventTimings = [];
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          w.__longTasks.push({ start: entry.startTime, duration: entry.duration });
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      // 浏览器不支持长任务时，长任务项记为没有测出来。
    }
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          w.__eventTimings.push({
            name: entry.name,
            start: entry.startTime,
            duration: entry.duration,
          });
        }
      }).observe({
        type: 'event',
        durationThreshold: 16,
        buffered: true,
      } as PerformanceObserverInit);
    } catch {
      // 浏览器不支持事件耗时时，响应项记为没有测出来。
    }
    const stamp = () => {
      if (w.__armed) {
        w.__t0 = performance.now();
        w.__armed = false;
      }
    };
    for (const type of ['pointerdown', 'click', 'input', 'change']) {
      document.addEventListener(type, stamp, true);
    }
  });
}

/** 删掉 `window.Worker`：规划走主线程退回路径（security-design 10 的判定路径）。 */
export async function removeWorker(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    delete (window as unknown as { Worker?: unknown }).Worker;
  });
}

const sessions = new WeakMap<Page, CDPSession>();

/** CPU 降速（`Emulation.setCPUThrottlingRate`），1 表示不降速。只作用在页面主线程。 */
export async function setThrottle(page: Page, rate: number): Promise<void> {
  let session = sessions.get(page);
  if (!session) {
    session = await page.context().newCDPSession(page);
    sessions.set(page, session);
  }
  await session.send('Emulation.setCPUThrottlingRate', { rate });
}

/**
 * 准备计时：清掉上一次的时间戳，下一个用户操作事件的时间成为 t0。
 * 给了条件时，在 t0 之后条件第一次成立的时刻就是终点；条件在操作之前已经成立时抛错（测量无效）。
 */
export async function arm(page: Page, cond?: Cond): Promise<void> {
  const alreadyTrue = await page.evaluate((c) => {
    const w = window as unknown as PerfWindow;
    w.__watch?.disconnect();
    w.__t0 = undefined;
    w.__tDone = undefined;
    w.__armed = true;
    if (!c) return false;
    const holds = (): boolean => {
      const nodes = Array.from(document.querySelectorAll(c.selector));
      if (c.kind === 'present') return nodes.length > 0;
      if (c.kind === 'countNot') return nodes.length !== c.n;
      if (c.kind === 'countEq') return nodes.length === c.n;
      if (c.kind === 'countAtLeast') return nodes.length >= c.n;
      return nodes.length > 0 && nodes[0]?.textContent !== c.text;
    };
    const watcher = new MutationObserver(() => {
      if (w.__t0 !== undefined && w.__tDone === undefined && holds()) {
        w.__tDone = performance.now();
        watcher.disconnect();
      }
    });
    watcher.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    w.__watch = watcher;
    return holds();
  }, cond);
  if (alreadyTrue) throw new Error(`PERF_COND_ALREADY_TRUE: ${JSON.stringify(cond)}`);
}

async function readT0(page: Page): Promise<number> {
  const t0 = await page.evaluate(() => (window as unknown as PerfWindow).__t0);
  if (t0 === undefined) throw new Error('PERF_NO_T0: the action fired no click or input event');
  return t0;
}

/** 等 `arm` 给的条件成立，返回从操作到成立的毫秒数。 */
export async function finishCond(page: Page, timeout = LONG_TIMEOUT): Promise<number> {
  await page.waitForFunction(
    () => (window as unknown as PerfWindow).__tDone !== undefined,
    undefined,
    { timeout },
  );
  const t0 = await readT0(page);
  const done = await page.evaluate(() => (window as unknown as PerfWindow).__tDone as number);
  return done - t0;
}

/**
 * 等操作之后出现至少 `count` 个名为 `name` 的标记，返回第 `count` 个标记（`pick: 'last'`）
 * 或第 1 个标记（`pick: 'first'`）距操作的毫秒数。
 */
export async function finishMark(
  page: Page,
  name: string,
  options: { count?: number; pick?: 'first' | 'last'; timeout?: number } = {},
): Promise<number> {
  const count = options.count ?? 1;
  await page.waitForFunction(
    ([markName, needed]) => {
      const t0 = (window as unknown as PerfWindow).__t0;
      if (t0 === undefined) return false;
      return (
        performance.getEntriesByName(markName as string).filter((e) => e.startTime >= t0).length >=
        (needed as number)
      );
    },
    [name, count] as const,
    { timeout: options.timeout ?? LONG_TIMEOUT },
  );
  const t0 = await readT0(page);
  const times = await page.evaluate(
    ([markName, from]) =>
      performance
        .getEntriesByName(markName as string)
        .filter((e) => e.startTime >= (from as number))
        .map((e) => e.startTime)
        .sort((a, b) => a - b),
    [name, t0] as const,
  );
  const at = options.pick === 'first' ? 0 : count - 1;
  return (times[at] as number) - t0;
}

/** 等页面时间线上 `since` 之后出现名为 `name` 的标记。 */
export async function waitMarkAfter(
  page: Page,
  name: string,
  since: number,
  timeout = LONG_TIMEOUT,
): Promise<void> {
  await page.waitForFunction(
    ([markName, from]) =>
      performance
        .getEntriesByName(markName as string)
        .some((entry) => entry.startTime >= (from as number)),
    [name, since] as const,
    { timeout },
  );
}

/** 页面加载类的项：从导航开始（时间线原点）算到第 `count` 个标记。 */
export async function markSinceNavigation(
  page: Page,
  name: string,
  count = 1,
  timeout = LONG_TIMEOUT,
): Promise<number> {
  await page.waitForFunction(
    ([markName, needed]) =>
      performance.getEntriesByName(markName as string).length >= (needed as number),
    [name, count] as const,
    { timeout },
  );
  const times = await page.evaluate(
    (markName) =>
      performance
        .getEntriesByName(markName)
        .map((e) => e.startTime)
        .sort((a, b) => a - b),
    name,
  );
  return times[count - 1] as number;
}

/** 操作之后最后一次规划路径标记的取值（没有则 null）。 */
export async function readPlannerPath(page: Page): Promise<PlannerPath | null> {
  const t0 = await readT0(page);
  return page.evaluate(
    ([markName, from]) => {
      const entries = performance
        .getEntriesByName(markName as string)
        .filter((e) => e.startTime >= (from as number)) as PerformanceMark[];
      const last = entries[entries.length - 1];
      return last && (last.detail === 'main' || last.detail === 'worker')
        ? (last.detail as PlannerPath)
        : null;
    },
    [MARK.plannerPath, t0] as const,
  );
}

/** 操作之后（到现在）最长的一次长任务毫秒数；没有长任务为 0。 */
export async function maxLongTaskSince(page: Page): Promise<number> {
  const t0 = await readT0(page);
  return page.evaluate((from) => {
    const w = window as unknown as PerfWindow;
    return w.__longTasks
      .filter((task) => task.start >= from)
      .reduce((max, task) => Math.max(max, task.duration), 0);
  }, t0);
}

/** 操作之后 click 事件最长的耗时；事件耗时记录只含超过 16 ms 的事件，没有记录时返回 16。 */
export async function maxClickDurationSince(page: Page, since: number): Promise<number> {
  return page.evaluate((from) => {
    const w = window as unknown as PerfWindow;
    return w.__eventTimings
      .filter((event) => event.name === 'click' && event.start >= from)
      .reduce((max, event) => Math.max(max, event.duration), 16);
  }, since);
}

export async function pageNow(page: Page): Promise<number> {
  return page.evaluate(() => performance.now());
}

// ── 页面操作 ────────────────────────────────────────────────────────────────

export type Section = 'overview' | 'family' | 'trips' | 'reports' | 'settings';

export async function openSection(page: Page, key: Section): Promise<void> {
  await page.getByTestId(`nav-${key}-link`).click();
}

export async function fillDate(page: Page, testId: string, value: string): Promise<void> {
  await page.getByTestId(`${testId}-input`).fill(value);
}

/** 等总览的结果卡片都算完（没有骨架占位），再停一小会儿，避免上一次的标记混进下一次计时。 */
export async function settleOverview(page: Page): Promise<void> {
  await expect(page.getByTestId('card-status').first()).toBeVisible({ timeout: LONG_TIMEOUT });
  await expect(page.getByTestId('card-skeleton')).toHaveCount(0, { timeout: LONG_TIMEOUT });
  await page.waitForTimeout(500);
}

/** 停一小会儿，让页面上还在路上的更新和标记先出完。 */
export async function settle(page: Page, ms = 1000): Promise<void> {
  await page.waitForTimeout(ms);
}

/** 回到总览首页并等它出现（每个测量开始前的统一起点）。 */
export async function goHome(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('overview-page')).toBeVisible({ timeout: LONG_TIMEOUT });
}

/** 走完引导，建一个人（Test Mom），到达总览。恢复备份需要先有一个已完成引导的应用。 */
export async function onboard(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('onboarding-language-en-CA-button').click();
  await page.getByTestId('onboarding-privacy-continue-button').click();
  await page.getByTestId('onboarding-person-nickname-input').fill('Test Mom');
  await fillDate(page, 'onboarding-person-tracking-start', '2019-01-01');
  await fillDate(page, 'onboarding-person-pr-start', '2019-01-01');
  await page.getByTestId('onboarding-coverage-checkbox').click();
  await page.getByTestId('onboarding-person-submit-button').click();
  await expect(page.getByTestId('overview-page')).toBeVisible({ timeout: LONG_TIMEOUT });
}

/** 打开设置页的恢复对话框并选好文件，等到预览出现（不计时）。预览里有损坏行时抛错：夹具有问题。 */
export async function openRestorePreview(page: Page, file: string): Promise<void> {
  await openSection(page, 'settings');
  await page.getByTestId('backup-restore-button').click();
  await expect(page.getByTestId('restore-dialog')).toBeVisible();
  await page.getByTestId('restore-file-input').setInputFiles(file);
  await expect(page.getByTestId('restore-preview')).toBeVisible({ timeout: LONG_TIMEOUT });
  if ((await page.getByTestId('restore-corrupt-note').count()) > 0) {
    throw new Error('PERF_FIXTURE_CORRUPT: the restore preview reports corrupt rows');
  }
}

/** 确认恢复，等恢复完成的提示出现并关掉它（不计时）。 */
export async function confirmRestore(page: Page): Promise<void> {
  await page.getByTestId('restore-confirm-button').click();
  await expect(page.getByTestId('restore-done-notice')).toBeVisible({ timeout: LONG_TIMEOUT });
  await page.getByTestId('restore-done-notice-dismiss-button').click();
  await expect(page.getByTestId('restore-done-notice')).toBeHidden();
}

/** 引导加恢复：测量组开始前用备份文件把应用带到夹具状态（不计时，不降速）。 */
export async function seed(page: Page, file: string): Promise<void> {
  await onboard(page);
  await openRestorePreview(page, file);
  await confirmRestore(page);
}

/** 设置页：重置所有数据，等回到引导（不计时）。 */
export async function resetAll(page: Page): Promise<void> {
  await openSection(page, 'settings');
  await page.getByTestId('privacy-reset-button').click();
  await expect(page.getByTestId('reset-dialog')).toBeVisible();
  await page.getByTestId('reset-confirm-input').fill('RESET');
  await page.getByTestId('reset-confirm-button').click();
  await expect(page.getByTestId('onboarding-language-step')).toBeVisible({ timeout: LONG_TIMEOUT });
}

/** 打开出行页，把当前人员切到指定昵称。 */
export async function openTripsFor(page: Page, nickname: string): Promise<void> {
  await openSection(page, 'trips');
  await page.getByTestId('person-switcher-select').selectOption({ label: nickname });
}

/** 打开出行页的"计划"标签（当前人员切到指定昵称）。 */
export async function openPlannedTab(page: Page, nickname: string): Promise<void> {
  await openTripsFor(page, nickname);
  await page.getByTestId('trips-tab-planned').click();
  await expect(page.getByTestId('trips-planned-tab')).toBeVisible();
}

/** 在"计划"标签里勾选指定的几行，点"对比"，等对比面板出现。 */
export async function openComparison(page: Page, rowIndexes: ReadonlyArray<number>): Promise<void> {
  for (const index of rowIndexes) {
    await page.getByTestId('planned-row').nth(index).getByTestId('planned-select-checkbox').click();
  }
  await page.getByTestId('planned-compare-button').click();
  await expect(page.getByTestId('plan-compare-panel')).toBeVisible();
}

/** 把对比面板的评估日期设成给定的几个（先加到足够的个数，再逐个填）。 */
export async function setEvaluationDates(page: Page, dates: ReadonlyArray<string>): Promise<void> {
  const inputs = page.locator('[data-testid^="evaluation-date-"][data-testid$="-input"]');
  while ((await inputs.count()) < dates.length) {
    await page.getByTestId('evaluation-date-add').click();
  }
  for (const [index, date] of dates.entries()) {
    await fillDate(page, `evaluation-date-${index}`, date);
  }
}

/** 从 `base` 起每次加 `step` 天的一串互不相同的日期（重复测量避免命中计算缓存）。 */
export function distinctDates(base: string, count: number, step = 1): string[] {
  return Array.from({ length: count }, (_unused, index) => shiftIso(base, index * step));
}

/** 今天往前数的日期（总览的计算日期不能晚于今天以外的限制时用）。 */
export function daysBeforeToday(days: number): string {
  return shiftIso(PERF_TODAY, -days);
}

// ── 结果收集 ────────────────────────────────────────────────────────────────

interface Accumulator {
  samples: number[];
  paths: Array<PlannerPath | null>;
  notes: string[];
}

/** 一组测量的收集器：各条目的样本逐个加进来，最后统一写入原始结果。 */
export class Collector {
  private readonly items = new Map<string, Accumulator>();
  private readonly checks = new Map<string, { ok: boolean; detail: string }>();

  private get(key: string): Accumulator {
    let item = this.items.get(key);
    if (!item) {
      item = { samples: [], paths: [], notes: [] };
      this.items.set(key, item);
    }
    return item;
  }

  /** 这个键目前收集到的样本（毫秒）。 */
  samples(key: string): number[] {
    return [...(this.items.get(key)?.samples ?? [])];
  }

  add(key: string, sample: number, path?: PlannerPath | null): void {
    const item = this.get(key);
    item.samples.push(sample);
    if (path !== undefined) item.paths.push(path);
  }

  setCheck(key: string, ok: boolean, detail: string): void {
    this.checks.set(key, { ok, detail });
  }

  note(key: string, text: string): void {
    const item = this.get(key);
    if (!item.notes.includes(text)) item.notes.push(text);
  }

  /** 把这些键的结果写入原始结果；有错误时没有样本的键记为没测出来，已有样本的保留并注明。 */
  flush(keys: ReadonlyArray<string>, error?: string): void {
    for (const key of keys) {
      const item = this.items.get(key);
      // 这一段没有为这个键测过任何东西（例如快速模式只选了同一段里的另一项）：不写结果。
      if (!item && !error && !this.checks.has(key)) continue;
      const result: RawResult = {
        key,
        samples: item?.samples ?? [],
        paths: item?.paths ?? [],
        note: [
          ...(item?.notes ?? []),
          ...(error && item && item.samples.length > 0
            ? [`只测到 ${item.samples.length} 次：${error}`]
            : []),
        ].join('；'),
        ...(error && (!item || item.samples.length === 0) && !this.checks.has(key)
          ? { error }
          : {}),
        ...(this.checks.has(key) ? { check: this.checks.get(key) } : {}),
      };
      recordResult(result);
    }
  }
}

/** 运行一个测量组里的一段：出错时把这段涉及的键记为没测出来，不影响后面的段。 */
export async function attempt(
  collector: Collector,
  keys: ReadonlyArray<string>,
  body: () => Promise<void>,
): Promise<void> {
  try {
    await body();
    collector.flush(keys);
  } catch (caught) {
    const message = (caught instanceof Error ? caught.message : String(caught))
      .split('\n')[0]
      ?.slice(0, 300);
    collector.flush(keys, message ?? 'error');
  }
}
