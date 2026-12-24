import {
  IMPORT_COLUMNS,
  IMPORT_MAX_CELL_LENGTH,
  IMPORT_MAX_CELLS_PER_ROW,
  IMPORT_MAX_ROWS,
  type CsvRow,
  type ImportColumn,
  type ImportFileError,
  type ImportFileResult,
} from '../contracts';

/**
 * 旅行 CSV 解析器（performance-design 第 1 节，security-requirements NFR2.19）。
 *
 * - 一个逐字符的单遍状态机，四个状态：单元格开始、无引号单元格、引号内、引号后；
 *   不用正则表达式匹配内容，所以没有回溯。
 * - 行尾接受 CRLF、LF 和单独的 CR。带引号的单元格里的换行原样保留。
 * - NUL、第 51 个单元格、文件末尾仍不闭合的引号、引号后紧跟别的字符，都是 INVALID_FILE，
 *   发现时立即停止；第 5,001 个非空数据行一出现就停止（FILE_TOO_LARGE），不再读后面的内容。
 * - 空行（行首就是行尾）跳过，不计入 5,000 行，也不报错；行号按文件里的物理行号，表头是第 1 行
 *   （带引号的单元格里的换行也算一行）。
 * - 单元格超过 2,000 字符时只保留前 2,000 个字符并记下这一列，这一行由检查器报 TOO_LONG，
 *   继续读下一行。
 * - 开头的一个 BOM（U+FEFF）去掉；第二个 BOM 留在第一个列名里，表头检查会报缺列。
 * - 表头不区分大小写、去掉首尾空格，可以多出别的列（忽略），顺序不限；缺列报 INVALID_FILE。
 *
 * 纯函数，只处理字符串，不依赖 File、TextDecoder 或 Blob。
 */

/** 只在测试里使用的探针：字符步数随输入长度线性增长，提前停止时不超过到停止处的长度。 */
export interface ParserProbe {
  steps: number;
}

export type CsvParseEvent =
  | { readonly type: 'row'; readonly row: CsvRow }
  | { readonly type: 'error'; readonly error: ImportFileError };

type State = 'cell-start' | 'unquoted' | 'quoted' | 'after-quote';

const BOM = '\uFEFF';

/**
 * 去掉列名首尾的空格和制表符。不用 String.trim：它会把 U+FEFF（BOM）也当空白去掉，
 * 第二个 BOM 就不会让表头检查报缺列了。
 */
function trimHeaderName(name: string): string {
  let start = 0;
  let end = name.length;
  while (start < end && (name.charAt(start) === ' ' || name.charAt(start) === '\t')) start += 1;
  while (end > start && (name.charAt(end - 1) === ' ' || name.charAt(end - 1) === '\t')) end -= 1;
  return name.slice(start, end);
}

function fileError(error: ImportFileError): CsvParseEvent {
  return { type: 'error', error };
}

/**
 * 带探针的内部入口（测试从这个文件直接导入；公开的是 parseTripCsvRows）。
 * 每次产出一个数据行，出错时产出一个 error 事件后结束。
 */
export function* scanTripCsv(text: string, probe?: ParserProbe): Generator<CsvParseEvent> {
  const length = text.length;
  let index = text.charAt(0) === BOM ? 1 : 0;
  let line = 1;
  let state: State = 'cell-start';
  let cells: string[] = [];
  let cell = '';
  let cellLength = 0;
  let tooLongIndexes: number[] = [];
  let recordLine = 1;
  let recordStarted = false;
  let dataRows = 0;
  let columnIndexes: Map<ImportColumn, number> | null = null;

  const pushCell = (): void => {
    if (cellLength > IMPORT_MAX_CELL_LENGTH) tooLongIndexes.push(cells.length);
    cells.push(cell);
    cell = '';
    cellLength = 0;
  };

  const append = (character: string): void => {
    cellLength += 1;
    if (cellLength <= IMPORT_MAX_CELL_LENGTH) cell += character;
  };

  /** 一条记录结束：表头建立列索引（缺列时报错）；数据行产出。 */
  const finishRecord = (): CsvParseEvent | null => {
    pushCell();
    const finishedCells = cells;
    const finishedTooLong = tooLongIndexes;
    const finishedLine = recordLine;
    cells = [];
    tooLongIndexes = [];
    recordStarted = false;
    if (columnIndexes === null) {
      const found = new Map<ImportColumn, number>();
      finishedCells.forEach((name, position) => {
        const normalized = trimHeaderName(name).toLowerCase();
        const column = IMPORT_COLUMNS.find((candidate) => candidate === normalized);
        if (column !== undefined && !found.has(column)) found.set(column, position);
      });
      const missing = IMPORT_COLUMNS.filter((column) => !found.has(column));
      if (missing.length > 0) {
        return fileError({ code: 'INVALID_FILE', missingColumns: missing });
      }
      columnIndexes = found;
      return null;
    }
    const values = {} as Record<ImportColumn, string>;
    const tooLong: ImportColumn[] = [];
    for (const column of IMPORT_COLUMNS) {
      const position = columnIndexes.get(column) as number;
      values[column] = finishedCells[position] ?? '';
      if (finishedTooLong.includes(position)) tooLong.push(column);
    }
    return { type: 'row', row: { rowNumber: finishedLine, cells: values, tooLong } };
  };

  /** 开始一条新记录（第一个字符不是行尾）；返回 true 表示数据行超过上限。 */
  const beginRecord = (): boolean => {
    recordStarted = true;
    recordLine = line;
    if (columnIndexes !== null) {
      dataRows += 1;
      return dataRows > IMPORT_MAX_ROWS;
    }
    return false;
  };

  while (index < length) {
    const character = text.charAt(index);
    if (probe) probe.steps += 1;
    if (character === '\0') {
      yield fileError({ code: 'INVALID_FILE' });
      return;
    }
    const isLineEnd = character === '\n' || character === '\r';

    if (state === 'quoted') {
      if (character === '"') {
        state = 'after-quote';
      } else {
        append(character);
        if (isLineEnd) {
          // CRLF 算一行；单独的 CR 或 LF 各算一行。
          if (character === '\r' && text.charAt(index + 1) === '\n') {
            append('\n');
            index += 1;
            if (probe) probe.steps += 1;
          }
          line += 1;
        }
      }
      index += 1;
      continue;
    }

    if (state === 'after-quote') {
      if (character === '"') {
        // 两个引号是一个引号字符。
        append('"');
        state = 'quoted';
        index += 1;
        continue;
      }
      if (character !== ',' && !isLineEnd) {
        // 引号结束后紧跟别的字符，例如 "a"b：不是合法的 RFC 4180。
        yield fileError({ code: 'INVALID_FILE' });
        return;
      }
      // 逗号或行尾：当作无引号单元格的结束，交给下面处理。
      state = 'unquoted';
    }

    if (character === ',') {
      // 记录第一个字符就是逗号时，这里才开始这条记录。
      if (!recordStarted && beginRecord()) {
        yield fileError({ code: 'FILE_TOO_LARGE', maxRows: IMPORT_MAX_ROWS });
        return;
      }
      pushCell();
      if (cells.length >= IMPORT_MAX_CELLS_PER_ROW) {
        yield fileError({ code: 'INVALID_FILE' });
        return;
      }
      state = 'cell-start';
      index += 1;
      continue;
    }

    if (isLineEnd) {
      if (character === '\r' && text.charAt(index + 1) === '\n') {
        index += 1;
        if (probe) probe.steps += 1;
      }
      index += 1;
      line += 1;
      if (recordStarted) {
        const event = finishRecord();
        state = 'cell-start';
        if (event) {
          yield event;
          if (event.type === 'error') return;
        }
      }
      continue;
    }

    // 其余字符：单元格内容。
    if (!recordStarted && beginRecord()) {
      yield fileError({ code: 'FILE_TOO_LARGE', maxRows: IMPORT_MAX_ROWS });
      return;
    }
    if (state === 'cell-start' && character === '"') {
      state = 'quoted';
    } else {
      // 无引号单元格里的引号按普通字符处理。
      state = 'unquoted';
      append(character);
    }
    index += 1;
  }

  if (state === 'quoted') {
    yield fileError({ code: 'INVALID_FILE' });
    return;
  }
  if (recordStarted) {
    const event = finishRecord();
    if (event) yield event;
  } else if (columnIndexes === null) {
    // 没有任何表头（空文件，或只有空行）。
    yield fileError({ code: 'INVALID_FILE', missingColumns: [...IMPORT_COLUMNS] });
  }
}

/** 生成器形式：每次产出一个数据行（apps/web 每取 500 行让出一次）。 */
export function parseTripCsvRows(text: string): Generator<CsvParseEvent> {
  return scanTripCsv(text);
}

/** 一次取完全部行的便捷形式；任何文件级错误都使整个文件被拒绝。 */
export function parseTripCsv(text: string): ImportFileResult<CsvRow[]> {
  const rows: CsvRow[] = [];
  for (const event of scanTripCsv(text)) {
    if (event.type === 'error') return { ok: false, error: event.error };
    rows.push(event.row);
  }
  return { ok: true, value: rows };
}
