import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dirtyPaths } from '../lib/cleanTree.mjs';
import { ensureTmpDir } from '../lib/tmpDir.mjs';

describe('dirtyPaths', () => {
  it('is empty for a clean tree', () => {
    expect(dirtyPaths('')).toEqual([]);
  });

  it('ignores docs/release/ and .tmp/ but reports anything else', () => {
    const porcelain = [
      ' M docs/release/performance.md',
      '?? docs/release/rollback-check.md',
      '?? .tmp/perf/results.json',
      ' M aidlc/spaces/default/intents/x/aidlc-state.md',
      ' M apps/web/src/main.tsx',
      '?? scripts/new.mjs',
    ].join('\n');
    expect(dirtyPaths(porcelain)).toEqual(['apps/web/src/main.tsx', 'scripts/new.mjs']);
  });

  it('reports a rename unless both paths are in ignored places', () => {
    expect(dirtyPaths('R  docs/release/a.md -> docs/release/b.md')).toEqual([]);
    expect(dirtyPaths('R  docs/rules/a.md -> docs/release/b.md')).toEqual([
      'docs/rules/a.md -> docs/release/b.md',
    ]);
  });
});

describe('ensureTmpDir', () => {
  it('creates .tmp with a .gitignore holding * and the requested subdirectory', () => {
    const root = mkdtempSync(join(tmpdir(), 'resiva-tmpdir-'));
    try {
      const perf = ensureTmpDir(root, 'perf');
      expect(perf).toBe(join(root, '.tmp', 'perf'));
      expect(readFileSync(join(root, '.tmp', '.gitignore'), 'utf8').trim()).toBe('*');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
