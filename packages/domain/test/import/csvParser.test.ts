import { describe, expect, it } from 'vitest';
import { buildImportCsv, IMPORT_FIXTURE_COLUMNS } from '@resiva/test-fixtures';
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_CELL_LENGTH,
  IMPORT_MAX_ROWS,
  parseTripCsv,
  parseTripCsvRows,
  type CsvRow,
} from '../../src';
import { scanTripCsv, type ParserProbe } from '../../src/import/csvParser';
import { rowsOfCsv } from './importHelpers';

const HEADER = IMPORT_COLUMNS.join(',');

function expectRows(csv: string): CsvRow[] {
  const result = parseTripCsv(csv);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error('unreachable');
  return result.value;
}

function expectFileError(csv: string) {
  const result = parseTripCsv(csv);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('unreachable');
  return result.error;
}

/** 数据行：只填 person 和 status 两列，其余留空。 */
function simpleRows(count: number): string {
  const lines = [HEADER];
  for (let i = 0; i < count; i += 1) lines.push(`P${i},,,,,,actual`);
  return `${lines.join('\n')}\n`;
}

describe('csv parser: header (R2)', () => {
  it('R2 reads the seven columns by name and returns rows with physical line numbers', () => {
    const rows = expectRows(`${HEADER}\nTest Mom,2026-01-01,2026-01-05,CN;JP,trip,note,actual\n`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      rowNumber: 2,
      cells: {
        person: 'Test Mom',
        departure_date: '2026-01-01',
        return_date: '2026-01-05',
        destinations: 'CN;JP',
        purpose: 'trip',
        notes: 'note',
        status: 'actual',
      },
      tooLong: [],
    });
  });

  it('R2 header names are case-insensitive, trimmed, in any order, and extra columns are ignored', () => {
    const header = ' STATUS ,Extra, Person ,departure_DATE,return_date,Destinations,PURPOSE,notes';
    const rows = expectRows(`${header}\nactual,zzz,Test Mom,2026-01-01,2026-01-02,CN,p,n\n`);
    expect(rows[0]?.cells).toEqual({
      person: 'Test Mom',
      departure_date: '2026-01-01',
      return_date: '2026-01-02',
      destinations: 'CN',
      purpose: 'p',
      notes: 'n',
      status: 'actual',
    });
  });

  it('T6 a missing status column rejects the file and names the missing column', () => {
    const error = expectFileError('person,departure_date,return_date,destinations,purpose,notes\n');
    expect(error).toEqual({ code: 'INVALID_FILE', missingColumns: ['status'] });
  });

  it('R2 lists every missing column, in the C8 order', () => {
    const error = expectFileError('notes,person\nx,y\n');
    expect(error.code).toBe('INVALID_FILE');
    expect(error.missingColumns).toEqual([
      'departure_date',
      'return_date',
      'destinations',
      'purpose',
      'status',
    ]);
  });

  it('R2 an empty file or a file of only blank lines has no header', () => {
    for (const text of ['', '\n\n\r\n']) {
      expect(expectFileError(text)).toEqual({
        code: 'INVALID_FILE',
        missingColumns: [...IMPORT_COLUMNS],
      });
    }
  });

  it('R2 a header-only file is valid with zero rows', () => {
    expect(expectRows(`${HEADER}\n`)).toEqual([]);
    expect(expectRows(HEADER)).toEqual([]);
  });

  it('the fixture column list is the same as the C8 column list', () => {
    expect([...IMPORT_FIXTURE_COLUMNS]).toEqual([...IMPORT_COLUMNS]);
  });
});

describe('csv parser: BOM, line ends and blank lines', () => {
  it('T7 a leading BOM is removed; a second BOM stays in the first column name and reports it missing', () => {
    expect(expectRows(`\uFEFF${HEADER}\nA,,,,,,actual\n`)).toHaveLength(1);
    const error = expectFileError(`\uFEFF\uFEFF${HEADER}\nA,,,,,,actual\n`);
    expect(error).toEqual({ code: 'INVALID_FILE', missingColumns: ['person'] });
  });

  it('T7 CRLF, LF and a lone CR all end a line; row numbers follow the physical lines', () => {
    for (const lineEnd of ['\r\n', '\n', '\r']) {
      const csv = [HEADER, 'A,,,,,,actual', 'B,,,,,,actual'].join(lineEnd) + lineEnd;
      const rows = expectRows(csv);
      expect(rows.map((row) => [row.rowNumber, row.cells.person])).toEqual([
        [2, 'A'],
        [3, 'B'],
      ]);
    }
  });

  it('R1 blank lines are skipped, are not counted as rows, and still advance the line number', () => {
    const rows = expectRows(`${HEADER}\n\nA,,,,,,actual\n\r\n\nB,,,,,,actual\n\n`);
    expect(rows.map((row) => [row.rowNumber, row.cells.person])).toEqual([
      [3, 'A'],
      [6, 'B'],
    ]);
  });

  it('a row with fewer cells than columns reads the missing ones as empty text', () => {
    const rows = expectRows(`${HEADER}\nA,2026-01-01\n`);
    expect(rows[0]?.cells.departure_date).toBe('2026-01-01');
    expect(rows[0]?.cells.status).toBe('');
  });

  it('a row that starts with a comma is a row with an empty first cell', () => {
    const rows = expectRows(`${HEADER}\n,2026-01-01,,,,,actual\n`);
    expect(rows[0]?.cells.person).toBe('');
    expect(rows[0]?.cells.departure_date).toBe('2026-01-01');
  });
});

describe('csv parser: quoting (T7)', () => {
  it('T7 quotes, commas, newlines and Chinese text survive a build and parse round trip', () => {
    const notes = 'He said "hi", then\nleft,\r\nsecond line 你好，世界';
    const csv = buildImportCsv([
      { person: '测试妈妈', departure_date: '2026-01-01', status: 'actual', notes },
    ]);
    const rows = expectRows(csv);
    expect(rows[0]?.cells.person).toBe('测试妈妈');
    expect(rows[0]?.cells.notes).toBe(notes);
  });

  it('T7 a newline inside quotes counts as a physical line for the next row number', () => {
    const csv = `${HEADER}\nA,,,,,"line1\nline2\nline3",actual\nB,,,,,,actual\n`;
    const rows = expectRows(csv);
    expect(rows.map((row) => row.rowNumber)).toEqual([2, 5]);
    expect(rows[0]?.cells.notes).toBe('line1\nline2\nline3');
  });

  it('T7 text starting with = + - @ or a leading apostrophe is kept exactly as written', () => {
    const csv = buildImportCsv([
      { person: 'A', notes: '=HYPERLINK("x")', status: 'actual' },
      { person: 'B', notes: '+1', status: 'actual' },
      { person: 'C', notes: "'=1+1", status: 'actual' },
    ]);
    const notes = expectRows(csv).map((row) => row.cells.notes);
    expect(notes).toEqual(['=HYPERLINK("x")', '+1', "'=1+1"]);
  });

  it('a quote in the middle of an unquoted cell is an ordinary character', () => {
    const rows = expectRows(`${HEADER}\nA,,,,,5" long,actual\n`);
    expect(rows[0]?.cells.notes).toBe('5" long');
  });

  it('a quote followed by another character is INVALID_FILE', () => {
    expect(expectFileError(`${HEADER}\nA,,,,,"abc"x,actual\n`).code).toBe('INVALID_FILE');
  });

  it('an unclosed quote at the end of the file is INVALID_FILE', () => {
    expect(expectFileError(`${HEADER}\nA,,,,,"never closed,actual\n`).code).toBe('INVALID_FILE');
  });
});

describe('csv parser: file limits (R1)', () => {
  it('T6 NUL anywhere is INVALID_FILE, found immediately', () => {
    const probe: ParserProbe = { steps: 0 };
    const text = `${HEADER}\nA,,,,,\0,actual\n${'x'.repeat(10_000)}`;
    const events = [...scanTripCsv(text, probe)];
    expect(events.at(-1)).toEqual({ type: 'error', error: { code: 'INVALID_FILE' } });
    expect(probe.steps).toBeLessThan(HEADER.length + 40);
  });

  it('R1 the 51st cell in a row is INVALID_FILE; 50 cells are accepted', () => {
    const fifty = Array.from({ length: 50 }, (_, i) => `c${i}`).join(',');
    const fiftyOne = `${fifty},c50`;
    expect(expectRows(`${HEADER}\n${fifty}\n`)).toHaveLength(1);
    expect(expectFileError(`${HEADER}\n${fiftyOne}\n`).code).toBe('INVALID_FILE');
  });

  it('T6 5,000 data rows are accepted; row 5,001 is FILE_TOO_LARGE with the row limit', () => {
    expect(expectRows(simpleRows(IMPORT_MAX_ROWS))).toHaveLength(IMPORT_MAX_ROWS);
    const error = expectFileError(simpleRows(IMPORT_MAX_ROWS + 1));
    expect(error).toEqual({ code: 'FILE_TOO_LARGE', maxRows: IMPORT_MAX_ROWS });
  });

  it('T6 blank lines do not count towards the 5,000 rows', () => {
    const text = `${HEADER}\n${'\n'.repeat(6000)}${simpleRows(1).split('\n')[1]}\n`;
    expect(expectRows(text)).toHaveLength(1);
  });

  it('R1 a cell over 2,001 characters (2,000 plus the export guard apostrophe) is cut, the column is recorded, and parsing continues', () => {
    const long = 'x'.repeat(IMPORT_MAX_CELL_LENGTH + 1);
    const exact = 'y'.repeat(IMPORT_MAX_CELL_LENGTH);
    const rows = expectRows(
      `${HEADER}\nA,,,,,${long},actual\nB,,,,,${exact},actual\nC,,,,,,actual\n`,
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]?.tooLong).toEqual(['notes']);
    expect(rows[0]?.cells.notes).toHaveLength(IMPORT_MAX_CELL_LENGTH);
    expect(rows[1]?.tooLong).toEqual([]);
    expect(rows[1]?.cells.notes).toBe(exact);
    expect(rows[2]?.cells.person).toBe('C');
  });

  it('R1 a quoted cell over 2,001 characters is also cut and recorded', () => {
    const long = 'z'.repeat(5000);
    const rows = expectRows(`${HEADER}\nA,,,,"${long}",,actual\n`);
    expect(rows[0]?.tooLong).toEqual(['purpose']);
    expect(rows[0]?.cells.purpose).toHaveLength(IMPORT_MAX_CELL_LENGTH);
  });
});

describe('csv parser: linear cost and early stop (performance-design 1)', () => {
  /** 一次扫完，返回字符步数。 */
  function stepsFor(text: string): number {
    const probe: ParserProbe = { steps: 0 };
    for (const event of scanTripCsv(text, probe)) {
      if (event.type === 'error') break;
    }
    return probe.steps;
  }

  it('R1 a 1 MB file of blank lines takes exactly one step per character, and 4x the input takes 4x the steps', () => {
    const small = `${HEADER}\n${'\n'.repeat(262_144)}`;
    const large = `${HEADER}\n${'\n'.repeat(1_048_576)}`;
    expect(large.length).toBeGreaterThan(1_048_576);
    expect(stepsFor(small)).toBe(small.length);
    expect(stepsFor(large)).toBe(large.length);
    expect(stepsFor(large) / stepsFor(small)).toBeCloseTo(large.length / small.length, 5);
  });

  it('R1 a long quoted cell and a long unquoted cell are each read in one step per character', () => {
    const quoted = `${HEADER}\nA,,,,,"${'q"" '.repeat(50_000)}",actual\n`;
    const unquoted = `${HEADER}\nA,,,,,${'u '.repeat(100_000)},actual\n`;
    expect(stepsFor(quoted)).toBe(quoted.length);
    expect(stepsFor(unquoted)).toBe(unquoted.length);
  });

  it('R1 a CRLF file costs one step per character (the CR and LF count separately)', () => {
    const text = `${HEADER}\r\n${'A,,,,,,actual\r\n'.repeat(1000)}`;
    expect(stepsFor(text)).toBe(text.length);
  });

  it('R1 reading stops at row 5,001: steps never exceed the length up to that row, however long the tail', () => {
    const prefix = simpleRows(IMPORT_MAX_ROWS);
    const text = `${prefix}${'x'.repeat(1_000_000)}\n`;
    const probe: ParserProbe = { steps: 0 };
    const events = [...scanTripCsv(text, probe)];
    expect(events.at(-1)).toEqual({
      type: 'error',
      error: { code: 'FILE_TOO_LARGE', maxRows: IMPORT_MAX_ROWS },
    });
    expect(probe.steps).toBeLessThanOrEqual(prefix.length + 1);
    expect(probe.steps).toBeLessThan(text.length / 4);
  });

  it('the generator reads only as far as the rows asked for', () => {
    const text = simpleRows(IMPORT_MAX_ROWS);
    const probe: ParserProbe = { steps: 0 };
    const generator = scanTripCsv(text, probe);
    const first = generator.next();
    expect(first.done).toBe(false);
    expect(probe.steps).toBeLessThan(HEADER.length + 40);
    generator.next();
    expect(probe.steps).toBeLessThan(HEADER.length + 80);
  });

  it('parseTripCsvRows yields rows one at a time and ends with done', () => {
    const generator = parseTripCsvRows(simpleRows(3));
    const seen: string[] = [];
    for (const event of generator) {
      if (event.type === 'row') seen.push(event.row.cells.person);
    }
    expect(seen).toEqual(['P0', 'P1', 'P2']);
  });

  it('the row helper in the tests reads the same rows as parseTripCsv', () => {
    expect(rowsOfCsv(simpleRows(2))).toEqual(expectRows(simpleRows(2)));
  });
});
