import type { DataChangeBus, DataChangeHandler, DataChanged } from '@resiva/domain';

export interface DataChangeBusOptions {
  /** 某个订阅方出错时调用；默认在下一个微任务里重新抛出，不影响已经成功的写入。 */
  readonly onHandlerError?: (error: unknown) => void;
}

/** 契约 C3 的应用内实现：同步通知全部订阅方。 */
export function createDataChangeBus(options: DataChangeBusOptions = {}): DataChangeBus {
  const handlers = new Set<DataChangeHandler>();
  const onHandlerError =
    options.onHandlerError ??
    ((error: unknown) =>
      queueMicrotask(() => {
        throw error;
      }));
  return {
    subscribe(handler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    publish(event: DataChanged) {
      for (const handler of [...handlers]) {
        try {
          handler(event);
        } catch (error) {
          onHandlerError(error);
        }
      }
    },
  };
}
