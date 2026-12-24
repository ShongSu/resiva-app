import { describe, expect, it } from 'vitest';
import {
  buildImportCsv,
  buildImportScaleFixture,
  buildT2ImportFixture,
  quoteCsvCell,
} from '@resiva/test-fixtures';
import { IMPORT_COLUMNS, IMPORT_MAX_FILE_BYTES, IMPORT_MAX_ROWS, parseTripCsv } from '../src';
import { contextOf, rowsOfCsv } from './import/importHelpers';

/** U7 导入夹具本身的正确性（代码生成计划 Step 6）。 */

describe('buildImportCsv', () => {
  it('writes the seven C8 columns as the header and quotes only the cells that need it', () => {
    const csv = buildImportCsv([
      { person: 'A, B', notes: 'say "hi"', purpose: 'two\nlines', status: 'actual' },
      { person: 'C', status: 'ongoing' },
    ]);
    expect(csv).toBe(
      [
        IMPORT_COLUMNS.join(','),
        '"A, B",,,,"two\nlines","say ""hi""",actual',
        'C,,,,,,ongoing',
        '',
      ].join('\n'),
    );
    expect(quoteCsvCell('plain')).toBe('plain');
    expect(quoteCsvCell('a,b')).toBe('"a,b"');
  });

  it('options: BOM, CRLF, custom columns and no trailing line end', () => {
    const csv = buildImportCsv([{ person: 'A', status: 'actual' }], {
      bom: true,
      lineEnd: '\r\n',
      columns: ['status', 'person'],
      trailingLineEnd: false,
    });
    expect(csv).toBe('\uFEFFstatus,person\r\nactual,A');
    const parsed = parseTripCsv(buildImportCsv([], { columns: ['person'] }));
    expect(parsed.ok).toBe(false);
  });

  it('what it builds is read back cell for cell by the parser, including Chinese text and leading = + - @', () => {
    const cells = ['测试妈妈', '=SUM(A1)', '+1', '-1', '@x', '"quoted"', 'a,b', 'x\r\ny'];
    const rows = cells.map((notes) => ({ person: 'P', notes, status: 'actual' }));
    const parsed = rowsOfCsv(buildImportCsv(rows, { bom: true, lineEnd: '\r\n' }));
    expect(parsed.map((row) => row.cells.notes)).toEqual(cells);
  });
});

describe('T2 file', () => {
  it('has the header and exactly ten data rows, with fictional people only', () => {
    const fixture = buildT2ImportFixture();
    const rows = rowsOfCsv(fixture.csv);
    expect(rows).toHaveLength(10);
    expect(rows.map((row) => row.rowNumber)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const names = new Set(rows.map((row) => row.cells.person));
    expect([...names].sort()).toEqual(['Nobody Here', 'Test Dad', 'Test Mom']);
    expect(fixture.people.map((person) => person.nickname)).toEqual(['Test Mom', 'Test Dad']);
    expect(fixture.today).toBe('2026-06-01');
  });

  it('is deterministic and gives Mom and Dad one existing trip each', () => {
    expect(buildT2ImportFixture()).toEqual(buildT2ImportFixture());
    const context = contextOf(buildT2ImportFixture());
    expect([...context.existingTripsByProfile.values()].map((trips) => trips.length)).toEqual([
      1, 1,
    ]);
  });
});

describe('scale fixture', () => {
  const fixture = buildImportScaleFixture();

  it('has 20 people with 1,000 existing trips each, and a 5,000-row file under the 1 MB limit', () => {
    expect(fixture.people).toHaveLength(20);
    for (const person of fixture.people) {
      expect(fixture.existingTrips[person.id]).toHaveLength(1000);
    }
    const parsed = parseTripCsv(fixture.csv);
    expect(parsed.ok && parsed.value.length).toBe(IMPORT_MAX_ROWS);
    expect(new TextEncoder().encode(fixture.csv).length).toBeLessThan(IMPORT_MAX_FILE_BYTES);
  });

  it('is deterministic, and the existing trips of each person do not overlap', () => {
    expect(buildImportScaleFixture()).toEqual(fixture);
    const first = fixture.existingTrips[fixture.people[0]!.id]!;
    for (let i = 1; i < first.length; i += 1) {
      expect(first[i]!.departureDate > first[i - 1]!.returnDate!).toBe(true);
    }
    const ids = new Set(
      Object.values(fixture.existingTrips).flatMap((trips) => trips.map((trip) => trip.id)),
    );
    expect(ids.size).toBe(20_000);
  });
});
