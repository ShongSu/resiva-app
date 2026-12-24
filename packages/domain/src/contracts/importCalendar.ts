import { z } from 'zod';
import type { IsoDate } from '../calendar';
import { IdSchema, IsoDateSchema, type Id, type Result } from './common';
import { isTripCountryCode } from './countries';

/**
 * U7：CSV 导入和日历的契约（functional-spec 第 3 至 7 节，C2、C6、C8）。
 * 全是类型、常量和 zod 结构，不依赖浏览器接口。
 */

/** C8 的七个固定英文列名（顺序即模板的顺序）。 */
export const IMPORT_COLUMNS = [
  'person',
  'departure_date',
  'return_date',
  'destinations',
  'purpose',
  'notes',
  'status',
] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];

/** 文件限制（security-requirements NFR2.18、NFR2.19）。 */
export const IMPORT_MAX_FILE_BYTES = 1_048_576;
export const IMPORT_MAX_ROWS = 5_000;
export const IMPORT_MAX_CELL_LENGTH = 2_000;
export const IMPORT_MAX_CELLS_PER_ROW = 50;
export const IMPORT_PURPOSE_MAX_LENGTH = 200;
export const IMPORT_NOTES_MAX_LENGTH = 2_000;
/** 批次标记的前缀；加 12 位小写十六进制，共 19 个字符（source 最长 32 字符）。 */
export const IMPORT_MARKER_PREFIX = 'import:';

/**
 * 导入预览的行级原因代码。单独的类型：新增的六个只用在预览里，不进 IssueCode 和
 * DOMAIN_ERROR_CODES；其余沿用现有的 IssueCode（含 PERSON_ARCHIVED、TRIP_OVERLAP）。
 */
export const IMPORT_ONLY_REASONS = [
  'PERSON_NOT_FOUND',
  'PERSON_AMBIGUOUS',
  'MUST_BE_EMPTY',
  'DUPLICATE_ROW',
  'DUPLICATE_EXISTING',
  'ROW_OVERLAP',
] as const;
export type ImportOnlyReason = (typeof IMPORT_ONLY_REASONS)[number];

export type ImportRowReason =
  | ImportOnlyReason
  | 'REQUIRED'
  | 'INVALID'
  | 'INVALID_DATE'
  | 'FUTURE_DATE'
  | 'TOO_LONG'
  | 'RETURN_BEFORE_DEPARTURE'
  | 'DUPLICATE'
  | 'TRIP_OVERLAP'
  | 'PERSON_ARCHIVED'
  | 'STALE';

/** 文件级拒绝：只用已有的两个顶层代码，缺的列名或行数上限随附。 */
export interface ImportFileError {
  readonly code: 'FILE_TOO_LARGE' | 'INVALID_FILE';
  /** 缺少的列名（只有表头检查失败时有）。 */
  readonly missingColumns?: ReadonlyArray<ImportColumn>;
  /** 行数上限（只有超过行数时有）。 */
  readonly maxRows?: number;
}

export type ImportFileResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ImportFileError };

/** 解析出的一个数据行：行号（表头是第 1 行）和按列名取的单元格文字。 */
export interface CsvRow {
  readonly rowNumber: number;
  readonly cells: Readonly<Record<ImportColumn, string>>;
  /** 超过 2,000 字符的列（这一行记 TOO_LONG，内容已截断）。 */
  readonly tooLong: ReadonlyArray<ImportColumn>;
}

/** 预览里一行问题指向的另一方：已有的出行，或文件里的另一行。 */
export type ImportConflictRef =
  | {
      readonly kind: 'existing';
      readonly tripId: Id;
      readonly departureDate: IsoDate;
      readonly returnDate: IsoDate | null;
    }
  | { readonly kind: 'row'; readonly rowNumber: number };

export interface ImportRowIssue {
  /** 出错的列；与列无关的原因（人员、重复、冲突）为 null 或 person。 */
  readonly column: ImportColumn | null;
  readonly reason: ImportRowReason;
  readonly ref?: ImportConflictRef;
}

/** 预览里被跳过的一行（错误、重复、冲突三块共用）。 */
export interface ImportRowReport {
  readonly rowNumber: number;
  /** 去掉首尾空格的昵称，原样显示。 */
  readonly person: string;
  readonly issues: ReadonlyArray<ImportRowIssue>;
}

export interface ImportValidRow {
  readonly rowNumber: number;
  readonly person: string;
  readonly profileId: Id;
  readonly departureDate: IsoDate;
  readonly returnDate: IsoDate | null;
}

/** 预览的四块（AC3.9.2）：有效、错误、重复、冲突，另加三个汇总数。 */
export interface ImportPreview {
  /** 非空数据行的总数。 */
  readonly totalRows: number;
  readonly valid: ReadonlyArray<ImportValidRow>;
  readonly errors: ReadonlyArray<ImportRowReport>;
  readonly duplicates: ReadonlyArray<ImportRowReport>;
  readonly conflicts: ReadonlyArray<ImportRowReport>;
  readonly validRowCount: number;
  /** 合并后的出行数。 */
  readonly tripCount: number;
  /** 其中参与人不止一位的共享出行数。 */
  readonly sharedTripCount: number;
}

/** 通过前四步检查、写入用的一组（规范化后的值）。 */
export const ValidatedImportGroupSchema = z
  .object({
    departureDate: IsoDateSchema,
    returnDate: IsoDateSchema.nullable(),
    destinations: z.array(z.string().refine(isTripCountryCode, { message: 'INVALID' })),
    purpose: z.string().max(IMPORT_PURPOSE_MAX_LENGTH).optional(),
    notes: z.string().max(IMPORT_NOTES_MAX_LENGTH).optional(),
    participants: z
      .array(z.object({ profileId: IdSchema, rowNumber: z.number().int().min(1) }))
      .min(1),
  })
  .refine((group) => group.returnDate === null || group.returnDate >= group.departureDate, {
    path: ['returnDate'],
    message: 'RETURN_BEFORE_DEPARTURE',
  });
export type ValidatedImportGroup = z.infer<typeof ValidatedImportGroupSchema>;

export const ImportSummarySchema = z.object({
  batchMarker: z.string().min(1).max(32),
  trips: z.number().int().min(0),
  participations: z.number().int().min(0),
  profileIds: z.array(IdSchema),
});
export type ImportSummary = z.infer<typeof ImportSummarySchema>;

/** C6 `DataTransaction`：U7 只有 importTrips，其余方法由 U6 加。 */
export interface DataTransaction {
  importTrips(
    groups: ReadonlyArray<ValidatedImportGroup>,
    options?: { readonly markerFactory?: () => string },
  ): Promise<Result<ImportSummary>>;
}

/** C2 `normalizeDays` 的第四个参数。 */
export interface NormalizeDaysOptions {
  /** 记录到哪一天（含）；晚于它的日子只有 planned 或 unknown。 */
  readonly knownThrough?: IsoDate;
}
