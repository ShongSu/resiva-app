import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type Page, type Request } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * 端到端测试共用的夹具（代码生成计划 Step 17）：
 * - 固定"今天"为 2026-12-21（设备当地时间中午），测试不依赖系统当天日期（团队实践 Testing Posture）。
 * - 用 page.addInitScript 在每次页面加载时注册 securitypolicyviolation 监听，违规经 exposeFunction 报回测试。
 * - 记录上下文里的全部请求，包括 Service Worker 发出的请求（security-design 网络检查）。
 * 只用虚构人物和写死的日期。
 */
export const ORIGIN = 'http://localhost:4173';
export const FIXED_NOW = new Date('2026-12-21T12:00:00');

export const MOM = {
  nickname: 'Test Mom',
  trackingStart: '2019-01-01',
  prStart: '2019-01-01',
} as const;

export const DAD = {
  nickname: 'Test Dad',
  trackingStart: '2020-05-01',
} as const;

export const MOM_TRIP = { departure: '2026-03-01', returnDate: '2026-03-11' } as const;
export const DAD_TRIP = { departure: '2026-06-10', returnDate: '2026-06-20' } as const;
/** U3：Mom 和 Dad 的共享出行，以及编辑后的新返回日期；同样不得出现在任何请求里。 */
export const SHARED_TRIP = {
  departure: '2026-08-02',
  returnDate: '2026-08-12',
  purpose: 'Visiting family',
  editedReturn: '2026-08-14',
  dadEditedReturn: '2026-08-16',
} as const;

/** U5：一条未来的共享计划和一条已结束的计划（今天是 2026-12-21），同样不得出现在任何请求里。 */
export const FUTURE_PLAN = {
  departure: '2027-03-01',
  returnDate: '2027-03-20',
  purpose: 'Spring plan',
} as const;
export const PAST_PLAN = { departure: '2026-11-02', returnDate: '2026-11-12' } as const;

/** U4：两份虚构证件（今天是 2026-12-21），同样不得出现在任何请求里。 */
export const EXPIRED_PASSPORT = {
  type: 'passport',
  expiry: '2026-12-01',
  nickname: 'Blue cover',
} as const;
export const SOON_PR_CARD = {
  type: 'pr-card',
  expiry: '2027-01-05',
  nickname: 'Green card',
} as const;
/** 距今天 206 天：默认 180 天范围里看不到，365 天范围里看得到。 */
export const LATER_OTHER = { type: 'other', expiry: '2027-07-15', nickname: 'Old permit' } as const;

/**
 * U7：导入文件 `e2e/data/import-t2.csv`（规格 T2）里的昵称、日期和备注，以及导入前要先录入的两次已有出行；
 * 同样不得出现在任何请求里。
 */
export const IMPORT_EXISTING_MOM_TRIP = {
  departure: '2026-03-01',
  returnDate: '2026-03-10',
} as const;
export const IMPORT_EXISTING_DAD_TRIP = {
  departure: '2026-04-01',
  returnDate: '2026-04-10',
} as const;
export const IMPORT_FILE_VALUES: ReadonlyArray<string> = [
  'Nobody Here',
  'Test holiday',
  'Test note',
  '2025-12-20',
  '2026-01-05',
  '2026-02-01',
  '2026-02-05',
  '2026-02-10',
  '2026-03-10',
  '2026-04-01',
  '2026-04-05',
  '2026-04-08',
  '2026-04-10',
  '2026-05-01',
  '2026-05-05',
  '2026-05-10',
  '2026-05-15',
  '2026/05/20',
  '2026-05-20',
  '2026-05-25',
];

/**
 * U6：备份和报告测试用的数据。出行目的以 `=` 开头，用来检查 CSV 导出再导入后原样回来；
 * `e2e/data/report-trips.csv` 是给 Test Dad 的 60 次短途出行（让打印报告超过一页），
 * 里面的日期从文件里读出，同样不得出现在任何请求里。
 */
export const BACKUP_TRIP_PURPOSE = '=Test purpose';
export const REPORT_TRIPS_FILE = fileURLToPath(new URL('./data/report-trips.csv', import.meta.url));
export const REPORT_TRIP_COUNT = 60;
export const REPORT_TRIP_DATES: ReadonlyArray<string> = [
  ...new Set(readFileSync(REPORT_TRIPS_FILE, 'utf8').match(/\d{4}-\d{2}-\d{2}/g) ?? []),
];

/**
 * 申请进度：一份 PR 申请的三个步骤（今天是 2026-12-21，提交到今天共 203 天），
 * 以及登陆日期；同样不得出现在任何请求里。
 */
export const APPLICATION_STEPS: ReadonlyArray<readonly [preset: string, date: string]> = [
  ['submitted', '2026-06-01'],
  ['biometrics', '2026-07-15'],
  ['medical', '2026-08-20'],
];
export const APPLICATION_WAIT_DAYS = 203;
export const APPLICATION_LANDING_DATE = '2026-12-01';

/** 不得出现在任何请求网址或请求体里的测试数据（NFR5.1）。 */
export const SENSITIVE_VALUES: ReadonlyArray<string> = [
  ...APPLICATION_STEPS.map(([, date]) => date),
  APPLICATION_LANDING_DATE,
  BACKUP_TRIP_PURPOSE,
  ...REPORT_TRIP_DATES,
  EXPIRED_PASSPORT.expiry,
  EXPIRED_PASSPORT.nickname,
  SOON_PR_CARD.expiry,
  SOON_PR_CARD.nickname,
  LATER_OTHER.expiry,
  LATER_OTHER.nickname,
  MOM.nickname,
  DAD.nickname,
  MOM.trackingStart,
  DAD.trackingStart,
  MOM_TRIP.departure,
  MOM_TRIP.returnDate,
  DAD_TRIP.departure,
  DAD_TRIP.returnDate,
  SHARED_TRIP.departure,
  SHARED_TRIP.returnDate,
  SHARED_TRIP.purpose,
  SHARED_TRIP.editedReturn,
  SHARED_TRIP.dadEditedReturn,
  FUTURE_PLAN.departure,
  FUTURE_PLAN.returnDate,
  FUTURE_PLAN.purpose,
  PAST_PLAN.departure,
  PAST_PLAN.returnDate,
  ...IMPORT_FILE_VALUES,
];

export interface RecordedRequest {
  readonly url: string;
  readonly method: string;
  readonly postData: string | null;
  readonly fromServiceWorker: boolean;
}

interface Fixtures {
  readonly cspViolations: string[];
  readonly requests: RecordedRequest[];
}

function record(request: Request): RecordedRequest {
  return {
    url: request.url(),
    method: request.method(),
    postData: request.postData(),
    fromServiceWorker: request.serviceWorker() !== null,
  };
}

/** 网址或请求体里出现的测试数据（同时检查网址编码后的形式）。 */
export function leakedValues(request: RecordedRequest): string[] {
  const haystack = `${request.url}\n${request.postData ?? ''}`;
  let decoded = haystack;
  try {
    decoded = decodeURIComponent(haystack);
  } catch {
    // 不是合法的网址编码时只查原文。
  }
  return SENSITIVE_VALUES.filter((value) => haystack.includes(value) || decoded.includes(value));
}

/** 只检查网络请求（http、https、ws、wss）；data: 和 blob: 不经过网络。 */
export function isNetworkRequest(request: RecordedRequest): boolean {
  return /^(https?|wss?):/i.test(request.url);
}

export const test = base.extend<Fixtures>({
  // 每个测试都检查：全部请求只发往本站，且不含测试昵称和日期（NFR2.1、NFR5.1）。
  requests: [
    async ({ context }, provide) => {
      const requests: RecordedRequest[] = [];
      context.on('request', (request) => requests.push(record(request)));
      await provide(requests);
      const network = requests.filter(isNetworkRequest);
      expect(
        network.filter((request) => new URL(request.url).origin !== ORIGIN).map((r) => r.url),
        'cross-origin requests',
      ).toEqual([]);
      expect(
        network
          .map((request) => ({ url: request.url, leaked: leakedValues(request) }))
          .filter((entry) => entry.leaked.length > 0),
        'requests containing test data',
      ).toEqual([]);
    },
    { auto: true },
  ],
  // 每个测试都检查：没有 CSP 违规（NFR2.1，security-design 1）。
  cspViolations: [
    async ({ page }, provide) => {
      const violations: string[] = [];
      await page.exposeFunction('__resivaReportCsp', (text: string) => {
        violations.push(text);
      });
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          const report = (window as unknown as { __resivaReportCsp: (text: string) => void })
            .__resivaReportCsp;
          void report(`${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`);
        });
      });
      await provide(violations);
      expect(violations, 'CSP violations').toEqual([]);
    },
    { auto: true },
  ],
  // Playwright 夹具的回调参数命名为 provide，避免被 React Hooks 规则误认为 use() Hook。
  page: async ({ page }, provide) => {
    await page.clock.setFixedTime(FIXED_NOW);
    await provide(page);
  },
});

export { expect };

/** axe 扫描当前页面：不允许 serious 或 critical 级别的问题（NFR4.1）。 */
export async function expectNoSeriousA11yIssues(page: Page, label: string): Promise<void> {
  // 先等正在进行的 CSS 过渡（按钮的 transition-colors）结束：过渡中途的颜色不是用户最终看到的颜色，
  // 会让对比度检查时过时不过。
  await page.evaluate(async () => {
    // 无限循环的动画（如加载图标）永远不会结束，不等。
    const finite = document
      .getAnimations()
      .filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
    // 被打断的过渡会以 AbortError 结束，同样算结束。
    await Promise.allSettled(finite.map((animation) => animation.finished));
  });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      targets: violation.nodes.map((node) => node.target.join(' ')),
    }));
  expect(serious, `axe serious/critical issues on ${label}`).toEqual([]);
}

export async function fillDate(page: Page, testId: string, value: string): Promise<void> {
  await page.getByTestId(`${testId}-input`).fill(value);
}

/** 走完引导三步（英文），建立 Test Mom 并勾选"从开始记录日起记录完整"。 */
export async function completeOnboarding(
  page: Page,
  options: { scan?: boolean } = {},
): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('onboarding-language-step')).toBeVisible();
  if (options.scan) await expectNoSeriousA11yIssues(page, 'onboarding step 1');
  await page.getByTestId('onboarding-language-en-CA-button').click();

  await expect(page.getByTestId('onboarding-privacy-step')).toBeVisible();
  if (options.scan) await expectNoSeriousA11yIssues(page, 'onboarding step 2');
  await page.getByTestId('onboarding-privacy-continue-button').click();

  await expect(page.getByTestId('onboarding-person-step')).toBeVisible();
  if (options.scan) await expectNoSeriousA11yIssues(page, 'onboarding step 3');
  await page.getByTestId('onboarding-person-nickname-input').fill(MOM.nickname);
  await fillDate(page, 'onboarding-person-tracking-start', MOM.trackingStart);
  await fillDate(page, 'onboarding-person-pr-start', MOM.prStart);
  await page.getByTestId('onboarding-coverage-checkbox').click();
  await page.getByTestId('onboarding-person-submit-button').click();

  await expect(page.getByTestId('overview-page')).toBeVisible();
  await expect(prCard(page).getByTestId('card-status')).toHaveAttribute('data-status', 'met');
}

/** 总览上第一张 PR 居住义务卡片和入籍居住天数卡片（只有一个人时就是那个人的）。 */
export function prCard(page: Page) {
  return page.locator('[data-testid^="pr-card-"]').first();
}

export function citizenshipCard(page: Page) {
  return page.locator('[data-testid^="citizenship-card-"]').first();
}

/** 在人员详情页（Test Mom）添加一份证件，保存后回到总览。 */
export async function addDocumentViaUi(
  page: Page,
  document: { type: string; expiry: string; nickname: string },
): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('person-list-link').filter({ hasText: MOM.nickname }).click();
  await expect(page.getByTestId('person-detail')).toBeVisible();
  await page.getByTestId('document-add-button').click();
  const dialog = page.getByTestId('document-form-dialog');
  await expect(dialog).toBeVisible();
  await page.getByTestId('document-form-type-select').selectOption(document.type);
  await fillDate(page, 'document-form-expiry', document.expiry);
  await page.getByTestId('document-form-nickname-input').fill(document.nickname);
  await page.getByTestId('document-form-save-button').click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByTestId('document-list-item').filter({ hasText: document.nickname }),
  ).toBeVisible();
}

/** 打开家庭页里某个人的详情页。 */
export async function openPersonDetail(page: Page, nickname: string): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('person-list-link').filter({ hasText: nickname }).click();
  await expect(page.getByTestId('person-detail')).toBeVisible();
}

/** 在当前人员详情页添加一份 PR 申请和给定的步骤，保存后等弹窗关闭。 */
export async function addApplicationViaUi(
  page: Page,
  steps: ReadonlyArray<readonly [preset: string, date: string]>,
): Promise<void> {
  await page.getByTestId('application-add-button').click();
  const dialog = page.getByTestId('application-form-dialog');
  await expect(dialog).toBeVisible();
  for (const [preset, date] of steps) {
    await page.getByTestId('application-form-step-select').selectOption(preset);
    await fillDate(page, 'application-form-step-date', date);
    await page.getByTestId('application-form-step-add-button').click();
  }
  await expect(page.getByTestId('application-form-step-item')).toHaveCount(steps.length);
  await page.getByTestId('application-form-save-button').click();
  await expect(dialog).toBeHidden();
}

/** 虚构的出生日期：到固定的"今天"（2026-12-21）已满 18 岁，OAS 卡片显示统计结果。 */
export const MOM_BIRTH_DATE = '1990-06-15';

/** 在人员详情页给 Test Mom 填出生日期并保存，然后回到总览，OAS 卡片显示已计算的结果。 */
export async function addBirthDateViaUi(page: Page, birthDate: string): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('person-list-link').filter({ hasText: MOM.nickname }).click();
  await expect(page.getByTestId('person-form')).toBeVisible();
  await fillDate(page, 'person-form-birth', birthDate);
  await page.getByTestId('person-form-save-button').click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await openSection(page, 'overview');
}

/** 页面没有横向滚动（NFR4，360 px 窄屏）。 */
export async function expectNoHorizontalScroll(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth, `horizontal scroll on ${label}`).toBeLessThanOrEqual(
    overflow.clientWidth,
  );
}

/**
 * 范围内每个可点的控件（按钮、链接、输入框、下拉框、摘要、标签页）都不小于 44×44 px。
 * 复选框和单选按钮看它的标签（标签是实际的点击区域）；仅供读屏的元素和隐藏元素不算。
 */
export async function expectTouchTargets(
  page: Page,
  selector: string,
  label: string,
): Promise<void> {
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

/** 在已经打开的出行对话框里录入一次出行并保存。 */
export async function saveTripInOpenDialog(
  page: Page,
  trip: { departure: string; returnDate: string },
): Promise<void> {
  const dialog = page.getByTestId('trip-form-dialog');
  await expect(dialog).toBeVisible();
  await fillDate(page, 'trip-form-departure', trip.departure);
  await fillDate(page, 'trip-form-return', trip.returnDate);
  await expect(page.getByTestId('trip-form-full-days')).toBeVisible();
  await page.getByTestId('trip-form-save-button').click();
  await expect(dialog).toBeHidden();
}

/** 打开导航里的一个区域；手机是底部导航，桌面是侧栏，两种都用同一个 data-testid。 */
export async function openSection(
  page: Page,
  key: 'overview' | 'family' | 'trips' | 'reports' | 'settings',
): Promise<void> {
  await page.getByTestId(`nav-${key}-link`).click();
}

/** 等 Service Worker 激活并完成预缓存（离线测试的前提）。 */
export async function waitForServiceWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}
