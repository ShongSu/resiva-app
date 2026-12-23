import { StorageFailure } from '@resiva/domain';
import type { z } from 'zod';

/** 从 IndexedDB 读出的记录用同一套结构再校验；不通过说明数据损坏（security-design 3）。 */
export function parseRow<T>(schema: z.ZodType<T>, row: unknown): T {
  const parsed = schema.safeParse(row);
  if (!parsed.success) {
    throw new StorageFailure('CORRUPT_DATA', { cause: parsed.error });
  }
  return parsed.data;
}

export function parseRows<T>(schema: z.ZodType<T>, rows: ReadonlyArray<unknown>): T[] {
  return rows.map((row) => parseRow(schema, row));
}

/** 去掉值为 undefined 的可选字段，保证存进去的记录与结构一致。 */
export function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, fieldValue]) => fieldValue !== undefined),
  ) as T;
}
