#!/usr/bin/env node
/**
 * 生产依赖漏洞检查（cicd-pipeline 第 2 节第 8 步；NFR2.5，security-design 5）。
 * 运行 `npm audit --omit=dev --json`，生产依赖有高危（high）或严重（critical）漏洞时失败，
 * 只放过 `docs/security/audit-exceptions.json` 中由产品负责人批准、且没有过复查日期的例外。
 * 首选的处理方式仍是用 npm `overrides` 固定到没有漏洞的版本；例外名单只用于暂时没有修复版本的情况。
 *
 * 例外名单格式：
 * { "exceptions": [ { "package": "名称", "advisories": ["GHSA-…"], "reason": "…",
 *                     "approvedBy": "product owner", "reviewBy": "YYYY-MM-DD" } ] }
 * `advisories` 为空或省略时放过该包的全部高危漏洞。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const EXCEPTIONS_FILE = join(ROOT, 'docs', 'security', 'audit-exceptions.json');
const FAILING_SEVERITIES = new Set(['high', 'critical']);

/**
 * @typedef {{ package: string, advisories?: string[], reviewBy: string }} AuditException
 * @typedef {{ severity?: string, fixAvailable?: unknown,
 *   via?: Array<string | { url?: string, source?: string | number, title?: string }> }} Vulnerability
 */

function runAudit() {
  const args = ['audit', '--omit=dev', '--json'];
  // 由 npm 脚本启动时用同一个 npm；直接运行时退回 PATH 上的 npm。
  const [command, commandArgs] = process.env.npm_execpath
    ? [process.execPath, [process.env.npm_execpath, ...args]]
    : ['npm', args];
  try {
    return execFileSync(command, commandArgs, {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (caught) {
    const error = /** @type {{ stdout?: unknown, message?: string } | null | undefined} */ (caught);
    // npm audit 发现漏洞时以非零状态退出，结果仍在 stdout 里。
    if (error && typeof error.stdout === 'string' && error.stdout.trim().startsWith('{')) {
      return error.stdout;
    }
    throw new Error(`npm audit could not run: ${error?.message ?? String(caught)}`, {
      cause: caught,
    });
  }
}

/** @param {string} today */
function loadExceptions(today) {
  const parsed = JSON.parse(readFileSync(EXCEPTIONS_FILE, 'utf8'));
  if (!parsed || !Array.isArray(parsed.exceptions)) {
    throw new Error('docs/security/audit-exceptions.json must contain an "exceptions" array');
  }
  /** @type {AuditException[]} */
  const active = [];
  /** @type {string[]} */
  const problems = [];
  for (const entry of parsed.exceptions) {
    if (typeof entry?.package !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry?.reviewBy ?? '')) {
      problems.push(`invalid exception entry: ${JSON.stringify(entry)}`);
    } else if (entry.reviewBy < today) {
      problems.push(`exception for ${entry.package} passed its review date ${entry.reviewBy}`);
    } else {
      active.push(entry);
    }
  }
  return { active, problems };
}

/** 一个包的漏洞来源（GHSA 网址或编号）；来源是另一个包时返回该包名。 */
/** @param {Vulnerability} vulnerability */
function advisoriesOf(vulnerability) {
  return (vulnerability.via ?? []).map((via) =>
    typeof via === 'string' ? via : (via.url ?? via.source ?? via.title ?? 'unknown'),
  );
}

/**
 * @param {string} name
 * @param {Vulnerability} vulnerability
 * @param {AuditException[]} exceptions
 */
function isExcepted(name, vulnerability, exceptions) {
  return exceptions.some((entry) => {
    if (entry.package !== name) return false;
    const listed = entry.advisories ?? [];
    if (listed.length === 0) return true;
    return advisoriesOf(vulnerability).every((advisory) =>
      listed.some((id) => String(advisory).includes(id)),
    );
  });
}

function main() {
  const today = new Date().toISOString().slice(0, 10);
  const { active, problems } = loadExceptions(today);
  const report = JSON.parse(runAudit());
  const vulnerabilities = Object.entries(report.vulnerabilities ?? {});
  const failing = vulnerabilities.filter(
    ([name, vulnerability]) =>
      FAILING_SEVERITIES.has(vulnerability.severity) && !isExcepted(name, vulnerability, active),
  );
  for (const [name, vulnerability] of failing) {
    problems.push(
      `${vulnerability.severity}: ${name} (${advisoriesOf(vulnerability).join(', ')})` +
        (vulnerability.fixAvailable ? ' - fix available' : ' - no fix available'),
    );
  }
  if (problems.length > 0) {
    console.error(`audit:check failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  const total = report.metadata?.vulnerabilities?.total ?? vulnerabilities.length;
  process.stdout.write(
    `audit:check passed: no unexcepted high or critical vulnerabilities in production dependencies ` +
      `(${total} total of any severity, ${active.length} active exception(s)).\n`,
  );
}

try {
  main();
} catch (error) {
  console.error(`audit:check failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
