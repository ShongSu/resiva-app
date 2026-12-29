import { z } from 'zod';
import { isValidIsoDate, type IsoDate } from '../calendar';

export type { IsoDate } from '../calendar';

/** 记录标识，由 packages/persistence 用 crypto.randomUUID 生成（契约第 3 节）。 */
export type Id = string;

export const IsoDateSchema = z
  .string()
  .refine((value): value is IsoDate => isValidIsoDate(value), { message: 'INVALID_DATE' });

export const IdSchema = z.uuid();

export const DateTimeSchema = z.iso.datetime();

export const DOMAIN_ERROR_CODES = [
  'VALIDATION_FAILED',
  'STATUS_OVERLAP',
  'SPECIAL_OVERLAP',
  'PERSON_ARCHIVED',
  'TRIP_OVERLAP',
  'NOT_FOUND',
  'PARTICIPANT_REQUIRED',
  'INVALID_FILE',
  'NEWER_BACKUP_VERSION',
  'FILE_TOO_LARGE',
  'CONVERSION_ALREADY_DONE',
  /** U5：计划数量已达上限（200 条），新建被拒绝；编辑不受限。 */
  'LIMIT_REACHED',
] as const;

export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

/** 细分代码，界面据此翻译出错原因（契约第 1 节：接口只返回代码，不返回文字）。 */
export const ISSUE_CODES = [
  'REQUIRED',
  'INVALID',
  'INVALID_DATE',
  'FUTURE_DATE',
  'TOO_LONG',
  'END_BEFORE_START',
  'RETURN_BEFORE_DEPARTURE',
  'TOO_MANY_PARTICIPANTS',
  'TRIP_OVERLAP',
  'STATUS_OVERLAP',
  'SPECIAL_OVERLAP',
  'PERSON_ARCHIVED',
  'NOT_FOUND',
  'UNKNOWN_RULE_VERSION',
  /** U3：目的地或同行人重复。 */
  'DUPLICATE',
  /** U3：预览之后这次出行已被改动。 */
  'STALE',
  /** 第 5 版：同人同类型已有一个进行中的申请（conflictingId 指向它）。 */
  'APPLICATION_CONFLICT',
  /** 第 5 版：申请或步骤数量超过上限（每人 50 个申请、每个申请 40 步）。 */
  'TOO_MANY',
] as const;

export type IssueCode = (typeof ISSUE_CODES)[number];

export interface Issue {
  /** 出错字段，例如 ['participants', 0, 'returnDate']。 */
  readonly path: ReadonlyArray<string | number>;
  readonly code: IssueCode;
  /** 冲突的那条记录，用于"与哪一条冲突"的提示。 */
  readonly conflictingId?: Id;
}

export interface DomainError {
  readonly code: DomainErrorCode;
  readonly issues: ReadonlyArray<Issue>;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: DomainError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(
  code: DomainErrorCode,
  issues: ReadonlyArray<Issue> = [],
): Result<T> {
  return { ok: false, error: { code, issues } };
}

export const STORAGE_FAILURE_REASONS = [
  'QUOTA_EXCEEDED',
  'DATABASE_UNAVAILABLE',
  'TRANSACTION_ABORTED',
  'CORRUPT_DATA',
  'UNKNOWN',
] as const;

export type StorageFailureReason = (typeof STORAGE_FAILURE_REASONS)[number];

/**
 * 只用于意外错误（数据库故障、读出的数据损坏）。抛出时整笔操作已经回滚。
 * CORRUPT_DATA 是对契约 C1 的新增枚举值（security-design 3）。
 */
export class StorageFailure extends Error {
  readonly reason: StorageFailureReason;

  constructor(reason: StorageFailureReason, options?: { cause?: unknown }) {
    super(`STORAGE_FAILURE: ${reason}`, options);
    this.name = 'StorageFailure';
    this.reason = reason;
  }
}

export function isStorageFailure(value: unknown): value is StorageFailure {
  return value instanceof StorageFailure;
}
