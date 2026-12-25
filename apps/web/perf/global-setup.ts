import { rmSync, writeFileSync } from 'node:fs';
import { writeFixtures } from './fixtures';
import { ensurePerfTmp, RESULTS_FILE } from './paths';

/**
 * 每次运行开始前：建好 `.tmp/`（含内容为 `*` 的 `.gitignore`）、生成夹具、清空上一次的原始结果。
 * 原始结果写在 `.tmp/perf/results.json`。
 */
export default function globalSetup(): void {
  ensurePerfTmp();
  rmSync(RESULTS_FILE, { force: true });
  writeFileSync(RESULTS_FILE, JSON.stringify({ meta: {}, results: [] }));
  writeFixtures();
}
