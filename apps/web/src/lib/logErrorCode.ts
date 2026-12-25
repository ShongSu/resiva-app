import type { StorageFailureReason } from '@resiva/domain';

/** 允许写到控制台的错误代码。只输出代码，不含任何个人数据（security-design 7）。 */
export type ErrorCode =
  | StorageFailureReason
  | 'STORAGE_OPEN_FAILED'
  | 'STORAGE_WRITE_FAILED'
  | 'VERSION_CHANGE'
  | 'ENGINE_ERROR'
  | 'PLANNER_FAILED'
  | 'RENDER_ERROR'
  | 'CHUNK_LOAD_FAILED'
  | 'IMPORT_READ_FAILED'
  | 'IMPORT_FAILED'
  | 'CALENDAR_FAILED'
  | 'BACKUP_EXPORT_FAILED'
  | 'RESTORE_FAILED'
  | 'RESET_FAILED'
  | 'CSV_EXPORT_FAILED'
  | 'REPORT_FAILED';

export function logErrorCode(code: ErrorCode): void {
  console.error(`RESIVA_ERROR ${code}`);
}
