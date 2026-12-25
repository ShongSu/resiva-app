#!/usr/bin/env node
/**
 * 生产依赖许可证（NFR2.24，security-design 第 5 节）。
 *   node scripts/licenses.mjs --write   生成 licenses.generated.json
 *   node scripts/licenses.mjs --check   重新计算并与已提交的文件比较，同时检查每个许可证
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLicenseList, serializeLicenseList } from './lib/licenseList.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LOCKFILE = join(ROOT, 'package-lock.json');
const OUTPUT = join(ROOT, 'apps/web/src/features/settings/about/licenses.generated.json');

function main() {
  const mode = process.argv[2];
  if (mode !== '--write' && mode !== '--check') {
    console.error('usage: node scripts/licenses.mjs --write | --check');
    process.exit(2);
  }
  const lockfile = JSON.parse(readFileSync(LOCKFILE, 'utf8'));
  const { entries, problems } = buildLicenseList(lockfile);
  const text = serializeLicenseList(entries);

  if (mode === '--write') {
    writeFileSync(OUTPUT, text);
    process.stdout.write(`wrote ${entries.length} production dependencies to ${OUTPUT}\n`);
    for (const problem of problems) console.error(`  license problem: ${problem}`);
    process.exit(problems.length > 0 ? 1 : 0);
  }

  let committed = '';
  try {
    committed = readFileSync(OUTPUT, 'utf8');
  } catch {
    problems.push('licenses.generated.json is missing; run: node scripts/licenses.mjs --write');
  }
  if (committed !== '' && committed !== text) {
    problems.push('licenses.generated.json is out of date; run: node scripts/licenses.mjs --write');
  }
  if (problems.length > 0) {
    console.error(`licenses:check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  process.stdout.write(
    `licenses:check passed: ${entries.length} production dependencies, all licenses allowed.\n`,
  );
}

try {
  main();
} catch (error) {
  console.error(`licenses:check failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
