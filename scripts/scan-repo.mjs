#!/usr/bin/env node
/**
 * 公开仓库前的全仓扫描（NFR12.10、NFR2.23）。
 * 对 `git ls-files` 列出的文件按 `scripts/lib/sensitivePatterns.mjs` 的模式逐行扫描，
 * 输出命中的文件和行号，以及跳过的目录和文件。有命中时以非零状态退出。
 * 只输出文件、行号和模式名称，不输出命中的原文。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSensitive } from './lib/sensitivePatterns.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// 工作记录目录，以及写有模式字面量的文件。
const SKIPPED_PREFIXES = ['aidlc/', '.kiro/'];
const SKIPPED_FILES = ['scripts/lib/sensitivePatterns.mjs', 'scripts/test/release-docs.test.ts'];

/** @param {string} file */
function isSkipped(file) {
  return SKIPPED_FILES.includes(file) || SKIPPED_PREFIXES.some((prefix) => file.startsWith(prefix));
}

const listed = execFileSync('git', ['ls-files', '-z'], {
  cwd: ROOT,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
  .split('\0')
  .filter(Boolean);

let scanned = 0;
let unreadable = 0;
let binary = 0;
let hitCount = 0;
/** @type {string[]} */
const output = [];

for (const file of listed) {
  if (isSkipped(file)) continue;
  /** @type {Buffer} */
  let content;
  try {
    content = readFileSync(join(ROOT, file));
  } catch {
    unreadable += 1;
    continue;
  }
  if (content.includes(0)) {
    binary += 1;
    continue;
  }
  scanned += 1;
  for (const hit of findSensitive(content.toString('utf8'))) {
    hitCount += 1;
    output.push(`${file}:${hit.line}  ${hit.name}`);
  }
}

/** @param {string} line */
const print = (line) => process.stdout.write(`${line}\n`);

print(`扫描 ${scanned} 个文件（二进制 ${binary} 个、读取失败 ${unreadable} 个未扫描）。`);
print(`跳过的目录：${SKIPPED_PREFIXES.join('、')}`);
print(`跳过的文件：${SKIPPED_FILES.join('、')}`);
if (hitCount === 0) {
  print('命中 0 处。');
} else {
  print(`命中 ${hitCount} 处：`);
  for (const line of output) print(`  ${line}`);
  process.exitCode = 1;
}
