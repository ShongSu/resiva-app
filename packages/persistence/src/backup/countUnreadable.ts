import { BACKUP_TABLE_NAMES, type BackupTables, type RawBackupTables } from '@resiva/domain';
import { toBackupPayload } from './payload';

/**
 * 数出库里应用读不出来的记录数（NFR8.19）：用与 `toBackupPayload` 同一套 strict 校验和依赖闭包，只数不剔除。
 * 结果等于 `toBackupPayload(raw).droppedCount`。纯函数。
 * 一个能用的家庭都没有时，导出不可用：此时除设置外的全部行都读不出来，按行数计。
 */
export function countUnreadable(raw: RawBackupTables): number {
  const built = toBackupPayload(raw, { exportedAt: '1970-01-01T00:00:00.000Z', appVersion: '' });
  if (built.ok) return built.droppedCount;
  let total = 0;
  for (const name of BACKUP_TABLE_NAMES as ReadonlyArray<keyof BackupTables>) {
    if (name !== 'settings') total += raw[name].length;
  }
  return total;
}
