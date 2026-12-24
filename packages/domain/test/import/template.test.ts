import { describe, expect, it } from 'vitest';
import {
  buildTripCsvTemplate,
  IMPORT_COLUMNS,
  parseTripCsv,
  TRIP_CSV_TEMPLATE_FILE_NAME,
  validateImportRows,
} from '../../src';
import { makeContext, rowsOfCsv } from './importHelpers';

describe('csv template (T1, AC3.9.1)', () => {
  const template = buildTripCsvTemplate();

  it('T1 the encoded file starts with the three BOM bytes EF BB BF', () => {
    const bytes = new TextEncoder().encode(template);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes[3]).toBe('p'.charCodeAt(0));
  });

  it('T1 the header is the seven fixed English column names in C8 order, then one example row', () => {
    const lines = template.replace('\uFEFF', '').split('\r\n');
    expect(lines[0]).toBe('person,departure_date,return_date,destinations,purpose,notes,status');
    expect(lines[0]?.split(',')).toEqual([...IMPORT_COLUMNS]);
    expect(lines[1]).toBe('Example,2024-01-10,2024-01-20,CN;JP,,,actual');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe('');
  });

  it('T1 the file name is resiva-trips-template.csv', () => {
    expect(TRIP_CSV_TEMPLATE_FILE_NAME).toBe('resiva-trips-template.csv');
  });

  it('T1 the template is the same on every call (no language, no date)', () => {
    expect(buildTripCsvTemplate()).toBe(template);
  });

  it('T1 the template is read by our own parser and its example row passes our own check', () => {
    const parsed = parseTripCsv(template);
    expect(parsed.ok).toBe(true);
    const rows = rowsOfCsv(template);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.rowNumber).toBe(2);
    const context = makeContext([{ nickname: 'Example' }]);
    const result = validateImportRows(rows, context);
    expect(result.preview.validRowCount).toBe(1);
    expect(result.preview.errors).toEqual([]);
    expect(result.groups[0]).toMatchObject({
      departureDate: '2024-01-10',
      returnDate: '2024-01-20',
      destinations: ['CN', 'JP'],
    });
  });
});
