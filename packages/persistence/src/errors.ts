import { StorageFailure, type StorageFailureReason } from '@resiva/domain';

const UNAVAILABLE_ERRORS = new Set([
  'OpenFailedError',
  'DatabaseClosedError',
  'MissingAPIError',
  'InvalidStateError',
  'VersionError',
  'UpgradeError',
  'InvalidAccessError',
  'UnknownError',
]);

const ABORTED_ERRORS = new Set(['AbortError', 'TransactionInactiveError', 'PrematureCommitError']);

function errorNames(error: unknown): string[] {
  const names: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
    const name = (current as { name?: unknown }).name;
    if (typeof name === 'string') {
      names.push(name);
    }
    current = (current as { inner?: unknown }).inner;
  }
  return names;
}

function reasonFor(error: unknown): StorageFailureReason {
  const names = errorNames(error);
  if (names.includes('QuotaExceededError')) return 'QUOTA_EXCEEDED';
  if (names.some((name) => UNAVAILABLE_ERRORS.has(name))) return 'DATABASE_UNAVAILABLE';
  if (names.some((name) => ABORTED_ERRORS.has(name))) return 'TRANSACTION_ABORTED';
  return 'UNKNOWN';
}

/** 把 Dexie 和 IndexedDB 的错误包装成契约的 StorageFailure（performance-design 7 NFR8.1）。 */
export function toStorageFailure(error: unknown): StorageFailure {
  if (error instanceof StorageFailure) {
    return error;
  }
  return new StorageFailure(reasonFor(error), { cause: error });
}

/** 执行一次存储操作；任何意外错误都换成 StorageFailure 再抛出，不重试。 */
export async function guardStorage<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw toStorageFailure(error);
  }
}
