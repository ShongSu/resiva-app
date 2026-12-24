import type { ImportColumn } from '@resiva/domain';
import { shiftIso } from './dates';
import { fixtureId } from './ids';

/**
 * U7 导入测试数据（代码生成计划 Step 6）：CSV 文本构造、规格 T2 的十行文件、规模夹具。
 * 全部确定性、只用虚构人物，不读系统日期。test-fixtures 只依赖 domain 的类型，
 * 所以列名在这里再写一遍，与 C8 的七列一致（测试里有一条检查保证两处相同）。
 */

export const IMPORT_FIXTURE_COLUMNS: ReadonlyArray<ImportColumn> = [
  'person',
  'departure_date',
  'return_date',
  'destinations',
  'purpose',
  'notes',
  'status',
];

/** 一行的各列文字；没写的列按空处理。 */
export type ImportCsvRowInput = Partial<Record<ImportColumn, string>>;

export interface BuildImportCsvOptions {
  /** 开头加 BOM（U+FEFF）。默认不加。 */
  readonly bom?: boolean;
  /** 行尾。默认 LF。 */
  readonly lineEnd?: '\n' | '\r\n';
  /** 表头的列（顺序即输出顺序）。默认是七个固定列；缺列、多列、换序的测试用它。 */
  readonly columns?: ReadonlyArray<string>;
  /** 末尾是否再加一个行尾。默认加。 */
  readonly trailingLineEnd?: boolean;
}

/** RFC 4180：含逗号、引号、换行的单元格加引号，引号写成两个。 */
export function quoteCsvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** 按 C8 的列名拼出 CSV 文本。 */
export function buildImportCsv(
  rows: ReadonlyArray<ImportCsvRowInput>,
  options: BuildImportCsvOptions = {},
): string {
  const lineEnd = options.lineEnd ?? '\n';
  const columns: ReadonlyArray<string> = options.columns ?? IMPORT_FIXTURE_COLUMNS;
  const lines = [columns.map(quoteCsvCell).join(',')];
  for (const row of rows) {
    const record = row as Readonly<Record<string, string | undefined>>;
    lines.push(columns.map((column) => quoteCsvCell(record[column] ?? '')).join(','));
  }
  const body = lines.join(lineEnd) + (options.trailingLineEnd === false ? '' : lineEnd);
  return (options.bom === true ? '\uFEFF' : '') + body;
}

/** 导入检查的人员和已有出行（与 domain 的 ImportContext 同形，只是用普通数组）。 */
export interface ImportFixturePerson {
  readonly id: string;
  readonly nickname: string;
  readonly archived: boolean;
}

export interface ImportFixtureTrip {
  readonly id: string;
  readonly departureDate: string;
  readonly returnDate: string | null;
}

export interface ImportFixture {
  readonly today: string;
  readonly knownThrough: string;
  readonly people: ReadonlyArray<ImportFixturePerson>;
  /** 每个人已有的实际出行，键是人员 id。 */
  readonly existingTrips: Readonly<Record<string, ReadonlyArray<ImportFixtureTrip>>>;
  readonly csv: string;
}

export const IMPORT_FIXTURE_TODAY = '2026-06-01';
export const IMPORT_FIXTURE_KNOWN_THROUGH = '2026-05-31';
export const T2_MOM_ID = fixtureId(1);
export const T2_DAD_ID = fixtureId(2);

/**
 * 规格 T2（PRD T-14）的十行文件。Mom 已有 2026-03-01 至 2026-03-10，Dad 已有 2026-04-01 至 2026-04-10。
 * 行号（表头是第 1 行）：
 * - 2、3：Mom 和 Dad 的同一次出行（有效，合并为 1 条共享出行）
 * - 4、5、6、7：各自独立的有效出行
 * - 8：日期格式错（INVALID_DATE）；9：昵称找不到（PERSON_NOT_FOUND）
 * - 10：与 Mom 已有出行完全相同（DUPLICATE_EXISTING）
 * - 11：与 Dad 已有出行重叠（TRIP_OVERLAP）
 * 预期：有效 6 行、5 条出行、1 条共享；错误 2 行；重复 1 行；冲突 1 行。
 */
export function buildT2ImportFixture(): ImportFixture {
  const shared = {
    departure_date: '2025-12-20',
    return_date: '2026-01-05',
    destinations: 'CN;JP',
    purpose: 'Test holiday',
    status: 'actual',
  };
  const rows: ImportCsvRowInput[] = [
    { person: 'Test Mom', ...shared },
    { person: 'Test Dad', ...shared },
    {
      person: 'Test Mom',
      departure_date: '2026-02-01',
      return_date: '2026-02-10',
      destinations: 'CN',
      status: 'actual',
    },
    {
      person: 'Test Dad',
      departure_date: '2026-02-01',
      return_date: '2026-02-05',
      destinations: 'US',
      status: 'actual',
    },
    {
      person: 'Test Mom',
      departure_date: '2026-05-01',
      return_date: '2026-05-05',
      destinations: 'FR',
      status: 'actual',
    },
    {
      person: 'Test Dad',
      departure_date: '2026-05-10',
      return_date: '2026-05-15',
      destinations: 'FR',
      notes: 'Test note',
      status: 'actual',
    },
    {
      person: 'Test Mom',
      departure_date: '2026/05/20',
      return_date: '2026-05-25',
      status: 'actual',
    },
    {
      person: 'Nobody Here',
      departure_date: '2026-05-20',
      return_date: '2026-05-25',
      status: 'actual',
    },
    {
      person: 'Test Mom',
      departure_date: '2026-03-01',
      return_date: '2026-03-10',
      status: 'actual',
    },
    {
      person: 'Test Dad',
      departure_date: '2026-04-05',
      return_date: '2026-04-08',
      status: 'actual',
    },
  ];
  return {
    today: IMPORT_FIXTURE_TODAY,
    knownThrough: IMPORT_FIXTURE_KNOWN_THROUGH,
    people: [
      { id: T2_MOM_ID, nickname: 'Test Mom', archived: false },
      { id: T2_DAD_ID, nickname: 'Test Dad', archived: false },
    ],
    existingTrips: {
      [T2_MOM_ID]: [
        { id: fixtureId(0x1001), departureDate: '2026-03-01', returnDate: '2026-03-10' },
      ],
      [T2_DAD_ID]: [
        { id: fixtureId(0x1002), departureDate: '2026-04-01', returnDate: '2026-04-10' },
      ],
    },
    csv: buildImportCsv(rows),
  };
}

const SCALE_BASE_DATE = '1990-01-01';

export interface ImportScaleOptions {
  readonly people?: number;
  readonly existingPerPerson?: number;
  readonly rows?: number;
}

/**
 * 规模夹具（NFR6.23）：默认 20 人、每人 1,000 次已有出行，加一个 5,000 行的文件。
 * 已有出行：每人第 j 条是 1990-01-01 起第 3j 天出发、第 3j+1 天返回（互不重叠）。
 * 文件的行轮流分给每个人，每人自己的第 k 行是已有出行之后第 2k 天出发、第 2k+1 天返回，
 * 全部晚于已有出行、不晚于 2025 年（人数为 1、5,000 行时最晚的返回日约在 2025-08），
 * 互不重叠，所以全部有效。每行的备注各不相同，所以不会合并：5,000 行是 5,000 组（最坏情况）。
 * 同一组参数永远得到完全相同的数据。
 */
export function buildImportScaleFixture(options: ImportScaleOptions = {}): ImportFixture {
  const peopleCount = options.people ?? 20;
  const existingPerPerson = options.existingPerPerson ?? 1000;
  const rowCount = options.rows ?? 5000;
  const people: ImportFixturePerson[] = [];
  const existingTrips: Record<string, ImportFixtureTrip[]> = {};
  for (let p = 0; p < peopleCount; p += 1) {
    const id = fixtureId(0x2000 + p);
    people.push({
      id,
      nickname: `Scale Person ${String(p + 1).padStart(2, '0')}`,
      archived: false,
    });
    const trips: ImportFixtureTrip[] = [];
    for (let j = 0; j < existingPerPerson; j += 1) {
      const departure = shiftIso(SCALE_BASE_DATE, 3 * j);
      trips.push({
        id: fixtureId(0x100000 + p * 100000 + j),
        departureDate: departure,
        returnDate: shiftIso(departure, 1),
      });
    }
    existingTrips[id] = trips;
  }
  const rows: ImportCsvRowInput[] = [];
  for (let i = 0; i < rowCount; i += 1) {
    const person = people[i % peopleCount]!;
    const own = Math.floor(i / peopleCount);
    const departure = shiftIso(SCALE_BASE_DATE, 3 * existingPerPerson + 2 * own);
    rows.push({
      person: person.nickname,
      departure_date: departure,
      return_date: shiftIso(departure, 1),
      destinations: 'CN',
      notes: `Test row ${i + 1}`,
      status: 'actual',
    });
  }
  return {
    today: IMPORT_FIXTURE_TODAY,
    knownThrough: IMPORT_FIXTURE_KNOWN_THROUGH,
    people,
    existingTrips,
    csv: buildImportCsv(rows),
  };
}
