import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import {
  BACKUP_TRIP_PURPOSE,
  completeOnboarding,
  DAD,
  DAD_TRIP,
  expect,
  expectNoHorizontalScroll,
  expectNoSeriousA11yIssues,
  expectTouchTargets,
  fillDate,
  MOM,
  MOM_TRIP,
  openSection,
  REPORT_TRIP_COUNT,
  REPORT_TRIPS_FILE,
  test,
  waitForServiceWorker,
} from './fixtures';

/**
 * 备份、恢复、重置和报告（US6.1 至 US6.3、US7.1 至 US7.5；PRD T-21、T-22、T-24）：
 * 导出备份、重置、恢复后总览结果相同；版本 5 的文件被拒绝；重置中途取消数据不变；
 * 导出 CSV 再导入；打印报告（只在 Chromium）；断网下导出、恢复、重置、看报告；axe、两个视口。
 * 只用虚构人物和写死的日期（今天固定为 2026-12-21）；网络和 CSP 检查由夹具对每个用例自动执行
 * （出行目的和 60 次出行的日期都在 SENSITIVE_VALUES 里）。下载的内容用 download 事件读取。
 */

const V6_FILE = fileURLToPath(new URL('./data/backup-v6.json', import.meta.url));

interface SavedFile {
  readonly name: string;
  readonly text: string;
  readonly bytes: Buffer;
}

async function readDownload(download: Download): Promise<SavedFile> {
  const path = await download.path();
  const bytes = await readFile(path);
  return { name: download.suggestedFilename(), text: bytes.toString('utf8'), bytes };
}

/** 把下载的内容原样交给文件选择框（下载的临时文件没有扩展名，所以用内存里的文件）。 */
function asUpload(file: SavedFile, mimeType: string) {
  return { name: file.name, mimeType, buffer: file.bytes };
}

/** 在家庭页添加 Test Dad，保存后进入他的详情页。 */
async function addDad(page: Page): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('family-add-person-button').click();
  await expect(page.getByTestId('person-new')).toBeVisible();
  await page.getByTestId('person-form-nickname-input').fill(DAD.nickname);
  await fillDate(page, 'person-form-tracking-start', DAD.trackingStart);
  // 有永久居民开始日期但没确认记录覆盖区间：结果是"需要确认"，报告标"未完成"。
  await fillDate(page, 'person-form-pr-start', DAD.trackingStart);
  await page.getByTestId('person-form-save-button').click();
  await expect(page.getByTestId('person-detail')).toBeVisible();
}

/** 打开出行页并把当前人员切到指定的人。 */
async function openTripsFor(page: Page, name: string): Promise<void> {
  await openSection(page, 'trips');
  await page.getByTestId('person-switcher-select').selectOption({ label: name });
}

/** 为一个人录入一次出行，可带出行目的。 */
async function addTrip(
  page: Page,
  name: string,
  trip: { departure: string; returnDate: string },
  purpose?: string,
): Promise<void> {
  await openTripsFor(page, name);
  await page.getByTestId('trips-add-button').click();
  const dialog = page.getByTestId('trip-form-dialog');
  await expect(dialog).toBeVisible();
  await fillDate(page, 'trip-form-departure', trip.departure);
  await fillDate(page, 'trip-form-return', trip.returnDate);
  if (purpose) await page.getByTestId('trip-form-purpose-input').fill(purpose);
  await expect(page.getByTestId('trip-form-full-days')).toBeVisible();
  await page.getByTestId('trip-form-save-button').click();
  await expect(dialog).toBeHidden();
}

/** 建立 Test Mom 和 Test Dad，各录入一次出行；Mom 的出行目的以 `=` 开头。 */
async function setUpFamily(page: Page): Promise<void> {
  await completeOnboarding(page);
  await addDad(page);
  await addTrip(page, MOM.nickname, MOM_TRIP, BACKUP_TRIP_PURPOSE);
  await addTrip(page, DAD.nickname, DAD_TRIP);
}

/** 总览上每个人两张规则卡片的全部文字；两次读取相同，说明结果相同。 */
async function readResults(page: Page): Promise<Record<string, string>> {
  await openSection(page, 'overview');
  const out: Record<string, string> = {};
  for (const name of [MOM.nickname, DAD.nickname]) {
    await page.getByTestId('person-switcher-select').selectOption({ label: name });
    const region = page.getByRole('region', { name: `Results for ${name}` });
    await expect(region.getByTestId('card-status')).toHaveCount(2);
    out[name] = (await region.textContent()) ?? '';
  }
  return out;
}

/** 设置页：导出完整备份，返回下载的文件。 */
async function exportBackup(page: Page): Promise<SavedFile> {
  await openSection(page, 'settings');
  await page.getByTestId('backup-export-button').click();
  await expect(page.getByTestId('backup-export-dialog')).toBeVisible();
  await expect(page.getByTestId('backup-export-warning')).toContainText('not encrypted');
  const downloading = page.waitForEvent('download');
  await page.getByTestId('backup-export-confirm-button').click();
  const file = await readDownload(await downloading);
  await expect(page.getByTestId('backup-export-done')).toBeVisible();
  await page.getByTestId('backup-export-close-button').click();
  await expect(page.getByTestId('backup-export-dialog')).toBeHidden();
  return file;
}

/** 设置页：从备份文件恢复，等结果，点"关闭"。 */
async function restoreFrom(page: Page, file: SavedFile): Promise<void> {
  await openSection(page, 'settings');
  await page.getByTestId('backup-restore-button').click();
  await expect(page.getByTestId('restore-dialog')).toBeVisible();
  await page.getByTestId('restore-file-input').setInputFiles(asUpload(file, 'application/json'));
  await expect(page.getByTestId('restore-preview')).toBeVisible();
  await page.getByTestId('restore-confirm-button').click();
  // 恢复后应用回到总览，顶部显示恢复摘要。
  await expect(page.getByTestId('overview-page')).toBeVisible();
  await expect(page.getByTestId('restore-done-notice-text')).toContainText('Restored 2 people');
  await page.getByTestId('restore-done-notice-dismiss-button').click();
  await expect(page.getByTestId('restore-done-notice')).toBeHidden();
}

/** 设置页：打开重置对话框并输入确认文字。 */
async function openResetDialog(page: Page, typed = 'RESET'): Promise<void> {
  await openSection(page, 'settings');
  await page.getByTestId('privacy-reset-button').click();
  await expect(page.getByTestId('reset-dialog')).toBeVisible();
  await page.getByTestId('reset-confirm-input').fill(typed);
}

/** 设置页：重置所有数据，等回到引导。 */
async function resetAll(page: Page): Promise<void> {
  await openResetDialog(page);
  await expect(page.getByTestId('reset-confirm-button')).toBeEnabled();
  await page.getByTestId('reset-confirm-button').click();
  await expect(page.getByTestId('onboarding-language-step')).toBeVisible();
}

/** 导入一份 CSV 文件：预览出现后确认，等结果。 */
async function importCsv(
  page: Page,
  file: string | { name: string; mimeType: string; buffer: Buffer },
): Promise<void> {
  await openTripsFor(page, MOM.nickname);
  await page.getByTestId('trips-import-button').click();
  await expect(page.getByTestId('import-dialog')).toBeVisible();
  await page.getByTestId('import-file-input').setInputFiles(file);
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await page.getByTestId('import-confirm-button').click();
  await expect(page.getByTestId('import-result')).toBeVisible();
}

test.describe('backup, restore, reset and reports', () => {
  test('T-21: export a backup, reset, restore, and the overview results are the same', async ({
    page,
  }) => {
    await setUpFamily(page);
    const before = await readResults(page);
    expect(before[MOM.nickname]).toContain('/ 730');

    const backup = await exportBackup(page);
    expect(backup.name).toMatch(/\.json$/);
    const parsed = JSON.parse(backup.text) as {
      format: string;
      encrypted: boolean;
      data: Record<string, unknown[]>;
    };
    expect(parsed.format).toBe('resiva-backup');
    expect(parsed.encrypted).toBe(false);
    expect(parsed.data['people']).toHaveLength(2);
    await expect(page.getByTestId('backup-last-export')).not.toContainText('No backup');

    await resetAll(page);
    // 重置后只有重新建立的 Test Mom；Test Dad 不在了。
    await completeOnboarding(page);
    await openSection(page, 'family');
    await expect(
      page.getByTestId('person-list-link').filter({ hasText: DAD.nickname }),
    ).toHaveCount(0);

    await restoreFrom(page, backup);
    const after = await readResults(page);
    expect(after).toEqual(before);

    // 恢复和重置前都留下了恢复点。
    await openSection(page, 'settings');
    await expect(page.getByTestId('restore-point-item').first()).toBeVisible();
    await page.reload();
    expect(await readResults(page)).toEqual(before);
  });

  test('T-22: a backup file from a newer version is rejected and nothing changes', async ({
    page,
  }) => {
    await setUpFamily(page);
    const before = await readResults(page);

    await openSection(page, 'settings');
    await page.getByTestId('backup-restore-button').click();
    await expect(page.getByTestId('restore-dialog')).toBeVisible();
    await page.getByTestId('restore-file-input').setInputFiles(V6_FILE);
    await expect(page.getByTestId('restore-rejected')).toBeVisible();
    await expect(page.getByTestId('restore-reject-reason')).toContainText(
      'comes from a newer version of Resiva',
    );
    await expect(page.getByTestId('restore-confirm-button')).toHaveCount(0);
    await page.getByTestId('restore-close-button').click();
    await expect(page.getByTestId('restore-dialog')).toBeHidden();

    expect(await readResults(page)).toEqual(before);
  });

  test('T-24: cancelling the reset half way leaves the data unchanged', async ({ page }) => {
    await setUpFamily(page);
    const before = await readResults(page);

    await openResetDialog(page, 'RES');
    await expect(page.getByTestId('reset-confirm-button')).toBeDisabled();
    await page.getByTestId('reset-confirm-input').fill('RESET');
    await expect(page.getByTestId('reset-confirm-button')).toBeEnabled();
    await page.getByTestId('reset-cancel-button').click();
    await expect(page.getByTestId('reset-dialog')).toBeHidden();
    await expect(page.getByTestId('onboarding-language-step')).toHaveCount(0);

    expect(await readResults(page)).toEqual(before);
    await page.reload();
    expect(await readResults(page)).toEqual(before);
  });

  test('the trip list is exported as CSV and imported again after a reset', async ({ page }) => {
    await setUpFamily(page);

    await openSection(page, 'reports');
    await expect(page.getByTestId('csv-export-panel')).toBeVisible();
    await expect(page.getByTestId('csv-count')).toContainText('2');
    const downloading = page.waitForEvent('download');
    await page.getByTestId('csv-export-button').click();
    const csv = await readDownload(await downloading);
    await expect(page.getByTestId('csv-exported')).toBeVisible();
    expect(csv.name).toBe('resiva-trips-2021-12-21-2026-12-21.csv');
    expect([...csv.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.text).toContain(`${MOM.nickname},${MOM_TRIP.departure},${MOM_TRIP.returnDate}`);
    expect(csv.text).toContain(`${DAD.nickname},${DAD_TRIP.departure},${DAD_TRIP.returnDate}`);
    // 以 = 开头的出行目的在文件里带前缀，Excel 不会把它当公式。
    expect(csv.text).toContain(`'${BACKUP_TRIP_PURPOSE}`);

    await resetAll(page);
    await completeOnboarding(page);
    await addDad(page);
    await importCsv(page, asUpload(csv, 'text/csv'));
    await expect(page.getByTestId('import-result-summary')).toContainText('Imported 2 trips');
    await page.getByTestId('import-done-button').click();

    await page.getByTestId('trip-filter-person-select').selectOption('all');
    await expect(page.getByTestId('trip-list-row')).toHaveCount(2);
    // 前缀在导入时去掉，目的原样回来。
    const list = page.getByTestId('trip-list');
    await expect(list).toContainText(BACKUP_TRIP_PURPOSE);
    await expect(list).not.toContainText(`'${BACKUP_TRIP_PURPOSE}`);
  });

  test('the calculation report prints with the disclaimer and the incomplete mark on every page', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'page.pdf() only works in Chromium');

    await completeOnboarding(page);
    await addDad(page);
    await importCsv(page, REPORT_TRIPS_FILE);
    await expect(page.getByTestId('import-result-summary')).toContainText(
      `Imported ${REPORT_TRIP_COUNT} trips`,
    );
    await page.getByTestId('import-done-button').click();

    // Test Dad 没有确认记录覆盖区间，所以报告是"未完成"。
    await openSection(page, 'reports');
    await page.getByTestId('report-person-select').selectOption({ label: DAD.nickname });
    await expect(page.getByTestId('report-preview')).toBeVisible();
    await expect(page.getByTestId('report-computing')).toHaveCount(0);
    await expect(page.getByTestId('report-person')).toContainText(DAD.nickname);
    await expect(page.getByTestId('report-trip-row')).toHaveCount(REPORT_TRIP_COUNT);
    await expect(page.getByTestId('report-disclaimer-start-incomplete')).toBeVisible();
    await expect(page.getByTestId('report-print-button')).toBeEnabled();

    await page.emulateMedia({ media: 'print' });

    // 导航和选择区在打印时隐藏。
    await expect(page.getByTestId('nav-overview-link')).toBeHidden();
    await expect(page.getByTestId('report-person-select')).toBeHidden();
    await expect(page.getByTestId('report-print-button')).toBeHidden();

    // 免责声明和"未完成"在布局表格的表头和表尾里，可见；表头表尾每页重复。
    const head = page.locator('.report-layout > thead');
    const foot = page.locator('.report-layout > tfoot');
    for (const [part, testId] of [
      [head, 'report-disclaimer-page-head'],
      [foot, 'report-disclaimer-page-foot'],
    ] as const) {
      const disclaimer = part.getByTestId(testId);
      await expect(disclaimer).toBeVisible();
      await expect(disclaimer.getByTestId(`${testId}-text`)).toContainText(
        'not an IRCC official form',
      );
      await expect(disclaimer.getByTestId(`${testId}-incomplete`)).toBeVisible();
      await expect(disclaimer.getByTestId(`${testId}-incomplete`)).toContainText('Incomplete');
    }
    expect(await head.evaluate((element) => getComputedStyle(element).display)).toBe(
      'table-header-group',
    );
    expect(await foot.evaluate((element) => getComputedStyle(element).display)).toBe(
      'table-footer-group',
    );
    // 正文里的两处在打印时隐藏，避免重复。
    await expect(page.getByTestId('report-disclaimer-start')).toBeHidden();
    await expect(page.getByTestId('report-disclaimer-end')).toBeHidden();

    // 报告超过一页：PDF 里 `/Type /Page`（不算 `/Pages`）至少出现 2 次。
    const pdf = await page.pdf({ format: 'Letter' });
    const pageObjects = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? [];
    expect(pageObjects.length, 'pages in the PDF').toBeGreaterThanOrEqual(2);
  });

  test('a complete report has no incomplete mark', async ({ page }) => {
    await setUpFamily(page);
    await openSection(page, 'reports');
    await page.getByTestId('report-person-select').selectOption({ label: MOM.nickname });
    await expect(page.getByTestId('report-preview')).toBeVisible();
    await expect(page.getByTestId('report-person')).toContainText(MOM.nickname);
    await expect(page.getByTestId('report-disclaimer-start')).toBeVisible();
    await expect(page.getByTestId('report-disclaimer-start-incomplete')).toHaveCount(0);
    await expect(page.getByTestId('report-disclaimer-page-head-incomplete')).toHaveCount(0);
  });

  test('export, restore, reset and the report all work with no network', async ({
    page,
    context,
  }) => {
    await setUpFamily(page);
    const before = await readResults(page);
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('overview-page')).toBeVisible();

    const backup = await exportBackup(page);
    await restoreFrom(page, backup);
    expect(await readResults(page)).toEqual(before);

    await openSection(page, 'reports');
    await expect(page.getByTestId('report-preview')).toBeVisible();
    await expect(page.getByTestId('report-disclaimer-start')).toBeVisible();
    await expect(page.getByTestId('report-error')).toHaveCount(0);
    await expectNoSeriousA11yIssues(page, 'reports offline');

    await resetAll(page);
    await expect(page.getByTestId('onboarding-flow')).toBeVisible();
  });

  test('settings, dialogs and reports pass axe, fit the screen and have large touch targets', async ({
    page,
  }) => {
    await setUpFamily(page);
    const backup = await exportBackup(page);

    await openSection(page, 'settings');
    await expect(page.getByTestId('backup-section')).toBeVisible();
    await expect(page.getByTestId('privacy-section')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'settings');
    await expectNoHorizontalScroll(page, 'settings');
    await expectTouchTargets(page, 'body', 'settings');

    await page.getByTestId('backup-export-button').click();
    await expect(page.getByTestId('backup-export-dialog')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'export dialog');
    await expectNoHorizontalScroll(page, 'export dialog');
    await expectTouchTargets(page, '[data-testid="backup-export-dialog"]', 'export dialog');
    await page.getByTestId('backup-export-cancel-button').click();
    await expect(page.getByTestId('backup-export-dialog')).toBeHidden();

    await page.getByTestId('backup-restore-button').click();
    await expect(page.getByTestId('restore-dialog')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'restore dialog, choose a file');
    await expectTouchTargets(page, '[data-testid="restore-dialog"]', 'restore dialog, choose');
    await page
      .getByTestId('restore-file-input')
      .setInputFiles(asUpload(backup, 'application/json'));
    await expect(page.getByTestId('restore-preview')).toBeVisible();
    await expect(page.getByTestId('restore-in-backup')).toContainText('2 people');
    await expectNoSeriousA11yIssues(page, 'restore dialog, preview');
    await expectNoHorizontalScroll(page, 'restore dialog, preview');
    await expectTouchTargets(page, '[data-testid="restore-dialog"]', 'restore dialog, preview');
    await page.getByTestId('restore-cancel-button').click();
    await expect(page.getByTestId('restore-dialog')).toBeHidden();

    await openResetDialog(page, 'RES');
    await expectNoSeriousA11yIssues(page, 'reset dialog');
    await expectNoHorizontalScroll(page, 'reset dialog');
    await expectTouchTargets(page, '[data-testid="reset-dialog"]', 'reset dialog');
    await page.getByTestId('reset-cancel-button').click();
    await expect(page.getByTestId('reset-dialog')).toBeHidden();

    await openSection(page, 'reports');
    await expect(page.getByTestId('report-preview')).toBeVisible();
    await expect(page.getByTestId('csv-count')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'reports');
    await expectNoHorizontalScroll(page, 'reports');
    await expectTouchTargets(page, 'body', 'reports');
  });
});
