import {
  completeOnboarding,
  DAD,
  DAD_TRIP,
  expect,
  fillDate,
  MOM,
  MOM_TRIP,
  openSection,
  ORIGIN,
  saveTripInOpenDialog,
  test,
  waitForServiceWorker,
} from './fixtures';

/**
 * 离线和安装（US8.2、US8.3；PRD T-23、T-25）：
 * - T-23：首次加载后断网，新建人员、录入出行、刷新，数据仍在，总览重新计算；断网下导出 CSV 和打开报告。
 * - T-25：没有 beforeinstallprompt 时显示文字说明；有事件时显示安装按钮，appinstalled 后隐藏。
 * - 清单：用 CDP 的 Page.getAppManifest 断言没有错误，每个图标返回 200（只在 Chromium）。
 * - 设置三节不发跨源请求。
 * 只用虚构人物和写死的日期（今天固定为 2026-12-21）；全局的网络和 CSP 检查由夹具自动执行。
 */
test.describe('install and offline', () => {
  test('T-23: with no network a person and trips are created, survive a reload, and feed the overview', async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    await completeOnboarding(page);
    await waitForServiceWorker(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('overview-page')).toBeVisible();

    // 断网：新建 Test Dad。
    await openSection(page, 'family');
    await page.getByTestId('family-add-person-button').click();
    await page.getByTestId('person-form-nickname-input').fill(DAD.nickname);
    await fillDate(page, 'person-form-tracking-start', DAD.trackingStart);
    await page.getByTestId('person-form-save-button').click();
    await expect(page.getByTestId('person-form-status')).toHaveText('Saved.');

    // 断网：两个人各录入一次出行。
    await openSection(page, 'trips');
    await page.getByTestId('person-switcher-select').selectOption({ label: DAD.nickname });
    await page.getByTestId('trips-add-button').click();
    await saveTripInOpenDialog(page, DAD_TRIP);
    await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
    await page.getByTestId('trips-add-button').click();
    await saveTripInOpenDialog(page, MOM_TRIP);
    await expect(page.getByTestId('trip-list-row')).toHaveCount(1);

    // 仍然断网，刷新：人员、出行都在，总览重新计算（出行把 Test Mom 的天数从 1,826 减下来）。
    await page.reload();
    await openSection(page, 'family');
    await expect(page.getByTestId('person-list-link')).toHaveCount(2);
    await openSection(page, 'trips');
    await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
    await expect(page.getByTestId('trip-list-row')).toHaveCount(1);
    await expect(page.getByTestId('trip-list-row')).toContainText('Mar 11, 2026');
    await openSection(page, 'overview');
    await page.getByTestId('person-switcher-select').selectOption({ label: MOM.nickname });
    const days = page
      .getByRole('region', { name: `Results for ${MOM.nickname}` })
      .locator('[data-testid^="pr-card-"]')
      .getByTestId('days-count');
    await expect(days).toContainText('/ 730');
    await expect(days).not.toContainText('1,826 / 730');

    // 断网：导出 CSV（AC8.3.2）。
    await openSection(page, 'reports');
    await expect(page.getByTestId('csv-count')).toContainText('2');
    const downloading = page.waitForEvent('download');
    await page.getByTestId('csv-export-button').click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
    await expect(page.getByTestId('csv-exported')).toBeVisible();

    // 断网：打开报告。
    await expect(page.getByTestId('report-preview')).toBeVisible();
    await expect(page.getByTestId('report-error')).toHaveCount(0);
  });

  test('T-25: the install section explains installing, offers a button on the browser event, and hides it once installed', async ({
    page,
  }) => {
    await completeOnboarding(page);
    await openSection(page, 'settings');
    await expect(page.getByTestId('install-section')).toBeVisible();

    // 没有安装事件：显示文字说明和"不安装也能正常使用"。
    await expect(page.getByTestId('install-button')).toHaveCount(0);
    await expect(page.getByTestId('install-help')).toBeVisible();
    await expect(page.getByTestId('install-help')).toHaveAttribute(
      'data-help',
      /^(iosSafari|firefoxDesktop|otherBrowser)$/,
    );
    await expect(page.getByTestId('install-works-without')).toBeVisible();

    // 浏览器给出安装事件：显示安装按钮，点击后调用 prompt。
    const fire = () =>
      page.evaluate(() => {
        const event = new Event('beforeinstallprompt', { cancelable: true });
        (window as unknown as { __promptCalls: number }).__promptCalls = 0;
        Object.assign(event, {
          prompt: () => {
            (window as unknown as { __promptCalls: number }).__promptCalls += 1;
            return Promise.resolve();
          },
        });
        window.dispatchEvent(event);
      });
    await fire();
    await expect(page.getByTestId('install-button')).toBeVisible();
    await expect(page.getByTestId('install-help')).toHaveCount(0);
    await page.getByTestId('install-button').click();
    expect(
      await page.evaluate(() => (window as unknown as { __promptCalls: number }).__promptCalls),
    ).toBe(1);
    // 提示事件只能用一次，用过后按钮消失。
    await expect(page.getByTestId('install-button')).toHaveCount(0);

    // 再来一次事件，然后 appinstalled：显示"已安装"，按钮隐藏。
    await fire();
    await expect(page.getByTestId('install-button')).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await expect(page.getByTestId('install-installed')).toBeVisible();
    await expect(page.getByTestId('install-button')).toHaveCount(0);
    await expect(page.getByTestId('install-help')).toHaveCount(0);
  });

  test('the web app manifest has no errors and every icon loads', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Page.getAppManifest is a Chromium-only DevTools call');
    await page.goto('/');
    await expect(page.getByTestId('onboarding-language-step')).toBeVisible();
    const session = await page.context().newCDPSession(page);
    const manifest = (await session.send('Page.getAppManifest')) as {
      url?: string;
      errors: Array<{ message: string }>;
      data?: string;
    };
    expect(
      manifest.errors.map((error) => error.message),
      'manifest errors',
    ).toEqual([]);
    expect(manifest.url, 'manifest url').toBeTruthy();
    const parsed = JSON.parse(manifest.data ?? '{}') as {
      icons?: Array<{ src: string; sizes: string; purpose?: string }>;
    };
    const icons = parsed.icons ?? [];
    expect(icons.length, 'icons in the manifest').toBeGreaterThanOrEqual(3);
    expect(icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
    expect(icons.some((icon) => icon.sizes === '192x192')).toBe(true);
    expect(icons.some((icon) => icon.sizes === '512x512')).toBe(true);
    for (const icon of icons) {
      const response = await page.request.get(new URL(icon.src, manifest.url).toString());
      expect(response.status(), `icon ${icon.src}`).toBe(200);
      expect((await response.body()).length, `icon ${icon.src} size`).toBeGreaterThan(0);
    }
    const apple = await page.request.get('/icons/apple-touch-icon.png');
    expect(apple.status(), 'apple-touch-icon').toBe(200);
  });

  test('the three new settings sections make no cross-origin request', async ({
    page,
    requests,
  }) => {
    await completeOnboarding(page);
    const from = requests.length;
    await openSection(page, 'settings');
    for (const section of ['rule-sources-section', 'install-section', 'about-section']) {
      const element = page.getByTestId(section);
      await element.scrollIntoViewIfNeeded();
      await expect(element).toBeVisible();
    }
    // 官方链接只是链接，不会被页面自己请求；它们在新窗口里打开并带 noopener。
    const links = page.getByTestId('rule-sources-section').locator('a[target="_blank"]');
    expect(await links.count()).toBeGreaterThan(0);
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('rel', /noopener/);
    }
    const crossOrigin = requests
      .slice(from)
      .filter((request) => /^https?:/i.test(request.url))
      .filter((request) => new URL(request.url).origin !== ORIGIN)
      .map((request) => request.url);
    expect(crossOrigin, 'cross-origin requests from the settings page').toEqual([]);
  });
});
