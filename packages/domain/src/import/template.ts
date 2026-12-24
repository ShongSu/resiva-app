import { IMPORT_COLUMNS } from '../contracts';

/**
 * CSV 模板（functional-spec 第 2 节，C8）：UTF-8 BOM 开头，七个固定英文列名，
 * 一行用虚构昵称 Example 的示例。列名与界面语言无关，所以不接受语言参数。
 * 文件名由调用方决定（resiva-trips-template.csv）。
 */
export const TRIP_CSV_TEMPLATE_FILE_NAME = 'resiva-trips-template.csv';

export function buildTripCsvTemplate(): string {
  const header = IMPORT_COLUMNS.join(',');
  const example = ['Example', '2024-01-10', '2024-01-20', 'CN;JP', '', '', 'actual'].join(',');
  return `\uFEFF${header}\r\n${example}\r\n`;
}
