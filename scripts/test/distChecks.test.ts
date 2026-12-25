import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  ENTRY_GZIP_LIMIT_BYTES,
  checkManifestIcons,
  entryJsGzipBytes,
  findSourceMaps,
  findTestData,
  readPngSize,
} from '../lib/distChecks.mjs';

/** 手写的最小 PNG 头：签名、IHDR 长度和类型、宽高，再补几个字节。 */
function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

const text = (content: Record<string, string>) => (file: string) => content[file] ?? '';

describe('findSourceMaps', () => {
  it('passes when there are no source maps', () => {
    expect(findSourceMaps(['assets/a.js'], text({ 'assets/a.js': 'let a=1;' }))).toEqual([]);
  });

  it('reports a .map file', () => {
    expect(findSourceMaps(['assets/a.js.map'], text({}))).toHaveLength(1);
  });

  it('reports a sourceMappingURL comment in JS', () => {
    const files = { 'assets/a.js': 'let a=1;\n//# sourceMappingURL=a.js.map' };
    expect(findSourceMaps(Object.keys(files), text(files))).toHaveLength(1);
  });
});

describe('findTestData', () => {
  const sentinels = ['Test Mom'];

  it('passes for clean output', () => {
    expect(findTestData(['assets/a.js'], text({ 'assets/a.js': 'hello' }), sentinels)).toEqual([]);
  });

  it('reports test paths', () => {
    for (const file of ['e2e/a.js', 'assets/test-fixtures.js', '__tests__/a.js', 'a.test.js']) {
      expect(findTestData([file], text({}), sentinels).length).toBeGreaterThan(0);
    }
  });

  it('reports a fixture name inside JS', () => {
    const files = { 'assets/a.js': 'const n="Test Mom";' };
    expect(findTestData(Object.keys(files), text(files), sentinels)).toHaveLength(1);
  });

  it('reports the fixture package path fragment inside JS', () => {
    const files = { 'assets/a.js': 'import "packages/test-fixtures/src/x"' };
    expect(findTestData(Object.keys(files), text(files), sentinels)).toHaveLength(1);
  });
});

describe('readPngSize', () => {
  it('reads width and height', () => {
    expect(readPngSize(png(192, 192))).toEqual({ width: 192, height: 192 });
  });

  it('rejects a wrong signature', () => {
    const bytes = png(192, 192);
    bytes[0] = 0;
    expect(readPngSize(bytes)).toBeNull();
  });

  it('rejects data that is too short', () => {
    expect(readPngSize(new Uint8Array(4))).toBeNull();
  });
});

describe('checkManifestIcons', () => {
  const manifest = {
    icons: [
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
  };
  const files = ['icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
  const precached = new Set(files);
  const read = (file: string) => (file.includes('apple') ? png(180, 180) : png(192, 192));
  const apple = '/icons/apple-touch-icon.png';

  it('passes for correct icons', () => {
    expect(checkManifestIcons(manifest, files, precached, read, apple)).toEqual([]);
  });

  it('reports a missing file', () => {
    const problems = checkManifestIcons(manifest, ['icons/icon.svg'], precached, read, apple);
    expect(problems.some((p) => p.includes('missing'))).toBe(true);
  });

  it('reports a PNG with the wrong size', () => {
    const wrong = (file: string) => (file.includes('apple') ? png(180, 180) : png(100, 100));
    const problems = checkManifestIcons(manifest, files, precached, wrong, apple);
    expect(problems.some((p) => p.includes('expected 192x192'))).toBe(true);
  });

  it('reports a file that is not a PNG', () => {
    const broken = (file: string) => (file.includes('apple') ? png(180, 180) : new Uint8Array(40));
    const problems = checkManifestIcons(manifest, files, precached, broken, apple);
    expect(problems.some((p) => p.includes('not a valid PNG'))).toBe(true);
  });

  it('reports an icon that is not precached', () => {
    const problems = checkManifestIcons(manifest, files, new Set(['icons/icon.svg']), read, apple);
    expect(problems.some((p) => p.includes('not precached'))).toBe(true);
  });

  it('reports a missing apple-touch-icon link and a wrong-size one', () => {
    expect(checkManifestIcons(manifest, files, precached, read, undefined)).toHaveLength(1);
    const wrong = () => png(192, 192);
    const problems = checkManifestIcons(manifest, files, precached, wrong, apple);
    expect(problems.some((p) => p.includes('expected 180x180'))).toBe(true);
  });
});

describe('entryJsGzipBytes', () => {
  /** 不可压缩的字节，让 gzip 大小可预期地接近原始大小。 */
  function noise(length: number): Uint8Array {
    return new Uint8Array(randomBytes(length));
  }

  const buffers: Record<string, Uint8Array> = {
    'assets/entry.js': noise(1000),
    'assets/shared.js': noise(2000),
    'assets/lazy.js': noise(5000),
    'assets/entry.css': noise(300),
  };
  const read = (file: string) => buffers[file];
  const manifest = {
    'index.html': {
      file: 'assets/entry.js',
      isEntry: true,
      imports: ['shared.js'],
      dynamicImports: ['lazy.js'],
    },
    'shared.js': { file: 'assets/shared.js' },
    'lazy.js': { file: 'assets/lazy.js' },
  };

  it('follows static imports only and sums the gzip sizes', () => {
    const result = entryJsGzipBytes(manifest, read);
    expect(result.files.map((f) => f.file).sort()).toEqual(['assets/entry.js', 'assets/shared.js']);
    expect(result.total).toBe(
      gzipSync(buffers['assets/entry.js']).length + gzipSync(buffers['assets/shared.js']).length,
    );
  });

  it('stays under the limit for small chunks and goes over it for large ones', () => {
    expect(entryJsGzipBytes(manifest, read).total).toBeLessThan(ENTRY_GZIP_LIMIT_BYTES);
    const big: Record<string, Uint8Array> = {
      ...buffers,
      'assets/shared.js': noise(ENTRY_GZIP_LIMIT_BYTES + 10_000),
    };
    expect(entryJsGzipBytes(manifest, (file) => big[file]).total).toBeGreaterThan(
      ENTRY_GZIP_LIMIT_BYTES,
    );
  });
});
