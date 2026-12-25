import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 仓库根目录。 */
export const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
/** 临时目录：放原始结果和夹具，不进版本控制（里面有 `.gitignore`，内容是 `*`）。 */
export const TMP_DIR = join(ROOT, '.tmp');
export const PERF_TMP = join(TMP_DIR, 'perf');
export const FIXTURE_DIR = join(PERF_TMP, 'fixtures');
export const RESULTS_FILE = join(PERF_TMP, 'results.json');
/** 快速模式只写这里，不写 `docs/release/`。 */
export const SMOKE_REPORT_FILE = join(PERF_TMP, 'performance-smoke.md');
export const RELEASE_REPORT_FILE = join(ROOT, 'docs', 'release', 'performance.md');

/** 建好 `.tmp/`、里面的 `.gitignore` 和性能实测的子目录（不改仓库根的 `.gitignore`）。 */
export function ensurePerfTmp(): void {
  mkdirSync(FIXTURE_DIR, { recursive: true });
  writeFileSync(join(TMP_DIR, '.gitignore'), '*\n');
}
