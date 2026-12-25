#!/usr/bin/env node
/**
 * 发布前性能实测入口（`npm run perf`；NFR6.33，security-design 10）。
 *
 * 做三件事：检查工作区干净（忽略 `docs/release/` 和 `.tmp/`）、构建生产版本、
 * 用 `apps/web/perf/perf.config.ts` 运行实测。不在 `verify` 和 CI 里。
 *
 * 快速模式（只用来证明脚本能跑，不写 `docs/release/performance.md`）：
 *   --smoke               只写 `.tmp/perf/performance-smoke.md`，允许工作区有未提交的改动
 *   --selfcheck-only      只跑自检（降速是否生效、路径标记是否正确）
 *   --only <id,id,...>    只跑列出的场景编号（例如 NFR6.1,NFR6.25）
 *   --repeats <n>         每项重复次数，默认 5；少于 5 时按快速模式处理
 *   --skip-build          不重新构建（使用已有的 apps/web/dist）
 * 同名环境变量：PERF_SMOKE=1、PERF_SELFCHECK_ONLY=1、PERF_ONLY、PERF_REPEATS、PERF_SKIP_BUILD=1。
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { checkCleanTree } from './lib/cleanTree.mjs';
import { ensureTmpDir } from './lib/tmpDir.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * @param {ReadonlyArray<string>} argv
 * @param {NodeJS.ProcessEnv} env
 */
export function parseOptions(argv, env) {
  const flag = (/** @type {string} */ name) => argv.includes(`--${name}`);
  const value = (/** @type {string} */ name) => {
    const at = argv.indexOf(`--${name}`);
    return at >= 0 ? argv[at + 1] : undefined;
  };
  const repeats = Number(value('repeats') ?? env['PERF_REPEATS'] ?? '5');
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 50) {
    throw new Error(`--repeats must be an integer from 1 to 50, got ${String(repeats)}`);
  }
  const only = value('only') ?? env['PERF_ONLY'] ?? '';
  const selfcheckOnly = flag('selfcheck-only') || env['PERF_SELFCHECK_ONLY'] === '1';
  const smoke =
    flag('smoke') || env['PERF_SMOKE'] === '1' || repeats < 5 || only !== '' || selfcheckOnly;
  return {
    repeats,
    only,
    selfcheckOnly,
    smoke,
    skipBuild: flag('skip-build') || env['PERF_SKIP_BUILD'] === '1',
  };
}

function build() {
  const args = ['run', 'build'];
  const [command, commandArgs] = process.env['npm_execpath']
    ? [process.execPath, [process.env['npm_execpath'], ...args]]
    : ['npm', args];
  execFileSync(command, commandArgs, { cwd: ROOT, stdio: 'inherit' });
}

function main() {
  const options = parseOptions(process.argv.slice(2), process.env);
  ensureTmpDir(ROOT, 'perf');

  const dirty = checkCleanTree(ROOT);
  if (dirty.length > 0) {
    if (!options.smoke) {
      console.error(
        'perf: the working tree has uncommitted changes (docs/release/ and .tmp/ ignored):',
      );
      for (const path of dirty) console.error(`  ${path}`);
      console.error('Commit or stash them first, so the result belongs to one commit.');
      process.exit(1);
    }
    console.error(`perf: smoke run on a dirty tree (${dirty.length} changed path(s)); allowed.`);
  }

  if (!options.skipBuild) build();

  const require = createRequire(import.meta.url);
  const cli = require.resolve('@playwright/test/cli');
  const args = [cli, 'test', '--config', 'apps/web/perf/perf.config.ts'];
  const env = {
    ...process.env,
    PERF_REPEATS: String(options.repeats),
    PERF_ONLY: options.only,
    PERF_SMOKE: options.smoke ? '1' : '0',
    PERF_SELFCHECK_ONLY: options.selfcheckOnly ? '1' : '0',
  };
  try {
    execFileSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env });
  } catch (caught) {
    const status = /** @type {{ status?: number | null }} */ (caught).status;
    process.exit(typeof status === 'number' && status !== 0 ? status : 1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`perf failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
