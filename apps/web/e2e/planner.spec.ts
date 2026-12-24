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
  test,
  waitForServiceWorker,
} from './fixtures';

/**
 * 计划标签（US5.1 至 US5.4）：新建共享计划、勾选对比、两个日期、转为实际后总览变化、删除人员后计划里不再有他；
 * 断网下对比（规划 Worker 来自预缓存）。只用虚构人物和写死的日期（今天固定为 2026-12-21）。
 * 网络和 CSP 检查由夹具对每个用例自动执行（请求里也不得出现计划日期）；这里再做 axe 扫描，
 * 并在两个视口（360 px 和 1280 px）下断言没有横向滚动、触摸目标不小于 44×44 px。
 */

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

/** 打开出行页的"计划"标签，当前人员切到 Test Mom。 */
async function openPlannedTab(page: Page): Promise<void> {
  await openSection(page, 'trips');
  await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
  await page.getByTestId('trips-tab-planned').click();
  await expect(page.getByTestId('trips-planned-tab')).toBeVisible();
}

/** 添加一条计划；withDad 为真时同行人加上 Test Dad。 */
async function addPlan(
  page: Page,
  plan: { departure: string; returnDate: string },
  withDad: boolean,
): Promise<void> {
  await page.getByTestId('planned-add-button').click();
  const dialog = page.getByTestId('planned-form-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: MOM.nickname, exact: true })).toBeChecked();
  if (withDad) await dialog.getByRole('checkbox', { name: DAD.nickname, exact: true }).click();
  await fillDate(page, 'planned-form-departure', plan.departure);
  await fillDate(page, 'planned-form-return', plan.returnDate);
  await page.getByTestId('planned-form-save-button').click();
  await expect(dialog).toBeHidden();
}

const plannedRow = (page: Page, text: string) =>
  page.getByTestId('planned-row').filter({ hasText: text });

const resultsFor = (page: Page, name: string) =>
  page.getByRole('region', { name: `Results for ${name}` });

test.describe('planner', () => {
  test('a shared plan is compared, then a past plan is converted and the overview changes', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await addDad(page);
    await openPlannedTab(page);
    await expect(page.getByTestId('planned-empty')).toBeVisible();

    await addPlan(page, FUTURE_PLAN, true);
    await addPlan(page, PAST_PLAN, false);
    await expect(page.getByTestId('planned-row')).toHaveCount(2);
    const future = plannedRow(page, 'Mar 1, 2027');
    await expect(future).toContainText(DAD.nickname);
    await expect(future).toContainText(MOM.nickname);
    await expect(future.getByTestId('planned-row-status')).toBeVisible();

    // 刷新后计划还在（本地存储）。
    await page.reload();
    await openPlannedTab(page);
    await expect(page.getByTestId('planned-row')).toHaveCount(2);

    // 勾选共享计划并对比：每个受影响的人一块，每块有对比表和两个日期。
    await plannedRow(page, 'Mar 1, 2027').getByTestId('planned-select-checkbox').click();
    await page.getByTestId('planned-compare-button').click();
    await expect(page.getByTestId('plan-compare-panel')).toBeVisible();
    const mom = resultsFor(page, MOM.nickname);
    const dad = resultsFor(page, DAD.nickname);
    await expect(mom.getByTestId('plan-compare-table')).toBeVisible();
    await expect(dad.getByTestId('plan-compare-table')).toBeVisible();
    await expect(mom.getByTestId('plan-compare-row').first()).toBeVisible();
    await expect(mom.locator('[data-testid^="plan-earliest-"]').first()).toBeVisible();
    await expect(mom.locator('[data-testid^="plan-latest-"]').first()).toBeVisible();
    await expect(page.getByTestId('plan-not-guaranteed')).toBeVisible();
    await expect(page.getByTestId('plan-computing')).toHaveCount(0);
    await expectNoSeriousA11yIssues(page, 'planned tab with a comparison');
    await expectNoHorizontalScroll(page, 'planned tab with a comparison');
    await expectTouchTargets(page, 'body', 'planned tab with a comparison');

    // 总览不受计划影响：转换前后的对照。
    await openSection(page, 'overview');
    await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
    const days = resultsFor(page, MOM.nickname)
      .locator('[data-testid^="pr-card-"]')
      .getByTestId('days-count');
    await expect(days).toContainText('Days counted: 1,826 / 730');

    // 转换已结束的计划：只有 Test Mom，一个事务写入实际出行。
    await openPlannedTab(page);
    await plannedRow(page, 'Nov 2, 2026').getByTestId('planned-convert-button').click();
    const convert = page.getByTestId('convert-dialog');
    await expect(convert).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'convert dialog');
    await expectTouchTargets(page, '[data-testid="convert-dialog"]', 'convert dialog');
    await page.getByTestId('convert-confirm-button').click();
    await expect(convert).toBeHidden();
    await expect(page.getByTestId('planned-converted-group')).toBeVisible();
    await expect(page.getByTestId('planned-row')).toHaveCount(1);

    await openSection(page, 'overview');
    await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
    await expect(days).not.toContainText('1,826 / 730');
    await expect(days).toContainText('/ 730');

    // 删除 Test Dad：预览列出计划参与记录，删除后共享计划只剩 Test Mom。
    await openSection(page, 'family');
    await page.getByTestId('person-list-link').filter({ hasText: DAD.nickname }).click();
    await page.getByTestId('manage-delete-button').click();
    await expect(page.getByTestId('delete-summary-plannedParticipations')).toContainText(
      '1 planned trip record',
    );
    await page.getByTestId('delete-confirm-button').click();
    await expect(page.getByTestId('family-deleted')).toContainText(`Deleted ${DAD.nickname}.`);

    await openPlannedTab(page);
    const remaining = plannedRow(page, 'Mar 1, 2027');
    await expect(remaining).toBeVisible();
    await expect(remaining).toContainText(MOM.nickname);
    await expect(remaining).not.toContainText(DAD.nickname);
  });

  test('a plan is added and compared with no network, using the cached planner worker', async ({
    page,
    context,
    requests,
  }) => {
    await completeOnboarding(page);
    await waitForServiceWorker(page);
    await context.setOffline(true);
    const offlineFrom = requests.length;
    await page.reload();
    await expect(page.getByTestId('overview-page')).toBeVisible();

    await openPlannedTab(page);
    await addPlan(page, FUTURE_PLAN, false);
    await plannedRow(page, 'Mar 1, 2027').getByTestId('planned-select-checkbox').click();
    await page.getByTestId('planned-compare-button').click();
    const mom = resultsFor(page, MOM.nickname);
    await expect(mom.getByTestId('plan-compare-table')).toBeVisible();
    await expect(mom.locator('[data-testid^="plan-earliest-"]').first()).toBeVisible();
    await expect(page.getByTestId('plan-error')).toHaveCount(0);
    // 断网后页面确实加载了带哈希的规划 Worker 文件（由 Service Worker 从预缓存提供），而不是走主线程退回。
    const workerLoads = requests
      .slice(offlineFrom)
      .filter((request) => /\/assets\/planner\.worker-[\w-]+\.js$/.test(request.url));
    expect(workerLoads.length, 'planner worker loaded while offline').toBeGreaterThan(0);
    await expectNoSeriousA11yIssues(page, 'planner comparison offline');
  });
});
