import { IMPORT_MAX_FILE_BYTES } from '@resiva/domain';
import { logErrorCode } from '../../lib/logErrorCode';

/** 读文件的结果；文件级拒绝是检查结果，只显示给用户，不记日志（security-design 5）。 */
export type ReadCsvResult =
  | { readonly ok: true; readonly text: string }
  | {
      readonly ok: false;
      readonly reason: 'NOT_CSV' | 'TOO_LARGE' | 'BAD_ENCODING' | 'READ_FAILED';
    };

/**
 * 读出一个 CSV 文件（security-design 第 1 节）：
 * 只接受 .csv；超过 1 MB 不读内容；`arrayBuffer()` 加严格的 UTF-8 解码（开头的一个 BOM 由解码器去掉）。
 * 只有意外错误记 `IMPORT_READ_FAILED`。
 */
export async function readCsvFile(file: File): Promise<ReadCsvResult> {
  if (!file.name.toLowerCase().endsWith('.csv')) return { ok: false, reason: 'NOT_CSV' };
  if (file.size > IMPORT_MAX_FILE_BYTES) return { ok: false, reason: 'TOO_LARGE' };
  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    logErrorCode('IMPORT_READ_FAILED');
    return { ok: false, reason: 'READ_FAILED' };
  }
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(buffer) };
  } catch (error) {
    if (error instanceof TypeError) return { ok: false, reason: 'BAD_ENCODING' };
    logErrorCode('IMPORT_READ_FAILED');
    return { ok: false, reason: 'READ_FAILED' };
  }
}
