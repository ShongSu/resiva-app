import type { Page } from '@playwright/test';
import {
  completeOnboarding,
  DAD,
  expect,
  expectNoSeriousA11yIssues,
  fillDate,
  openSection,
  test,
} from './fixtures';

/**
 * 家庭档案三个流程（US2.2、US2.3、US2.4；functional-spec WF1 至 WF3）。
 * 只用虚构人物和写死的日期；网络和 CSP 检查由夹具对每个用例自动执行，这里再做 axe 扫描。
 */

/** 在家庭页添加 Test Dad，可选地填 PR 开始日期；保存后进入他的详情页。 */
async function addDad(page: Page, prStart?: string): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('family-add-person-button').click();
  await expect(page.getByTestId('person-new')).toBeVisible();
  await page.getByTestId('person-form-nickname-input').fill(DAD.nickname);
  await fillDate(page, 'person-form-tracking-start', DAD.trackingStart);
  if (prStart) await fillDate(page, 'person-form-pr-start', prStart);
  await page.getByTestId('person-form-save-button').click();
  await expect(page.getByTestId('person-detail')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: DAD.nickname })).toBeVisible();
}

async function saveStatus(
  page: Page,
  type: string,
  start: string,
  end: string | null,
): Promise<void> {
  await page.getByTestId('status-add-button').click();
  await expect(page.getByTestId('status-form-dialog')).toBeVisible();
  await page.getByTestId('status-form-type-select').selectOption(type);
  await fillDate(page, 'status-form-start', start);
  if (end) await fillDate(page, 'status-form-end', end);
  await page.getByTestId('status-form-save-button').click();
  await expect(page.getByTestId('status-form-dialog')).toBeHidden();
}

test.describe('household profiles', () => {
  test('a temporary status and a PR show in the timeline with a gap row between them', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await addDad(page);

    await saveStatus(page, 'temporary-visitor', '2020-05-01', '2021-05-31');
    await saveStatus(page, 'permanent-resident', '2021-07-01', null);

    // 两段身份之间 2021-06-01 至 2021-06-30 没有记录，用一行空档标出。
    await expect(page.getByTestId('status-list-item')).toHaveCount(2);
    await expect(page.getByTestId('status-gap-row')).toHaveCount(1);
    await expect(page.getByTestId('status-gap-row')).toContainText('no status recorded');
    await expectNoSeriousA11yIssues(page, 'person detail with status timeline');

    // 家庭列表显示最早的 PR 开始日期。
    await openSection(page, 'family');
    const dadRow = page.getByTestId('person-list-link').filter({ hasText: DAD.nickname });
    await expect(dadRow).toContainText('2021');
    await expectNoSeriousA11yIssues(page, 'family list with two people');

    // 刷新后数据还在（本地存储）。
    await dadRow.click();
    await page.reload();
    await expect(page.getByTestId('status-list-item')).toHaveCount(2);
    await expect(page.getByTestId('status-gap-row')).toHaveCount(1);
  });

  test('archiving hides a person until "show archived" is switched on', async ({ page }) => {
    await completeOnboarding(page);
    await addDad(page, '2021-07-01');

    await page.getByTestId('manage-archive-button').click();
    await expect(page.getByTestId('archive-dialog')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'archive dialog');
    await page.getByTestId('archive-confirm-button').click();

    // 归档后回到家庭列表：只剩 Test Mom，开关显示已归档的数量。
    await expect(page.getByTestId('family-page')).toBeVisible();
    await expect(page.getByTestId('person-list-link')).toHaveCount(1);
    await expect(page.getByTestId('person-list-link')).not.toContainText(DAD.nickname);
    const toggle = page.getByTestId('family-show-archived-toggle');
    await expect(toggle).toBeVisible();
    await expect(page.getByText('Show archived (1)')).toBeVisible();

    // 切换器里也没有他。
    await openSection(page, 'overview');
    await expect(page.getByTestId('person-switcher-select')).not.toContainText(DAD.nickname);

    await openSection(page, 'family');
    await page.getByTestId('family-show-archived-toggle').click();
    await expect(page.getByTestId('person-list-link')).toHaveCount(2);
    await expect(page.getByTestId('person-archived-badge')).toHaveCount(1);
    await expectNoSeriousA11yIssues(page, 'family list with archived people');
  });

  test('permanent delete shows the counts, cancel changes nothing, confirm removes the person', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await addDad(page, '2021-07-01');

    await page.getByTestId('manage-delete-button').click();
    await expect(page.getByTestId('delete-dialog')).toBeVisible();
    await expect(page.getByTestId('delete-summary')).toBeVisible();
    await expect(page.getByTestId('delete-summary-statusPeriods')).toContainText('1');
    // 默认焦点在"取消"上，避免回车误删。
    await expect(page.getByTestId('delete-cancel-button')).toBeFocused();
    await expectNoSeriousA11yIssues(page, 'delete dialog');

    // 取消：对话框关闭，人员还在。
    await page.getByTestId('delete-cancel-button').click();
    await expect(page.getByTestId('delete-dialog')).toBeHidden();
    await openSection(page, 'family');
    await expect(page.getByTestId('person-list-link')).toHaveCount(2);

    // 确认：回到家庭页，显示实际删除的数量，列表里不再有他。
    await page.getByTestId('person-list-link').filter({ hasText: DAD.nickname }).click();
    await page.getByTestId('manage-delete-button').click();
    await expect(page.getByTestId('delete-summary')).toBeVisible();
    await page.getByTestId('delete-confirm-button').click();
    await expect(page.getByTestId('family-deleted')).toContainText(`Deleted ${DAD.nickname}.`);
    await expect(page.getByTestId('family-deleted')).toContainText('Removed 1 record.');
    await expect(page.getByTestId('person-list-link')).toHaveCount(1);
    await expect(page.getByTestId('person-list-link')).not.toContainText(DAD.nickname);
    await expectNoSeriousA11yIssues(page, 'family after delete');

    // 刷新后仍然没有他。
    await page.reload();
    await expect(page.getByTestId('person-list-link')).toHaveCount(1);
  });
});
