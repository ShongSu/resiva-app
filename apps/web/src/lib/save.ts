import { isStorageFailure, type DomainError, type Result } from '@resiva/domain';
import { logErrorCode } from './logErrorCode';

/**
 * 调用存储接口的写方法：能预料的错误（Result）交给表单显示在字段旁；
 * 意外错误（StorageFailure）时整笔操作已回滚，表单显示"保存失败，数据没有改动"，不重试（WF7）。
 */
export type SaveOutcome<T> =
  | { readonly kind: 'ok'; readonly value: T }
  | { readonly kind: 'invalid'; readonly error: DomainError }
  | { readonly kind: 'failed' };

export async function runSave<T>(action: () => Promise<Result<T>>): Promise<SaveOutcome<T>> {
  try {
    const result = await action();
    return result.ok
      ? { kind: 'ok', value: result.value }
      : { kind: 'invalid', error: result.error };
  } catch (error) {
    logErrorCode(isStorageFailure(error) ? error.reason : 'STORAGE_WRITE_FAILED');
    return { kind: 'failed' };
  }
}
