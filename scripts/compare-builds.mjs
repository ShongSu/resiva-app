#!/usr/bin/env node
/**
 * 两次构建比较入口（`npm run compare-builds`；NFR10.9，security-design 14）。
 *
 * 做的事：检查工作区干净（忽略 `docs/release/`、`.tmp/`、`aidlc/`）→ 用 `git worktree` 把当前提交
 * 两次检出到 `.tmp/build-a`、`.tmp/build-b`，各自 `npm ci` 和 `npm run build` → 比较两个
 * `apps/web/dist` 的全部文件清单和 SHA-256（不设例外）→ 删除工作树（失败时也删）→
 * 把结果写进 `docs/release/build.md` 的"两次构建比较"一节。有差异时列出文件，退出码非零。
 * 不在 `verify` 和 CI 里。
 *
 * 选项：
 *   --allow-dirty   工作区有未提交的改动时也运行，记录里写明（只用于首次运行；构建的仍是已提交的内容）
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareDirs } from './lib/compareDirs.mjs';
import { checkCleanTree } from './lib/cleanTree.mjs';
import { ensureTmpDir } from './lib/tmpDir.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LABELS = ['build-a', 'build-b'];
const SECTION_TITLE = '## 两次构建比较';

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

/** @param {string} buildsDir */
function removeWorktrees(buildsDir) {
  for (const label of LABELS) {
    const dir = join(buildsDir, label);
    try {
      if (existsSync(dir)) git(ROOT, 'worktree', 'remove', '--force', dir);
    } catch (error) {
      console.error(
        `compare-builds: could not remove worktree ${label}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    rmSync(dir, { recursive: true, force: true });
  }
  git(ROOT, 'worktree', 'prune');
}

/**
 * 把"两次构建比较"一节写进 build.md：文件已有这一节就替换它，没有就追加；文件不存在就新建。
 *
 * @param {string} file
 * @param {string} section
 */
function writeSection(file, section) {
  if (!existsSync(file)) {
    writeFileSync(file, `# 构建说明\n\n${section}`);
    return;
  }
  const text = readFileSync(file, 'utf8');
  const start = text.indexOf(SECTION_TITLE);
  if (start < 0) {
    writeFileSync(file, `${text.trimEnd()}\n\n${section}`);
    return;
  }
  const next = text.indexOf('\n## ', start + SECTION_TITLE.length);
  const tail = next < 0 ? '' : `\n${text.slice(next + 1)}`;
  writeFileSync(file, `${text.slice(0, start)}${section}${tail}`);
}

async function main() {
  const allowDirty = process.argv.slice(2).includes('--allow-dirty');
  const started = Date.now();
  const buildsDir = ensureTmpDir(ROOT);

  const dirty = checkCleanTree(ROOT);
  if (dirty.length > 0) {
    if (!allowDirty) {
      console.error(
        'compare-builds: the working tree has uncommitted changes (docs/release/, .tmp/ and aidlc/ ignored):',
      );
      for (const path of dirty) console.error(`  ${path}`);
      console.error('Commit them first, or use --allow-dirty (first run only) to record them.');
      process.exit(1);
    }
    console.error(`compare-builds: dirty tree allowed (${dirty.length} changed path(s)).`);
  }
  const worktrees = git(ROOT, 'worktree', 'list', '--porcelain')
    .split('\n')
    .filter((line) => line.startsWith('worktree '));
  if (worktrees.length !== 1) {
    throw new Error('git worktree list shows more than the main tree; remove the others first');
  }
  for (const label of LABELS) {
    if (existsSync(join(buildsDir, label))) {
      throw new Error(`.tmp/${label} already exists; remove it first`);
    }
  }

  const commit = git(ROOT, 'rev-parse', 'HEAD');
  const nodeVersion = process.version;
  const npmVersion = execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim();

  /** @type {ReturnType<typeof compareDirs> | undefined} */
  let result;
  try {
    for (const label of LABELS) {
      const dir = join(buildsDir, label);
      console.error(`compare-builds: checking out ${commit.slice(0, 7)} to ${dir}`);
      git(ROOT, 'worktree', 'add', '--detach', dir, commit);
      run('npm', ['ci'], dir);
      run('npm', ['run', 'build'], dir);
    }
    result = compareDirs(
      join(buildsDir, LABELS[0], 'apps', 'web', 'dist'),
      join(buildsDir, LABELS[1], 'apps', 'web', 'dist'),
    );
  } finally {
    removeWorktrees(buildsDir);
  }

  const seconds = Math.round((Date.now() - started) / 1000);
  const lines = [
    SECTION_TITLE,
    '',
    `- 日期：${today()}`,
    `- 比较的提交：\`${commit}\``,
    `- Node：${nodeVersion}；npm：${npmVersion}`,
    `- 方法：在 \`.tmp/build-a\`、\`.tmp/build-b\` 两次检出同一提交，各自 \`npm ci\` 和 \`npm run build\`，比较两个 \`apps/web/dist\` 的全部文件（包括 \`.vite/manifest.json\`）的清单和 SHA-256，不设例外。`,
    `- 文件数：${result.fileCount}`,
    `- 运行时间：${seconds} 秒`,
  ];
  if (dirty.length > 0) {
    lines.push(
      `- 运行时工作区有 ${dirty.length} 处未提交的改动（\`--allow-dirty\`）；两个工作树检出的是已提交的内容，构建不受这些改动影响。`,
    );
  }
  if (result.identical) {
    lines.push('- 结果：**相同**。文件清单和每个文件的 SHA-256 完全一致。');
  } else {
    lines.push('- 结果：**有差异**。');
    for (const path of result.onlyA) lines.push(`  - 只在 A 里：\`${path}\``);
    for (const path of result.onlyB) lines.push(`  - 只在 B 里：\`${path}\``);
    for (const path of result.different) lines.push(`  - 内容不同：\`${path}\``);
    lines.push('- 原因：（待查明后写在这里）');
  }
  lines.push('');
  writeSection(join(ROOT, 'docs', 'release', 'build.md'), lines.join('\n'));

  console.error(
    result.identical
      ? `compare-builds: identical (${result.fileCount} files, ${seconds}s)`
      : 'compare-builds: DIFFERENT',
  );
  if (!result.identical) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
