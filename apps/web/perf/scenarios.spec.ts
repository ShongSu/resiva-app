import { expect, test, type Page } from '@playwright/test';
import { selectedKeys } from './catalog';
import {
  FIXTURE_FILES,
  IMPORT_CSV_FILE,
  IMPORT_ERRORS_CSV_FILE,
  CHECKED_NICKNAMES,
  PERF_TODAY,
} from './fixtures';
import {
  arm,
  attempt,
  Collector,
  daysBeforeToday,
  fillDate,
  finishCond,
  finishMark,
  goHome,
  instrument,
  markSinceNavigation,
  MARK,
  maxClickDurationSince,
  maxLongTaskSince,
  confirmRestore,
  openRestorePreview,
  openComparison,
  openPlannedTab,
  openSection,
  openTripsFor,
  pageNow,
  readPlannerPath,
  REPEATS,
  removeWorker,
  resetAll,
  seed,
  settle,
  settleOverview,
  setEvaluationDates,
  setThrottle,
  THROTTLE_RATE,
  waitMarkAfter,
} from './helpers';
import { shiftIso } from '@resiva/test-fixtures';
import { median } from './judge';

/**
 * 发布前性能实测的场景（tech-stack-decisions 第 1 节，NFR6.33）：按夹具分组，每组导入一次备份，
 * 再降速 4 倍逐项测量，每项重复 `PERF_REPEATS` 次（默认 5）。判定在 `report.ts` 里按 `judge.ts` 做。
 *
 * 一项没测出来（页面元素找不到、等待超时）时，只把那一项记为"没有测出来"并写明原因，不影响同组后面的项。
 * `PERF_ONLY` 只运行列出的编号（快速模式）。
 */

const SELECTED = selectedKeys(process.env['PERF_ONLY']);
const wants = (...keys: string[]) => keys.some((key) => SELECTED.has(key));
const FAMILY_PEOPLE = 20;
const ONE = 'Scale Person 01';
const TRIPS5_ROWS = 1500;
const LONG_WAIT = 600_000;

/** 运行一段：这一段涉及的键都没被选中时跳过。 */
async function section(
  collector: Collector,
  keys: ReadonlyArray<string>,
  body: () => Promise<void>,
): Promise<void> {
  if (!wants(...keys)) return;
  await attempt(collector, keys, body);
}

/** 装计时器，按需删掉 Worker，导入夹具，回到总览，开 4 倍降速。 */
async function prepare(page: Page, file: string, options: { keepWorker?: boolean } = {}) {
  await instrument(page.context());
  if (!options.keepWorker) await removeWorker(page.context());
  await seed(page, file);
  await goHome(page);
  await setThrottle(page, THROTTLE_RATE);
}

/** 暂时关掉降速做不计时的准备工作。 */
async function unthrottled(page: Page, body: () => Promise<void>): Promise<void> {
  await setThrottle(page, 1);
  try {
    await body();
  } finally {
    await setThrottle(page, THROTTLE_RATE);
  }
}

/** 重复测量用的互不相同的计算日期（今天往前数，从 `from` 天起每次多一天）。 */
function calcDates(from: number): string[] {
  return Array.from({ length: REPEATS }, (_unused, index) => daysBeforeToday(from + index));
}

async function rowCount(page: Page, testId: string): Promise<number> {
  return page.getByTestId(testId).count();
}

// ── 单人 ────────────────────────────────────────────────────────────────────

const SINGLE_KEYS = ['NFR6.1', 'NFR6.6', 'NFR6.7', 'NFR6.16', 'NFR6.19', 'NFR6.25', 'NFR6.31'];

if (wants(...SINGLE_KEYS)) {
  test('single person fixture', async ({ page }) => {
    test.setTimeout(3_600_000);
    const c = new Collector();
    await prepare(page, FIXTURE_FILES.single);

    await section(c, ['NFR6.1'], async () => {
      await openSection(page, 'overview');
      await settleOverview(page);
      for (const date of calcDates(2)) {
        await arm(page);
        await fillDate(page, 'calculation-date', date);
        c.add('NFR6.1', await finishMark(page, MARK.overviewReady, { pick: 'first' }));
        await settleOverview(page);
      }
      c.note('NFR6.1', '同时重新计算 PR 和入籍两条规则，取第一张卡片出现的时间');
    });

    await section(c, ['NFR6.6', 'NFR6.7'], async () => {
      await openSection(page, 'overview');
      await settleOverview(page);
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'family');
        await expect(page.getByTestId('person-list-link').first()).toBeVisible();
        await arm(page);
        await page.getByTestId('person-list-link').first().click();
        c.add('NFR6.6', await finishMark(page, MARK.personDetailReady, { pick: 'first' }));
        if (wants('NFR6.7')) {
          await arm(page, { kind: 'present', selector: '[data-testid="delete-summary"]' });
          await page.getByTestId('manage-delete-button').click();
          c.add('NFR6.7', await finishCond(page));
          await page.getByTestId('delete-cancel-button').click();
          await expect(page.getByTestId('delete-dialog')).toBeHidden();
        }
      }
    });

    await section(c, ['NFR6.16'], async () => {
      await openSection(page, 'overview');
      const summary = page.locator('[data-testid^="pr-explanation-"][data-testid$="-summary"]');
      await summary.first().click();
      const rows = page.getByTestId('panel-counted-row');
      await expect(page.getByTestId('explanation-body').first()).toBeVisible();
      const collapsed = await rows.count();
      const toggle = page.getByTestId('panel-counted-toggle');
      if ((await toggle.count()) === 0) {
        throw new Error('PERF_NO_SHOW_ALL: the counted ranges have no "show all" toggle');
      }
      // 先试一次（不计时），记下展开后的行数，计时时等行数到达这个值。
      await toggle.click();
      await expect(rows).not.toHaveCount(collapsed);
      await page.waitForTimeout(500);
      const expanded = await rows.count();
      await toggle.click();
      await expect(rows).toHaveCount(collapsed);
      for (let run = 0; run < REPEATS; run += 1) {
        await arm(page, {
          kind: 'countEq',
          selector: '[data-testid="panel-counted-row"]',
          n: expanded,
        });
        await toggle.click();
        c.add('NFR6.16', await finishCond(page));
        await toggle.click();
        await expect(rows).toHaveCount(collapsed);
      }
      c.note(
        'NFR6.16',
        `展开后 ${expanded} 行（收起时 ${collapsed} 行）；夹具的计入区间不到 500 段`,
      );
    });

    await section(c, ['NFR6.19'], async () => {
      await openSection(page, 'overview');
      await openPlannedTab(page, ONE);
      await openComparison(page, [0]);
      await expect(page.getByTestId('plan-computing')).toHaveCount(0, { timeout: 600_000 });
      for (let run = 0; run < REPEATS; run += 1) {
        await arm(page);
        await fillDate(page, 'evaluation-date-0', shiftIso(PERF_TODAY, 90 + run * 7));
        const elapsed = await finishMark(page, MARK.compareDone);
        c.add('NFR6.19', elapsed, await readPlannerPath(page));
      }
      c.note('NFR6.19', '对比表含两条规则的最早达标日期和最晚返回日期');
    });

    await section(c, ['NFR6.25'], async () => {
      await openSection(page, 'overview');
      await openTripsFor(page, ONE);
      await page.getByTestId('trips-tab-calendar').click();
      await expect(page.getByTestId('calendar-grid')).toBeVisible();
      await settle(page);
      for (let run = 0; run < REPEATS; run += 1) {
        await arm(page);
        await page.getByTestId('calendar-next-month').click();
        c.add('NFR6.25', await finishMark(page, MARK.calendarGridUpdated));
        await settle(page, 500);
      }
    });

    await section(c, ['NFR6.31'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'overview');
        await settleOverview(page);
        await arm(page);
        await openSection(page, 'reports');
        c.add('NFR6.31', await finishMark(page, MARK.reportPreviewReady));
      }
      c.note('NFR6.31', '从点导航进入报告页算起（当前人员自动选中）');
    });
  });
}

// ── 出行页基准 ──────────────────────────────────────────────────────────────

const TRIPS_KEYS = ['NFR6.9', 'NFR6.10:filter', 'NFR6.10:search', 'NFR6.13'];

if (wants(...TRIPS_KEYS)) {
  test('trips page fixture (5 people, 1,500 participations)', async ({ page }) => {
    test.setTimeout(3_600_000);
    const c = new Collector();
    await prepare(page, FIXTURE_FILES.trips5);

    await section(c, ['NFR6.9'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'overview');
        await settleOverview(page);
        await arm(page);
        await openSection(page, 'trips');
        c.add('NFR6.9', await finishMark(page, MARK.tripsListReady, { pick: 'first' }));
      }
      c.note('NFR6.9', '默认视图（当前人员的列表）');
    });

    await section(c, ['NFR6.10:filter', 'NFR6.13'], async () => {
      await openTripsFor(page, ONE);
      const filter = page.getByTestId('trip-filter-person-select');
      await filter.selectOption({ label: ONE });
      await expect(page.getByTestId('trip-list-row').first()).toBeVisible();
      const own = await rowCount(page, 'trip-list-row');
      // 先试一次（不计时），确认"全部人"的行数是 1,500。
      await filter.selectOption('all');
      await expect(page.getByTestId('trip-list-row')).toHaveCount(TRIPS5_ROWS, {
        timeout: 120_000,
      });
      await filter.selectOption({ label: ONE });
      await expect(page.getByTestId('trip-list-row')).toHaveCount(own);
      for (let run = 0; run < REPEATS; run += 1) {
        await arm(page, {
          kind: 'countEq',
          selector: '[data-testid="trip-list-row"]',
          n: TRIPS5_ROWS,
        });
        await filter.selectOption('all');
        const elapsed = await finishCond(page);
        c.add('NFR6.10:filter', elapsed);
        c.add('NFR6.13', elapsed);
        await filter.selectOption({ label: ONE });
        await expect(page.getByTestId('trip-list-row')).toHaveCount(own);
      }
      c.note('NFR6.10:filter', `从一个人（${own} 行）到全部人`);
      c.note('NFR6.13', '全部人的列表出现（1,500 条参与记录）所用的时间');
    });

    await section(c, ['NFR6.10:search'], async () => {
      await page.getByTestId('trip-filter-person-select').selectOption('all');
      await expect(page.getByTestId('trip-list-row').first()).toBeVisible();
      await expect(page.getByTestId('trip-list-row')).toHaveCount(TRIPS5_ROWS, {
        timeout: 120_000,
      });
      const all = TRIPS5_ROWS;
      const search = page.getByTestId('trip-search-input');
      // 先试一次（不计时），记下搜索后的行数，计时时等行数到达这个值。
      await search.fill('1');
      await expect(page.getByTestId('trip-list-row')).not.toHaveCount(all);
      await page.waitForTimeout(500);
      const matched = await rowCount(page, 'trip-list-row');
      await search.fill('');
      await expect(page.getByTestId('trip-list-row')).toHaveCount(all);
      for (let run = 0; run < REPEATS; run += 1) {
        await arm(page, { kind: 'countEq', selector: '[data-testid="trip-list-row"]', n: matched });
        await search.fill('1');
        c.add('NFR6.10:search', await finishCond(page));
        await search.fill('');
        await expect(page.getByTestId('trip-list-row')).toHaveCount(all);
      }
      c.note('NFR6.10:search', `在 ${all} 行里输入一个字符，剩 ${matched} 行`);
    });
  });
}

// ── 家庭基准 ────────────────────────────────────────────────────────────────

const FAMILY_KEYS = [
  'NFR6.2',
  'NFR6.14',
  'NFR6.15',
  'NFR6.17',
  'NFR6.27',
  'NFR6.28',
  'NFR6.29:restore',
  'NFR6.29:reset',
  'NFR6.30',
];

if (wants(...FAMILY_KEYS)) {
  test('family fixture (20 people)', async ({ page }) => {
    test.setTimeout(7_200_000);
    const c = new Collector();
    await prepare(page, FIXTURE_FILES.family);

    await section(c, ['NFR6.2'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await page.goto('/');
        c.add('NFR6.2', await markSinceNavigation(page, MARK.overviewReady, FAMILY_PEOPLE * 2));
      }
      c.note('NFR6.2', '从导航开始到 20 个人的 40 张卡片都出现');
    });

    await section(c, ['NFR6.14'], async () => {
      await goHome(page);
      await settleOverview(page);
      for (const date of calcDates(20)) {
        await arm(page);
        await fillDate(page, 'calculation-date', date);
        c.add(
          'NFR6.14',
          await finishMark(page, MARK.overviewReady, { count: FAMILY_PEOPLE * 2, pick: 'last' }),
        );
      }
    });

    await section(c, ['NFR6.15'], async () => {
      await goHome(page);
      await settleOverview(page);
      for (const date of calcDates(40)) {
        await arm(page);
        await fillDate(page, 'calculation-date', date);
        c.add('NFR6.15', await finishMark(page, MARK.overviewReady, { pick: 'first' }));
        await settleOverview(page);
      }
    });

    await section(c, ['NFR6.17'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'family');
        await expect(page.getByTestId('person-list-link').first()).toBeVisible();
        await arm(page, { kind: 'present', selector: '[data-testid="document-reminders"]' });
        await openSection(page, 'overview');
        c.add('NFR6.17', await finishCond(page));
      }
    });

    await section(c, ['NFR6.27'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'settings');
        await page.getByTestId('backup-export-button').click();
        await expect(page.getByTestId('backup-export-dialog')).toBeVisible();
        await arm(page, { kind: 'present', selector: '[data-testid="backup-export-done"]' });
        await page.getByTestId('backup-export-confirm-button').click();
        c.add('NFR6.27', await finishCond(page));
        await page.getByTestId('backup-export-close-button').click();
        await expect(page.getByTestId('backup-export-dialog')).toBeHidden();
      }
      c.note('NFR6.27', '计时到"备份已导出"出现；下载由页面触发');
    });

    await section(c, ['NFR6.30'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'overview');
        await expect(page.getByTestId('overview-page')).toBeVisible();
        await openSection(page, 'reports');
        await expect(page.getByTestId('csv-count')).toBeVisible();
        await expect(page.getByTestId('csv-export-button')).toBeEnabled();
        await arm(page, { kind: 'present', selector: '[data-testid="csv-exported"]' });
        await page.getByTestId('csv-export-button').click();
        c.add('NFR6.30', await finishCond(page));
      }
    });

    // 这一段最后：每轮重置后要重新导入夹具，最后一轮之后数据是空的。
    await section(c, ['NFR6.28', 'NFR6.29:restore', 'NFR6.29:reset'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'settings');
        await page.getByTestId('backup-restore-button').click();
        await expect(page.getByTestId('restore-dialog')).toBeVisible();
        await arm(page);
        await page.getByTestId('restore-file-input').setInputFiles(FIXTURE_FILES.family);
        c.add('NFR6.28', await finishMark(page, MARK.restorePreviewReady));
        await arm(page, { kind: 'present', selector: '[data-testid="restore-done-notice"]' });
        await page.getByTestId('restore-confirm-button').click();
        c.add('NFR6.29:restore', await finishCond(page));
        await page.getByTestId('restore-done-notice-dismiss-button').click();

        await openSection(page, 'settings');
        await page.getByTestId('privacy-reset-button').click();
        await expect(page.getByTestId('reset-dialog')).toBeVisible();
        await page.getByTestId('reset-confirm-input').fill('RESET');
        await arm(page, { kind: 'present', selector: '[data-testid="onboarding-language-step"]' });
        await page.getByTestId('reset-confirm-button').click();
        c.add('NFR6.29:reset', await finishCond(page));

        if (run < REPEATS - 1) {
          await unthrottled(page, async () => {
            await seed(page, FIXTURE_FILES.family);
            await goHome(page);
          });
        }
      }
      c.note('NFR6.29:restore', '在已有完整家庭数据上恢复（含恢复前的恢复点），最坏情况');
      c.note('NFR6.29:reset', '在完整家庭数据上重置');
    });
  });
}

// ── 计划基准 ────────────────────────────────────────────────────────────────

const PLAN_MAIN_KEYS = [
  'NFR6.18:first',
  'NFR6.18:all',
  'NFR6.20:longtask',
  'NFR6.20:response',
  'NFR6.22',
];
const PLAN_WORKER_KEYS = ['NFR6.18:worker-first', 'NFR6.18:worker-all'];

/** 打开计划标签，勾选第一条计划并对比，评估日期设成三个，等第一次算完。 */
async function openComparisonWithThreeDates(page: Page): Promise<void> {
  await openSection(page, 'overview');
  await openPlannedTab(page, ONE);
  await openComparison(page, [0]);
  await setEvaluationDates(page, [
    shiftIso(PERF_TODAY, 60),
    shiftIso(PERF_TODAY, 200),
    shiftIso(PERF_TODAY, 400),
  ]);
  await expect(page.getByTestId('plan-compare-panel')).toBeVisible();
  await expect(page.getByTestId('plan-computing')).toHaveCount(0, { timeout: 600_000 });
}

async function compareRepeats(
  page: Page,
  c: Collector,
  keys: { first: string; all: string },
  start: number,
): Promise<void> {
  await openComparisonWithThreeDates(page);
  for (let run = 0; run < REPEATS; run += 1) {
    await arm(page);
    await fillDate(page, 'evaluation-date-0', shiftIso(PERF_TODAY, start + run * 3));
    const first = await finishMark(page, MARK.compareFirstPerson, { pick: 'first' });
    const all = await finishMark(page, MARK.compareDone);
    const path = await readPlannerPath(page);
    c.add(keys.first, first, path);
    c.add(keys.all, all, path);
  }
}

if (wants(...PLAN_MAIN_KEYS)) {
  test('plan fixture, main thread fallback (judged path)', async ({ page }) => {
    test.setTimeout(7_200_000);
    const c = new Collector();
    await prepare(page, FIXTURE_FILES.plan);

    await section(c, ['NFR6.22'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'overview');
        await settleOverview(page);
        await openTripsFor(page, ONE);
        await expect(page.getByTestId('trips-actual-tab')).toBeVisible();
        await arm(page, { kind: 'countAtLeast', selector: '[data-testid="planned-row"]', n: 1 });
        await page.getByTestId('trips-tab-planned').click();
        c.add('NFR6.22', await finishCond(page));
      }
      c.note('NFR6.22', '计时到第一条计划行出现');
    });

    await section(c, ['NFR6.18:first', 'NFR6.18:all'], async () => {
      await compareRepeats(page, c, { first: 'NFR6.18:first', all: 'NFR6.18:all' }, 70);
      c.note('NFR6.18:first', '勾选 1 条计划（20 人参加），3 个评估日期，改第一个评估日期');
    });

    await section(c, ['NFR6.20:longtask', 'NFR6.20:response'], async () => {
      await openComparisonWithThreeDates(page);
      for (let run = 0; run < REPEATS; run += 1) {
        await arm(page);
        await fillDate(page, 'evaluation-date-0', shiftIso(PERF_TODAY, 120 + run * 3));
        // 重新计算进行中，点另一条计划的勾选框，看页面的反应。
        const clickedAt = await pageNow(page);
        await page.getByTestId('planned-row').nth(5).getByTestId('planned-select-checkbox').click();
        await waitMarkAfter(page, MARK.compareDone, clickedAt);
        const path = await readPlannerPath(page);
        c.add('NFR6.20:longtask', await maxLongTaskSince(page), path);
        c.add('NFR6.20:response', await maxClickDurationSince(page, clickedAt), path);
        // 取消勾选，回到一条计划。
        const undoneAt = await pageNow(page);
        await page.getByTestId('planned-row').nth(5).getByTestId('planned-select-checkbox').click();
        await waitMarkAfter(page, MARK.compareDone, undoneAt);
      }
      c.note('NFR6.20:longtask', '没有长任务时记为 0');
      c.note('NFR6.20:response', '事件耗时记录只含超过 16 ms 的事件，没有记录时按 16 ms 计');
    });
  });
}

if (wants(...PLAN_WORKER_KEYS)) {
  test('plan fixture, worker path (reference only)', async ({ page }) => {
    test.setTimeout(7_200_000);
    const c = new Collector();
    await prepare(page, FIXTURE_FILES.plan, { keepWorker: true });
    await section(c, PLAN_WORKER_KEYS, async () => {
      await compareRepeats(
        page,
        c,
        { first: 'NFR6.18:worker-first', all: 'NFR6.18:worker-all' },
        100,
      );
      c.note('NFR6.18:worker-first', 'Worker 没有降速，只作参考');
    });
  });
}

// ── 导入基准 ────────────────────────────────────────────────────────────────

const IMPORT_KEYS = ['NFR6.23', 'NFR6.24', 'NFR6.26'];

/** 打开出行页的导入对话框，选好文件，等预览出现（不计时）。 */
async function openImport(page: Page, file: string): Promise<void> {
  await openTripsFor(page, ONE);
  await page.getByTestId('trips-import-button').click();
  await expect(page.getByTestId('import-dialog')).toBeVisible();
  await page.getByTestId('import-file-input').setInputFiles(file);
  await expect(page.getByTestId('import-preview')).toBeVisible({ timeout: 600_000 });
}

async function closeImport(page: Page): Promise<void> {
  const dialog = page.getByTestId('import-dialog');
  if (await dialog.isVisible()) await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

if (wants(...IMPORT_KEYS)) {
  test('import fixture (20 people, 5,000-row CSV)', async ({ page }) => {
    test.setTimeout(7_200_000);
    const c = new Collector();
    await prepare(page, FIXTURE_FILES['import-base']);

    await section(c, ['NFR6.23'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openTripsFor(page, ONE);
        await page.getByTestId('trips-import-button').click();
        await expect(page.getByTestId('import-dialog')).toBeVisible();
        await arm(page);
        await page.getByTestId('import-file-input').setInputFiles(IMPORT_CSV_FILE);
        c.add('NFR6.23', await finishMark(page, MARK.importPreviewReady));
        await page.getByTestId('import-cancel-button').click();
        await closeImport(page);
      }
    });

    await section(c, ['NFR6.26'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openImport(page, IMPORT_ERRORS_CSV_FILE);
        const before = await rowCount(page, 'import-preview-row');
        const buttonText =
          (await page.getByTestId('import-section-errors-show-all').textContent()) ?? '';
        const total = Number((/\d[\d,]*/.exec(buttonText)?.[0] ?? '').replace(/,/g, ''));
        if (!Number.isInteger(total) || total <= before) {
          throw new Error(`PERF_NO_ERROR_ROWS: cannot read the error count from "${buttonText}"`);
        }
        await arm(page, {
          kind: 'countEq',
          selector: '[data-testid="import-preview-row"]',
          n: total,
        });
        await page.getByTestId('import-section-errors-show-all').click();
        c.add('NFR6.26', await finishCond(page));
        c.note('NFR6.26', `展开前 ${before} 行`);
        await closeImport(page);
      }
    });

    // 导入写入后数据变了，所以每轮之间重置并重新导入夹具。这一段最后。
    await section(c, ['NFR6.24'], async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openImport(page, IMPORT_CSV_FILE);
        await expect(page.getByTestId('import-confirm-button')).toBeEnabled();
        await arm(page, { kind: 'present', selector: '[data-testid="import-result"]' });
        await page.getByTestId('import-confirm-button').click();
        c.add('NFR6.24', await finishCond(page));
        await page.getByTestId('import-done-button').click();
        if (run < REPEATS - 1) {
          await unthrottled(page, async () => {
            await resetAll(page);
            await seed(page, FIXTURE_FILES['import-base']);
            await goHome(page);
          });
        }
      }
      c.note('NFR6.24', '5,000 行写入加导入前恢复点，每轮前重置并重新导入夹具');
    });
  });
}

// ── 申请基准 ────────────────────────────────────────────────────────────────

const APPS_OVERHEAD_KEYS = ['NFR8.1:base', 'NFR8.1:apps'];
const APPS_LIMIT_KEYS = ['NFR8.2'];
const APP_LIMIT_ROWS = 50;

if (wants(...APPS_OVERHEAD_KEYS)) {
  test('applications overhead on the overview (paired, same run)', async ({ page }) => {
    test.setTimeout(7_200_000);
    const c = new Collector();
    await prepare(page, FIXTURE_FILES.family);

    await section(c, APPS_OVERHEAD_KEYS, async () => {
      // 同一次运行里交替恢复两份家庭数据（20 人），各自测打开总览到 40 张结果卡片出现。
      const measure = async (file: string, key: string, applicationCards: number) => {
        await unthrottled(page, async () => {
          await openRestorePreview(page, file);
          await confirmRestore(page);
        });
        await page.goto('/');
        c.add(key, await markSinceNavigation(page, MARK.overviewReady, FAMILY_PEOPLE * 2));
        // 核对数据确实是这一份：有申请的数据里每个人都有一张申请卡片。
        await expect(page.getByTestId('application-card-list')).toHaveCount(applicationCards, {
          timeout: LONG_WAIT,
        });
      };
      for (let run = 0; run < REPEATS; run += 1) {
        await measure(FIXTURE_FILES.family, 'NFR8.1:base', 0);
        await measure(FIXTURE_FILES['family-apps'], 'NFR8.1:apps', FAMILY_PEOPLE);
      }
      const base = median(c.samples('NFR8.1:base'));
      const withApps = median(c.samples('NFR8.1:apps'));
      if (base !== null && withApps !== null) {
        c.note(
          'NFR8.1:apps',
          `基线 ${Math.round(base)} ms，有申请 ${Math.round(withApps)} ms：慢 ${(((withApps - base) / base) * 100).toFixed(1)}%，多 ${Math.round(withApps - base)} ms`,
        );
      }
      c.note('NFR8.1:base', '从导航开始到 40 张结果卡片都出现；每次测量前不降速地恢复对应数据');
      c.note('NFR8.1:apps', '申请卡片在结果卡片之后读取数据，核对它们都已出现，但不计入时间');
    });
  });
}

if (wants(...APPS_LIMIT_KEYS)) {
  test('applications section at the limit (50 applications x 40 steps)', async ({ page }) => {
    test.setTimeout(3_600_000);
    const c = new Collector();
    await prepare(page, FIXTURE_FILES['apps-limit']);

    await section(c, APPS_LIMIT_KEYS, async () => {
      for (let run = 0; run < REPEATS; run += 1) {
        await openSection(page, 'family');
        await expect(page.getByTestId('person-list-link').first()).toBeVisible();
        await arm(page, {
          kind: 'countEq',
          selector: '[data-testid="application-list-item"]',
          n: APP_LIMIT_ROWS,
        });
        await page.getByTestId('person-list-link').first().click();
        c.add('NFR8.2', await finishCond(page));
      }
      c.note('NFR8.2', '从点人员到"申请"分组里 50 个申请都出现（4 倍降速）');
    });
  });
}

// ── 正确性核对 ──────────────────────────────────────────────────────────────

/** 总览上三个人的结果文字（状态和天数）。 */
async function readResults(page: Page): Promise<Record<string, string>> {
  await goHome(page);
  const out: Record<string, string> = {};
  for (const name of CHECKED_NICKNAMES) {
    const region = page.getByRole('region', { name: `Results for ${name}` });
    await expect(region.getByTestId('card-status')).toHaveCount(2, { timeout: 600_000 });
    await expect(region.getByTestId('card-skeleton')).toHaveCount(0);
    const texts = [
      ...(await region.getByTestId('card-status').allTextContents()),
      ...(await region.getByTestId('days-count').allTextContents()),
    ];
    out[name] = texts.map((text) => text.replace(/\s+/g, ' ').trim()).join(' | ');
  }
  return out;
}

if (wants('NFR7.1')) {
  test('scale results match the small equivalent data', async ({ page }) => {
    test.setTimeout(3_600_000);
    const c = new Collector();
    await instrument(page.context());
    await section(c, ['NFR7.1'], async () => {
      await seed(page, FIXTURE_FILES.family);
      const full = await readResults(page);
      await resetAll(page);
      await seed(page, FIXTURE_FILES.trimmed);
      const small = await readResults(page);
      const differences = CHECKED_NICKNAMES.filter((name) => full[name] !== small[name]);
      c.setCheck(
        'NFR7.1',
        differences.length === 0,
        differences.length === 0
          ? `${CHECKED_NICKNAMES.length} 个人的状态和天数与小规模数据完全相同（小规模数据只含 5 年窗口前后的出行）`
          : `不一致：${differences.map((name) => `${name}：${full[name]} ≠ ${small[name]}`).join('；')}`,
      );
    });
  });
}
