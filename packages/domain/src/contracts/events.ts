import type { Id } from './common';

/** 契约 C3：应用内数据改动通知，只在事务提交成功后发出。 */
export const DATA_CHANGE_KINDS = [
  'person',
  'status',
  'coverage',
  'special',
  'document',
  'trip',
  'planned',
  'settings',
  'application',
  'restore',
  'reset',
] as const;

export type DataChangeKind = (typeof DATA_CHANGE_KINDS)[number];

export interface DataChanged {
  readonly kind: DataChangeKind;
  /** 受影响的人；restore 和 reset 时为全部人员。 */
  readonly profileIds: ReadonlyArray<Id>;
  /** ISO 8601 日期时间。 */
  readonly occurredAt: string;
}

export type DataChangeHandler = (event: DataChanged) => void;

export interface DataChangeBus {
  /** 订阅改动通知，返回取消订阅的函数。 */
  subscribe(handler: DataChangeHandler): () => void;
  publish(event: DataChanged): void;
}
