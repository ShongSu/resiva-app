import { describe, expect, it } from 'vitest';
import {
  buildBackupFamily,
  buildBackupV2File,
  buildBackupV3File,
  buildSnapshot,
  createSeededRandom,
  fixtureId,
  shiftIso,
} from '@resiva/test-fixtures';
import {
  BACKUP_FORMAT,
  BACKUP_MAX_FILE_BYTES,
  BACKUP_MAX_PROBLEMS,
  BACKUP_REMINDER_FREQUENCIES,
  BackupFileSchema,
  BackupPayloadSchema,
  DEFAULT_BACKUP_REMINDER_DAYS,
  IMPORT_COLUMNS,
  IMPORT_MAX_CELL_LENGTH,
  LocalSettingsStrictSchema,
  PersonProfileStrictSchema,
  RESTORE_POINT_LIMIT,
  RestorePointDataSchema,
  RestorePointSchema,
  buildReportFacts,
  buildTripCsv,
  escapeCell,
  isBackupReminderDue,
  parseTripCsv,
  unguardCell,
  validateImportRows,
  type BackupReminderSettings,
  type ReportRuleResult,
  type RuleEvaluation,
  type Trip,
  type TripCsvRow,
} from '../src';
import { makeContext } from './import/importHelpers';

const BOM = '\uFEFF';
const HEADER = IMPORT_COLUMNS.join(',');
/** 固定上限只拦复杂度退化（与 U4、U5、U7 相同）。 */
const LIMIT_MS = 3000;

// ── escapeCell ───────────────────────────────────────────────────────────────

describe('escapeCell (C8, R9)', () => {
  it('T11 puts one apostrophe in front of every guarded leading character: = + - @ tab CR and apostrophe', () => {
    expect(escapeCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(escapeCell('+1')).toBe("'+1");
    expect(escapeCell('-1')).toBe("'-1");
    expect(escapeCell('@x')).toBe("'@x");
    expect(escapeCell('\tx')).toBe("'\tx");
    expect(escapeCell("'x")).toBe("''x");
    // 回车开头：加前缀后单元格里还有回车，所以整格再加引号。
    expect(escapeCell('\rx')).toBe('"\'\rx"');
  });

  it('only the first character decides: guarded characters later in the text are left alone', () => {
    expect(escapeCell('a=b')).toBe('a=b');
    expect(escapeCell('x@y.com')).toBe('x@y.com');
    expect(escapeCell('1-2')).toBe('1-2');
    expect(escapeCell("it's")).toBe("it's");
    expect(escapeCell(' =x')).toBe(' =x');
  });

  it('wraps text with a comma, quote, CR or LF in quotes and writes each quote twice (RFC 4180)', () => {
    expect(escapeCell('a,b')).toBe('"a,b"');
    expect(escapeCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCell('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCell('a\r\nb')).toBe('"a\r\nb"');
    expect(escapeCell('=a,b')).toBe('"\'=a,b"');
  });

  it('leaves empty text, plain text and Chinese text unchanged; a Chinese comma is not a separator', () => {
    expect(escapeCell('')).toBe('');
    expect(escapeCell('Test Mom')).toBe('Test Mom');
    expect(escapeCell('测试妈妈')).toBe('测试妈妈');
    expect(escapeCell('你好，世界')).toBe('你好，世界');
    expect(escapeCell('你好,世界')).toBe('"你好,世界"');
  });
});

describe('unguardCell', () => {
  it('removes one apostrophe only when the next character is a guarded one (including another apostrophe)', () => {
    for (const guarded of ['=', '+', '-', '@', '\t', '\r', "'"]) {
      expect(unguardCell(`'${guarded}x`)).toBe(`${guarded}x`);
    }
    expect(unguardCell("'abc")).toBe("'abc");
    expect(unguardCell("'")).toBe("'");
    expect(unguardCell('')).toBe('');
    expect(unguardCell('=x')).toBe('=x');
    expect(unguardCell("''")).toBe("'");
  });

  it('is the inverse of the guard for every guarded start', () => {
    for (const text of ['=a', '+a', '-a', '@a', '\ta', '\ra', "'a", "''a", "'=a", 'abc', '']) {
      const guarded = text.length > 0 && "=+-@\t\r'".includes(text.charAt(0)) ? `'${text}` : text;
      expect(unguardCell(guarded)).toBe(text);
    }
  });
});

// ── buildTripCsv ─────────────────────────────────────────────────────────────

function row(overrides: Partial<TripCsvRow> = {}): TripCsvRow {
  return {
    person: 'Test Mom',
    departureDate: '2026-01-01',
    returnDate: '2026-01-05',
    destinations: [],
    ...overrides,
  };
}

describe('buildTripCsv (C8)', () => {
  it('starts with a BOM, then the seven columns, uses CRLF, and has no trailing line end', () => {
    const csv = buildTripCsv([row()]);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv).toBe(`${BOM}${HEADER}\r\nTest Mom,2026-01-01,2026-01-05,,,,actual`);
    expect(buildTripCsv([])).toBe(`${BOM}${HEADER}`);
  });

  it('joins destinations with a semicolon, writes ongoing trips with an empty return date, and escapes cells', () => {
    const csv = buildTripCsv([
      row({
        returnDate: '2026-02-10',
        destinations: ['CN', 'JP'],
        purpose: 'Test, trip',
        notes: '=1+1',
      }),
      row({ person: 'Test Dad', departureDate: '2026-05-20', returnDate: null }),
    ]);
    expect(csv.split('\r\n')).toEqual([
      `${BOM}${HEADER}`,
      'Test Dad,2026-05-20,,,,,ongoing',
      'Test Mom,2026-01-01,2026-02-10,CN;JP,"Test, trip",\'=1+1,actual',
    ]);
  });

  it('sorts by nickname, then departure, then return date, with an ongoing trip last on the same day; the input is not changed', () => {
    const input = [
      row({ person: '测试妈妈', departureDate: '2025-01-01', returnDate: '2025-01-02' }),
      row({ person: 'Test Mom', departureDate: '2026-03-01', returnDate: '2026-03-02' }),
      row({ person: 'Test Mom', departureDate: '2026-01-01', returnDate: null }),
      row({ person: 'Test Mom', departureDate: '2026-01-01', returnDate: '2026-01-09' }),
      row({ person: 'Test Mom', departureDate: '2026-01-01', returnDate: '2026-01-03' }),
      row({ person: 'Test Dad', departureDate: '2027-01-01', returnDate: '2027-01-02' }),
    ];
    const snapshot = JSON.stringify(input);
    const lines = buildTripCsv(input).split('\r\n').slice(1);
    expect(lines.map((line) => line.split(',').slice(0, 3).join(','))).toEqual([
      'Test Dad,2027-01-01,2027-01-02',
      'Test Mom,2026-01-01,2026-01-03',
      'Test Mom,2026-01-01,2026-01-09',
      'Test Mom,2026-01-01,',
      'Test Mom,2026-03-01,2026-03-02',
      '测试妈妈,2025-01-01,2025-01-02',
    ]);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('writes 20,000 rows in under 3 seconds', { timeout: 30_000 }, () => {
    const random = createSeededRandom(66);
    const rows: TripCsvRow[] = [];
    for (let i = 0; i < 20_000; i += 1) {
      const departure = shiftIso('2000-01-01', i * 3);
      rows.push({
        person: `Scale Person ${String(i % 20).padStart(2, '0')}`,
        departureDate: departure,
        returnDate: shiftIso(departure, Math.floor(random() * 3)),
        destinations: ['CN', 'JP'],
        purpose: `Test trip ${i}`,
        notes: i % 7 === 0 ? `=Test, "notes" ${i}` : `Test notes ${i}`,
      });
    }
    const started = performance.now();
    const csv = buildTripCsv(rows);
    expect(performance.now() - started).toBeLessThan(LIMIT_MS);
    expect(csv.split('\r\n')).toHaveLength(20_001);
  });
});

// ── CSV 往返：buildTripCsv → parseTripCsv → validateImportRows（T11、T12） ──────────

/** 走完整导入路径，返回检查结果；文件级错误时抛出。 */
function importOf(
  rows: ReadonlyArray<TripCsvRow>,
  people: ReadonlyArray<{ nickname: string; archived?: boolean }>,
) {
  const context = makeContext(people);
  const parsed = parseTripCsv(buildTripCsv(rows));
  if (!parsed.ok) throw new Error(`unexpected file error ${parsed.error.code}`);
  return { result: validateImportRows(parsed.value, context), context, rows: parsed.value };
}

describe('CSV round trip through parseTripCsv and validateImportRows (T11, T12)', () => {
  it('T11 notes starting with each guarded character, an apostrophe, or a tab come back exactly', () => {
    const notes = [
      '=HYPERLINK("x")',
      '+1',
      '-1',
      '@x',
      '\tabc',
      '\rabc',
      "'abc",
      "'=x",
      "''x",
      "'",
      'plain',
      'a,b "c"\r\nnext line 你好',
    ];
    const rows = notes.map((note, index) =>
      row({
        departureDate: shiftIso('2026-01-01', index * 3),
        returnDate: shiftIso('2026-01-01', index * 3 + 1),
        destinations: ['CN'],
        notes: note,
      }),
    );
    const { result } = importOf(rows, [{ nickname: 'Test Mom' }]);
    expect(result.preview.errors).toEqual([]);
    expect(result.preview.validRowCount).toBe(notes.length);
    expect(result.groups.map((group) => group.notes)).toEqual(notes);
  });

  it('T11 the same holds for purpose, and for a person nickname that starts with @ or an apostrophe', () => {
    const rows = [
      row({
        person: '@Kid',
        departureDate: '2026-01-01',
        returnDate: '2026-01-02',
        purpose: '-visit',
      }),
      row({
        person: "'Odd",
        departureDate: '2026-01-01',
        returnDate: '2026-01-02',
        purpose: "'quoted",
      }),
      row({
        person: '=Eq',
        departureDate: '2026-01-01',
        returnDate: '2026-01-02',
        purpose: '=sum',
      }),
    ];
    const { result, context } = importOf(rows, [
      { nickname: '@Kid' },
      { nickname: "'Odd" },
      { nickname: '=Eq' },
    ]);
    expect(result.preview.errors).toEqual([]);
    const byProfile = new Map(
      result.groups.map((group) => [group.participants[0]?.profileId, group.purpose]),
    );
    expect(byProfile.get(context.people[0]?.id)).toBe('-visit');
    expect(byProfile.get(context.people[1]?.id)).toBe("'quoted");
    expect(byProfile.get(context.people[2]?.id)).toBe('=sum');
  });

  it('T11 a 2,000-character note starting with = and a 200-character purpose starting with - survive; the guard apostrophe fits the 2,001 cell limit', () => {
    const notes = `=${'x'.repeat(1999)}`;
    const purpose = `-${'p'.repeat(199)}`;
    expect(notes).toHaveLength(2000);
    const { result, rows } = importOf(
      [row({ destinations: ['CN'], notes, purpose })],
      [{ nickname: 'Test Mom' }],
    );
    expect(rows[0]?.tooLong).toEqual([]);
    expect(rows[0]?.cells.notes).toHaveLength(IMPORT_MAX_CELL_LENGTH);
    expect(result.preview.errors).toEqual([]);
    expect(result.groups[0]?.notes).toBe(notes);
    expect(result.groups[0]?.purpose).toBe(purpose);
  });

  it('T11 one character over: a 2,001-character note, with or without the guard, is TOO_LONG and the row is skipped', () => {
    const plain = importOf([row({ notes: 'n'.repeat(2001) })], [{ nickname: 'Test Mom' }]);
    expect(plain.result.preview.errors[0]?.issues).toEqual([
      { column: 'notes', reason: 'TOO_LONG' },
    ]);
    const guarded = importOf([row({ notes: `=${'n'.repeat(2000)}` })], [{ nickname: 'Test Mom' }]);
    expect(guarded.rows[0]?.tooLong).toEqual(['notes']);
    expect(guarded.result.preview.errors[0]?.issues).toEqual([
      { column: 'notes', reason: 'TOO_LONG' },
    ]);
    const longPurpose = importOf(
      [row({ purpose: `-${'p'.repeat(200)}` })],
      [{ nickname: 'Test Mom' }],
    );
    expect(longPurpose.result.preview.errors[0]?.issues).toEqual([
      { column: 'purpose', reason: 'TOO_LONG' },
    ]);
  });

  it('T12 a shared trip written as one row per person is imported as one trip with both people', () => {
    const shared = { destinations: ['CN', 'JP'], purpose: 'Test holiday', notes: '=shared' };
    const { result, context } = importOf(
      [
        row({
          person: 'Test Mom',
          departureDate: '2025-12-20',
          returnDate: '2026-01-05',
          ...shared,
        }),
        row({
          person: 'Test Dad',
          departureDate: '2025-12-20',
          returnDate: '2026-01-05',
          ...shared,
        }),
      ],
      [{ nickname: 'Test Mom' }, { nickname: 'Test Dad' }],
    );
    expect(result.preview.errors).toEqual([]);
    expect(result.preview.tripCount).toBe(1);
    expect(result.preview.sharedTripCount).toBe(1);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]?.participants.map((p) => p.profileId).sort()).toEqual(
      context.people.map((person) => person.id).sort(),
    );
    expect(result.groups[0]).toMatchObject({
      departureDate: '2025-12-20',
      returnDate: '2026-01-05',
      destinations: ['CN', 'JP'],
      purpose: 'Test holiday',
      notes: '=shared',
    });
  });

  it('T12 an ongoing trip is written with status ongoing and an empty return date, and comes back ongoing', () => {
    const { result } = importOf(
      [row({ departureDate: '2026-05-20', returnDate: null, destinations: ['FR'] })],
      [{ nickname: 'Test Mom' }],
    );
    expect(result.preview.errors).toEqual([]);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]).toMatchObject({
      departureDate: '2026-05-20',
      returnDate: null,
      destinations: ['FR'],
    });
  });

  it('T12 a row of an archived person is written, and importing it again reports PERSON_ARCHIVED for that row only', () => {
    const { result } = importOf(
      [
        row({ person: 'Test Old Kid', departureDate: '2017-06-01', returnDate: '2017-06-10' }),
        row({ person: 'Test Mom', departureDate: '2026-01-01', returnDate: '2026-01-05' }),
      ],
      [{ nickname: 'Test Mom' }, { nickname: 'Test Old Kid', archived: true }],
    );
    expect(result.preview.errors).toHaveLength(1);
    expect(result.preview.errors[0]).toMatchObject({ person: 'Test Old Kid' });
    expect(result.preview.errors[0]?.issues).toEqual([
      { column: 'person', reason: 'PERSON_ARCHIVED' },
    ]);
    expect(result.preview.validRowCount).toBe(1);
  });

  it('T12 destinations, empty purpose and empty notes come back as the importer stores them (sorted codes, no empty text)', () => {
    const { result } = importOf(
      [row({ destinations: ['JP', 'CN'], purpose: '', notes: '' })],
      [{ nickname: 'Test Mom' }],
    );
    expect(result.groups[0]).toMatchObject({ destinations: ['CN', 'JP'] });
    expect(result.groups[0]?.purpose).toBeUndefined();
    expect(result.groups[0]?.notes).toBeUndefined();
  });

  it('T11 200 seeded random rows of special characters (= + - @ apostrophe tab CR LF comma quote Chinese) come back exactly', () => {
    const random = createSeededRandom(2026);
    const starts = ['=', '+', '-', '@', "'", '\t', '\r', 'a', '中', '7'];
    const middles = ['a', 'B', '=', '+', '-', '@', "'", '\t', '\r', '\n', ',', '"', ' ', '中', 'é'];
    const ends = ['z', '"', ',', '.', "'", '中'];
    const pick = (items: ReadonlyArray<string>): string =>
      items[Math.floor(random() * items.length)] as string;
    const text = (maxMiddle: number): string => {
      let body = '';
      const length = Math.floor(random() * maxMiddle);
      for (let i = 0; i < length; i += 1) body += pick(middles);
      return pick(starts) + body + pick(ends);
    };
    const rows: TripCsvRow[] = [];
    for (let i = 0; i < 200; i += 1) {
      rows.push(
        row({
          departureDate: shiftIso('2020-01-01', i * 3),
          returnDate: shiftIso('2020-01-01', i * 3 + 1),
          destinations: ['CN'],
          purpose: text(40),
          notes: text(300),
        }),
      );
    }
    const { result } = importOf(rows, [{ nickname: 'Test Mom' }]);
    expect(result.preview.errors).toEqual([]);
    expect(result.groups).toHaveLength(200);
    const sorted = [...result.groups].sort((a, b) =>
      a.departureDate.localeCompare(b.departureDate),
    );
    expect(sorted.map((group) => [group.purpose, group.notes])).toEqual(
      rows.map((r) => [r.purpose, r.notes]),
    );
  });
});

// ── isBackupReminderDue ──────────────────────────────────────────────────────

function reminder(overrides: Partial<BackupReminderSettings> = {}): BackupReminderSettings {
  return {
    backupReminderEnabled: true,
    backupReminderFrequencyDays: 30,
    backupReminderEnabledAt: '2026-05-01T10:00:00.000Z',
    lastBackupAt: null,
    ...overrides,
  };
}

/** 设备在 UTC-5：时间戳换算成当地日期。固定偏移，不读系统时区。 */
const utcMinus5 = (dateTime: string): string =>
  new Date(Date.parse(dateTime) - 5 * 3_600_000).toISOString().slice(0, 10);
/** 设备在 UTC+8。 */
const utcPlus8 = (dateTime: string): string =>
  new Date(Date.parse(dateTime) + 8 * 3_600_000).toISOString().slice(0, 10);

describe('isBackupReminderDue (T9, R7)', () => {
  it('T9 never shows when the switch is off, however old the last backup is', () => {
    expect(isBackupReminderDue(reminder({ backupReminderEnabled: false }), '2030-01-01')).toBe(
      false,
    );
    expect(
      isBackupReminderDue(
        reminder({ backupReminderEnabled: false, lastBackupAt: '2020-01-01T00:00:00.000Z' }),
        '2030-01-01',
      ),
    ).toBe(false);
  });

  it('T9 without a backup, counts from the time the switch was turned on: not due on day 29, due on day 30', () => {
    expect(isBackupReminderDue(reminder(), '2026-05-30')).toBe(false);
    expect(isBackupReminderDue(reminder(), '2026-05-31')).toBe(true);
    expect(isBackupReminderDue(reminder(), '2026-08-01')).toBe(true);
  });

  it('T9 with neither a last backup nor an enabled-at time, never shows', () => {
    expect(
      isBackupReminderDue(reminder({ backupReminderEnabledAt: undefined }), '2030-01-01'),
    ).toBe(false);
  });

  it('lastBackupAt takes priority over the enabled-at time', () => {
    const settings = reminder({ lastBackupAt: '2026-05-20T08:00:00.000Z' });
    expect(isBackupReminderDue(settings, '2026-06-18')).toBe(false);
    expect(isBackupReminderDue(settings, '2026-06-19')).toBe(true);
    // 开启时间更晚也不影响：以最近一次备份为准。
    const later = reminder({
      lastBackupAt: '2026-04-01T08:00:00.000Z',
      backupReminderEnabledAt: '2026-05-25T08:00:00.000Z',
    });
    expect(isBackupReminderDue(later, '2026-05-01')).toBe(true);
  });

  it('T9 after dismissal it stays quiet for one frequency period, then shows again', () => {
    const dismissed = reminder({ backupReminderDismissedAt: '2026-06-10T09:00:00.000Z' });
    expect(isBackupReminderDue(dismissed, '2026-06-10')).toBe(false);
    expect(isBackupReminderDue(dismissed, '2026-07-09')).toBe(false);
    expect(isBackupReminderDue(dismissed, '2026-07-10')).toBe(true);
    // 关闭只能压住已经到期的提醒，不会让没到期的提醒提前出现。
    expect(
      isBackupReminderDue(
        reminder({ backupReminderDismissedAt: '2026-01-01T00:00:00.000Z' }),
        '2026-05-30',
      ),
    ).toBe(false);
  });

  it('frequency 7 and 90 use their own period, and a missing frequency means 30', () => {
    expect(BACKUP_REMINDER_FREQUENCIES).toEqual([7, 30, 90]);
    expect(DEFAULT_BACKUP_REMINDER_DAYS).toBe(30);
    const weekly = reminder({
      backupReminderFrequencyDays: 7,
      lastBackupAt: '2026-05-01T00:00:00.000Z',
    });
    expect(isBackupReminderDue(weekly, '2026-05-07')).toBe(false);
    expect(isBackupReminderDue(weekly, '2026-05-08')).toBe(true);
    const quarterly = reminder({
      backupReminderFrequencyDays: 90,
      lastBackupAt: '2026-05-01T00:00:00.000Z',
    });
    expect(isBackupReminderDue(quarterly, '2026-07-29')).toBe(false);
    expect(isBackupReminderDue(quarterly, '2026-07-30')).toBe(true);
    const unset = reminder({
      backupReminderFrequencyDays: undefined,
      lastBackupAt: '2026-05-01T00:00:00.000Z',
    });
    expect(isBackupReminderDue(unset, '2026-05-30')).toBe(false);
    expect(isBackupReminderDue(unset, '2026-05-31')).toBe(true);
  });

  it('by default the date part of the timestamp (UTC) is used, so the result does not depend on the machine time zone', () => {
    const settings = reminder({ lastBackupAt: '2026-05-02T02:00:00.000Z' });
    expect(isBackupReminderDue(settings, '2026-06-01')).toBe(true);
    expect(isBackupReminderDue(settings, '2026-05-31')).toBe(false);
  });

  it('with a conversion that applies the device offset, a time near midnight counts as the local date (UTC-5)', () => {
    // 2026-05-02 02:00 UTC 是当地 2026-05-01 21:00：到期日是当地 2026-05-31，而不是 2026-06-01。
    const settings = reminder({ lastBackupAt: '2026-05-02T02:00:00.000Z' });
    expect(isBackupReminderDue(settings, '2026-05-30', utcMinus5)).toBe(false);
    expect(isBackupReminderDue(settings, '2026-05-31', utcMinus5)).toBe(true);
    expect(isBackupReminderDue(settings, '2026-05-31')).toBe(false);
  });

  it('with a conversion at UTC+8, a time late in the UTC day counts as the next local date', () => {
    // 2026-05-01 20:00 UTC 是当地 2026-05-02 04:00：到期日是 2026-06-01，而不是 2026-05-31。
    const settings = reminder({ lastBackupAt: '2026-05-01T20:00:00.000Z' });
    expect(isBackupReminderDue(settings, '2026-05-31', utcPlus8)).toBe(false);
    expect(isBackupReminderDue(settings, '2026-06-01', utcPlus8)).toBe(true);
    expect(isBackupReminderDue(settings, '2026-05-31')).toBe(true);
  });

  it('the conversion is also used for the enabled-at time and the dismissed-at time', () => {
    const enabled = reminder({ backupReminderEnabledAt: '2026-05-02T02:00:00.000Z' });
    expect(isBackupReminderDue(enabled, '2026-05-31', utcMinus5)).toBe(true);
    expect(isBackupReminderDue(enabled, '2026-05-31')).toBe(false);
    const dismissed = reminder({
      backupReminderDismissedAt: '2026-06-10T02:00:00.000Z',
    });
    expect(isBackupReminderDue(dismissed, '2026-07-09', utcMinus5)).toBe(true);
    expect(isBackupReminderDue(dismissed, '2026-07-09')).toBe(false);
  });
});

// ── buildReportFacts ─────────────────────────────────────────────────────────

function evaluation(from: string, to: string, status: string): ReportRuleResult['result'] {
  // 报告只读窗口和状态；其余字段不参与，这里不构造。
  return { window: { from, to }, status } as unknown as RuleEvaluation;
}

describe('buildReportFacts (R11, R12)', () => {
  const results: ReportRuleResult[] = [
    { rule: 'pr', result: evaluation('2021-06-01', '2026-05-31', 'met') },
    { rule: 'citizenship', result: evaluation('2022-06-01', '2026-05-31', 'met') },
  ];

  it('the date range is the union of the rule windows: earliest start to latest end', () => {
    const facts = buildReportFacts(buildSnapshot(), results);
    expect(facts.dateRange).toEqual({ from: '2021-06-01', to: '2026-05-31' });
    const wider = buildReportFacts(buildSnapshot(), [
      { rule: 'pr', result: evaluation('2021-06-01', '2026-05-31', 'met') },
      { rule: 'citizenship', result: evaluation('2020-01-01', '2026-12-31', 'met') },
    ]);
    expect(wider.dateRange).toEqual({ from: '2020-01-01', to: '2026-12-31' });
    const single = buildReportFacts(buildSnapshot(), [results[1] as ReportRuleResult]);
    expect(single.dateRange).toEqual({ from: '2022-06-01', to: '2026-05-31' });
  });

  it('with no rule results there is no date range and no trips, and the report is complete', () => {
    const facts = buildReportFacts(buildSnapshot({ trips: [['2026-01-01', '2026-01-05']] }), []);
    expect(facts.dateRange).toBeNull();
    expect(facts.trips).toEqual([]);
    expect(facts.incomplete).toBe(false);
  });

  it('keeps only trips that touch the window (a departure on the last day and a return on the first day count), sorted by departure and return', () => {
    const snapshot = buildSnapshot({
      trips: [
        ['2021-05-01', '2021-05-31'], // 返回在窗口开始之前：不含
        ['2021-05-25', '2021-06-01'], // 返回日是窗口第一天：含
        ['2026-05-31', '2026-06-10'], // 离开日是窗口最后一天：含
        ['2026-06-01', '2026-06-05'], // 离开在窗口结束之后：不含
        ['2023-01-01', '2023-01-10'],
        ['2023-01-01', null], // 进行中，同一天离开时排在已返回的后面
        ['2023-01-01', '2023-01-05'],
        ['2026-05-20', null],
      ],
    });
    const facts = buildReportFacts(snapshot, results);
    expect(facts.trips.map((trip) => [trip.departureDate, trip.returnDate])).toEqual([
      ['2021-05-25', '2021-06-01'],
      ['2023-01-01', '2023-01-05'],
      ['2023-01-01', '2023-01-10'],
      ['2023-01-01', null],
      ['2026-05-20', null],
      ['2026-05-31', '2026-06-10'],
    ]);
  });

  it('adds destinations, purpose and notes from the trip details; a trip without details has empty destinations and no purpose or notes', () => {
    const snapshot = buildSnapshot({
      trips: [
        ['2024-01-01', '2024-01-10'],
        ['2024-02-01', '2024-02-05'],
        ['2024-03-01', '2024-03-05'],
      ],
    });
    const [first, second] = snapshot.participations;
    const details: Trip[] = [
      {
        id: first!.tripId,
        destinations: ['CN', 'JP'],
        purpose: 'Test holiday',
        notes: 'Test note',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: second!.tripId,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const facts = buildReportFacts(snapshot, results, details);
    expect(facts.trips[0]).toEqual({
      tripId: first!.tripId,
      departureDate: '2024-01-01',
      returnDate: '2024-01-10',
      destinations: ['CN', 'JP'],
      purpose: 'Test holiday',
      notes: 'Test note',
    });
    expect(facts.trips[1]).toStrictEqual({
      tripId: second!.tripId,
      departureDate: '2024-02-01',
      returnDate: '2024-02-05',
      destinations: [],
    });
    expect(facts.trips[2]).toStrictEqual({
      tripId: snapshot.participations[2]!.tripId,
      departureDate: '2024-03-01',
      returnDate: '2024-03-05',
      destinations: [],
    });
  });

  it('is incomplete exactly when one selected rule needs review; the other statuses leave it complete', () => {
    const needsReview = buildReportFacts(buildSnapshot(), [
      { rule: 'pr', result: evaluation('2021-06-01', '2026-05-31', 'met') },
      { rule: 'citizenship', result: evaluation('2022-06-01', '2026-05-31', 'needs-review') },
    ]);
    expect(needsReview.incomplete).toBe(true);
    expect(buildReportFacts(buildSnapshot(), results).incomplete).toBe(false);
    const notMet = buildReportFacts(buildSnapshot(), [
      { rule: 'pr', result: evaluation('2021-06-01', '2026-05-31', 'not-met') },
    ]);
    expect(notMet.incomplete).toBe(false);
  });

  it('copies the person and sorts statuses, coverage, exceptions and exclusions by start date without changing the snapshot', () => {
    const base = buildSnapshot({
      profile: { nickname: 'Test Dad', trackingStartDate: '2017-04-05' },
      pr: [{ start: '2020-01-01' }, { start: '2018-01-01', end: '2019-12-31' }],
      coverage: [{ start: '2020-01-01' }, { start: '2018-01-01', end: '2019-12-31' }],
    });
    const snapshot = {
      ...base,
      ruleExceptions: [
        {
          id: fixtureId(0x901),
          profileId: base.profile.id,
          ruleId: 'CA_PR_RESIDENCY' as const,
          category: 'accompanying-citizen' as const,
          startDate: '2022-01-01',
          endDate: null,
          reviewState: 'unverified' as const,
        },
        {
          id: fixtureId(0x902),
          profileId: base.profile.id,
          ruleId: 'CA_PR_RESIDENCY' as const,
          category: 'accompanying-citizen' as const,
          startDate: '2021-01-01',
          endDate: '2021-12-31',
          reviewState: 'unverified' as const,
        },
      ],
      exclusionPeriods: [
        {
          id: fixtureId(0x903),
          profileId: base.profile.id,
          ruleId: 'CA_CITIZENSHIP_PRESENCE' as const,
          exclusionType: 'probation' as const,
          startDate: '2023-01-01',
          endDate: null,
          reviewState: 'unverified' as const,
        },
        {
          id: fixtureId(0x904),
          profileId: base.profile.id,
          ruleId: 'CA_CITIZENSHIP_PRESENCE' as const,
          exclusionType: 'other' as const,
          startDate: '2019-01-01',
          endDate: '2019-02-01',
          reviewState: 'unverified' as const,
        },
      ],
    };
    const before = JSON.stringify(snapshot);
    const facts = buildReportFacts(snapshot, results);
    expect(facts.nickname).toBe('Test Dad');
    expect(facts.trackingStartDate).toBe('2017-04-05');
    expect(facts.statusPeriods.map((p) => p.startDate)).toEqual(['2018-01-01', '2020-01-01']);
    expect(facts.coveragePeriods.map((p) => p.startDate)).toEqual(['2018-01-01', '2020-01-01']);
    expect(facts.ruleExceptions.map((p) => p.startDate)).toEqual(['2021-01-01', '2022-01-01']);
    expect(facts.exclusionPeriods.map((p) => p.startDate)).toEqual(['2019-01-01', '2023-01-01']);
    expect(JSON.stringify(snapshot)).toBe(before);
  });
});

// ── 备份结构 ─────────────────────────────────────────────────────────────────

describe('backup schemas (strict)', () => {
  const family = buildBackupFamily();

  it('a complete valid payload passes, and so does one without any optional field', () => {
    expect(BackupPayloadSchema.safeParse(family.payload).success).toBe(true);
    const bare = structuredClone(family.payload);
    const settings = bare.data.settings as Record<string, unknown>;
    delete settings.documentReminderDays;
    delete settings.backupReminderFrequencyDays;
    delete settings.backupReminderEnabledAt;
    delete settings.backupReminderDismissedAt;
    for (const person of bare.data.people as unknown as Array<Record<string, unknown>>) {
      delete person.birthDate;
      delete person.notes;
    }
    expect(BackupPayloadSchema.safeParse(bare).success).toBe(true);
  });

  it('rejects an extra field on the envelope, in data, and on any row', () => {
    expect(BackupPayloadSchema.safeParse({ ...family.payload, extra: 1 }).success).toBe(false);
    expect(
      BackupPayloadSchema.safeParse({
        ...family.payload,
        data: { ...family.payload.data, extra: [] },
      }).success,
    ).toBe(false);
    const mom = family.tables.people[0]!;
    expect(PersonProfileStrictSchema.safeParse({ ...mom, extra: 1 }).success).toBe(false);
    expect(
      LocalSettingsStrictSchema.safeParse({ ...family.tables.settings[0], extra: 1 }).success,
    ).toBe(false);
    const withRow = structuredClone(family.payload);
    (withRow.data.trips[0] as unknown as Record<string, unknown>).extra = true;
    expect(BackupPayloadSchema.safeParse(withRow).success).toBe(false);
  });

  it('rejects a __proto__ key, as an own property read from JSON text, on a row and in data', () => {
    const rowText = JSON.stringify(family.tables.people[0]).replace(/^\{/, '{"__proto__":{"x":1},');
    expect(Object.keys(JSON.parse(rowText))).toContain('__proto__');
    expect(PersonProfileStrictSchema.safeParse(JSON.parse(rowText)).success).toBe(false);
    const dataText = JSON.stringify(family.payload).replace(
      '"data":{',
      '"data":{"__proto__":{"x":1},',
    );
    expect(BackupPayloadSchema.safeParse(JSON.parse(dataText)).success).toBe(false);
  });

  it('rejects a missing required field, a wrong format value, encrypted true and a schema version below 1', () => {
    const { household: _household, ...withoutHousehold } = family.payload.data;
    expect(
      BackupPayloadSchema.safeParse({ ...family.payload, data: withoutHousehold }).success,
    ).toBe(false);
    expect(BackupPayloadSchema.safeParse({ ...family.payload, format: 'other' }).success).toBe(
      false,
    );
    expect(BackupPayloadSchema.safeParse({ ...family.payload, encrypted: true }).success).toBe(
      false,
    );
    expect(BackupFileSchema.safeParse({ ...family.payload, schemaVersion: 0 }).success).toBe(false);
    expect(BackupFileSchema.safeParse({ ...family.payload, schemaVersion: 1.5 }).success).toBe(
      false,
    );
    expect(BackupFileSchema.safeParse({ ...family.payload, exportedAt: 'yesterday' }).success).toBe(
      false,
    );
    expect(BackupFileSchema.safeParse({ ...family.payload, data: [] }).success).toBe(false);
  });

  it('the outer file schema only needs data to be an object; old versions pass it and are upgraded and checked row by row later', () => {
    expect(BackupFileSchema.safeParse(buildBackupV2File()).success).toBe(true);
    expect(BackupFileSchema.safeParse(buildBackupV3File()).success).toBe(true);
    expect(BackupFileSchema.safeParse({ ...buildBackupV2File(), schemaVersion: 99 }).success).toBe(
      true,
    );
    expect(BACKUP_FORMAT).toBe('resiva-backup');
  });

  it('the restore point schemas are strict too', () => {
    const summary = {
      id: fixtureId(1),
      createdAt: '2026-06-01T00:00:00.000Z',
      reason: 'before-restore',
      counts: { people: 3, trips: 4, plannedTrips: 2 },
      schemaVersion: 4,
    };
    expect(RestorePointSchema.safeParse(summary).success).toBe(true);
    expect(RestorePointSchema.safeParse({ ...summary, extra: 1 }).success).toBe(false);
    expect(RestorePointSchema.safeParse({ ...summary, reason: 'whenever' }).success).toBe(false);
    expect(
      RestorePointSchema.safeParse({
        ...summary,
        counts: { people: -1, trips: 0, plannedTrips: 0 },
      }).success,
    ).toBe(false);

    const empty = {
      households: [],
      people: [],
      statusPeriods: [],
      coveragePeriods: [],
      ruleExceptions: [],
      exclusionPeriods: [],
      documents: [],
      trips: [],
      tripParticipations: [],
      scenarios: [],
      plannedTrips: [],
      plannedParticipations: [],
      settings: [],
    };
    // 恢复点内容只校验外层：行原样保存，包括不能通过行结构的损坏行。
    expect(
      RestorePointDataSchema.safeParse({
        id: fixtureId(1),
        tables: { ...empty, people: [{ id: 'not-a-uuid', corrupt: true }] },
      }).success,
    ).toBe(true);
    expect(
      RestorePointDataSchema.safeParse({ id: fixtureId(1), tables: { ...empty, extra: [] } })
        .success,
    ).toBe(false);
    expect(
      RestorePointDataSchema.safeParse({ id: fixtureId(1), tables: { ...empty, people: [1] } })
        .success,
    ).toBe(false);
  });

  it('the limits match the specification: 50 MB, 3 restore points, 20 listed problems', () => {
    expect(BACKUP_MAX_FILE_BYTES).toBe(50 * 1024 * 1024);
    expect(RESTORE_POINT_LIMIT).toBe(3);
    expect(BACKUP_MAX_PROBLEMS).toBe(20);
  });
});
