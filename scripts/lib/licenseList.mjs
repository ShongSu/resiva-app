/**
 * 从 package-lock.json（lockfileVersion 3）计算生产依赖的许可证列表（security-design 第 5 节）。
 * 纯函数，便于用假锁文件测试。
 */
import { evaluateLicense } from './spdx.mjs';

/**
 * @typedef {{ name: string, version: string, license: string }} LicenseEntry
 * @typedef {{ version?: string, license?: unknown, dev?: boolean, devOptional?: boolean,
 *   link?: boolean }} LockPackage
 * @typedef {{ packages?: Record<string, LockPackage> }} Lockfile
 */

const MARKER = 'node_modules/';

/**
 * 生产依赖：路径以 node_modules/ 开头，不是 dev 或 devOptional，不是工作区链接。
 * 包名取最后一个 node_modules/ 之后的部分（处理作用域包和嵌套依赖）。
 * @param {Lockfile} lockfile
 * @returns {Array<{ name: string, version: string, license: unknown }>}
 */
export function collectProductionPackages(lockfile) {
  /** @type {Array<{ name: string, version: string, license: unknown }>} */
  const result = [];
  for (const [path, entry] of Object.entries(lockfile.packages ?? {})) {
    if (!path.startsWith(MARKER)) continue;
    if (entry.dev === true || entry.devOptional === true || entry.link === true) continue;
    const name = path.slice(path.lastIndexOf(MARKER) + MARKER.length);
    result.push({ name, version: entry.version ?? '', license: entry.license });
  }
  return result;
}

/**
 * @param {Lockfile} lockfile
 * @returns {{ entries: LicenseEntry[], problems: string[] }}
 */
export function buildLicenseList(lockfile) {
  /** @type {LicenseEntry[]} */
  const entries = [];
  /** @type {string[]} */
  const problems = [];
  for (const pkg of collectProductionPackages(lockfile)) {
    const verdict = evaluateLicense(pkg.license);
    if (!verdict.ok) {
      problems.push(
        `${pkg.name}@${pkg.version}: ${verdict.reason} (value: ${JSON.stringify(pkg.license ?? null)})`,
      );
    }
    entries.push({
      name: pkg.name,
      version: pkg.version,
      license: typeof pkg.license === 'string' ? pkg.license : '',
    });
  }
  entries.sort(
    (a, b) => a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en'),
  );
  return { entries, problems };
}

/** 提交到仓库的 JSON 的统一文本形式。 @param {LicenseEntry[]} entries */
export function serializeLicenseList(entries) {
  return `${JSON.stringify(entries, null, 2)}\n`;
}
