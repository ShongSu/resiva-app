import type { Page } from '@playwright/test';
import {
  addBirthDateViaUi,
  addDocumentViaUi,
  citizenshipCard,
  completeOnboarding,
  EXPIRED_PASSPORT,
  expect,
  expectNoHorizontalScroll,
  expectNoSeriousA11yIssues,
  expectTouchTargets,
  fillDate,
  LATER_OTHER,
  MOM,
  MOM_BIRTH_DATE,
  openSection,
  prCard,
  SOON_PR_CARD,
  test,
  waitForServiceWorker,
} from './fixtures';

/**
 * 总览的结果、说明面板、设置和证件提醒（US4.3 至 US4.9、US4.11；functional-spec T14、T22、T23）。
 * 只用虚构人物和写死的日期（今天固定为 2026-12-21）。网络和 CSP 检查由夹具对每个用例自动执行；
 * 这里再做 axe 扫描，并在两个视口（360 px 和 1280 px）下断言没有横向滚动、触摸目标不小于 44×44 px。
 */

/** 没有横向滚动，且范围内的触摸目标都不小于 44×44 px。 */
async function expectLayout(page: Page, label: string): Promise<void> {
  await expectNoHorizontalScroll(page, label);
  await expectTouchTargets(page, 'body', label);
}

test.describe('overview', () => {
  test('a future calculation date shows the hint and the result, and goes back to today', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await expect(citizenshipCard(page).getByTestId('card-status')).toHaveAttribute(
      'data-status',
      'met',
    );
    await expect(page.getByTestId('calculation-date-summary')).toContainText(
      'Calculated to Dec 20, 2026',
    );
    await expect(page.getByTestId('calculation-date-future')).toHaveCount(0);
    await expectNoSeriousA11yIssues(page, 'overview today');
    await expectLayout(page, 'overview today');

    await fillDate(page, 'calculation-date', '2027-06-01');
    await expect(page.getByTestId('calculation-date-future')).toContainText(
      'This date is in the future',
    );
    await expect(page.getByTestId('calculation-date-summary')).toContainText(
      'Calculated to May 31, 2027',
    );
    // 结果照常显示：不是空白，也不是错误。
    await expect(prCard(page).getByTestId('card-status')).toBeVisible();
    await expect(prCard(page).getByTestId('card-error')).toHaveCount(0);
    await expectNoSeriousA11yIssues(page, 'overview with a future date');
    await expectLayout(page, 'overview with a future date');

    // 无效日期：字段下方显示原因，保留上一个有效的日期。
    await fillDate(page, 'calculation-date', '2027-13-45');
    await expect(page.getByTestId('calculation-date-error')).toContainText(
      'Enter a real date as YYYY-MM-DD.',
    );
    await expect(page.getByTestId('calculation-date-summary')).toContainText(
      'Calculated to May 31, 2027',
    );

    await page.getByTestId('calculation-date-today-button').click();
    await expect(page.getByTestId('calculation-date-future')).toHaveCount(0);
    await expect(page.getByTestId('calculation-date-summary')).toContainText(
      'Calculated to Dec 20, 2026',
    );
  });

  test('a birth date adds the OAS card with the counted years, and 360 px has no horizontal scroll', async ({
    page,
  }) => {
    await completeOnboarding(page);
    // 没有出生日期：OAS 卡片提示补充，并链接到编辑页。
    const card = page.locator('[data-testid^="oas-card-"]').first();
    await expect(card.getByTestId('oas-missing-birth')).toBeVisible();

    await addBirthDateViaUi(page, MOM_BIRTH_DATE);
    await expect(card.getByTestId('oas-missing-birth')).toHaveCount(0);
    await expect(card.getByTestId('oas-counted-years')).toContainText(/\d+ years? counted/);
    await expect(card.getByTestId('oas-reference')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'overview with the OAS card');
    await expectLayout(page, 'overview with the OAS card');

    await page.setViewportSize({ width: 360, height: 800 });
    await expect(card.getByTestId('oas-counted-years')).toBeVisible();
    await expectNoHorizontalScroll(page, 'overview with the OAS card at 360 px');
  });

  test('the explanation panel opens, and still shows the rule version, source and review date offline', async ({
    page,
    context,
  }) => {
    await completeOnboarding(page);
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.reload();
    await expect(prCard(page).getByTestId('card-status')).toHaveAttribute('data-status', 'met');

    const panel = page.locator('details[data-testid^="pr-explanation-"]').first();
    // 收起时区间行不在页面上。
    await expect(panel.getByTestId('explanation-body')).toHaveCount(0);
    await panel.locator('summary').click();
    await expect(panel.getByTestId('explanation-body')).toBeVisible();
    await expect(panel.getByTestId('panel-rule')).toContainText(
      /Rule: PR residency obligation, version \d+\.\d+\.\d+/,
    );
    await expect(panel.getByTestId('panel-reviewed-on')).toContainText('Sources checked on:');
    await expect(panel.getByTestId('panel-boundary')).toContainText(
      'Boundary rules pending verification',
    );
    const source = panel.getByTestId('panel-source-0');
    await expect(source).toBeVisible();
    await expect(source).toHaveAttribute('target', '_blank');
    await expect(source).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(panel.getByTestId('panel-counted-row').first()).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'overview with the explanation panel open (offline)');
    await expectLayout(page, 'overview with the explanation panel open');

    // 收起后又从页面上消失。
    await panel.locator('summary').click();
    await expect(panel.getByTestId('explanation-body')).toHaveCount(0);
  });

  test('changing the safety margin and the reminder range in settings updates the overview', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await addDocumentViaUi(page, LATER_OTHER);

    // 默认：余量 30 天，提醒范围 180 天；这份证件在 206 天后到期，所以没有证件提醒。
    await openSection(page, 'overview');
    await expect(citizenshipCard(page).getByTestId('citizenship-margin')).toContainText(
      'we suggest reaching 1,125 days',
    );
    await expect(page.getByTestId('document-reminders')).toHaveCount(0);

    await openSection(page, 'settings');
    await expect(page.getByTestId('settings-margin-input')).toHaveValue('30');
    await expect(page.getByTestId('settings-reminder-180-radio')).toBeChecked();
    await page.getByTestId('settings-margin-input').fill('-1');
    await expect(page.getByTestId('settings-margin-error')).toContainText(
      'The safety margin must be a whole number from 0 to 365.',
    );
    await page.getByTestId('settings-margin-input').fill('0');
    await expect(page.getByTestId('settings-margin-error')).toHaveCount(0);
    // 选中状态在设置保存后才更新，所以先点击，再等它变成选中。
    await page.getByTestId('settings-reminder-365-radio').click();
    await expect(page.getByTestId('settings-reminder-365-radio')).toBeChecked();
    await expectNoSeriousA11yIssues(page, 'settings with the safety margin and reminder range');
    await expectLayout(page, 'settings');

    await openSection(page, 'overview');
    await expect(citizenshipCard(page).getByTestId('citizenship-margin')).toContainText(
      'Your safety margin is 0, so the suggested number is also 1,095 days.',
    );
    await expect(page.getByTestId('document-reminders')).toContainText(
      'Test Mom: Other (Old permit), expires Jul 15, 2027, Expires in 206 days',
    );

    // 刷新后设置仍在，总览保持一致。
    await page.reload();
    await expect(citizenshipCard(page).getByTestId('citizenship-margin')).toContainText(
      'Your safety margin is 0',
    );
    await expect(page.getByTestId('document-reminders')).toContainText('Old permit');
    await openSection(page, 'settings');
    await expect(page.getByTestId('settings-margin-input')).toHaveValue('0');
    await expect(page.getByTestId('settings-reminder-365-radio')).toBeChecked();

    // 范围改回 90 天：这份证件不再出现在总览上。
    await page.getByTestId('settings-reminder-90-radio').click();
    await expect(page.getByTestId('settings-reminder-90-radio')).toBeChecked();
    await openSection(page, 'overview');
    await expect(page.getByTestId('document-reminders')).toHaveCount(0);
  });

  test('document reminders show expired and soon-to-expire documents apart from the residency result', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await addDocumentViaUi(page, EXPIRED_PASSPORT);
    await addDocumentViaUi(page, SOON_PR_CARD);
    await openSection(page, 'overview');

    const reminders = page.getByTestId('document-reminders');
    await expect(reminders).toBeVisible();
    await expect(page.getByTestId('reminders-expired')).toContainText(
      `${MOM.nickname}: Passport (Blue cover), expires Dec 1, 2026, Expired 20 days ago`,
    );
    await expect(page.getByTestId('reminders-soon')).toContainText(
      `${MOM.nickname}: PR card (Green card), expires Jan 5, 2027, Expires in 15 days`,
    );
    await expect(reminders).toContainText(
      'Document expiry and the residency obligation are separate and don’t affect each other.',
    );
    // 证件到期不影响居住义务卡片。
    await expect(prCard(page).getByTestId('card-status')).toHaveAttribute('data-status', 'met');
    await expect(citizenshipCard(page).getByTestId('card-status')).toHaveAttribute(
      'data-status',
      'met',
    );
    await expectNoSeriousA11yIssues(page, 'overview with document reminders');
    await expectLayout(page, 'overview with document reminders');

    // 刷新后仍在；添加证件后回到总览不需要手动刷新就能看到（上面已经验证）。
    await page.reload();
    await expect(page.getByTestId('reminders-expired')).toBeVisible();
    await expect(page.getByTestId('reminders-soon')).toBeVisible();
  });
});
