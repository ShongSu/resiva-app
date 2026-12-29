import {
  addApplicationViaUi,
  addBirthDateViaUi,
  APPLICATION_STEPS,
  completeOnboarding,
  MOM,
  MOM_BIRTH_DATE,
  expect,
  expectNoSeriousA11yIssues,
  MOM_TRIP,
  openPersonDetail,
  openSection,
  prCard,
  saveTripInOpenDialog,
  test,
} from './fixtures';

/**
 * axe 扫描每个页面，不允许 serious 或 critical 级别的问题（NFR4.1）。
 * 引导三步和总览在 onboarding.spec.ts 里扫描。
 */
test.describe('accessibility', () => {
  test('every section has no serious or critical axe issues', async ({ page }) => {
    await completeOnboarding(page);

    await openSection(page, 'family');
    await expect(page.getByTestId('person-list-link')).toHaveCount(1);
    await expectNoSeriousA11yIssues(page, 'family');

    await page.getByTestId('person-list-link').click();
    await expect(page.getByTestId('person-form')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'edit person');

    await openSection(page, 'family');
    await page.getByTestId('family-add-person-button').click();
    await expect(page.getByTestId('person-form')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'new person');

    await openSection(page, 'trips');
    await expect(page.getByTestId('trip-list-empty')).toBeVisible();
    await page.getByTestId('trips-add-button').click();
    await expectNoSeriousA11yIssues(page, 'add trip dialog');
    await saveTripInOpenDialog(page, MOM_TRIP);
    await expect(page.getByTestId('trip-list-row')).toHaveCount(1);
    await expectNoSeriousA11yIssues(page, 'trips with one trip');

    await openSection(page, 'reports');
    await expect(page.getByTestId('reports-page')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'reports');

    await openSection(page, 'settings');
    await expect(page.getByTestId('settings-persistence-status')).not.toHaveText(/Loading/);
    await expectNoSeriousA11yIssues(page, 'settings');
  });

  test('the overview with the OAS card has no serious or critical axe issues', async ({ page }) => {
    await completeOnboarding(page);
    await addBirthDateViaUi(page, MOM_BIRTH_DATE);
    const card = page.locator('[data-testid^="oas-card-"]').first();
    await expect(card.getByTestId('oas-counted-years')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'overview with the OAS card');
  });

  test('the applications section, its dialog and the overview card have no serious or critical axe issues', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await openPersonDetail(page, MOM.nickname);
    await addApplicationViaUi(page, APPLICATION_STEPS);
    await expect(page.getByTestId('application-list-item')).toHaveCount(1);
    await expectNoSeriousA11yIssues(page, 'applications section');

    await page.getByTestId('application-add-button').click();
    await expect(page.getByTestId('application-form-dialog')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'application dialog');
    await page.getByTestId('application-form-cancel-button').click();
    await expect(page.getByTestId('application-form-dialog')).toBeHidden();

    await openSection(page, 'overview');
    await expect(page.getByTestId('application-card-row')).toHaveCount(1);
    await expectNoSeriousA11yIssues(page, 'overview with the application card');
  });

  test('the Chinese interface in dark theme has no serious or critical axe issues', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await openSection(page, 'settings');
    await page.getByTestId('settings-language-zh-Hans-button').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
    await page.getByTestId('settings-theme-dark-button').click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expectNoSeriousA11yIssues(page, 'settings (zh-Hans, dark)');

    await openSection(page, 'overview');
    await expect(prCard(page).getByTestId('card-status')).toHaveAttribute('data-status', 'met');
    await expectNoSeriousA11yIssues(page, 'overview (zh-Hans, dark)');
  });
});
