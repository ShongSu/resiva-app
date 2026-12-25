#!/usr/bin/env node
/**
 * 构建产物检查（cicd-pipeline 第 2 节第 9a 步；NFR2.1、NFR6.2、FR20.2）。
 * 在 `npm run build` 之后运行，检查 apps/web/dist：
 * 1. `dist/index.html` 的 `<head>` 第一个子元素是生产 CSP 标签，脚本规则严格，没有内联脚本。
 * 2. 从 `dist/sw.js` 读出预缓存清单：应被预缓存的每个文件都在清单里（排除 `sw.js` 和 `workbox-*.js`），
 *    清单包含 `manifest.webmanifest`，清单里的每一项都存在、都是本站相对网址，没有跨域网址。
 * 任一项不满足时列出全部问题并以非零状态退出。
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENTRY_GZIP_LIMIT_BYTES,
  checkManifestIcons,
  entryJsGzipBytes,
  findSourceMaps,
  findTestData,
} from './lib/distChecks.mjs';
import { FIXTURE_SENTINELS } from './lib/fixtureSentinels.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'apps', 'web', 'dist');

// 与 vite.config.ts 中 workbox.globPatterns 的扩展名一致。
const PRECACHE_EXTENSIONS = ['js', 'css', 'html', 'woff2', 'svg', 'png', 'ico', 'webmanifest'];
const NOT_PRECACHED = [/^sw\.js$/, /^workbox-[\w-]+\.js$/];

// 生产 CSP 必须带的指令（security-design 1）。
const REQUIRED_DIRECTIVES = {
  'default-src': "'self'",
  'script-src': "'self'",
  'connect-src': "'self'",
  'worker-src': "'self'",
  'manifest-src': "'self'",
  'object-src': "'none'",
  'base-uri': "'self'",
  'form-action': "'self'",
};

/**
 * 按 POSIX 分隔符返回 dist 内的相对路径。
 * @param {string} directory
 * @returns {string[]}
 */
function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listFiles(path) : [relative(DIST, path).split(sep).join('/')];
  });
}

/**
 * @param {string} path
 * @param {string[]} problems
 * @returns {string | null}
 */
function readText(path, problems) {
  if (!existsSync(path)) {
    problems.push(`missing file: ${relative(ROOT, path)}`);
    return null;
  }
  return readFileSync(path, 'utf8');
}

/** @param {string} content */
function parseCsp(content) {
  return Object.fromEntries(
    content
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...values] = part.split(/\s+/);
        return [name.toLowerCase(), values.join(' ')];
      }),
  );
}

/**
 * `<head>` 之后、跳过空白和注释的第一个标签。
 * @param {string} html
 */
function firstHeadElement(html) {
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (!head) return null;
  const rest = html.slice(head.index + head[0].length).replace(/^(\s|<!--[\s\S]*?-->)+/, '');
  const tag = /^<([a-z][\w-]*)([^>]*)>/i.exec(rest);
  return tag ? { name: tag[1].toLowerCase(), attributes: tag[2] } : null;
}

/**
 * @param {string} attributes
 * @param {string} name
 */
function attribute(attributes, name) {
  const match = new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i').exec(attributes);
  return match ? match[1] : null;
}

/** @param {string[]} problems */
function checkIndexHtml(problems) {
  const html = readText(join(DIST, 'index.html'), problems);
  if (html === null) return;
  const first = firstHeadElement(html);
  const httpEquiv = first ? attribute(first.attributes, 'http-equiv') : null;
  if (!first || first.name !== 'meta' || httpEquiv !== 'Content-Security-Policy') {
    problems.push(
      'index.html: the first child of <head> is not the Content-Security-Policy meta tag',
    );
    return;
  }
  const csp = parseCsp(attribute(first.attributes, 'content') ?? '');
  for (const [name, value] of Object.entries(REQUIRED_DIRECTIVES)) {
    if (csp[name] !== value) {
      problems.push(`index.html: CSP ${name} is "${csp[name] ?? ''}", expected "${value}"`);
    }
  }
  if (/ws:|localhost|127\.0\.0\.1/.test(Object.values(csp).join(' '))) {
    problems.push('index.html: CSP still contains development sources');
  }
  for (const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\ssrc\s*=/.test(script[1]) || script[2].trim() !== '') {
      problems.push('index.html: inline <script> found (script-src forbids it)');
    }
  }
  for (const url of html.matchAll(/\s(?:src|href)\s*=\s*"([^"]+)"/gi)) {
    if (isCrossOrigin(url[1])) problems.push(`index.html: cross-origin URL ${url[1]}`);
  }
}

/** @param {string} url */
function isCrossOrigin(url) {
  return /^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith('//');
}

/**
 * 从 sw.js 中读出 precacheAndRoute 的清单。
 * @param {string[]} problems
 */
function readPrecacheManifest(problems) {
  const sw = readText(join(DIST, 'sw.js'), problems);
  if (sw === null) return null;
  const call = /precacheAndRoute\(\s*\[([\s\S]*?)\]\s*,/.exec(sw);
  if (!call) {
    problems.push('sw.js: precacheAndRoute manifest not found');
    return null;
  }
  const entries = [...call[1].matchAll(/url\s*:\s*"([^"]*)"\s*,\s*revision\s*:\s*(null|"[^"]*")/g)];
  if (entries.length === 0) problems.push('sw.js: precache manifest is empty');
  return entries.map((entry) => ({ url: entry[1], revision: entry[2] }));
}

/** @param {string} file */
function shouldBePrecached(file) {
  const name = file.split('/').pop() ?? file;
  const extension = name.split('.').pop() ?? '';
  return (
    PRECACHE_EXTENSIONS.includes(extension) && !NOT_PRECACHED.some((pattern) => pattern.test(file))
  );
}

/** @param {string[]} problems */
function checkPrecache(problems) {
  const manifest = readPrecacheManifest(problems);
  if (manifest === null) return;
  /** @type {Map<string, string>} */
  const revisions = new Map();
  for (const { url, revision } of manifest) {
    if (isCrossOrigin(url)) {
      problems.push(`sw.js: cross-origin URL in precache manifest: ${url}`);
      continue;
    }
    const file = url.replace(/^\//, '').split(/[?#]/)[0];
    if (!existsSync(join(DIST, file)))
      problems.push(`sw.js: precached file does not exist: ${url}`);
    if (revisions.has(file) && revisions.get(file) !== revision) {
      problems.push(`sw.js: ${url} appears twice with different revisions`);
    }
    revisions.set(file, revision);
  }
  if (!revisions.has('manifest.webmanifest')) {
    problems.push('sw.js: precache manifest does not include manifest.webmanifest');
  }
  for (const file of listFiles(DIST).filter(shouldBePrecached)) {
    if (!revisions.has(file)) problems.push(`sw.js: ${file} is not in the precache manifest`);
  }
  checkPlannerWorker(revisions, problems);
  return revisions;
}

/**
 * 规划 Worker（U5）：源文件存在时，构建出的带哈希的 Worker 文件（planner.worker 开头）
 * 必须存在，并且在预缓存清单里（离线也能对比）。跨源网址已在上面逐项检查。
 * @param {Map<string, string>} revisions
 * @param {string[]} problems
 */
function checkPlannerWorker(revisions, problems) {
  const source = join(ROOT, 'apps', 'web', 'src', 'features', 'planner', 'planner.worker.ts');
  if (!existsSync(source)) return;
  const built = listFiles(DIST).filter((file) => /(^|\/)planner\.worker[^/]*\.js$/.test(file));
  if (built.length === 0) {
    problems.push('dist: the planner worker file (planner.worker*.js) was not built');
    return;
  }
  for (const file of built) {
    if (!revisions.has(file)) {
      problems.push(`sw.js: planner worker ${file} is not in the precache manifest`);
    }
  }
}

/** @param {string} file */
const readDistBuffer = (file) => readFileSync(join(DIST, file));
/** @param {string} file */
const readDistText = (file) => readFileSync(join(DIST, file), 'utf8');

/**
 * U8：源码映射、测试数据、安装图标、首屏体积（NFR2.23、NFR6.34、NFR9.8）。
 * @param {Map<string, string> | undefined} precached
 * @param {string[]} problems
 * @returns {{ total: number, files: Array<{ file: string, gzip: number, raw: number }> } | null}
 */
function checkReleaseArtifacts(precached, problems) {
  const files = listFiles(DIST);
  problems.push(...findSourceMaps(files, readDistText));
  problems.push(...findTestData(files, readDistText, FIXTURE_SENTINELS));

  const manifestPath = join(DIST, 'manifest.webmanifest');
  const indexPath = join(DIST, 'index.html');
  if (existsSync(manifestPath) && existsSync(indexPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const apple = /<link\b[^>]*rel\s*=\s*"apple-touch-icon"[^>]*>/i.exec(
      readFileSync(indexPath, 'utf8'),
    );
    const appleHref = apple ? attribute(apple[0], 'href') : null;
    problems.push(
      ...checkManifestIcons(
        manifest,
        files,
        new Set(precached?.keys() ?? []),
        readDistBuffer,
        appleHref ?? undefined,
      ),
    );
  }

  const viteManifestPath = join(DIST, '.vite', 'manifest.json');
  if (!existsSync(viteManifestPath)) {
    problems.push('dist: .vite/manifest.json not found (build.manifest must be true)');
    return null;
  }
  const entry = entryJsGzipBytes(
    JSON.parse(readFileSync(viteManifestPath, 'utf8')),
    readDistBuffer,
  );
  if (entry.total > ENTRY_GZIP_LIMIT_BYTES) {
    problems.push(
      `first-screen JS is ${entry.total} bytes gzip, over the ${ENTRY_GZIP_LIMIT_BYTES} byte limit`,
    );
  }
  return entry;
}

function main() {
  /** @type {string[]} */
  const problems = [];
  if (!existsSync(DIST)) {
    console.error('check:dist: apps/web/dist not found. Run `npm run build` first.');
    process.exit(1);
  }
  checkIndexHtml(problems);
  const precached = checkPrecache(problems);
  const entry = checkReleaseArtifacts(precached, problems);
  if (problems.length > 0) {
    console.error(`check:dist failed (${problems.length} problem(s)):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  const raw = entry ? entry.files.reduce((sum, item) => sum + item.raw, 0) : 0;
  process.stdout.write(
    `check:dist passed: CSP meta is the first <head> child; ${precached?.size ?? 0} files precached, none cross-origin; ` +
      `first-screen JS ${entry?.total ?? 0} bytes gzip (${raw} bytes raw), limit ${ENTRY_GZIP_LIMIT_BYTES}.\n`,
  );
}

main();
