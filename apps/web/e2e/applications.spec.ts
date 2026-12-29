import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import {
  addApplicationViaUi,
  APPLICATION_LANDING_DATE,
  APPLICATION_STEPS,
  APPLICATION_WAIT_DAYS,
  completeOnboarding,
  DAD,
  expect,
  expectNoHorizontalScroll,
  fillDate,
  MOM,
  openPersonDetail,
  openSection,
  test,
} from './fixtures';

/**
 * 申请进度（FR1 至 FR6）：在详情页添加申请和步骤，总览出现卡片和天数；
 * 记录登陆后新增 PR 身份；导出备份、重置、恢复后申请还在；360 px 无横向滚动。
 * 只用虚构人物和写死的日期（今天固定为 2026-12-21）；网络和 CSP 检查由夹具自动执行。
 */

/** 添加没有 PR 身份的 Test Dad，保存后进入他的详情页。 */
async function addDadWithoutPr(page: Page): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('family-add-person-button').click();
  await expect(page.getByTestId('person-new')).toBeVisible();
  await page.getByTestId('person-form-nickname-input').fill(DAD.nickname);
  await fillDate(page, 'person-form-tracking-start', DAD.trackingStart);
  await page.getByTestId('person-form-save-button').click();
  await expect(page.getByTestId('person-detail')).toBeVisible();
}

test.describe('application progress', () => {
  test('adds a PR application with three steps and shows the card and the days on the overview', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await addDadWithoutPr(page);
    await addApplicationViaUi(page, APPLICATION_STEPS);

    const item = page.getByTestId('application-list-item');
    await expect(item).toHaveCount(1);
    await expect(item.getByTestId('application-step-item')).toHaveCount(3);
    await expect(item.getByTestId('application-days')).toContainText(
      `Waiting ${APPLICATION_WAIT_DAYS} days`,
    );

    await openSection(page, 'overview');
    await expect(page.getByTestId('application-card-days')).toContainText(
      `Waiting ${APPLICATION_WAIT_DAYS} days`,
    );
    await expect(page.getByTestId('application-card-latest')).toContainText('Medical exam');
    // 只有一个人有申请，所以只有一张卡片。
    await expect(page.getByTestId('application-card-row')).toHaveCount(1);
    await page.getByTestId('application-card-link').click();
    await expect(page.getByTestId('applications-section')).toBeVisible();
  });

  test('adds a PR status period after recording landing', async ({ page }) => {
    await completeOnboarding(page);
    await addDadWithoutPr(page);
    await addApplicationViaUi(page, [['landing', APPLICATION_LANDING_DATE]]);

    const prompt = page.getByTestId('landing-prompt-dialog');
    await expect(prompt).toBeVisible();
    await page.getByTestId('landing-prompt-add-button').click();
    await expect(prompt).toBeHidden();
    await expect(page.getByTestId('applications-status')).toContainText('PR status period added.');
    const period = page.getByTestId('status-list-item');
    await expect(period).toHaveCount(1);
    await expect(period).toContainText('PR');
    await expect(period).toContainText('until now');
  });

  test('keeps the applications after export, reset and restore', async ({ page }) => {
    await completeOnboarding(page);
    await openPersonDetail(page, MOM.nickname);
    await addApplicationViaUi(page, APPLICATION_STEPS);
    await openSection(page, 'overview');
    await expect(page.getByTestId('application-card-days')).toContainText(
      `Waiting ${APPLICATION_WAIT_DAYS} days`,
    );

    // 导出备份。
    await openSection(page, 'settings');
    await page.getByTestId('backup-export-button').click();
    await expect(page.getByTestId('backup-export-dialog')).toBeVisible();
    const downloading = page.waitForEvent('download');
    await page.getByTestId('backup-export-confirm-button').click();
    const download = await downloading;
    const bytes = await readFile(await download.path());
    const parsed = JSON.parse(bytes.toString('utf8')) as {
      schemaVersion: number;
      data: Record<string, unknown[]>;
    };
    expect(parsed.schemaVersion).toBe(5);
    expect(parsed.data['applications']).toHaveLength(1);
    await page.getByTestId('backup-export-close-button').click();

    // 重置，然后重新建立 Test Mom（没有申请）。
    await page.getByTestId('privacy-reset-button').click();
    await page.getByTestId('reset-confirm-input').fill('RESET');
    await page.getByTestId('reset-confirm-button').click();
    await expect(page.getByTestId('onboarding-language-step')).toBeVisible();
    await completeOnboarding(page);
    await expect(page.getByTestId('application-card-days')).toHaveCount(0);

    // 恢复。
    await openSection(page, 'settings');
    await page.getByTestId('backup-restore-button').click();
    await expect(page.getByTestId('restore-dialog')).toBeVisible();
    await page.getByTestId('restore-file-input').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/json',
      buffer: bytes,
    });
    await expect(page.getByTestId('restore-preview')).toBeVisible();
    await page.getByTestId('restore-confirm-button').click();
    await expect(page.getByTestId('overview-page')).toBeVisible();
    await expect(page.getByTestId('restore-done-notice-text')).toContainText('Restored');
    await expect(page.getByTestId('application-card-days')).toContainText(
      `Waiting ${APPLICATION_WAIT_DAYS} days`,
    );

    // 刷新后仍在。
    await page.reload();
    await expect(page.getByTestId('application-card-days')).toContainText(
      `Waiting ${APPLICATION_WAIT_DAYS} days`,
    );
  });

  test('has no horizontal scroll at 360 px on the section, the dialog and the overview card', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await completeOnboarding(page);
    await openPersonDetail(page, MOM.nickname);
    await addApplicationViaUi(page, APPLICATION_STEPS);
    await expectNoHorizontalScroll(page, 'applications section');

    await page.getByTestId('application-add-button').click();
    await expect(page.getByTestId('application-form-dialog')).toBeVisible();
    await expectNoHorizontalScroll(page, 'application dialog');
    await page.getByTestId('application-form-cancel-button').click();
    await expect(page.getByTestId('application-form-dialog')).toBeHidden();

    await openSection(page, 'overview');
    await expect(page.getByTestId('application-card-row')).toHaveCount(1);
    await expectNoHorizontalScroll(page, 'overview with the application card');
  });
});
