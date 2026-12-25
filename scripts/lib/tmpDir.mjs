import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 本机脚本的临时目录 `.tmp/`（基础设施设计）：不改仓库根的 `.gitignore`，
 * 而是在 `.tmp/` 里放一个内容为 `*` 的 `.gitignore`，让里面的一切都不进版本控制。
 * 返回要用的目录路径；`subdirs` 是 `.tmp/` 下要一起建好的子目录（例如 `perf`）。
 *
 * @param {string} root 仓库根目录
 * @param {...string} subdirs `.tmp/` 下的子目录
 * @returns {string} `.tmp/` 的路径（没有子目录时），或最后一个子目录的路径
 */
export function ensureTmpDir(root, ...subdirs) {
  const tmp = join(root, '.tmp');
  mkdirSync(tmp, { recursive: true });
  writeFileSync(join(tmp, '.gitignore'), '*\n');
  let last = tmp;
  for (const sub of subdirs) {
    last = join(tmp, sub);
    mkdirSync(last, { recursive: true });
  }
  return last;
}
