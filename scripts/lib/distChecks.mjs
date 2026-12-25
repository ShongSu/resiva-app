/**
 * 构建产物检查的纯函数（U8 代码生成计划 Step 4；NFR2.23、NFR6.34、NFR9.8）。
 * 输入是文件列表和读取函数，输出是问题列表，不碰文件系统，便于单元测试。
 */
import { gzipSync } from 'node:zlib';
import { FIXTURE_PATH_FRAGMENT } from './fixtureSentinels.mjs';

/** 首屏 JS 的 gzip 上限：300 kB（NFR6.34）。 */
export const ENTRY_GZIP_LIMIT_BYTES = 307_200;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const TEST_PATH_PATTERNS = ['e2e/', 'test-fixtures', '__tests__', '.test.'];

/** @param {string} file */
const isJs = (file) => /\.(?:m?js)$/.test(file);

/**
 * `.map` 文件和 JS 末尾的 sourceMappingURL。
 * @param {string[]} files
 * @param {(file: string) => string} readText
 * @returns {string[]}
 */
export function findSourceMaps(files, readText) {
  /** @type {string[]} */
  const problems = [];
  for (const file of files) {
    if (file.endsWith('.map')) problems.push(`source map file: ${file}`);
    else if (isJs(file) && /\/\/[#@]\s*sourceMappingURL=/.test(readText(file))) {
      problems.push(`sourceMappingURL comment in ${file}`);
    }
  }
  return problems;
}

/**
 * 测试文件路径，以及 JS 里的夹具虚构名字和夹具包路径片段。
 * @param {string[]} files
 * @param {(file: string) => string} readText
 * @param {readonly string[]} sentinels
 * @returns {string[]}
 */
export function findTestData(files, readText, sentinels) {
  /** @type {string[]} */
  const problems = [];
  for (const file of files) {
    if (TEST_PATH_PATTERNS.some((pattern) => file.includes(pattern))) {
      problems.push(`test file in build output: ${file}`);
    }
    if (!isJs(file)) continue;
    const text = readText(file);
    for (const name of sentinels) {
      if (text.includes(name)) problems.push(`fixture name "${name}" found in ${file}`);
    }
    if (text.includes(FIXTURE_PATH_FRAGMENT)) {
      problems.push(`"${FIXTURE_PATH_FRAGMENT}" path fragment found in ${file}`);
    }
  }
  return problems;
}

/**
 * 读 PNG 的宽高；签名不对时返回 null。
 * @param {Uint8Array} buffer
 * @returns {{ width: number, height: number } | null}
 */
export function readPngSize(buffer) {
  if (buffer.length < 24) return null;
  if (!PNG_SIGNATURE.every((byte, index) => buffer[index] === byte)) return null;
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  // IHDR 数据块：8 字节签名、4 字节长度、4 字节类型，然后是宽和高。
  const type = String.fromCharCode(buffer[12], buffer[13], buffer[14], buffer[15]);
  if (type !== 'IHDR') return null;
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** @param {string} src */
const toFile = (src) => src.replace(/^\//, '').split(/[?#]/)[0];

/**
 * 清单里每个图标：文件存在、在预缓存清单里、PNG 宽高与 sizes 一致；
 * 并检查 apple-touch-icon 是 180x180。
 * @param {{ icons?: Array<{ src: string, sizes?: string, type?: string }> }} manifest
 * @param {string[]} files
 * @param {ReadonlySet<string>} precached 预缓存清单里的相对路径
 * @param {(file: string) => Uint8Array} readBuffer
 * @param {string} [appleTouchIcon] index.html 里 apple-touch-icon 的 href
 * @returns {string[]}
 */
export function checkManifestIcons(manifest, files, precached, readBuffer, appleTouchIcon) {
  /** @type {string[]} */
  const problems = [];
  const present = new Set(files);
  /**
   * @param {string} src
   * @param {string | undefined} expected "WxH"；SVG 的 any 不检查
   * @param {string} label
   */
  const checkOne = (src, expected, label) => {
    const file = toFile(src);
    if (!present.has(file)) {
      problems.push(`${label}: icon file missing: ${src}`);
      return;
    }
    if (!precached.has(file)) problems.push(`${label}: icon is not precached: ${src}`);
    if (!file.endsWith('.png') || !expected) return;
    const size = readPngSize(readBuffer(file));
    if (!size) {
      problems.push(`${label}: not a valid PNG: ${src}`);
      return;
    }
    const actual = `${size.width}x${size.height}`;
    if (actual !== expected) problems.push(`${label}: ${src} is ${actual}, expected ${expected}`);
  };
  for (const icon of manifest.icons ?? []) {
    checkOne(icon.src, icon.sizes && icon.sizes !== 'any' ? icon.sizes : undefined, 'manifest');
  }
  if (!appleTouchIcon) problems.push('index.html: apple-touch-icon link is missing');
  else checkOne(appleTouchIcon, '180x180', 'apple-touch-icon');
  return problems;
}

/**
 * 从 isEntry 的块沿静态 imports 收集 JS（不沿 dynamicImports），gzip 后合计。
 * @param {Record<string, { file: string, isEntry?: boolean, imports?: string[] }>} viteManifest
 * @param {(file: string) => Uint8Array} readBuffer
 * @returns {{ total: number, files: Array<{ file: string, gzip: number, raw: number }> }}
 */
export function entryJsGzipBytes(viteManifest, readBuffer) {
  /** @type {Set<string>} */
  const seen = new Set();
  /** @param {string} key */
  const visit = (key) => {
    if (seen.has(key)) return;
    const chunk = viteManifest[key];
    if (!chunk) return;
    seen.add(key);
    for (const imported of chunk.imports ?? []) visit(imported);
  };
  for (const [key, chunk] of Object.entries(viteManifest)) {
    if (chunk.isEntry) visit(key);
  }
  const files = [...seen]
    .map((key) => viteManifest[key].file)
    .filter(isJs)
    .map((file) => {
      const buffer = readBuffer(file);
      return { file, gzip: gzipSync(buffer).length, raw: buffer.length };
    });
  return { total: files.reduce((sum, item) => sum + item.gzip, 0), files };
}
