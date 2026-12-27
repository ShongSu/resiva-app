import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 列出目录下全部文件（含以点开头的，例如 `.vite/manifest.json`），不设例外。
 *
 * @param {string} root 要列出的目录
 * @returns {Map<string, string>} 相对路径（用 `/` 分隔）到文件内容 SHA-256 的映射
 */
export function hashTree(root) {
  /** @type {Map<string, string>} */
  const result = new Map();
  /** @param {string} relative */
  const walk = (relative) => {
    const entries = readdirSync(join(root, relative), { withFileTypes: true });
    for (const entry of entries) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(path);
      } else {
        result.set(
          path,
          createHash('sha256')
            .update(readFileSync(join(root, path)))
            .digest('hex'),
        );
      }
    }
  };
  walk('');
  return result;
}

/**
 * @typedef {object} Comparison
 * @property {boolean} identical 两边文件清单和每个文件的哈希完全相同
 * @property {string[]} onlyA 只在 A 里有的文件
 * @property {string[]} onlyB 只在 B 里有的文件
 * @property {string[]} different 两边都有但内容不同的文件
 */

/**
 * 比较两份文件清单（相对路径到哈希）。
 *
 * @param {ReadonlyMap<string, string>} a
 * @param {ReadonlyMap<string, string>} b
 * @returns {Comparison}
 */
export function compareManifests(a, b) {
  const onlyA = [...a.keys()].filter((path) => !b.has(path)).sort();
  const onlyB = [...b.keys()].filter((path) => !a.has(path)).sort();
  const different = [...a.keys()]
    .filter((path) => b.has(path) && a.get(path) !== b.get(path))
    .sort();
  return {
    identical: onlyA.length + onlyB.length + different.length === 0,
    onlyA,
    onlyB,
    different,
  };
}

/**
 * @param {string} dirA
 * @param {string} dirB
 * @returns {Comparison & { fileCount: number }}
 */
export function compareDirs(dirA, dirB) {
  const a = hashTree(dirA);
  const result = compareManifests(a, hashTree(dirB));
  return { ...result, fileCount: a.size };
}
