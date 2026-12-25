import { describe, expect, it } from 'vitest';
import {
  buildImportCsv,
  buildT2ImportFixture,
  createSeededRandom,
  type ImportCsvRowInput,
} from '@resiva/test-fixtures';
import {
  checkGroupsAgainstContext,
  createImportValidator,
  tripsOverlap,
  validateImportRows,
  type ImportCheckResult,
  type ValidatedImportGroup,
  ValidatedImportGroupSchema,
} from '../../src';
import { deepFreeze } from '../helpers';
import {
  actualRow,
  checkRows,
  contextOf,
  idOf,
  makeContext,
  rowsOfCsv,
  shuffled,
} from './importHelpers';

/** 预览里某一块的 [行号, 原因列表]。 */
const reasons = (reports: ImportCheckResult['preview']['errors']) =>
  reports.map((report) => [report.rowNumber, report.issues.map((issue) => issue.reason)]);

describe('import check: T2 (PRD T-14)', () => {
  const fixture = buildT2ImportFixture();
  const context = contextOf(fixture);
  const result = validateImportRows(rowsOfCsv(fixture.csv), context);

  it('T2 the preview has 6 valid rows, 5 merged trips (1 shared), and the other four blocks', () => {
    const { preview } = result;
    expect(preview.totalRows).toBe(10);
    expect(preview.validRowCount).toBe(6);
    expect(preview.valid.map((row) => row.rowNumber)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(preview.tripCount).toBe(5);
    expect(preview.sharedTripCount).toBe(1);
    expect(result.groups).toHaveLength(5);
    expect(preview.errors).toHaveLength(2);
    expect(preview.duplicates).toHaveLength(1);
    expect(preview.conflicts).toHaveLength(1);
  });

  it('T2 error rows carry row numbers, columns and reasons', () => {
    const [badDate, notFound] = result.preview.errors;
    expect(badDate).toMatchObject({ rowNumber: 8, person: 'Test Mom' });
    expect(badDate?.issues).toEqual([{ column: 'departure_date', reason: 'INVALID_DATE' }]);
    expect(notFound).toMatchObject({ rowNumber: 9, person: 'Nobody Here' });
    expect(notFound?.issues).toEqual([{ column: 'person', reason: 'PERSON_NOT_FOUND' }]);
  });

  it('T2 the duplicate row points at the existing trip, the conflict row at the overlapping trip', () => {
    expect(result.preview.duplicates[0]).toMatchObject({ rowNumber: 10, person: 'Test Mom' });
    expect(result.preview.duplicates[0]?.issues).toEqual([
      {
        column: null,
        reason: 'DUPLICATE_EXISTING',
        ref: {
          kind: 'existing',
          tripId: fixture.existingTrips[fixture.people[0]!.id]![0]!.id,
          departureDate: '2026-03-01',
          returnDate: '2026-03-10',
        },
      },
    ]);
    expect(result.preview.conflicts[0]).toMatchObject({ rowNumber: 11, person: 'Test Dad' });
    expect(result.preview.conflicts[0]?.issues[0]).toMatchObject({
      reason: 'TRIP_OVERLAP',
      ref: { kind: 'existing', departureDate: '2026-04-01', returnDate: '2026-04-10' },
    });
  });

  it('T2 the shared trip has both people, the others one each, all with normalized values', () => {
    const shared = result.groups.find((group) => group.participants.length === 2);
    expect(shared).toMatchObject({
      departureDate: '2025-12-20',
      returnDate: '2026-01-05',
      destinations: ['CN', 'JP'],
      purpose: 'Test holiday',
    });
    expect(shared?.participants.map((participant) => participant.rowNumber)).toEqual([2, 3]);
    expect(result.groups.filter((group) => group.participants.length === 1)).toHaveLength(4);
    for (const group of result.groups) {
      expect(ValidatedImportGroupSchema.safeParse(group).success).toBe(true);
    }
  });

  it('T2 the groups pass the confirm-time recheck against the unchanged data', () => {
    expect(checkGroupsAgainstContext(result.groups, context)).toEqual({ ok: true });
  });

  it('R3 neither the rows nor the context are modified by the check (frozen inputs)', () => {
    const rows = deepFreeze(rowsOfCsv(fixture.csv));
    const frozen = deepFreeze(contextOf(fixture));
    const again = validateImportRows(rows, frozen);
    expect(again).toEqual(result);
  });

  it('R3 the check does not read the system clock', () => {
    const originalNow = Date.now;
    let calls = 0;
    Date.now = () => {
      calls += 1;
      return originalNow();
    };
    try {
      validateImportRows(rowsOfCsv(fixture.csv), context);
    } finally {
      Date.now = originalNow;
    }
    expect(calls).toBe(0);
  });

  it('R3 checking in batches of 2 rows gives the same result as one call', () => {
    const rows = rowsOfCsv(fixture.csv);
    const validator = createImportValidator(context);
    for (let i = 0; i < rows.length; i += 2) validator.addRows(rows.slice(i, i + 2));
    expect(validator.finish()).toEqual(result);
  });
});

describe('import check: fields and people (step 1 and 2)', () => {
  const context = makeContext([
    { nickname: 'Test Mom' },
    { nickname: 'Test Dad' },
    { nickname: 'Twin' },
    { nickname: 'Twin' },
    { nickname: 'Old Kid', archived: true },
  ]);

  it('R3 a row with several problems lists all of them', () => {
    const result = checkRows(
      [
        {
          person: 'Test Mom',
          departure_date: '2026-13-01',
          return_date: '2026-07-01',
          destinations: 'CN;XX;CN',
          purpose: 'p'.repeat(201),
          status: 'sometimes',
        },
      ],
      context,
    );
    expect(result.preview.errors).toHaveLength(1);
    const found = result.preview.errors[0]?.issues.map(
      (issue) => `${issue.column}:${issue.reason}`,
    );
    expect(found).toEqual(
      expect.arrayContaining([
        'status:INVALID',
        'departure_date:INVALID_DATE',
        'return_date:FUTURE_DATE',
        'destinations:INVALID',
        'destinations:DUPLICATE',
        'purpose:TOO_LONG',
      ]),
    );
    expect(result.groups).toEqual([]);
  });

  it('R3 date rules: departure and return must not be in the future; return not before departure; actual needs a return date', () => {
    const result = checkRows(
      [
        actualRow('Test Mom', '2026-06-02', '2026-06-03'),
        actualRow('Test Mom', '2026-05-10', '2026-05-09'),
        { person: 'Test Mom', departure_date: '2026-05-10', status: 'actual' },
        { person: 'Test Mom', status: 'actual' },
        actualRow('Test Mom', '2026-06-01', '2026-06-01'),
      ],
      context,
    );
    expect(reasons(result.preview.errors)).toEqual([
      [2, ['FUTURE_DATE', 'FUTURE_DATE']],
      [3, ['RETURN_BEFORE_DEPARTURE']],
      [4, ['REQUIRED']],
      [5, ['REQUIRED', 'REQUIRED']],
    ]);
    // 第 6 行：离开和返回都是今天，允许。
    expect(result.preview.valid.map((row) => row.rowNumber)).toEqual([6]);
  });

  it('R3 an ongoing row with a return date is MUST_BE_EMPTY; an ongoing row without one is valid with a null return', () => {
    const result = checkRows(
      [
        {
          person: 'Test Mom',
          departure_date: '2026-05-01',
          return_date: '2026-05-05',
          status: 'ongoing',
        },
        { person: 'Test Dad', departure_date: '2026-05-01', status: 'ONGOING' },
      ],
      context,
    );
    expect(result.preview.errors[0]?.issues).toEqual([
      { column: 'return_date', reason: 'MUST_BE_EMPTY' },
    ]);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]).toMatchObject({ departureDate: '2026-05-01', returnDate: null });
  });

  it('R3 PERSON_NOT_FOUND, PERSON_AMBIGUOUS, PERSON_ARCHIVED and an empty person are different reasons; names match case-sensitively', () => {
    const result = checkRows(
      [
        actualRow('Nobody', '2026-05-01', '2026-05-02'),
        actualRow('Twin', '2026-05-01', '2026-05-02'),
        actualRow('Old Kid', '2026-05-01', '2026-05-02'),
        actualRow('', '2026-05-01', '2026-05-02'),
        actualRow('test mom', '2026-05-01', '2026-05-02'),
        actualRow('  Test Mom  ', '2026-05-01', '2026-05-02'),
      ],
      context,
    );
    expect(reasons(result.preview.errors)).toEqual([
      [2, ['PERSON_NOT_FOUND']],
      [3, ['PERSON_AMBIGUOUS']],
      [4, ['PERSON_ARCHIVED']],
      [5, ['REQUIRED']],
      [6, ['PERSON_NOT_FOUND']],
    ]);
    expect(result.preview.valid).toHaveLength(1);
    expect(result.preview.valid[0]).toMatchObject({ rowNumber: 7, person: 'Test Mom' });
  });

  it('T7 notes lose one leading apostrophe only when it guards a formula character or another apostrophe', () => {
    // U6：与导出对称（unguardCell）。单引号后跟 = + - @ 制表符 回车 或单引号时去掉一个；
    // 其他情况（用户手写的 'abc）原样保留。
    const result = checkRows(
      [
        actualRow('Test Mom', '2026-01-01', '2026-01-02', { notes: "'=1+1" }),
        actualRow('Test Mom', '2026-02-01', '2026-02-02', { notes: '=1+1' }),
        actualRow('Test Mom', '2026-03-01', '2026-03-02', { notes: "''x" }),
        actualRow('Test Mom', '2026-04-01', '2026-04-02', { notes: '  ' }),
        actualRow('Test Mom', '2026-05-01', '2026-05-02', { notes: "'abc" }),
        actualRow('Test Mom', '2026-05-10', '2026-05-11', { notes: "'\tabc" }),
      ],
      context,
    );
    expect(result.groups.map((group) => group.notes)).toEqual([
      '=1+1',
      '=1+1',
      "'x",
      undefined,
      "'abc",
      '\tabc',
    ]);
  });

  it('R1 a notes cell over 2,000 characters is TOO_LONG on notes; the row is skipped', () => {
    const result = checkRows(
      [actualRow('Test Mom', '2026-01-01', '2026-01-02', { notes: 'n'.repeat(2001) })],
      context,
    );
    expect(result.preview.errors[0]?.issues).toEqual([{ column: 'notes', reason: 'TOO_LONG' }]);
  });

  it('R3 values are stored normalized: trimmed text, upper-case sorted destinations, lower-case status', () => {
    const result = checkRows(
      [
        {
          person: ' Test Mom ',
          departure_date: ' 2026-01-01 ',
          return_date: '2026-01-09',
          destinations: ' jp ; cn ;fr',
          purpose: '  Test trip  ',
          notes: '  hello  ',
          status: ' Actual ',
        },
      ],
      context,
    );
    expect(result.groups).toEqual([
      {
        departureDate: '2026-01-01',
        returnDate: '2026-01-09',
        destinations: ['CN', 'FR', 'JP'],
        purpose: 'Test trip',
        notes: 'hello',
        participants: [{ profileId: idOf(context, 'Test Mom'), rowNumber: 2 }],
      },
    ]);
  });
});

describe('import check: merge, duplicates and overlaps (step 3 to 5)', () => {
  const context = makeContext(
    [{ nickname: 'Test Mom' }, { nickname: 'Test Dad' }, { nickname: 'Test Kid' }],
    {
      'Test Mom': [['2026-05-10', '2026-05-20']],
      'Test Dad': [['2026-05-01', null]],
      'Test Kid': [['2026-02-01', '2026-02-03']],
    },
  );

  it('R4 rows with the same merge key become one shared trip, whatever the order of destinations or the letter case', () => {
    const result = checkRows(
      [
        actualRow('Test Mom', '2026-01-01', '2026-01-10', { destinations: 'cn;jp', purpose: 'x' }),
        actualRow('Test Dad', '2026-01-01', '2026-01-10', { destinations: 'JP;CN', purpose: 'x' }),
        actualRow('Test Kid', '2026-01-01', '2026-01-10', { destinations: 'CN;JP', purpose: 'x' }),
        actualRow('Test Kid', '2026-01-01', '2026-01-10', { destinations: 'CN;JP', purpose: 'y' }),
      ],
      context,
    );
    // 第 5 行的 purpose 不同，是另一组，但 Test Kid 在第 4 行已有同一时间的出行：两行文件内重叠，
    // 所以共享出行只剩第 2、3 行的 Mom 和 Dad。
    expect(result.preview.tripCount).toBe(1);
    expect(result.preview.sharedTripCount).toBe(1);
    expect(result.groups[0]?.participants.map((p) => p.rowNumber)).toEqual([2, 3]);
    expect(reasons(result.preview.conflicts)).toEqual([
      [4, ['ROW_OVERLAP']],
      [5, ['ROW_OVERLAP']],
    ]);
  });

  it('T8 the same person twice in one merge group: the second row is DUPLICATE_ROW and points at the first', () => {
    const result = checkRows(
      [
        actualRow('Test Mom', '2026-01-01', '2026-01-10'),
        actualRow('Test Mom', '2026-01-01', '2026-01-10'),
      ],
      context,
    );
    expect(result.preview.duplicates).toEqual([
      {
        rowNumber: 3,
        person: 'Test Mom',
        issues: [{ column: 'person', reason: 'DUPLICATE_ROW', ref: { kind: 'row', rowNumber: 2 } }],
      },
    ]);
    expect(result.preview.validRowCount).toBe(1);
    expect(result.preview.conflicts).toEqual([]);
  });

  it('T8 the same person on two overlapping rows in different groups: both are ROW_OVERLAP and name each other', () => {
    const result = checkRows(
      [
        actualRow('Test Mom', '2026-01-01', '2026-01-10', { notes: 'a' }),
        actualRow('Test Mom', '2026-01-05', '2026-01-15', { notes: 'b' }),
      ],
      context,
    );
    expect(result.preview.valid).toEqual([]);
    expect(result.groups).toEqual([]);
    expect(result.preview.conflicts).toEqual([
      {
        rowNumber: 2,
        person: 'Test Mom',
        issues: [{ column: null, reason: 'ROW_OVERLAP', ref: { kind: 'row', rowNumber: 3 } }],
      },
      {
        rowNumber: 3,
        person: 'Test Mom',
        issues: [{ column: null, reason: 'ROW_OVERLAP', ref: { kind: 'row', rowNumber: 2 } }],
      },
    ]);
  });

  it('T8 two rows of the same person with the same dates but different notes overlap; the same dates for two different people do not', () => {
    const result = checkRows(
      [
        actualRow('Test Mom', '2026-01-01', '2026-01-10', { notes: 'a' }),
        actualRow('Test Mom', '2026-01-01', '2026-01-10', { notes: 'b' }),
        actualRow('Test Kid', '2026-01-01', '2026-01-10', { notes: 'a' }),
        actualRow('Test Dad', '2026-01-01', '2026-01-10', { notes: 'b' }),
      ],
      context,
    );
    expect(result.preview.conflicts.map((report) => report.rowNumber)).toEqual([2, 3]);
    expect(result.preview.valid.map((row) => row.person)).toEqual(['Test Kid', 'Test Dad']);
  });

  it('T14 a row of 5/10 to 5/11 against an existing 5/10 to 5/20 is TRIP_OVERLAP, and the confirm-time recheck says the same', () => {
    const rows = [actualRow('Test Mom', '2026-05-10', '2026-05-11')];
    const result = checkRows(rows, context);
    expect(result.preview.conflicts[0]?.issues[0]).toMatchObject({
      reason: 'TRIP_OVERLAP',
      ref: { kind: 'existing', departureDate: '2026-05-10', returnDate: '2026-05-20' },
    });
    expect(
      tripsOverlap(
        { departureDate: '2026-05-10', returnDate: '2026-05-11' },
        { departureDate: '2026-05-10', returnDate: '2026-05-20' },
      ),
    ).toBe(true);
    const group: ValidatedImportGroup = {
      departureDate: '2026-05-10',
      returnDate: '2026-05-11',
      destinations: [],
      participants: [{ profileId: idOf(context, 'Test Mom'), rowNumber: 2 }],
    };
    expect(checkGroupsAgainstContext([group], context)).toEqual({
      ok: false,
      problems: [{ groupIndex: 0, profileId: idOf(context, 'Test Mom'), reason: 'TRIP_OVERLAP' }],
    });
  });

  it('R3 a return day equal to the existing departure day is not a conflict (round trip back and out the same day)', () => {
    const result = checkRows([actualRow('Test Mom', '2026-05-01', '2026-05-10')], context);
    expect(result.preview.validRowCount).toBe(1);
    expect(result.preview.conflicts).toEqual([]);
  });

  it('R3 an existing ongoing trip conflicts with later rows, and an identical ongoing row is DUPLICATE_EXISTING', () => {
    const result = checkRows(
      [
        actualRow('Test Dad', '2026-05-10', '2026-05-12'),
        { person: 'Test Dad', departure_date: '2026-05-01', status: 'ongoing' },
      ],
      context,
    );
    expect(result.preview.conflicts[0]).toMatchObject({ rowNumber: 2 });
    expect(result.preview.conflicts[0]?.issues[0]?.reason).toBe('TRIP_OVERLAP');
    expect(result.preview.duplicates[0]).toMatchObject({ rowNumber: 3 });
    expect(result.preview.duplicates[0]?.issues[0]?.reason).toBe('DUPLICATE_EXISTING');
  });

  it('R3 an exact duplicate of an existing trip is DUPLICATE_EXISTING, not TRIP_OVERLAP (duplicate is judged first)', () => {
    const result = checkRows([actualRow('Test Kid', '2026-02-01', '2026-02-03')], context);
    expect(reasons(result.preview.duplicates)).toEqual([[2, ['DUPLICATE_EXISTING']]]);
    expect(result.preview.conflicts).toEqual([]);
  });

  it('T15 A-B and B-C overlap but A-C do not: all three are ROW_OVERLAP in every row order', () => {
    const a = actualRow('Test Kid', '2026-04-01', '2026-04-10', { notes: 'A' });
    const b = actualRow('Test Kid', '2026-04-08', '2026-04-15', { notes: 'B' });
    const c = actualRow('Test Kid', '2026-04-12', '2026-04-20', { notes: 'C' });
    const orders: ImportCsvRowInput[][] = [
      [a, b, c],
      [a, c, b],
      [b, a, c],
      [b, c, a],
      [c, a, b],
      [c, b, a],
    ];
    for (const rows of orders) {
      const result = checkRows(rows, context);
      expect(result.preview.validRowCount, JSON.stringify(rows)).toBe(0);
      expect(result.preview.conflicts.map((report) => report.issues[0]?.reason)).toEqual([
        'ROW_OVERLAP',
        'ROW_OVERLAP',
        'ROW_OVERLAP',
      ]);
    }
  });

  it('T15 shuffled random orders of an overlap chain keep the result the same (seed 15)', () => {
    const seed = 15;
    const random = createSeededRandom(seed);
    const rows = Array.from({ length: 6 }, (_, index) =>
      actualRow(
        'Test Kid',
        `2026-04-${String(1 + index * 3).padStart(2, '0')}`,
        `2026-04-${String(5 + index * 3).padStart(2, '0')}`,
        {
          notes: `chain ${index}`,
        },
      ),
    );
    for (let round = 0; round < 20; round += 1) {
      const result = checkRows(shuffled(rows, random), context);
      expect(result.preview.validRowCount, `seed=${seed} round=${round}`).toBe(0);
      expect(result.preview.conflicts, `seed=${seed} round=${round}`).toHaveLength(6);
    }
  });

  it('T15 a row skipped in an earlier step takes no part in later comparisons', () => {
    // 第 2 行与已有出行重叠（第 4 步跳过）；第 3 行与第 2 行重叠但不与已有出行重叠，所以有效。
    const stepFour = makeContext([{ nickname: 'Test Mom' }], {
      'Test Mom': [['2026-05-10', '2026-05-12']],
    });
    const result = checkRows(
      [
        actualRow('Test Mom', '2026-05-11', '2026-05-15', { notes: 'r1' }),
        actualRow('Test Mom', '2026-05-13', '2026-05-20', { notes: 'r2' }),
      ],
      stepFour,
    );
    expect(reasons(result.preview.conflicts)).toEqual([[2, ['TRIP_OVERLAP']]]);
    expect(result.preview.valid.map((row) => row.rowNumber)).toEqual([3]);

    // 第 1 步错误的行（状态写错）不参与：第 3 行有效。
    const stepOne = checkRows(
      [
        {
          person: 'Test Kid',
          departure_date: '2026-04-01',
          return_date: '2026-04-10',
          status: 'x',
        },
        actualRow('Test Kid', '2026-04-05', '2026-04-08'),
      ],
      context,
    );
    expect(stepOne.preview.errors).toHaveLength(1);
    expect(stepOne.preview.valid.map((row) => row.rowNumber)).toEqual([3]);

    // 第 3 步 DUPLICATE_ROW 的第二行不参与：第三行与它重叠但只与第一行比较。
    const stepThree = checkRows(
      [
        actualRow('Test Kid', '2026-04-01', '2026-04-05'),
        actualRow('Test Kid', '2026-04-01', '2026-04-05'),
        actualRow('Test Kid', '2026-04-05', '2026-04-09', { notes: 'later' }),
      ],
      context,
    );
    expect(stepThree.preview.duplicates.map((report) => report.rowNumber)).toEqual([3]);
    expect(stepThree.preview.valid.map((row) => row.rowNumber)).toEqual([2, 4]);
  });

  it('R5 a shared trip keeps the people without a problem: one skipped person leaves the others, and a fully skipped group makes no trip', () => {
    const partly = checkRows(
      [
        actualRow('Test Mom', '2026-05-12', '2026-05-14'),
        actualRow('Test Kid', '2026-05-12', '2026-05-14'),
      ],
      context,
    );
    expect(reasons(partly.preview.conflicts)).toEqual([[2, ['TRIP_OVERLAP']]]);
    expect(partly.groups).toHaveLength(1);
    expect(partly.groups[0]?.participants).toEqual([
      { profileId: idOf(context, 'Test Kid'), rowNumber: 3 },
    ]);
    expect(partly.preview.tripCount).toBe(1);
    expect(partly.preview.sharedTripCount).toBe(0);

    const none = checkRows(
      [
        actualRow('Test Mom', '2026-05-12', '2026-05-14'),
        actualRow('Test Dad', '2026-05-12', '2026-05-14'),
      ],
      context,
    );
    expect(none.groups).toEqual([]);
    expect(none.preview.tripCount).toBe(0);
    expect(none.preview.validRowCount).toBe(0);
  });

  it('R5 a file with no rows gives an empty preview', () => {
    const result = validateImportRows([], context);
    expect(result.preview).toMatchObject({
      totalRows: 0,
      validRowCount: 0,
      tripCount: 0,
      sharedTripCount: 0,
    });
    expect(result.groups).toEqual([]);
  });
});

describe('import check: confirm-time recheck (R6, T5, T17)', () => {
  const context = makeContext([{ nickname: 'Test Mom' }, { nickname: 'Test Dad' }]);
  const mom = idOf(context, 'Test Mom');
  const dad = idOf(context, 'Test Dad');
  const group = (
    departure: string,
    returnDate: string | null,
    ids: string[],
  ): ValidatedImportGroup => ({
    departureDate: departure,
    returnDate,
    destinations: [],
    participants: ids.map((profileId, index) => ({ profileId, rowNumber: index + 2 })),
  });

  it('T5 a new overlapping trip made after the preview is TRIP_OVERLAP', () => {
    const later = makeContext([{ nickname: 'Test Mom' }, { nickname: 'Test Dad' }], {
      'Test Mom': [['2026-05-01', '2026-05-09']],
    });
    expect(
      checkGroupsAgainstContext([group('2026-05-05', '2026-05-12', [mom, dad])], later),
    ).toEqual({
      ok: false,
      problems: [{ groupIndex: 0, profileId: mom, reason: 'TRIP_OVERLAP' }],
    });
  });

  it('T17 an archived person is PERSON_ARCHIVED and a deleted person is NOT_FOUND; every problem is listed', () => {
    const changed = {
      ...context,
      people: [{ id: mom, nickname: 'Test Mom', archived: true }],
    };
    expect(
      checkGroupsAgainstContext(
        [group('2026-05-05', '2026-05-12', [mom]), group('2026-06-01', null, [dad])],
        changed,
      ),
    ).toEqual({
      ok: false,
      problems: [
        { groupIndex: 0, profileId: mom, reason: 'PERSON_ARCHIVED' },
        { groupIndex: 1, profileId: dad, reason: 'NOT_FOUND' },
      ],
    });
  });

  it('T5 an identical trip made after the preview is DUPLICATE_EXISTING', () => {
    const later = makeContext([{ nickname: 'Test Mom' }], { 'Test Mom': [['2026-05-05', null]] });
    expect(checkGroupsAgainstContext([group('2026-05-05', null, [mom])], later)).toEqual({
      ok: false,
      problems: [{ groupIndex: 0, profileId: mom, reason: 'DUPLICATE_EXISTING' }],
    });
  });

  it('the recheck is read-only and leaves frozen inputs alone', () => {
    const frozenContext = deepFreeze(
      makeContext([{ nickname: 'Test Mom' }], { 'Test Mom': [['2026-01-01', '2026-01-05']] }),
    );
    const frozenGroups = deepFreeze([group('2026-03-01', '2026-03-05', [mom])]);
    expect(checkGroupsAgainstContext(frozenGroups, frozenContext)).toEqual({ ok: true });
  });
});

describe('import check: the preview and the recheck agree (R3, R6)', () => {
  it('every group the preview calls valid passes the recheck, for 20 random files (seed 31)', () => {
    const seed = 31;
    const random = createSeededRandom(seed);
    const context = makeContext([{ nickname: 'Test Mom' }, { nickname: 'Test Dad' }], {
      'Test Mom': [
        ['2026-02-03', '2026-02-06'],
        ['2026-03-01', null],
      ],
      'Test Dad': [['2026-02-01', '2026-02-02']],
    });
    for (let round = 0; round < 20; round += 1) {
      const rows: ImportCsvRowInput[] = [];
      for (let i = 0; i < 25; i += 1) {
        const start = Math.floor(random() * 40);
        const length = Math.floor(random() * 5);
        const day = (offset: number) => {
          const date = new Date(Date.UTC(2026, 0, 20 + offset));
          return date.toISOString().slice(0, 10);
        };
        rows.push(
          actualRow(random() < 0.5 ? 'Test Mom' : 'Test Dad', day(start), day(start + length), {
            notes: random() < 0.5 ? 'x' : '',
          }),
        );
      }
      const result = checkRows(rows, context);
      expect(
        checkGroupsAgainstContext(result.groups, context),
        `seed=${seed} round=${round} ${buildImportCsv(rows)}`,
      ).toEqual({ ok: true });
    }
  });
});
