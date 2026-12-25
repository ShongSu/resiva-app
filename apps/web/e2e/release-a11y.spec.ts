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
  MOM,
  openSection,
  PAST_PLAN,
  saveTripInOpenDialog,
  SHARED_TRIP,
  test,
} from './fixtures';

/**
 * 发布前的全路由检查（US8.2、NFR4.8，代码生成计划 Step 13）：
 * 遍历全部路由并依次打开每个对话框，axe 无 serious 和 critical，页面无横向滚动，
 * 交互元素不小于 44 × 44 px。两个 Chromium 视口（360 px 和 1280 px）各跑一遍；
 * Firefox 和 WebKit 由每周的 cross-browser 工作流运行（只有视口不同，没有 Chromium 专用的步骤）。
 * 只用虚构人物和写死的日期（今天固定为 2026-12-21）；网络和 CSP 检查由夹具对每个用例自动执行。
 */

/** 页面整体检查：axe、无横向滚动、触摸目标。 */
async function scanPage(page: Page, label: string): Promise<void> {
  await expectNoSeriousA11yIssues(page, label);
  await expectNoHorizontalScroll(page, label);
  await expectTouchTargets(page, 'body', label);
}

/** 对话框检查：已打开、axe、无横向滚动、对话框内触摸目标。 */
async function scanDialog(page: Page, testId: string, label: string): Promise<void> {
  const dialog = page.getByTestId(testId);
  await expect(dialog).toBeVisible();
  await expectNoSeriousA11yIssues(page, label);
  await expectNoHorizontalScroll(page, label);
  await expectTouchTargets(page, `[data-testid="${testId}"]`, label);
}

/** 扫描后用 Esc 关闭对话框。 */
async function scanAndEscape(page: Page, testId: string, label: string): Promise<void> {
  await scanDialog(page, testId, label);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(testId)).toBeHidden();
}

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

/** 打开出行页并切到 Test Mom。 */
async function openTripsForMom(page: Page): Promise<void> {
  await openSection(page, 'trips');
  await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
}

/** 添加 Mom 和 Dad 的共享出行，并显示全部家人。 */
async function addSharedTrip(page: Page): Promise<void> {
  await openTripsForMom(page);
  await page.getByTestId('trips-add-button').click();
  await expect(page.getByTestId('trip-form-dialog')).toBeVisible();
  await page.getByRole('checkbox', { name: DAD.nickname, exact: true }).click();
  await saveTripInOpenDialog(page, SHARED_TRIP);
  await page.getByTestId('trip-filter-person-select').selectOption('all');
  await expect(page.getByTestId('trip-list-row')).toHaveCount(2);
}

/** 打开计划标签并添加一条只有 Test Mom 的计划。 */
async function addMomPlan(page: Page, plan: { departure: string; returnDate: string }) {
  await page.getByTestId('planned-add-button').click();
  const dialog = page.getByTestId('planned-form-dialog');
  await expect(dialog).toBeVisible();
  await fillDate(page, 'planned-form-departure', plan.departure);
  await fillDate(page, 'planned-form-return', plan.returnDate);
  await page.getByTestId('planned-form-save-button').click();
  await expect(dialog).toBeHidden();
}

const plannedRow = (page: Page, text: string) =>
  page.getByTestId('planned-row').filter({ hasText: text });

const editButton = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^Edit ${name}’s trip`) });
const deleteButton = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^Delete ${name}’s trip`) });

test.describe('release accessibility and layout', () => {
  test('every route passes axe, fits the screen and has large touch targets', async ({ page }) => {
    test.setTimeout(120_000);
    await completeOnboarding(page);
    await addDad(page);
    await addSharedTrip(page);

    // 总览。
    await openSection(page, 'overview');
    await expect(page.getByTestId('overview-page')).toBeVisible();
    await scanPage(page, 'overview');

    // 家庭、新建人员、人员详情（U2 的触摸目标）。
    await openSection(page, 'family');
    await expect(page.getByTestId('person-list-link')).toHaveCount(2);
    await scanPage(page, 'family');
    await page.getByTestId('family-add-person-button').click();
    await expect(page.getByTestId('person-new')).toBeVisible();
    await scanPage(page, 'new person');
    await openSection(page, 'family');
    await page.getByTestId('person-list-link').filter({ hasText: DAD.nickname }).click();
    await expect(page.getByTestId('person-detail')).toBeVisible();
    await scanPage(page, 'person detail');

    // 出行页的三个标签。
    await openTripsForMom(page);
    await page.getByTestId('trip-filter-person-select').selectOption('all');
    await expect(page.getByTestId('trip-list-row')).toHaveCount(2);
    await scanPage(page, 'trips, actual tab');
    await page.getByTestId('trips-tab-planned').click();
    await expect(page.getByTestId('trips-planned-tab')).toBeVisible();
    await scanPage(page, 'trips, planned tab (empty)');
    await addMomPlan(page, FUTURE_PLAN);
    await expect(page.getByTestId('planned-row')).toHaveCount(1);
    await scanPage(page, 'trips, planned tab');
    await page.getByTestId('trips-tab-calendar').click();
    await expect(page.getByTestId('trips-calendar-tab')).toBeVisible();
    await expect(page.getByTestId('calendar-month-title')).toBeVisible();
    await scanPage(page, 'trips, calendar tab');

    // 报告。
    await openSection(page, 'reports');
    await expect(page.getByTestId('report-preview')).toBeVisible();
    await scanPage(page, 'reports');

    // 设置，含新增的规则来源、安装和关于三节。
    await openSection(page, 'settings');
    await expect(page.getByTestId('settings-persistence-status')).not.toHaveText(/Loading/);
    for (const section of ['rule-sources-section', 'install-section', 'about-section']) {
      await expect(page.getByTestId(section)).toBeVisible();
    }
    await scanPage(page, 'settings');

    // 不存在的路径回到总览。
    await page.goto('/no-such-page');
    await expect(page.getByTestId('overview-page')).toBeVisible();
  });

  test('the Chinese settings page with the three new sections passes the same checks', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await completeOnboarding(page);
    await openSection(page, 'settings');
    await page.getByTestId('settings-language-zh-Hans-button').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
    for (const section of ['rule-sources-section', 'install-section', 'about-section']) {
      await expect(page.getByTestId(section)).toBeVisible();
    }
    await scanPage(page, 'settings (zh-Hans)');
    await openSection(page, 'overview');
    await expect(page.getByTestId('overview-page')).toBeVisible();
    await scanPage(page, 'overview (zh-Hans)');
  });

  test('the trip dialogs pass the same checks', async ({ page }) => {
    test.setTimeout(120_000);
    await completeOnboarding(page);
    await addDad(page);

    // 出行表单（新建）。
    await openTripsForMom(page);
    await page.getByTestId('trips-add-button').click();
    await scanAndEscape(page, 'trip-form-dialog', 'add trip dialog');

    // CSV 导入对话框。
    await page.getByTestId('trips-import-button').click();
    await scanAndEscape(page, 'import-dialog', 'import dialog');

    await addSharedTrip(page);

    // "改谁"、编辑表单和修改预览。
    await editButton(page, 'Test Mom').click();
    await scanDialog(page, 'trip-scope-dialog', 'who to change dialog');
    await page.getByTestId('trip-scope-all-participants-radio').click();
    await page.getByTestId('trip-scope-continue-button').click();
    await scanDialog(page, 'trip-form-dialog', 'edit shared trip dialog');
    await fillDate(page, 'trip-form-return', SHARED_TRIP.editedReturn);
    await page.getByTestId('trip-form-save-button').click();
    await scanDialog(page, 'trip-preview-dialog', 'trip change preview');
    await page.getByTestId('trip-preview-confirm-button').click();
    await expect(page.getByTestId('trip-form-dialog')).toBeHidden();

    // 删除确认。
    await deleteButton(page, 'Test Dad').click();
    await page.getByTestId('trip-scope-continue-button').click();
    await scanDialog(page, 'trip-delete-dialog', 'delete trip dialog');
    await page.getByTestId('trip-delete-cancel-button').click();
    await expect(page.getByTestId('trip-delete-dialog')).toBeHidden();
  });

  test('the plan, backup, reset and person dialogs pass the same checks', async ({ page }) => {
    test.setTimeout(150_000);
    await completeOnboarding(page);
    await addDad(page);

    // 计划表单、转为实际、删除计划。
    await openTripsForMom(page);
    await page.getByTestId('trips-tab-planned').click();
    await expect(page.getByTestId('trips-planned-tab')).toBeVisible();
    await page.getByTestId('planned-add-button').click();
    await scanAndEscape(page, 'planned-form-dialog', 'add plan dialog');
    await addMomPlan(page, PAST_PLAN);
    await addMomPlan(page, FUTURE_PLAN);
    await plannedRow(page, 'Nov 2, 2026').getByTestId('planned-convert-button').click();
    await scanAndEscape(page, 'convert-dialog', 'convert to actual dialog');
    await plannedRow(page, 'Mar 1, 2027').getByTestId('planned-delete-button').click();
    await scanDialog(page, 'planned-delete-dialog', 'delete plan dialog');
    await page.getByTestId('planned-delete-cancel-button').click();
    await expect(page.getByTestId('planned-delete-dialog')).toBeHidden();

    // 设置里的导出、恢复、重置。
    await openSection(page, 'settings');
    await page.getByTestId('backup-export-button').click();
    await scanDialog(page, 'backup-export-dialog', 'export dialog');
    await page.getByTestId('backup-export-cancel-button').click();
    await expect(page.getByTestId('backup-export-dialog')).toBeHidden();
    await page.getByTestId('backup-restore-button').click();
    await scanAndEscape(page, 'restore-dialog', 'restore dialog');
    await page.getByTestId('privacy-reset-button').click();
    await scanDialog(page, 'reset-dialog', 'reset dialog');
    await page.getByTestId('reset-cancel-button').click();
    await expect(page.getByTestId('reset-dialog')).toBeHidden();

    // 人员详情里的证件、归档、删除对话框。
    await openSection(page, 'family');
    await page.getByTestId('person-list-link').filter({ hasText: DAD.nickname }).click();
    await expect(page.getByTestId('person-detail')).toBeVisible();
    await page.getByTestId('document-add-button').click();
    await scanAndEscape(page, 'document-form-dialog', 'add document dialog');
    await page.getByTestId('manage-archive-button').click();
    await scanAndEscape(page, 'archive-dialog', 'archive dialog');
    await page.getByTestId('manage-delete-button').click();
    await expect(page.getByTestId('delete-confirm-button')).toBeEnabled();
    await scanAndEscape(page, 'delete-dialog', 'delete person dialog');
  });
});
