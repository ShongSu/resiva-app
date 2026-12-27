import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compareDirs, compareManifests } from '../lib/compareDirs.mjs';

const made: string[] = [];

function makeDir(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'compare-dirs-'));
  made.push(dir);
  for (const [path, content] of Object.entries(files)) {
    const full = join(dir, path);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, content);
  }
  return dir;
}

afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('compareDirs', () => {
  const base = { 'index.html': 'a', 'assets/app.js': 'b', '.vite/manifest.json': '{}' };

  it('passes for identical trees, hidden files included', () => {
    const result = compareDirs(makeDir(base), makeDir(base));
    expect(result.identical).toBe(true);
    expect(result.fileCount).toBe(3);
  });

  it('reports files only in the second tree', () => {
    const result = compareDirs(makeDir(base), makeDir({ ...base, 'extra.txt': 'x' }));
    expect(result.identical).toBe(false);
    expect(result.onlyB).toEqual(['extra.txt']);
    expect(result.onlyA).toEqual([]);
  });

  it('reports files missing from the second tree', () => {
    const { 'assets/app.js': _removed, ...fewer } = base;
    const result = compareDirs(makeDir(base), makeDir(fewer));
    expect(result.identical).toBe(false);
    expect(result.onlyA).toEqual(['assets/app.js']);
  });

  it('reports files with different content, including hidden ones', () => {
    const result = compareDirs(makeDir(base), makeDir({ ...base, '.vite/manifest.json': '{ }' }));
    expect(result.identical).toBe(false);
    expect(result.different).toEqual(['.vite/manifest.json']);
  });
});

describe('compareManifests', () => {
  it('is identical for two empty manifests', () => {
    expect(compareManifests(new Map(), new Map()).identical).toBe(true);
  });
});
