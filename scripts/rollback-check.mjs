#!/usr/bin/env node
/**
 * 真实浏览器回滚核对入口（`npm run rollback-check`；NFR8.22，security-design 13）。
 *
 * 做的事：检查工作区干净（忽略 `docs/release/`、`.tmp/`、`aidlc/`）→ 用 `git worktree` 把版本 2
 * 的提交（92fbb78）和版本 3 的提交（08b5505）检出到 `.tmp/rollback-builds/`，各自 `npm ci` 和
 * `npm run build` → 构建当前提交（版本 4）→ 在本机已装的浏览器上运行
 * `apps/web/perf/rollback.spec.ts`（它自己依次在端口 4173 上起停三份构建的 `vite preview`）→
 * 删除工作树 → 写 `docs/release/rollback-check.md`。不在 `verify` 和 CI 里。
 *
 * 选项：
 *   --allow-dirty          工作区有未提交的改动时也运行，记录里写明来自工作区（只用于首次运行）
 *   --browsers a,b,...     只运行列出的浏览器（chromium、firefox、webkit）；默认运行本机已装的全部
 * 不安装浏览器：没有装的浏览器在记录里写明。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCleanTree } from './lib/cleanTree.mjs';
import { renderRecord } from './lib/rollbackRecord.mjs';
import { ensureTmpDir } from './lib/tmpDir.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ALL_BROWSERS = ['chromium', 'firefox', 'webkit'];
/** 版本 2：U4 时的提交；版本 3：U5 和 U7 时的提交。 */
const OLD_BUILDS = [
  { label: 'v2', dataVersion: 2, commit: '92fbb78', note: 'U4 时的构建（U5 回滚用）' },
  { label: 'v3', dataVersion: 3, commit: '08b5505', note: 'U5 和 U7 时的构建（U6 回滚用）' },
];

/**
 * @param {ReadonlyArray<string>} argv
 * @returns {{ allowDirty: boolean, browsers: string[] | null }}
 */
export function parseOptions(argv) {
  const at = argv.indexOf('--browsers');
  const named = at >= 0 ? (argv[at + 1] ?? '') : '';
  /** @type {string[] | null} */
  let browsers = null;
  if (at >= 0) {
    browsers = named.split(',').filter((name) => name !== '');
    const unknown = browsers.filter((name) => !ALL_BROWSERS.includes(name));
    if (browsers.length === 0 || unknown.length > 0) {
      throw new Error(`--browsers must list chromium, firefox or webkit, got "${named}"`);
    }
  }
  return { allowDirty: argv.includes('--allow-dirty'), browsers };
}

/**
 * @param {string} command
 * @param {string[]} args
 * @param {string} cwd
 */
function run(command, args, cwd) {
  const npmExec = process.env['npm_execpath'];
  const [file, fileArgs] =
    command === 'npm' && npmExec ? [process.execPath, [npmExec, ...args]] : [command, args];
  execFileSync(file, fileArgs, { cwd, stdio: 'inherit' });
}

/**
 * @param {string} cwd
 * @param {...string} args
 */
function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

/** @returns {string} 本地日期 YYYY-MM-DD */
function today() {
  const now = new Date();
  const pad = (/** @type {number} */ value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** @returns {boolean} `git worktree list` 里只剩主工作树 */
function onlyMainWorktree() {
  const lines = git(ROOT, 'worktree', 'list', '--porcelain')
    .split('\n')
    .filter((line) => line.startsWith('worktree '));
  return lines.length === 1;
}

function removeWorktrees(/** @type {string} */ buildsDir) {
  for (const build of OLD_BUILDS) {
    const dir = join(buildsDir, build.label);
    try {
      if (existsSync(dir)) git(ROOT, 'worktree', 'remove', '--force', dir);
    } catch (error) {
      console.error(
        `rollback-check: could not remove worktree ${build.label}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    // 工作树没被 git 登记时（例如检出中途失败），目录要自己删。
    rmSync(dir, { recursive: true, force: true });
  }
  git(ROOT, 'worktree', 'prune');
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const started = Date.now();
  const resultsDir = ensureTmpDir(ROOT, 'rollback');
  const buildsDir = ensureTmpDir(ROOT, 'rollback-builds');

  const dirty = checkCleanTree(ROOT);
  if (dirty.length > 0) {
    if (!options.allowDirty) {
      console.error(
        'rollback-check: the working tree has uncommitted changes (docs/release/, .tmp/ and aidlc/ ignored):',
      );
      for (const path of dirty) console.error(`  ${path}`);
      console.error('Commit them first, or use --allow-dirty (first run only) to record them.');
      process.exit(1);
    }
    console.error(`rollback-check: dirty tree allowed (${dirty.length} changed path(s)).`);
  }
  if (!onlyMainWorktree()) {
    throw new Error('git worktree list shows more than the main tree; remove the others first');
  }
  for (const build of OLD_BUILDS) {
    if (existsSync(join(buildsDir, build.label))) {
      throw new Error(`.tmp/rollback-builds/${build.label} already exists; remove it first`);
    }
  }

  const require = createRequire(import.meta.url);
  const playwright = require('@playwright/test');
  /** @type {Record<string, { executablePath(): string }>} */
  const types = {
    chromium: playwright.chromium,
    firefox: playwright.firefox,
    webkit: playwright.webkit,
  };
  const installed = ALL_BROWSERS.filter((name) => existsSync(types[name].executablePath()));
  const wanted = options.browsers ?? ALL_BROWSERS;

  /** @type {import('./lib/rollbackRecord.mjs').BrowserRecord[]} */
  const browsers = [];
  /** @type {boolean} */
  let worktreesRemoved;
  try {
    for (const build of OLD_BUILDS) {
      const dir = join(buildsDir, build.label);
      console.error(`rollback-check: checking out ${build.commit} to ${dir}`);
      git(ROOT, 'worktree', 'add', '--detach', dir, build.commit);
      run('npm', ['ci'], dir);
      run('npm', ['run', 'build'], dir);
    }
    console.error('rollback-check: building the current tree (data version 4)');
    run('npm', ['run', 'build'], ROOT);

    const roots = JSON.stringify({
      v2: join(buildsDir, 'v2'),
      v3: join(buildsDir, 'v3'),
      v4: ROOT,
    });
    const cli = require.resolve('@playwright/test/cli');
    for (const name of ALL_BROWSERS) {
      if (!wanted.includes(name)) {
        browsers.push({ name, ran: false, reason: '本次运行没有选它（--browsers）。' });
        continue;
      }
      if (!installed.includes(name)) {
        browsers.push({
          name,
          ran: false,
          reason: '本机没有这个 Playwright 版本所需的这种浏览器（按要求不安装）。',
        });
        continue;
      }
      mkdirSync(resultsDir, { recursive: true });
      const resultsFile = join(resultsDir, `results-${name}.json`);
      rmSync(resultsFile, { force: true });
      const browserStarted = Date.now();
      const outcome = spawnSync(
        process.execPath,
        [cli, 'test', '--config', 'apps/web/perf/rollback.config.ts'],
        {
          cwd: ROOT,
          stdio: 'inherit',
          env: {
            ...process.env,
            ROLLBACK_BROWSER: name,
            ROLLBACK_BUILDS: roots,
            ROLLBACK_RESULTS: resultsFile,
          },
        },
      );
      /** @type {{ userAgent?: string, steps?: import('./lib/rollbackRecord.mjs').StepRecord[] }} */
      let parsed = {};
      try {
        parsed = JSON.parse(readFileSync(resultsFile, 'utf8'));
      } catch {
        // 没有结果文件：整个运行在写出任何结果前就失败了。
      }
      browsers.push({
        name,
        ran: true,
        userAgent: parsed.userAgent,
        steps: parsed.steps ?? [],
        seconds: Math.round((Date.now() - browserStarted) / 1000),
        exitCode: outcome.status ?? 1,
      });
    }
  } finally {
    removeWorktrees(buildsDir);
    worktreesRemoved = onlyMainWorktree();
  }

  const currentCommit = git(ROOT, 'rev-parse', '--short', 'HEAD');
  const record = renderRecord({
    date: today(),
    builds: [
      ...OLD_BUILDS,
      {
        label: 'v4',
        dataVersion: 4,
        commit: currentCommit,
        note: dirty.length > 0 ? '当前构建，来自工作区（见下）' : '当前构建，来自这个提交',
      },
    ],
    dirtyPaths: dirty,
    browsers,
    totalSeconds: Math.round((Date.now() - started) / 1000),
    worktreesRemoved,
  });
  const out = join(ROOT, 'docs', 'release');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'rollback-check.md'), record);
  console.error('rollback-check: wrote docs/release/rollback-check.md');

  const failed = browsers.some(
    (browser) =>
      browser.ran &&
      (browser.exitCode !== 0 ||
        (browser.steps ?? []).length !== 3 ||
        (browser.steps ?? []).some((step) => step.status !== 'pass')),
  );
  if (failed || !worktreesRemoved || !browsers.some((browser) => browser.ran)) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(
      `rollback-check failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  });
}
