import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import {
  completeOnboarding,
  DAD,
  expect,
  expectNoHorizontalScroll,
  expectNoSeriousA11yIssues,
  expectTouchTargets,
  fillDate,
  FUTURE_PLAN,
  IMPORT_EXISTING_DAD_TRIP,
  IMPORT_EXISTING_MOM_TRIP,
  MOM,
  openSection,
  saveTripInOpenDialog,
  test,
  waitForServiceWorker,
} from './fixtures';

/**
 * 导入 CSV 和日历（US3.9、US4.10；PRD T-14）：下载模板；导入规格 T2 的十行文件（预览、确认、结果）；
 * 出行列表和总览更新；日历显示导入的出行和计划；断网下导入和看日历。
 * 只用虚构人物和写死的日期（今天固定为 2026-12-21）；网络和 CSP 检查由夹具对每个用例自动执行
 * （文件里的昵称、日期和备注都在 SENSITIVE_VALUES 里）。这里再做 axe 扫描，
 * 并在两个视口（360 px 和 1280 px）下断言没有横向滚动、触摸目标不小于 44×44 px。
 */

const T2_FILE = fileURLToPath(new URL('./data/import-t2.csv', import.meta.url));

/** 在家庭页添加 Test Dad，保存后进入他的详情页。 */
async function addDad(page: Page): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('family-add-person-button').click();
  await expect(page.getByTestId('person-new')).toBeVisible();
  await page.getByTestId('person-form-nickname-input').fill(DAD.nickname);
  await fillDate(page, 'person-form-tracking-start', DAD.trackingStart);
  await page.getByTestId('person-form-save-button').click();
  await expect(page.getByTestId('person-detail')).toBeVisible();
}

/** 打开出行页并把当前人员切到指定的人。 */
async function openTripsFor(page: Page, name: string): Promise<void> {
  await openSection(page, 'trips');
  await page.getByTestId('person-switcher-select').selectOption({ label: name });
}

/** 为一个人录入一次已有出行（导入时用来制造"重复"和"重叠"）。 */
async function addExistingTrip(
  page: Page,
  name: string,
  trip: { departure: string; returnDate: string },
): Promise<void> {
  await openTripsFor(page, name);
  await page.getByTestId('trips-add-button').click();
  await saveTripInOpenDialog(page, trip);
}

/** 建立 Test Mom 和 Test Dad，各录入一次已有出行。 */
async function setUpFamily(page: Page): Promise<void> {
  await completeOnboarding(page);
  await addDad(page);
  await addExistingTrip(page, DAD.nickname, {
    departure: IMPORT_EXISTING_DAD_TRIP.departure,
    returnDate: IMPORT_EXISTING_DAD_TRIP.returnDate,
  });
  await addExistingTrip(page, MOM.nickname, {
    departure: IMPORT_EXISTING_MOM_TRIP.departure,
    returnDate: IMPORT_EXISTING_MOM_TRIP.returnDate,
  });
}

/** 打开导入对话框，选 T2 文件，等预览出现。 */
async function openPreview(page: Page): Promise<void> {
  await openTripsFor(page, MOM.nickname);
  await page.getByTestId('trips-import-button').click();
  await expect(page.getByTestId('import-dialog')).toBeVisible();
  await page.getByTestId('import-file-input').setInputFiles(T2_FILE);
  await expect(page.getByTestId('import-preview')).toBeVisible();
}

/** 确认导入，等结果，点"完成"关闭对话框。 */
async function confirmImport(page: Page): Promise<void> {
  await page.getByTestId('import-confirm-button').click();
  await expect(page.getByTestId('import-result')).toBeVisible();
  await expect(page.getByTestId('import-result-summary')).toHaveText(
    'Imported 5 trips. Rows skipped: 4.',
  );
  await page.getByTestId('import-done-button').click();
  await expect(page.getByTestId('import-dialog')).toBeHidden();
  await expect(page.getByTestId('trips-import-button')).toBeFocused();
}

/** 预览里的数量和四块的标题、行号都与规格 T2 一致。 */
async function expectT2Preview(page: Page): Promise<void> {
  await expect(page.getByTestId('import-ready')).toHaveText('6 rows can be imported, 4 skipped');
  await expect(page.getByTestId('import-trip-count')).toHaveText(
    '5 trips will be imported, 1 of them shared',
  );
  await expect(page.getByTestId('import-section-valid-title')).toHaveText('Valid rows (6)');
  await expect(page.getByTestId('import-section-errors-title')).toHaveText('Rows with errors (2)');
  await expect(page.getByTestId('import-section-duplicates-title')).toHaveText('Repeated row (1)');
  await expect(page.getByTestId('import-section-conflicts-title')).toHaveText(
    'Overlapping row (1)',
  );
  const rowsOf = (section: string) =>
    page.getByTestId(`import-section-${section}`).getByTestId('import-preview-row');
  await expect(rowsOf('valid')).toHaveCount(6);
  await expect(rowsOf('errors').nth(0)).toContainText('Row 8');
  await expect(rowsOf('errors').nth(1)).toContainText('Row 9');
  await expect(rowsOf('duplicates')).toContainText('Row 10');
  await expect(rowsOf('conflicts')).toContainText('Row 11');
  await expect(page.getByTestId('import-confirm-button')).toHaveText('Import 6 valid rows');
}

/** 添加一条只有 Test Mom 的计划，保存后回到出行页。 */
async function addMomPlan(page: Page): Promise<void> {
  await openTripsFor(page, MOM.nickname);
  await page.getByTestId('trips-tab-planned').click();
  await expect(page.getByTestId('trips-planned-tab')).toBeVisible();
  await page.getByTestId('planned-add-button').click();
  const dialog = page.getByTestId('planned-form-dialog');
  await expect(dialog).toBeVisible();
  await fillDate(page, 'planned-form-departure', FUTURE_PLAN.departure);
  await fillDate(page, 'planned-form-return', FUTURE_PLAN.returnDate);
  await page.getByTestId('planned-form-save-button').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('planned-row')).toHaveCount(1);
}

/** 日历翻到指定月份：先"回到本月"（2026 年 12 月），再按月前进或后退。 */
async function goToMonth(page: Page, monthsFromNow: number, title: string): Promise<void> {
  await page.getByTestId('calendar-this-month').click();
  const button = page.getByTestId(
    monthsFromNow < 0 ? 'calendar-prev-month' : 'calendar-next-month',
  );
  for (let index = 0; index < Math.abs(monthsFromNow); index += 1) await button.click();
  await expect(page.getByTestId('calendar-month-title')).toHaveText(title);
}

test.describe('import and calendar', () => {
  test('the template downloads as a UTF-8 file with the seven columns', async ({ page }) => {
    await completeOnboarding(page);
    await openSection(page, 'trips');
    await page.getByTestId('trips-import-button').click();
    const dialog = page.getByTestId('import-dialog');
    await expect(dialog).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'import dialog, choose a file');
    await expectNoHorizontalScroll(page, 'import dialog, choose a file');
    await expectTouchTargets(page, '[data-testid="import-dialog"]', 'import dialog, choose a file');

    const download = page.waitForEvent('download');
    await page.getByTestId('import-template-button').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('resiva-trips-template.csv');
    const path = await file.path();
    const text = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
    expect(text.split(/\r?\n/)[0]).toBe(
      'person,departure_date,return_date,destinations,purpose,notes,status',
    );
    // 文件开头是 UTF-8 的 BOM（EF BB BF），Excel 才能正确显示。
    const bytes = await readFile(path);
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  test('the T2 file is previewed and imported, and the trip list and overview update', async ({
    page,
  }) => {
    await setUpFamily(page);

    // 导入前记下总览上 Test Mom 的居住天数。
    await openSection(page, 'overview');
    await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
    const days = page
      .getByRole('region', { name: `Results for ${MOM.nickname}` })
      .locator('[data-testid^="pr-card-"]')
      .getByTestId('days-count');
    await expect(days).toContainText('/ 730');
    const before = await days.textContent();

    await openPreview(page);
    await expectT2Preview(page);
    await expectNoSeriousA11yIssues(page, 'import preview');
    await expectNoHorizontalScroll(page, 'import preview');
    await expectTouchTargets(page, '[data-testid="import-dialog"]', 'import preview');
    await confirmImport(page);

    // 出行列表：全部家人，Mom 和 Dad 各 4 次（共享出行各占一行）。
    await page.getByTestId('trip-filter-person-select').selectOption('all');
    await expect(page.getByTestId('trip-list-row')).toHaveCount(8);

    // 刷新后还在（本地存储）。
    await page.reload();
    await openTripsFor(page, MOM.nickname);
    await page.getByTestId('trip-filter-person-select').selectOption('all');
    await expect(page.getByTestId('trip-list-row')).toHaveCount(8);

    // 总览：Test Mom 的居住天数变了。
    await openSection(page, 'overview');
    await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
    await expect(days).toContainText('/ 730');
    await expect(days).not.toHaveText(before ?? '');
  });

  test('the calendar shows the imported trips and a plan', async ({ page }) => {
    await setUpFamily(page);
    await openPreview(page);
    await confirmImport(page);
    await addMomPlan(page);

    await openTripsFor(page, MOM.nickname);
    await page.getByTestId('trips-tab-calendar').click();
    await expect(page.getByTestId('trips-calendar-tab')).toBeVisible();
    await expect(page.getByTestId('calendar-month-title')).toHaveText('December 2026');
    await expectNoSeriousA11yIssues(page, 'calendar, current month');
    await expectNoHorizontalScroll(page, 'calendar, current month');
    await expectTouchTargets(page, '[data-testid="trips-calendar-tab"]', 'calendar, current month');

    // 2026 年 5 月：Test Mom 导入的 5 月 1 日至 5 日出行，中间三天整天在国外。
    await goToMonth(page, -7, 'May 2026');
    const day = (date: string) => page.getByTestId(`calendar-day-${date}`);
    await expect(day('2026-05-01')).toHaveAttribute('data-state', 'in-canada');
    await expect(day('2026-05-03')).toHaveAttribute('data-state', 'full-day-abroad');
    await expect(day('2026-05-03')).toHaveAttribute('aria-label', /Away all day/);
    await expect(day('2026-05-10')).toHaveAttribute('data-state', 'in-canada');
    await expect(page.getByTestId('calendar-summary-counts')).toContainText('away all day 3');
    await expectNoSeriousA11yIssues(page, 'calendar, May 2026');
    await expectNoHorizontalScroll(page, 'calendar, May 2026');
    await expectTouchTargets(page, '[data-testid="trips-calendar-tab"]', 'calendar, May 2026');

    // 2026 年 1 月：共享出行 2025-12-20 至 2026-01-05 里的一天，打开详情再用 Esc 关闭，焦点回到那一天。
    await goToMonth(page, -11, 'January 2026');
    await expect(day('2026-01-02')).toHaveAttribute('data-state', 'full-day-abroad');
    await day('2026-01-02').click();
    const detail = page.getByTestId('calendar-detail');
    await expect(detail).toBeVisible();
    await expect(page.getByTestId('calendar-detail-trips')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'calendar day detail');
    await expectTouchTargets(page, '[data-testid="calendar-detail"]', 'calendar day detail');
    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();
    await expect(day('2026-01-02')).toBeFocused();

    // 2027 年 3 月：Test Mom 的计划（2027-03-01 至 2027-03-20）。
    await goToMonth(page, 3, 'March 2027');
    await expect(day('2027-03-10')).toHaveAttribute('data-state', 'planned');
    await day('2027-03-10').click();
    await expect(page.getByTestId('calendar-detail-plans')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'calendar plan detail');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('calendar-detail')).toBeHidden();

    // "查看出行"跳到实际标签。
    await goToMonth(page, -7, 'May 2026');
    await day('2026-05-03').click();
    await page.getByTestId('calendar-detail-view-trip').click();
    await expect(page.getByTestId('trips-actual-tab')).toBeVisible();
  });

  test('a CSV is imported and the calendar is read with no network', async ({ page, context }) => {
    await setUpFamily(page);
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('trips-import-button')).toBeVisible();

    await openPreview(page);
    await expectT2Preview(page);
    await confirmImport(page);
    await page.getByTestId('trip-filter-person-select').selectOption('all');
    await expect(page.getByTestId('trip-list-row')).toHaveCount(8);

    await page.getByTestId('trips-tab-calendar').click();
    await expect(page.getByTestId('trips-calendar-tab')).toBeVisible();
    await goToMonth(page, -7, 'May 2026');
    await expect(page.getByTestId('calendar-day-2026-05-03')).toHaveAttribute(
      'data-state',
      'full-day-abroad',
    );
    await expect(page.getByTestId('calendar-error')).toHaveCount(0);
    await expectNoSeriousA11yIssues(page, 'calendar offline');
  });
});
