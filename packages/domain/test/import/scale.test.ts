import { describe, expect, it } from 'vitest';
import {
  buildImportCsv,
  buildImportScaleFixture,
  type ImportCsvRowInput,
} from '@resiva/test-fixtures';
import { checkGroupsAgainstContext, parseTripCsv, validateImportRows } from '../../src';
import { contextOf, makeContext } from './importHelpers';

/** 固定上限只拦复杂度退化（与 U4、U5 相同）；耗时不做相对比较。 */
const LIMIT_MS = 3000;

describe('import at scale (NFR6.23)', () => {
  it('parse + check of 5,000 rows against 20 people with 1,000 existing trips each stays under 3 s, and every row is valid', () => {
    const fixture = buildImportScaleFixture();
    const context = contextOf(fixture);
    const started = performance.now();
    const parsed = parseTripCsv(fixture.csv);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const result = validateImportRows(parsed.value, context);
    const elapsed = performance.now() - started;
    expect(elapsed).toBeLessThan(LIMIT_MS);
    expect(result.preview.totalRows).toBe(5000);
    expect(result.preview.validRowCount).toBe(5000);
    expect(result.preview.tripCount).toBe(5000);
    expect(result.preview.errors).toEqual([]);
    expect(result.preview.duplicates).toEqual([]);
    expect(result.preview.conflicts).toEqual([]);
    expect(checkGroupsAgainstContext(result.groups, context)).toEqual({ ok: true });
  });

  it('5,000 rows of one person that all overlap one another are all ROW_OVERLAP, still under 3 s', () => {
    const context = makeContext([{ nickname: 'Test Mom' }]);
    const rows: ImportCsvRowInput[] = [];
    for (let i = 0; i < 5000; i += 1) {
      rows.push({
        person: 'Test Mom',
        departure_date: '2026-01-01',
        return_date: '2026-01-10',
        notes: `row ${i}`,
        status: 'actual',
      });
    }
    const started = performance.now();
    const parsed = parseTripCsv(buildImportCsv(rows));
    if (!parsed.ok) throw new Error('unexpected file error');
    const result = validateImportRows(parsed.value, context);
    expect(performance.now() - started).toBeLessThan(LIMIT_MS);
    expect(result.preview.conflicts).toHaveLength(5000);
    expect(result.preview.validRowCount).toBe(0);
  });

  it('5,000 rows of one person who already has 1,000 trips: the recheck of the groups stays under 3 s', () => {
    const fixture = buildImportScaleFixture({ people: 1, existingPerPerson: 1000, rows: 5000 });
    const context = contextOf(fixture);
    const parsed = parseTripCsv(fixture.csv);
    if (!parsed.ok) throw new Error('unexpected file error');
    const result = validateImportRows(parsed.value, context);
    expect(result.groups).toHaveLength(5000);
    const started = performance.now();
    expect(checkGroupsAgainstContext(result.groups, context)).toEqual({ ok: true });
    expect(performance.now() - started).toBeLessThan(LIMIT_MS);
  });
});
