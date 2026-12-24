import {
  buildImportCsv,
  fixtureId,
  IMPORT_FIXTURE_TODAY,
  type ImportCsvRowInput,
  type ImportFixture,
} from '@resiva/test-fixtures';
import {
  parseTripCsv,
  validateImportRows,
  type CsvRow,
  type ImportCheckResult,
  type ImportContext,
  type ImportPerson,
  type TripDates,
} from '../../src';

/** 把夹具里的普通数组换成 ImportContext（已有出行按人放进 Map）。 */
export function contextOf(fixture: ImportFixture): ImportContext {
  const existingTripsByProfile = new Map<string, TripDates[]>();
  for (const [profileId, trips] of Object.entries(fixture.existingTrips)) {
    existingTripsByProfile.set(profileId, [...trips]);
  }
  return {
    today: fixture.today,
    people: fixture.people.map((person) => ({ ...person })),
    existingTripsByProfile,
  };
}

/** 自己拼的上下文：people 的 id 从 fixtureId(1) 起，existing 的键是昵称。 */
export function makeContext(
  people: ReadonlyArray<{ nickname: string; archived?: boolean }>,
  existing: Readonly<Record<string, ReadonlyArray<readonly [string, string | null]>>> = {},
  today: string = IMPORT_FIXTURE_TODAY,
): ImportContext {
  const list: ImportPerson[] = people.map((person, index) => ({
    id: fixtureId(index + 1),
    nickname: person.nickname,
    archived: person.archived ?? false,
  }));
  const existingTripsByProfile = new Map<string, TripDates[]>();
  let sequence = 0x900;
  for (const [nickname, trips] of Object.entries(existing)) {
    const person = list.find((candidate) => candidate.nickname === nickname);
    if (person === undefined) throw new Error(`unknown person ${nickname}`);
    existingTripsByProfile.set(
      person.id,
      trips.map(([departureDate, returnDate]) => ({
        id: fixtureId((sequence += 1)),
        departureDate,
        returnDate,
      })),
    );
  }
  return { today, people: list, existingTripsByProfile };
}

export function idOf(context: ImportContext, nickname: string): string {
  const person = context.people.find((candidate) => candidate.nickname === nickname);
  if (person === undefined) throw new Error(`unknown person ${nickname}`);
  return person.id;
}

/** 解析 CSV 文本，文件级错误时抛出（测试里期望文件有效时用）。 */
export function rowsOfCsv(csv: string): CsvRow[] {
  const result = parseTripCsv(csv);
  if (!result.ok) throw new Error(`unexpected file error ${result.error.code}`);
  return result.value;
}

/** 行输入 -> CSV -> 解析 -> 检查；第一行数据的行号是 2。 */
export function checkRows(
  rows: ReadonlyArray<ImportCsvRowInput>,
  context: ImportContext,
): ImportCheckResult {
  return validateImportRows(rowsOfCsv(buildImportCsv(rows)), context);
}

/** 一条常用的有效行（Test Mom，actual），可覆盖任意列。 */
export function actualRow(
  person: string,
  departure: string,
  returnDate: string,
  extra: ImportCsvRowInput = {},
): ImportCsvRowInput {
  return {
    person,
    departure_date: departure,
    return_date: returnDate,
    status: 'actual',
    ...extra,
  };
}

/** 固定种子的伪随机数的辅助：[min, max] 的整数。 */
export function randomInt(random: () => number, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

/** 固定种子的 Fisher-Yates 洗牌，返回新数组。 */
export function shuffled<T>(items: ReadonlyArray<T>, random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const held = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = held;
  }
  return copy;
}
