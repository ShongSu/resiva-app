import type { Page } from '@playwright/test';
import {
  completeOnboarding,
  DAD,
  expect,
  expectNoSeriousA11yIssues,
  fillDate,
  MOM,
  openSection,
  SHARED_TRIP,
  test,
} from './fixtures';

/**
 * 出行三个流程（US3.5、US3.6、US3.7；functional-spec WF1 至 WF3）。
 * 只用虚构人物和写死的日期；网络和 CSP 检查由夹具对每个用例自动执行（请求里也不得出现这里的日期和目的），
 * 这里再做 axe 扫描，并在两个视口（360 px 和 1280 px）下断言触摸目标不小于 44×44 px。
 */

/**
 * 范围内每个可点的控件（按钮、链接、输入框、下拉框、摘要、标签页）都不小于 44×44 px。
 * 复选框和单选按钮看它的标签（标签是实际的点击区域）；仅供读屏的元素和隐藏元素不算。
 */
async function expectTouchTargets(page: Page, selector: string, label: string): Promise<void> {
  const offenders = await page.locator(selector).evaluate((root) => {
    const controls = root.querySelectorAll<HTMLElement>(
      'button, a[href], input, select, textarea, summary, [role="tab"], [role="checkbox"], [role="radio"], [role="option"]',
    );
    const small: string[] = [];
    for (const control of controls) {
      if (control.closest('.sr-only') || control.closest('[aria-hidden="true"]')) continue;
      if ((control as HTMLInputElement).type === 'hidden') continue;
      const style = getComputedStyle(control);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      let box = control.getBoundingClientRect();
      const isChoice =
        control.getAttribute('role') === 'checkbox' ||
        (control as HTMLInputElement).type === 'checkbox' ||
        (control as HTMLInputElement).type === 'radio';
      if (isChoice) {
        const owner =
          control.closest('label') ??
          (control.id ? document.querySelector(`label[for="${control.id}"]`) : null);
        if (owner) box = owner.getBoundingClientRect();
      }
      if (box.width === 0 && box.height === 0) continue;
      if (box.width < 44 || box.height < 44) {
        const name =
          control.getAttribute('data-testid') ??
          control.getAttribute('aria-label') ??
          control.textContent?.trim() ??
          '';
        small.push(`${control.tagName.toLowerCase()} ${name} ${box.width}x${box.height}`);
      }
    }
    return small;
  });
  expect(offenders, `touch targets under 44x44 px in ${label}`).toEqual([]);
}

/** 在家庭页添加 Test Dad，保存后回到出行页。 */
async function addDad(page: Page): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('family-add-person-button').click();
  await expect(page.getByTestId('person-new')).toBeVisible();
  await page.getByTestId('person-form-nickname-input').fill(DAD.nickname);
  await fillDate(page, 'person-form-tracking-start', DAD.trackingStart);
  await page.getByTestId('person-form-save-button').click();
  await expect(page.getByTestId('person-detail')).toBeVisible();
}

/** 在出行页添加 Mom 和 Dad 的共享出行（共用日期、一个目的地和目的），并切到"全部家人"。 */
async function addSharedTrip(page: Page, scan: boolean): Promise<void> {
  await openSection(page, 'trips');
  // 刚添加完 Dad 时当前人员是他；先切回 Test Mom，表单就默认勾选她。
  await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
  await expect(page.getByTestId('trip-list-empty')).toBeVisible();
  await page.getByTestId('trips-add-button').click();
  const dialog = page.getByTestId('trip-form-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('checkbox', { name: MOM.nickname, exact: true })).toBeChecked();
  await page.getByRole('checkbox', { name: DAD.nickname, exact: true }).click();
  await fillDate(page, 'trip-form-departure', SHARED_TRIP.departure);
  await fillDate(page, 'trip-form-return', SHARED_TRIP.returnDate);
  await expect(page.getByTestId('trip-form-full-days')).toBeVisible();
  await page.getByTestId('trip-form-destination-input').fill('japan');
  await page.getByTestId('trip-form-destination-input').press('Enter');
  await expect(page.getByTestId('trip-form-destination-tag')).toContainText('Japan');
  await page.getByTestId('trip-form-purpose-input').fill(SHARED_TRIP.purpose);
  if (scan) {
    await expectNoSeriousA11yIssues(page, 'add shared trip dialog');
    await expectTouchTargets(page, '[data-testid="trip-form-dialog"]', 'add shared trip dialog');
  }
  await page.getByTestId('trip-form-save-button').click();
  await expect(dialog).toBeHidden();
  await page.getByTestId('trip-filter-person-select').selectOption('all');
  await expect(page.getByTestId('trip-list-row')).toHaveCount(2);
}

const editButton = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^Edit ${name}’s trip`) });
const deleteButton = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^Delete ${name}’s trip`) });

test.describe('trips', () => {
  test('a shared trip is added once and shows for both people', async ({ page }) => {
    await completeOnboarding(page);
    await addDad(page);
    await addSharedTrip(page, true);

    const rows = page.getByTestId('trip-list-row');
    for (let index = 0; index < 2; index += 1) {
      await expect(rows.nth(index)).toContainText('Aug 2, 2026');
      await expect(rows.nth(index)).toContainText('Aug 12, 2026');
      await expect(rows.nth(index)).toContainText('Japan');
      await expect(rows.nth(index)).toContainText(SHARED_TRIP.purpose);
    }
    // 每个人一行，行里写明和谁一起去。
    await expect(
      rows.filter({ has: page.getByRole('button', { name: /^Edit Test Mom’s/ }) }),
    ).toContainText('Test Dad');
    await expect(
      rows.filter({ has: page.getByRole('button', { name: /^Edit Test Dad’s/ }) }),
    ).toContainText('Test Mom');
    await expect(page.getByTestId('trip-list')).toContainText('Test Mom');
    await expect(page.getByTestId('trip-list')).toContainText('Test Dad');
    await expectNoSeriousA11yIssues(page, 'trips with a shared trip');
    await expectTouchTargets(page, 'body', 'trips page with a shared trip');

    // 刷新后还在（本地存储），Dad 当前人员视图里也有这条出行。
    await page.reload();
    await expect(page.getByTestId('trip-list-row')).toHaveCount(1);
    await page.getByTestId('person-switcher-select').selectOption({ label: DAD.nickname });
    await expect(page.getByTestId('trip-list-row')).toHaveCount(1);
    await expect(page.getByTestId('trip-list-row')).toContainText('Aug 12, 2026');
  });

  test('a shared trip can be edited for one person or for everyone, after a preview', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await addDad(page);
    await addSharedTrip(page, false);

    // 所有同行人：改返回日期和目的，两个人都变。
    await editButton(page, 'Test Mom').click();
    const scope = page.getByTestId('trip-scope-dialog');
    await expect(scope).toBeVisible();
    await expect(page.getByTestId('trip-scope-this-person-radio')).toBeChecked();
    await expect(page.getByTestId('trip-scope-this-person-radio')).toBeFocused();
    await expectNoSeriousA11yIssues(page, 'who to change dialog');
    await expectTouchTargets(page, '[data-testid="trip-scope-dialog"]', 'who to change dialog');
    await page.getByTestId('trip-scope-all-participants-radio').click();
    await page.getByTestId('trip-scope-continue-button').click();
    await expect(page.getByTestId('trip-form-dialog')).toBeVisible();
    await fillDate(page, 'trip-form-return', SHARED_TRIP.editedReturn);
    await page.getByTestId('trip-form-purpose-input').fill('Family reunion');
    await page.getByTestId('trip-form-save-button').click();
    const preview = page.getByTestId('trip-preview-dialog');
    await expect(preview).toBeVisible();
    const changed = page.getByTestId('trip-preview-changed');
    await expect(changed).toContainText('Test Mom');
    await expect(changed).toContainText('Test Dad');
    await expectNoSeriousA11yIssues(page, 'trip change preview');
    await expectTouchTargets(page, '[data-testid="trip-preview-dialog"]', 'trip change preview');
    await expect(page.getByTestId('trip-preview-confirm-button')).toBeEnabled();
    await page.getByTestId('trip-preview-confirm-button').click();
    await expect(page.getByTestId('trip-form-dialog')).toBeHidden();
    const rows = page.getByTestId('trip-list-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Aug 14, 2026');
    await expect(rows.nth(1)).toContainText('Aug 14, 2026');
    await expect(rows.nth(0)).toContainText('Family reunion');

    // 只改这一个人：同行人名单和共同内容只读，预览只列 Dad，Mom 不变。
    await editButton(page, 'Test Dad').click();
    await expect(page.getByTestId('trip-scope-this-person-radio')).toBeChecked();
    await page.getByTestId('trip-scope-continue-button').click();
    await expect(page.getByTestId('trip-form-shared-read-only')).toBeVisible();
    await expect(page.getByTestId('trip-form-purpose-input')).toHaveAttribute('readonly', '');
    await expect(page.getByRole('checkbox', { name: DAD.nickname, exact: true })).toBeDisabled();
    await fillDate(page, 'trip-form-return', SHARED_TRIP.dadEditedReturn);
    await page.getByTestId('trip-form-save-button').click();
    await expect(preview).toBeVisible();
    await expect(page.getByTestId('trip-preview-changed')).toContainText('Test Dad');
    await expect(page.getByTestId('trip-preview-changed')).not.toContainText('Test Mom');
    await expect(page.getByTestId('trip-preview-confirm-button')).toBeEnabled();
    await page.getByTestId('trip-preview-confirm-button').click();
    await expect(page.getByTestId('trip-form-dialog')).toBeHidden();
    const dadRow = rows.filter({
      has: page.getByRole('button', { name: /^Edit Test Dad’s trip/ }),
    });
    await expect(dadRow).toContainText('Aug 16, 2026');
    const momRow = rows.filter({
      has: page.getByRole('button', { name: /^Edit Test Mom’s trip/ }),
    });
    await expect(momRow).toContainText('Aug 14, 2026');
    await expectNoSeriousA11yIssues(page, 'trips after editing');
    await expectTouchTargets(page, 'body', 'trips page after editing');

    // 刷新后仍是这样。
    await page.reload();
    await page.getByTestId('trip-filter-person-select').selectOption('all');
    await expect(page.getByTestId('trip-list-row')).toHaveCount(2);
    await expect(page.getByTestId('trip-list')).toContainText('Aug 16, 2026');
  });

  test('a shared trip is deleted for one person first, then completely', async ({ page }) => {
    await completeOnboarding(page);
    await addDad(page);
    await addSharedTrip(page, false);

    // 只删 Dad：预览列出保留的同行人，默认焦点在"取消"。
    await deleteButton(page, 'Test Dad').click();
    await expect(page.getByTestId('trip-scope-this-person-radio')).toBeChecked();
    await page.getByTestId('trip-scope-continue-button').click();
    const dialog = page.getByTestId('trip-delete-dialog');
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('trip-delete-cancel-button')).toBeFocused();
    await expect(page.getByTestId('trip-preview-removed')).toContainText('Test Dad');
    await expect(page.getByTestId('trip-preview-kept')).toContainText('Test Mom');
    await expect(page.getByTestId('trip-delete-confirm-button')).toBeEnabled();
    await expectNoSeriousA11yIssues(page, 'delete shared trip dialog');
    await expectTouchTargets(page, '[data-testid="trip-delete-dialog"]', 'delete dialog');

    // 取消：什么都没变。
    await page.getByTestId('trip-delete-cancel-button').click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('trip-list-row')).toHaveCount(2);

    await deleteButton(page, 'Test Dad').click();
    await page.getByTestId('trip-scope-continue-button').click();
    await expect(page.getByTestId('trip-delete-confirm-button')).toBeEnabled();
    await page.getByTestId('trip-delete-confirm-button').click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('trip-list-row')).toHaveCount(1);
    await expect(page.getByTestId('trip-list-row')).toContainText('Aug 12, 2026');

    // Mom 是最后一个人：不再问"删谁"，整条出行一起删除。
    await deleteButton(page, 'Test Mom').click();
    await expect(page.getByTestId('trip-scope-dialog')).toBeHidden();
    await expect(page.getByTestId('trip-preview-trip-deleted')).toBeVisible();
    await expect(page.getByTestId('trip-delete-confirm-button')).toBeEnabled();
    await page.getByTestId('trip-delete-confirm-button').click();
    await expect(page.getByTestId('trip-list-empty')).toBeVisible();
    await expectNoSeriousA11yIssues(page, 'trips after deleting');
    await expectTouchTargets(page, 'body', 'empty trips page');

    await page.reload();
    await expect(page.getByTestId('trip-list-empty')).toBeVisible();
  });
});
