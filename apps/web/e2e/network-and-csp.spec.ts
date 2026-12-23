import {
  completeOnboarding,
  expect,
  MOM_TRIP,
  ORIGIN,
  prCard,
  saveTripInOpenDialog,
  test,
  waitForServiceWorker,
} from './fixtures';

/**
 * 本站之外不发任何请求、请求里不带个人数据（NFR2.1、NFR5.1，security-design 1、4）；
 * 生产 CSP 生效且流程中没有违规。每个测试结束时夹具还会再检查一次请求和 CSP 违规。
 */
test.describe('network and CSP', () => {
  test('page and Service Worker requests stay on this site and carry no test data', async ({
    page,
    requests,
  }) => {
    await completeOnboarding(page);
    await waitForServiceWorker(page);
    await page.getByTestId('overview-quick-add-trip-button').click();
    await saveTripInOpenDialog(page, MOM_TRIP);
    await page.reload();
    await expect(prCard(page).getByTestId('days-count')).toContainText('Days counted: 1,817 / 730');

    // 确认 Service Worker 发出的请求（预缓存下载）也被记录并检查了。
    const fromWorker = requests.filter((request) => request.fromServiceWorker);
    expect(fromWorker.length, 'Service Worker requests recorded').toBeGreaterThan(0);
    for (const request of requests.filter((item) => /^https?:/.test(item.url))) {
      expect(new URL(request.url).origin).toBe(ORIGIN);
    }
    // 应用本身不发送数据：没有 POST、PUT 等写请求。
    expect(requests.filter((request) => request.method !== 'GET').map((r) => r.url)).toEqual([]);
  });

  test('the production CSP is the first element in head and a dialog causes no violation', async ({
    page,
    cspViolations,
  }) => {
    await completeOnboarding(page);
    const first = await page.evaluate(() => {
      const element = document.head.firstElementChild;
      return {
        tag: element?.tagName ?? null,
        httpEquiv: element?.getAttribute('http-equiv') ?? null,
        content: element?.getAttribute('content') ?? '',
      };
    });
    expect(first.tag).toBe('META');
    expect(first.httpEquiv).toBe('Content-Security-Policy');
    expect(first.content).toContain("script-src 'self'");
    expect(first.content).toContain("connect-src 'self'");
    expect(first.content).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(first.content).not.toContain('ws://');

    // 流程中打开一次对话框（Radix 对话框会注入样式和焦点陷阱）。
    await page.getByTestId('overview-quick-add-trip-button').click();
    await expect(page.getByTestId('trip-form-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('trip-form-dialog')).toBeHidden();

    // 控制一下：内联脚本确实会被 CSP 拦下并报告，说明监听有效。
    await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'window.__inlineRan = true;';
      document.body.appendChild(script);
    });
    await expect.poll(() => cspViolations.length).toBe(1);
    expect(cspViolations[0]).toContain('script-src');
    expect(await page.evaluate(() => '__inlineRan' in window)).toBe(false);
    // 这条是有意触发的违规，清掉后夹具再检查流程中没有别的违规。
    cspViolations.length = 0;
  });
});
