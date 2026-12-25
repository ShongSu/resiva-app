import type { IsoDate } from '../calendar';
import { IMPORT_COLUMNS } from '../contracts';

/**
 * CSV 出行清单写出（C8，functional-spec 第 7 节，security-design 第 4 节）。纯函数。
 *
 * - 以 `=`、`+`、`-`、`@`、制表符、回车或单引号 `'` 开头的单元格前加一个单引号，防止被表格软件当作公式。
 *   以单引号开头的单元格也加，所以导入时只在"单引号后跟这七个字符之一"时去掉一个单引号，就能还原原文。
 * - 含逗号、引号、回车或换行的单元格整格加引号，引号写两遍（RFC 4180）。
 * - 开头一个 BOM，CRLF 行尾，固定的七个英文列名。
 */

const BOM = '\uFEFF';
const LINE_END = '\r\n';

/** 需要防公式前缀的开头字符；导入时"单引号后跟这些字符之一"才去掉单引号。 */
const GUARDED_LEADING = ['=', '+', '-', '@', '\t', '\r', "'"] as const;

function isGuardedLeading(character: string): boolean {
  return (GUARDED_LEADING as ReadonlyArray<string>).includes(character);
}

/** 写出一个单元格：先加防公式前缀，再按需加引号。 */
export function escapeCell(value: string): string {
  const guarded = value.length > 0 && isGuardedLeading(value.charAt(0)) ? `'${value}` : value;
  if (/[",\r\n]/.test(guarded)) return `"${guarded.replace(/"/g, '""')}"`;
  return guarded;
}

/**
 * `escapeCell` 的逆：第一个字符是 `'`、第二个字符属于防公式字符（含 `'`）时去掉第一个字符，
 * 否则原样返回（用户手写的 `'abc` 不变）。导入时先 `trim()` 再调用它。
 */
export function unguardCell(value: string): string {
  if (value.length >= 2 && value.charAt(0) === "'" && isGuardedLeading(value.charAt(1))) {
    return value.slice(1);
  }
  return value;
}

/** 导出的一行：一个人的一次出行（共享出行每人一行）。 */
export interface TripCsvRow {
  readonly person: string;
  readonly departureDate: IsoDate;
  /** 进行中的出行为 null。 */
  readonly returnDate: IsoDate | null;
  readonly destinations: ReadonlyArray<string>;
  readonly purpose?: string | undefined;
  readonly notes?: string | undefined;
}

function compareText(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/** 按昵称、离开日期、返回日期排序；进行中（没有返回日期）排在同一天离开的已返回出行之后。 */
function compareRows(a: TripCsvRow, b: TripCsvRow): number {
  return (
    compareText(a.person, b.person) ||
    compareText(a.departureDate, b.departureDate) ||
    compareText(a.returnDate ?? '\uFFFF', b.returnDate ?? '\uFFFF')
  );
}

/** 生成 CSV 文本：BOM、表头、按昵称和日期排序的数据行，CRLF 分隔。 */
export function buildTripCsv(rows: ReadonlyArray<TripCsvRow>): string {
  const lines: string[] = [IMPORT_COLUMNS.join(',')];
  for (const row of [...rows].sort(compareRows)) {
    lines.push(
      [
        escapeCell(row.person),
        row.departureDate,
        row.returnDate ?? '',
        escapeCell(row.destinations.join(';')),
        escapeCell(row.purpose ?? ''),
        escapeCell(row.notes ?? ''),
        row.returnDate === null ? 'ongoing' : 'actual',
      ].join(','),
    );
  }
  return BOM + lines.join(LINE_END);
}
