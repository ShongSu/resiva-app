import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  chromium,
  expect,
  firefox,
  test,
  webkit,
  type BrowserContext,
  type BrowserType,
  type Page,
} from '@playwright/test';
import { buildRollbackBackup } from './fixtures';
import { fillDate, onboard, openSection, seed } from './helpers';
import { TMP_DIR } from './paths';

/**
 * 真实浏览器的回滚核对（NFR8.22，security-design 13）。三份构建依次在同一端口（4173）上预览，
 * 所以 IndexedDB 的源相同；每个浏览器用持久化的用户数据目录（`.tmp/rollback/<浏览器>/<步骤>`），
 * 整个步骤里不关闭，数据在换构建之间保留。`serviceWorkers: 'block'`：不注册 Service Worker，
 * 每次导航都从当前预览服务器取文件，核对的是数据格式的回滚，不是 Service Worker 的更新过程。
 *
 * 环境变量（由 `scripts/rollback-check.mjs` 设置）：
 *   ROLLBACK_BROWSER  chromium、firefox 或 webkit
 *   ROLLBACK_BUILDS   JSON：{ "v2": 仓库目录, "v3": 仓库目录, "v4": 仓库目录 }（各自已构建）
 *   ROLLBACK_RESULTS  结果 JSON 的路径
 * 缺少任何一个时整个文件跳过。
 */

type Label = 'v2' | 'v3' | 'v4';
const PORT = 4173;
const ORIGIN = `http://localhost:${PORT}`;
const BROWSER_NAME = process.env['ROLLBACK_BROWSER'] ?? '';
const BUILDS_JSON = process.env['ROLLBACK_BUILDS'] ?? '';
const RESULTS_FILE = process.env['ROLLBACK_RESULTS'] ?? '';
const TYPES: Readonly<Record<string, BrowserType>> = { chromium, firefox, webkit };
const BASELINE_FILE = join(TMP_DIR, 'rollback', 'fixtures', 'baseline.json');

const DAD = { nickname: 'Test Dad', trackingStart: '2020-05-01' } as const;
const DAD_TRIP = { departure: '2024-03-01', returnDate: '2024-03-11' } as const;
/** 计划 A：Mom 和 Dad 共享；计划 B：只有 Dad。 */
const PLAN_A = { departure: '2028-03-01', returnDate: '2028-03-20' } as const;
const PLAN_B = { departure: '2028-05-01', returnDate: '2028-05-10' } as const;
const MOM = 'Test Mom';
const SCALE_PERSON = 'Scale Person 01';

test.skip(
  !(BROWSER_NAME in TYPES) || BUILDS_JSON === '' || RESULTS_FILE === '',
  'ROLLBACK_BROWSER, ROLLBACK_BUILDS and ROLLBACK_RESULTS are required (use npm run rollback-check)',
);
test.describe.configure({ mode: 'serial' });

// ── 结果记录 ────────────────────────────────────────────────────────────────

interface CheckRecord {
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
}
interface StepRecord {
  readonly id: number;
  readonly title: string;
  status: 'pass' | 'fail';
  checks: CheckRecord[];
  error?: string;
}
interface ResultsFile {
  browser: string;
  userAgent: string;
  steps: StepRecord[];
}

function firstLine(caught: unknown): string {
  const text = caught instanceof Error ? caught.message : String(caught);
  return (text.split('\n')[0] ?? text).slice(0, 300);
}

function loadResults(): ResultsFile {
  try {
    return JSON.parse(readFileSync(RESULTS_FILE, 'utf8')) as ResultsFile;
  } catch {
    return { browser: BROWSER_NAME, userAgent: '', steps: [] };
  }
}

function saveStep(step: StepRecord, userAgent: string): void {
  const file = loadResults();
  file.userAgent = userAgent || file.userAgent;
  file.steps = [...file.steps.filter((item) => item.id !== step.id), step].sort(
    (a, b) => a.id - b.id,
  );
  mkdirSync(join(RESULTS_FILE, '..'), { recursive: true });
  writeFileSync(RESULTS_FILE, JSON.stringify(file, null, 2));
}

class Recorder {
  readonly record: StepRecord;
  constructor(id: number, title: string) {
    this.record = { id, title, status: 'pass', checks: [] };
  }
  /** 做一项核对：成功记下结果文字；失败记下原因后重新抛出，后面的断言不再继续。 */
  async check(label: string, action: () => Promise<string>): Promise<void> {
    try {
      this.record.checks.push({ label, ok: true, detail: await action() });
    } catch (caught) {
      this.record.checks.push({ label, ok: false, detail: firstLine(caught) });
      throw caught;
    }
  }
}

// ── 三份构建和预览服务器 ────────────────────────────────────────────────────

function buildRoots(): Record<Label, string> {
  return JSON.parse(BUILDS_JSON) as Record<Label, string>;
}

/** 构建的 `dist/index.html` 里 `<script type="module" src>` 的入口文件名（带内容哈希）。 */
function distEntry(buildRoot: string): string {
  const html = readFileSync(join(buildRoot, 'apps', 'web', 'dist', 'index.html'), 'utf8');
  for (const tag of html.match(/<script\b[^>]*>/g) ?? []) {
    if (!/\btype="module"/.test(tag)) continue;
    const src = /\bsrc="([^"]+)"/.exec(tag);
    if (src?.[1]) return src[1];
  }
  throw new Error(`ROLLBACK_NO_ENTRY: no module script in ${buildRoot}/apps/web/dist/index.html`);
}

async function reachable(): Promise<boolean> {
  try {
    await fetch(`${ORIGIN}/`, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

async function waitFor(
  condition: () => Promise<boolean>,
  what: string,
  ms = 60_000,
): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`ROLLBACK_TIMEOUT: ${what}`);
}

class PreviewServer {
  private child: ChildProcess | undefined;

  async start(buildRoot: string): Promise<void> {
    if (await reachable()) throw new Error(`ROLLBACK_PORT_BUSY: ${ORIGIN} already answers`);
    const vite = join(buildRoot, 'node_modules', 'vite', 'bin', 'vite.js');
    const child = spawn(
      process.execPath,
      [vite, 'preview', '--port', String(PORT), '--strictPort'],
      {
        cwd: join(buildRoot, 'apps', 'web'),
        stdio: 'ignore',
      },
    );
    this.child = child;
    await waitFor(async () => {
      if (child.exitCode !== null) throw new Error('ROLLBACK_PREVIEW_EXIT: vite preview exited');
      return reachable();
    }, 'vite preview did not answer');
  }

  async stop(): Promise<void> {
    const child = this.child;
    this.child = undefined;
    if (!child) return;
    if (child.exitCode === null) {
      const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
      child.kill('SIGTERM');
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    await waitFor(async () => !(await reachable()), 'the port was not released', 15_000);
  }
}

/** 一个步骤的浏览器会话：持久化用户数据目录，换构建时换服务器、换页面，用户数据目录不变。 */
class Session {
  private readonly server = new PreviewServer();
  private context: BrowserContext | undefined;
  private page: Page | undefined;
  private running: Label | undefined;
  userAgent = '';

  constructor(
    private readonly type: BrowserType,
    private readonly dir: string,
    private readonly roots: Record<Label, string>,
    private readonly entries: Record<Label, string>,
  ) {}

  async open(): Promise<void> {
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    this.context = await this.type.launchPersistentContext(this.dir, {
      serviceWorkers: 'block',
      baseURL: ORIGIN,
      viewport: { width: 1280, height: 800 },
    });
  }

  /** 换到指定构建并打开首页；先确认页面运行的是这份构建，不是则停止。 */
  async use(label: Label, init?: (page: Page) => Promise<void>): Promise<Page> {
    const context = this.context;
    if (!context) throw new Error('ROLLBACK_NOT_OPEN');
    // 先开新页面再关旧页面：持久化上下文里不能没有页面；旧页面关掉后才放开它占着的数据库连接。
    const fresh = await context.newPage();
    await this.page?.close();
    this.page = fresh;
    if (this.running !== label) {
      await this.server.stop();
      await this.server.start(this.roots[label]);
      this.running = label;
    }
    if (init) await init(fresh);
    await fresh.goto('/');
    if (!this.userAgent) this.userAgent = await fresh.evaluate(() => navigator.userAgent);
    const actual = await fresh.evaluate(
      () => document.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null,
    );
    const expected = this.entries[label];
    if (actual !== expected) {
      throw new Error(
        `ROLLBACK_WRONG_BUILD: expected the ${label} entry ${expected}, the page runs ${String(actual)}`,
      );
    }
    return fresh;
  }

  async close(): Promise<void> {
    try {
      await this.context?.close();
    } finally {
      await this.server.stop();
    }
  }
}

// ── 页面操作（三份构建都有的界面） ──────────────────────────────────────────

async function addPerson(page: Page, nickname: string, trackingStart: string): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('family-add-person-button').click();
  await expect(page.getByTestId('person-new')).toBeVisible();
  await page.getByTestId('person-form-nickname-input').fill(nickname);
  await fillDate(page, 'person-form-tracking-start', trackingStart);
  await page.getByTestId('person-form-save-button').click();
  await expect(page.getByTestId('person-detail')).toBeVisible();
}

async function peopleCount(page: Page): Promise<number> {
  await openSection(page, 'family');
  await expect(page.getByTestId('family-page')).toBeVisible();
  await expect(page.getByTestId('person-list-link').first()).toBeVisible();
  return page.getByTestId('person-list-link').count();
}

async function openTripsFor(page: Page, nickname: string): Promise<void> {
  await openSection(page, 'trips');
  await page.getByTestId('person-switcher-select').selectOption({ label: nickname });
}

async function addTrip(
  page: Page,
  nickname: string,
  trip: { departure: string; returnDate: string },
): Promise<void> {
  await openTripsFor(page, nickname);
  await page.getByTestId('trips-add-button').click();
  const dialog = page.getByTestId('trip-form-dialog');
  await expect(dialog).toBeVisible();
  await fillDate(page, 'trip-form-departure', trip.departure);
  await fillDate(page, 'trip-form-return', trip.returnDate);
  await expect(page.getByTestId('trip-form-full-days')).toBeVisible();
  await page.getByTestId('trip-form-save-button').click();
  await expect(dialog).toBeHidden();
}

async function tripRowCount(page: Page, nickname: string): Promise<number> {
  await openTripsFor(page, nickname);
  await expect(
    page.getByTestId('trip-list-row').or(page.getByTestId('trip-list-empty')).first(),
  ).toBeVisible();
  return page.getByTestId('trip-list-row').count();
}

async function openPlannedTab(page: Page, nickname: string): Promise<void> {
  await openTripsFor(page, nickname);
  await page.getByTestId('trips-tab-planned').click();
  await expect(page.getByTestId('trips-planned-tab')).toBeVisible();
}

async function plannedRowCount(page: Page, nickname: string): Promise<number> {
  await openPlannedTab(page, nickname);
  await expect(
    page
      .getByTestId('planned-row')
      .or(page.getByTestId('planned-empty'))
      .or(page.getByTestId('planned-skipped'))
      .first(),
  ).toBeVisible();
  return page.getByTestId('planned-row').count();
}

/** 以 `owner` 的标签添加一条计划，`others` 是要加上的同行人（版本 3 的界面）。 */
async function addPlan(
  page: Page,
  owner: string,
  others: ReadonlyArray<string>,
  plan: { departure: string; returnDate: string },
): Promise<void> {
  await openPlannedTab(page, owner);
  await page.getByTestId('planned-add-button').click();
  const dialog = page.getByTestId('planned-form-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: owner, exact: true })).toBeChecked();
  for (const other of others) {
    await dialog.getByRole('checkbox', { name: other, exact: true }).click();
  }
  await fillDate(page, 'planned-form-departure', plan.departure);
  await fillDate(page, 'planned-form-return', plan.returnDate);
  await page.getByTestId('planned-form-save-button').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('planned-row').first()).toBeVisible();
}

/** 设置页的恢复点列表：每个恢复点的摘要文字（没有恢复点时为空数组）。 */
async function restorePointTexts(page: Page): Promise<string[]> {
  await openSection(page, 'settings');
  await expect(
    page.getByTestId('restore-points-list').or(page.getByTestId('restore-points-empty')).first(),
  ).toBeVisible();
  return page.getByTestId('restore-point-summary').allInnerTexts();
}

async function expectNoStorageError(page: Page): Promise<void> {
  await expect(page.getByTestId('storage-error-page')).toHaveCount(0);
}

/** 删除人员（版本 2 和版本 3 的界面都有这个流程）。 */
async function deletePerson(page: Page, nickname: string): Promise<void> {
  await openSection(page, 'family');
  await page.getByTestId('person-list-link').filter({ hasText: nickname }).click();
  await page.getByTestId('manage-delete-button').click();
  await expect(page.getByTestId('delete-summary')).toBeVisible();
  await page.getByTestId('delete-confirm-button').click();
  await expect(page.getByTestId('family-deleted')).toContainText(`Deleted ${nickname}.`);
}

/** 让版本 4 的升级失败：新建 `restorePoints` 表时抛错，`versionchange` 事务中止。 */
async function failRestorePointsUpgrade(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = IDBDatabase.prototype.createObjectStore;
    IDBDatabase.prototype.createObjectStore = function (
      this: IDBDatabase,
      name: string,
      options?: IDBObjectStoreParameters,
    ) {
      if (name === 'restorePoints') {
        throw new DOMException('rollback-check: injected upgrade failure', 'AbortError');
      }
      return original.call(this, name, options);
    };
  });
}

// ── 三个步骤 ────────────────────────────────────────────────────────────────

async function runStep(
  id: number,
  title: string,
  body: (rec: Recorder, session: Session) => Promise<void>,
): Promise<void> {
  const type = TYPES[BROWSER_NAME] as BrowserType;
  const roots = buildRoots();
  const entries: Record<Label, string> = {
    v2: distEntry(roots.v2),
    v3: distEntry(roots.v3),
    v4: distEntry(roots.v4),
  };
  const session = new Session(
    type,
    join(TMP_DIR, 'rollback', BROWSER_NAME, `step${id}`),
    roots,
    entries,
  );
  const rec = new Recorder(id, title);
  try {
    await session.open();
    await body(rec, session);
  } catch (caught) {
    rec.record.status = 'fail';
    rec.record.error = firstLine(caught);
    throw caught;
  } finally {
    try {
      await session.close();
    } finally {
      saveStep(rec.record, session.userAgent);
    }
  }
}

test('步骤 1：版本 4 用版本 3 打开再回来', async () => {
  test.setTimeout(420_000);
  mkdirSync(join(BASELINE_FILE, '..'), { recursive: true });
  writeFileSync(BASELINE_FILE, JSON.stringify(buildRollbackBackup()));
  await runStep(1, '版本 4 用版本 3 打开再回来', async (rec, session) => {
    let page = await session.use('v4');
    let baselinePoints: string[] = [];
    await rec.check('版本 4：恢复家庭基准备份，建出恢复点', async () => {
      await seed(page, BASELINE_FILE);
      const people = await peopleCount(page);
      expect(people).toBe(3);
      baselinePoints = await restorePointTexts(page);
      expect(baselinePoints.length).toBeGreaterThan(0);
      return `人员 ${people}，恢复点 ${baselinePoints.length}`;
    });
    page = await session.use('v3');
    await rec.check('版本 3：页面正常，人员和计划可读', async () => {
      await expect(page.getByTestId('overview-page')).toBeVisible();
      await expectNoStorageError(page);
      const people = await peopleCount(page);
      const plans = await plannedRowCount(page, SCALE_PERSON);
      expect(people).toBe(3);
      expect(plans).toBe(3);
      return `人员 ${people}，计划 ${plans}`;
    });
    await rec.check('版本 3：写入一个人和一次出行', async () => {
      await addPerson(page, DAD.nickname, DAD.trackingStart);
      await addTrip(page, DAD.nickname, DAD_TRIP);
      const people = await peopleCount(page);
      const trips = await tripRowCount(page, DAD.nickname);
      expect(people).toBe(4);
      expect(trips).toBe(1);
      return `人员 ${people}，${DAD.nickname} 的出行 ${trips}`;
    });
    page = await session.use('v4');
    await rec.check('换回版本 4：数据和恢复点列表完好', async () => {
      await expect(page.getByTestId('overview-page')).toBeVisible();
      await expectNoStorageError(page);
      const people = await peopleCount(page);
      const trips = await tripRowCount(page, DAD.nickname);
      const plans = await plannedRowCount(page, SCALE_PERSON);
      const points = await restorePointTexts(page);
      expect(people).toBe(4);
      expect(trips).toBe(1);
      expect(plans).toBe(3);
      expect(points).toEqual(baselinePoints);
      return `人员 ${people}，${DAD.nickname} 的出行 ${trips}，计划 ${plans}，恢复点 ${points.length}（与回滚前相同）`;
    });
  });
});

test('步骤 2：版本 4 升级失败，再用版本 3 打开', async () => {
  test.setTimeout(420_000);
  await runStep(2, '版本 4 升级失败，再用版本 3 打开', async (rec, session) => {
    let page = await session.use('v3');
    await rec.check('版本 3：新建库，一人加 Dad 和一次出行', async () => {
      await onboard(page);
      await addPerson(page, DAD.nickname, DAD.trackingStart);
      await addTrip(page, DAD.nickname, DAD_TRIP);
      const people = await peopleCount(page);
      const trips = await tripRowCount(page, DAD.nickname);
      expect(people).toBe(2);
      expect(trips).toBe(1);
      return `人员 ${people}，${DAD.nickname} 的出行 ${trips}`;
    });
    page = await session.use('v4', failRestorePointsUpgrade);
    await rec.check('版本 4：升级失败，显示存储错误页', async () => {
      await expect(page.getByTestId('storage-error-page')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('overview-page')).toHaveCount(0);
      const title = (await page.getByTestId('storage-error-page').locator('h1').innerText()).trim();
      return `显示存储错误页（标题：${title}）`;
    });
    page = await session.use('v3');
    await rec.check('再用版本 3 打开：数据与之前相同', async () => {
      await expect(page.getByTestId('overview-page')).toBeVisible();
      await expectNoStorageError(page);
      const people = await peopleCount(page);
      const trips = await tripRowCount(page, DAD.nickname);
      expect(people).toBe(2);
      expect(trips).toBe(1);
      return `人员 ${people}，${DAD.nickname} 的出行 ${trips}`;
    });
  });
});

test('步骤 3：版本 3 的库用版本 2 删除有计划的人', async () => {
  test.setTimeout(420_000);
  await runStep(3, '版本 3 的库用版本 2 删除有计划的人', async (rec, session) => {
    let page = await session.use('v3');
    await rec.check('版本 3：新建库，计划 A（Mom 和 Dad 共享）和计划 B（只有 Dad）', async () => {
      await onboard(page);
      await addPerson(page, DAD.nickname, DAD.trackingStart);
      await addPlan(page, MOM, [DAD.nickname], PLAN_A);
      await addPlan(page, DAD.nickname, [], PLAN_B);
      const people = await peopleCount(page);
      const momPlans = await plannedRowCount(page, MOM);
      const dadPlans = await plannedRowCount(page, DAD.nickname);
      expect(people).toBe(2);
      expect(momPlans).toBe(1);
      expect(dadPlans).toBe(2);
      return `人员 ${people}，${MOM} 的计划 ${momPlans}，${DAD.nickname} 的计划 ${dadPlans}`;
    });
    page = await session.use('v2');
    await rec.check('版本 2：打开，删除有计划的 Dad', async () => {
      await expect(page.getByTestId('overview-page')).toBeVisible();
      await expectNoStorageError(page);
      expect(await peopleCount(page)).toBe(2);
      await deletePerson(page, DAD.nickname);
      const people = await peopleCount(page);
      expect(people).toBe(1);
      return `版本 2 打开成功，删除后人员 ${people}`;
    });
    page = await session.use('v4');
    let skippedNotice = '';
    await rec.check('新构建（版本 4）：打开不报错，计划标签可读', async () => {
      await expect(page.getByTestId('overview-page')).toBeVisible();
      await expectNoStorageError(page);
      const plans = await plannedRowCount(page, MOM);
      const rowText = plans > 0 ? await page.getByTestId('planned-row').first().innerText() : '';
      const notice = page.getByTestId('planned-skipped');
      skippedNotice = (await notice.count()) > 0 ? (await notice.innerText()).trim() : '';
      return `${MOM} 的计划 ${plans} 行，第一行文字“${rowText.trim()}”；无法读取的提示：${skippedNotice || '没有显示'}`;
    });
    await rec.check('新构建（版本 4）：计划标签显示“有 N 条计划无法读取”', async () => {
      if (!/^\d+ planned trip records? couldn’t be read/.test(skippedNotice)) {
        throw new Error('没有显示“无法读取”的计数（孤立的计划参与记录没有被计入）');
      }
      return skippedNotice;
    });
  });
});
