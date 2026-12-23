/**
 * 浏览器持久存储（FR18.1、security-design 6）。结果只读，不写入数据库；
 * 不承诺浏览器一定会保留数据。
 */
export type PersistenceStatus = 'granted' | 'denied' | 'unsupported';

export interface StorageManagerLike {
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
}

function defaultStorage(): StorageManagerLike | undefined {
  return typeof navigator === 'undefined' ? undefined : navigator.storage;
}

async function ask(call: (() => Promise<boolean>) | undefined): Promise<PersistenceStatus> {
  if (!call) {
    return 'unsupported';
  }
  try {
    return (await call()) ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

/** 申请持久存储；被拒时不打扰用户，只在设置里显示状态。 */
export async function requestPersistence(
  storage: StorageManagerLike | undefined = defaultStorage(),
): Promise<PersistenceStatus> {
  return ask(storage?.persist?.bind(storage));
}

/** 读取当前是否已获准持久存储。 */
export async function getPersistenceStatus(
  storage: StorageManagerLike | undefined = defaultStorage(),
): Promise<PersistenceStatus> {
  return ask(storage?.persisted?.bind(storage));
}
