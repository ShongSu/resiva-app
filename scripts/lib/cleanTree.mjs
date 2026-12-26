import { execFileSync } from 'node:child_process';

/** 本机发布脚本写入的位置：检查工作区是否干净时不算改动（基础设施审阅）。 */
export const CLEAN_TREE_IGNORED_PREFIXES = ['docs/release/', '.tmp/', 'aidlc/'];

/**
 * 解析 `git status --porcelain` 的输出，返回不在忽略位置里的路径。
 * 重命名行（`R  旧 -> 新`）两个路径都要在忽略位置里才忽略。
 *
 * @param {string} porcelain `git status --porcelain` 的输出
 * @param {ReadonlyArray<string>} [ignoredPrefixes]
 * @returns {string[]} 有改动的路径
 */
export function dirtyPaths(porcelain, ignoredPrefixes = CLEAN_TREE_IGNORED_PREFIXES) {
  /** @type {string[]} */
  const dirty = [];
  for (const line of porcelain.split('\n')) {
    if (line.trim() === '') continue;
    const paths = line
      .slice(3)
      .split(' -> ')
      .map((path) => path.trim().replace(/^"|"$/g, ''));
    const ignored = paths.every((path) =>
      ignoredPrefixes.some((prefix) => path.startsWith(prefix)),
    );
    if (!ignored) dirty.push(paths.join(' -> '));
  }
  return dirty;
}

/**
 * 检查仓库工作区是否干净（忽略 `docs/release/` 和 `.tmp/`）。
 *
 * @param {string} root 仓库根目录
 * @returns {string[]} 有改动的路径；空数组表示干净
 */
export function checkCleanTree(root) {
  const output = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
  return dirtyPaths(output);
}
