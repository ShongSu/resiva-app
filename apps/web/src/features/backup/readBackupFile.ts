import { BACKUP_MAX_FILE_BYTES } from '@resiva/domain';
import { logErrorCode } from '../../lib/logErrorCode';

/** 读文件的结果；文件级拒绝是检查结果，只显示给用户，不记日志（security-design 1）。 */
export type ReadBackupResult =
  | { readonly ok: true; readonly text: string }
  | {
      readonly ok: false;
      readonly reason: 'NOT_JSON_FILE' | 'FILE_TOO_LARGE' | 'BAD_ENCODING' | 'READ_FAILED';
    };

/**
 * 读出一个备份文件（security-design 第 1 节）：
 * 只接受 .json；超过 50 MB 不读内容；`arrayBuffer()` 加严格的 UTF-8 解码。
 * 只有意外错误记 `RESTORE_FAILED`。
 */
export async function readBackupFile(file: File): Promise<ReadBackupResult> {
  if (!file.name.toLowerCase().endsWith('.json')) return { ok: false, reason: 'NOT_JSON_FILE' };
  if (file.size > BACKUP_MAX_FILE_BYTES) return { ok: false, reason: 'FILE_TOO_LARGE' };
  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    logErrorCode('RESTORE_FAILED');
    return { ok: false, reason: 'READ_FAILED' };
  }
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(buffer) };
  } catch (error) {
    if (error instanceof TypeError) return { ok: false, reason: 'BAD_ENCODING' };
    logErrorCode('RESTORE_FAILED');
    return { ok: false, reason: 'READ_FAILED' };
  }
}
