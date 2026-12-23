import {
  DAD,
  DAD_TRIP,
  completeOnboarding,
  expect,
  fillDate,
  MOM,
  openSection,
  prCard,
  saveTripInOpenDialog,
  test,
  waitForServiceWorker,
} from './fixtures';

/**
 * 没有网络也能用（US8.3，AC8.3.1；FR20.2）：Service Worker 预缓存全部文件后断网，
 * 刷新页面、新建人员、录入出行，数据和结果都还在。
 */
test.describe('offline', () => {
  test('reloads offline, then keeps a new person and trip created offline', async ({
    page,
    context,
  }) => {
    await completeOnboarding(page);
    await waitForServiceWorker(page);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('overview-page')).toBeVisible();
    await expect(prCard(page).getByTestId('card-status')).toHaveAttribute('data-status', 'met');
    await expect(prCard(page).getByTestId('days-count')).toContainText('Days counted: 1,826 / 730');

    // 断网时新建一个人（家庭区域按需加载的文件也来自预缓存）。
    await openSection(page, 'family');
    await page.getByTestId('family-add-person-button').click();
    await page.getByTestId('person-form-nickname-input').fill(DAD.nickname);
    await fillDate(page, 'person-form-tracking-start', DAD.trackingStart);
    await page.getByTestId('person-form-save-button').click();
    await expect(page.getByTestId('person-form-status')).toHaveText('Saved.');

    // 断网时为这个人录入一次出行。
    await openSection(page, 'trips');
    await expect(page.getByTestId('person-switcher-select')).toHaveValue(/.+/);
    await expect(page.locator('[data-testid="person-switcher-select"] option:checked')).toHaveText(
      DAD.nickname,
    );
    await page.getByTestId('trips-add-button').click();
    await saveTripInOpenDialog(page, DAD_TRIP);
    await expect(page.getByTestId('trip-list-row')).toHaveCount(1);

    // 仍然断网，再刷新一次：两个人和这次出行都在。
    await page.reload();
    await openSection(page, 'family');
    await expect(page.getByTestId('person-list-link')).toHaveCount(2);
    await expect(page.getByTestId('person-list')).toContainText(MOM.nickname);
    await expect(page.getByTestId('person-list')).toContainText(DAD.nickname);

    await openSection(page, 'trips');
    await page.getByTestId('person-switcher-select').selectOption({ label: DAD.nickname });
    await expect(page.getByTestId('trip-list-row')).toHaveCount(1);
    // U3 起列表不再显示天数（WF4），改核对这次出行的两个日期。
    await expect(page.getByTestId('trip-list-row')).toContainText('Jun 10, 2026');
    await expect(page.getByTestId('trip-list-row')).toContainText('Jun 20, 2026');

    await openSection(page, 'overview');
    await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
    // 总览列出全部人员，第一张卡片不一定是 Test Mom 的，所以限定在她的结果区域里查。
    const momResults = page.getByRole('region', { name: `Results for ${MOM.nickname}` });
    await expect(
      momResults.locator('[data-testid^="pr-card-"]').getByTestId('days-count'),
    ).toContainText('Days counted: 1,826 / 730');
  });

  test('opens a deep link offline through the navigation fallback', async ({ page, context }) => {
    await completeOnboarding(page);
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.goto('/settings');
    await expect(page.getByTestId('settings-page')).toBeVisible();
  });
});
