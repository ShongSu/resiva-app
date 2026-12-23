import {
  completeOnboarding,
  expect,
  expectNoSeriousA11yIssues,
  MOM,
  MOM_TRIP,
  prCard,
  saveTripInOpenDialog,
  test,
} from './fixtures';

/**
 * 引导到 PR 结果的完整流程（US1.1 至 US1.4、US4.1；functional-spec WF1、WF4）。
 * 不注册、不登录就能用（US1.4）。评估日固定为 2026-12-21，"计算到"默认是前一天 2026-12-20，
 * 五年窗口 2021-12-21 至 2026-12-20 共 1826 天（含 2024-02-29）。
 */
test.describe('onboarding to PR result', () => {
  test('completes the three steps without an account and shows the PR result', async ({ page }) => {
    await completeOnboarding(page, { scan: true });

    await expect(prCard(page).getByTestId('days-count')).toContainText('Days counted: 1,826 / 730');
    await expect(prCard(page).getByTestId('card-badge-boundary')).toBeVisible();
    await expect(page.getByTestId('person-switcher-select')).toContainText(MOM.nickname);
    await expectNoSeriousA11yIssues(page, 'overview');

    // 不需要账号：页面上没有登录或注册入口（US1.4）。
    await expect(
      page.getByRole('button', { name: /sign in|log in|sign up|register/i }),
    ).toHaveCount(0);

    // 刷新后直接进入总览，不再显示引导；数据来自本地存储。
    await page.reload();
    await expect(page.getByTestId('overview-page')).toBeVisible();
    await expect(page.getByTestId('onboarding-flow')).toHaveCount(0);
    await expect(prCard(page).getByTestId('card-status')).toHaveAttribute('data-status', 'met');
  });

  test('a trip added from the quick-add dialog updates the result', async ({ page }) => {
    await completeOnboarding(page);
    await page.getByTestId('overview-quick-add-trip-button').click();
    await expect(page.getByTestId('trip-form-dialog')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'quick-add trip dialog');

    await page.getByTestId('trip-form-departure-input').fill(MOM_TRIP.departure);
    await page.getByTestId('trip-form-return-input').fill(MOM_TRIP.returnDate);
    // 3 月 2 日至 3 月 10 日整天在外，共 9 天；离开和返回当天算在加拿大。
    await expect(page.getByTestId('trip-form-full-days')).toContainText('Full days abroad: 9');
    await saveTripInOpenDialog(page, MOM_TRIP);

    await expect(prCard(page).getByTestId('days-count')).toContainText('Days counted: 1,817 / 730');
  });
});
