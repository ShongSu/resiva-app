import {
  APPLICATION_MAX_PER_PERSON,
  BACKUP_FORMAT,
  BACKUP_MAX_FILE_BYTES,
  BACKUP_MAX_PLANNED_TRIPS,
  BACKUP_MAX_PROBLEMS,
  BACKUP_ROW_SCHEMAS,
  BACKUP_TABLE_NAMES,
  BackupFileSchema,
  buildOverlapIndex,
  findOverlapInIndex,
  type BackupCheckResult,
  type BackupConflict,
  type BackupFile,
  type BackupPayload,
  type BackupProblem,
  type BackupProblemCode,
  type BackupRejectReason,
  type BackupTableName,
  type BackupTables,
  type Id,
  type RawBackupTables,
  type TripCandidate,
} from '@resiva/domain';
import { MIN_BACKUP_SCHEMA_VERSION, migrateTables } from '../migrations/backup';
import { SCHEMA_VERSION } from '../migrations';
import { applicationPresetsValid } from './applicationRows';
import { dataToTables, tablesToData } from './shape';

/**
 * 恢复检查（performance-design 第 3 节、security-design 第 1 节）：几个同步的纯函数，自己不让出。
 * 界面层的 `useRestoreCheck` 依次调用它们，`validateRows` 分批让出；`checkBackupSync` 一次做完。
 *
 * 问题只记 `{ table, index, field, code }`，不含字段值；最多记 20 条，记满后继续计数。
 */

// ── 第 1 段：外层 ────────────────────────────────────────────────────────────

export type ParsedBackup =
  | { readonly ok: true; readonly file: BackupFile }
  | { readonly ok: false; readonly reason: BackupRejectReason };

const rejected = (reason: BackupRejectReason): Extract<BackupCheckResult, { ok: false }> => ({
  ok: false,
  reason,
  problems: [],
  problemCount: 0,
});

/** `JSON.parse`（不传 reviver）；外层结构；版本比较。 */
export function parseBackupValue(value: unknown): ParsedBackup {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const raw = value as Record<string, unknown>;
    if (
      raw['format'] === BACKUP_FORMAT &&
      typeof raw['schemaVersion'] === 'number' &&
      Number.isInteger(raw['schemaVersion']) &&
      raw['schemaVersion'] > SCHEMA_VERSION
    ) {
      return { ok: false, reason: 'NEWER_BACKUP_VERSION' };
    }
  }
  const envelope = BackupFileSchema.safeParse(value);
  if (!envelope.success) return { ok: false, reason: 'INVALID_FILE' };
  if (envelope.data.schemaVersion < MIN_BACKUP_SCHEMA_VERSION) {
    return { ok: false, reason: 'INVALID_FILE' };
  }
  return { ok: true, file: envelope.data };
}

export function parseBackupText(text: string): ParsedBackup {
  // 一个 UTF-16 单元至少占 1 个字节，所以字符数已经超过上限时文件一定超过上限。
  if (text.length > BACKUP_MAX_FILE_BYTES) return { ok: false, reason: 'FILE_TOO_LARGE' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'INVALID_FILE' };
  }
  return parseBackupValue(parsed);
}

// ── 问题的收集 ───────────────────────────────────────────────────────────────

/** 检查进行中的状态：游标加已收集的问题。每一步返回新对象。 */
export interface ValidationState {
  /** 正在检查第几张表（`BACKUP_TABLE_NAMES` 的下标）。 */
  readonly table: number;
  /** 这张表里下一个要检查的行。 */
  readonly row: number;
  readonly problems: ReadonlyArray<BackupProblem>;
  readonly problemCount: number;
}

export function createValidationState(
  problems: ReadonlyArray<BackupProblem> = [],
): ValidationState {
  return {
    table: 0,
    row: 0,
    problems: problems.slice(0, BACKUP_MAX_PROBLEMS),
    problemCount: problems.length,
  };
}

class ProblemList {
  readonly list: BackupProblem[];
  count: number;

  constructor(state: ValidationState) {
    this.list = [...state.problems];
    this.count = state.problemCount;
  }

  add(table: BackupTableName, index: number, field: string, code: BackupProblemCode): void {
    this.count += 1;
    if (this.list.length < BACKUP_MAX_PROBLEMS) this.list.push({ table, index, field, code });
  }
}

// ── 第 2 段：结构和升级 ──────────────────────────────────────────────────────

const DATA_KEYS = [
  ['household', 'households'],
  ['people', 'people'],
  ['statusPeriods', 'statusPeriods'],
  ['coveragePeriods', 'coveragePeriods'],
  ['ruleExceptions', 'ruleExceptions'],
  ['exclusionPeriods', 'exclusionPeriods'],
  ['documents', 'documents'],
  ['trips', 'trips'],
  ['tripParticipations', 'tripParticipations'],
  ['scenarios', 'scenarios'],
  ['plannedTrips', 'plannedTrips'],
  ['plannedParticipations', 'plannedParticipations'],
  ['settings', 'settings'],
  ['applications', 'applications'],
] as const satisfies ReadonlyArray<readonly [string, BackupTableName]>;

/** 版本 2 到 4 的备份还没有申请表（第 5 版才加）。 */
const ADDED_IN_V5: ReadonlySet<string> = new Set(['applications']);

/** 版本 2 的备份还没有这三张表（U5 才加）。 */
const ADDED_IN_V3: ReadonlySet<string> = new Set([
  'scenarios',
  'plannedTrips',
  'plannedParticipations',
]);

export interface PreparedBackup {
  readonly file: BackupFile;
  /** 升级到当前版本之后的表形状，行未校验。 */
  readonly tables: RawBackupTables;
  /** `data` 的键本身的问题（缺少、多余、类型不对）。 */
  readonly state: ValidationState;
}

/** 检查 `data` 的键，转成表形状，并从备份自己的版本升到当前版本。 */
export function prepareBackup(file: BackupFile): PreparedBackup {
  const problems = new ProblemList(createValidationState());
  const data = file.data;
  const known = new Set<string>(DATA_KEYS.map(([key]) => key));
  for (const [key, table] of DATA_KEYS) {
    const present = Object.prototype.hasOwnProperty.call(data, key);
    const optional =
      (file.schemaVersion < 3 && ADDED_IN_V3.has(key)) ||
      (file.schemaVersion < 5 && ADDED_IN_V5.has(key));
    if (!present) {
      if (!optional) problems.add(table, 0, '*', 'INVALID');
      continue;
    }
    if (optional) {
      problems.add(table, 0, '*', 'EXTRA_FIELD');
      continue;
    }
    const value = data[key];
    const single = key === 'household' || key === 'settings';
    const wellFormed = single
      ? value !== null && typeof value === 'object' && !Array.isArray(value)
      : Array.isArray(value);
    if (!wellFormed) problems.add(table, 0, '*', 'INVALID');
  }
  for (const key of Object.keys(data)) {
    if (!known.has(key)) problems.add('households', 0, '*', 'EXTRA_FIELD');
  }
  const tables = migrateTables(dataToTables(data), file.schemaVersion);
  return {
    file,
    tables,
    state: { table: 0, row: 0, problems: problems.list, problemCount: problems.count },
  };
}

// ── 第 3 段：逐行校验 ────────────────────────────────────────────────────────

/** 一行的第一个问题：多余字段、或者哪个字段不合法。字段名取自结构，不含值。 */
function firstProblem(error: {
  issues: ReadonlyArray<{ code: string; path: ReadonlyArray<PropertyKey> }>;
}): { field: string; code: BackupProblemCode } {
  const issue = error.issues[0];
  if (issue === undefined) return { field: '*', code: 'INVALID' };
  if (issue.code === 'unrecognized_keys') return { field: '*', code: 'EXTRA_FIELD' };
  const head = issue.path[0];
  // 申请的步骤超过 40 步：报告为超出上限，而不是一般的格式错误。
  if (issue.code === 'too_big' && head === 'steps' && issue.path.length === 1) {
    return { field: 'steps', code: 'LIMIT_EXCEEDED' };
  }
  return { field: typeof head === 'string' ? head : '*', code: 'INVALID' };
}

/**
 * 从游标起校验最多 `budget` 行（每行用 strict 结构，每行最多记一个问题）。
 * 返回新的状态；游标越过最后一张表时表示这一段完成。
 */
export function validateRows(
  tables: RawBackupTables,
  state: ValidationState,
  budget: number,
): ValidationState {
  const problems = new ProblemList(state);
  let tableIndex = state.table;
  let rowIndex = state.row;
  let remaining = budget;
  while (tableIndex < BACKUP_TABLE_NAMES.length && remaining > 0) {
    const name = BACKUP_TABLE_NAMES[tableIndex] as BackupTableName;
    const rows = tables[name];
    const schema = BACKUP_ROW_SCHEMAS[name];
    while (rowIndex < rows.length && remaining > 0) {
      const parsed = schema.safeParse(rows[rowIndex]);
      if (!parsed.success) {
        const problem = firstProblem(parsed.error);
        problems.add(name, rowIndex, problem.field, problem.code);
      }
      rowIndex += 1;
      remaining -= 1;
    }
    if (rowIndex >= rows.length) {
      tableIndex += 1;
      rowIndex = 0;
    }
  }
  // 预算用完时游标可能停在后面的空表前：越过它们，空表不占步数，最后一张表为空也一样。
  while (
    tableIndex < BACKUP_TABLE_NAMES.length &&
    rowIndex >= tables[BACKUP_TABLE_NAMES[tableIndex] as BackupTableName].length
  ) {
    tableIndex += 1;
    rowIndex = 0;
  }
  return {
    table: tableIndex,
    row: rowIndex,
    problems: problems.list,
    problemCount: problems.count,
  };
}

export function isValidationDone(state: ValidationState): boolean {
  return state.table >= BACKUP_TABLE_NAMES.length;
}

// ── 第 4 段：关联 ────────────────────────────────────────────────────────────

/**
 * 关联检查：每张表 id 不重复，所有指向都存在，`households` 和 `settings` 各一行，
 * 每次出行至少有一条参与记录，计划不超过 200 条。行必须已经通过逐行校验。
 */
export function checkRelations(tables: BackupTables, state: ValidationState): ValidationState {
  const problems = new ProblemList(state);

  const ids = (name: BackupTableName, rows: ReadonlyArray<{ readonly id: Id }>): Set<Id> => {
    const seen = new Set<Id>();
    rows.forEach((row, index) => {
      if (seen.has(row.id)) problems.add(name, index, 'id', 'DUPLICATE_ID');
      seen.add(row.id);
    });
    return seen;
  };
  const refs = (
    name: BackupTableName,
    rows: ReadonlyArray<object>,
    field: string,
    target: ReadonlySet<Id>,
  ): void => {
    rows.forEach((row, index) => {
      const value = (row as Record<string, unknown>)[field];
      if (typeof value !== 'string' || !target.has(value)) {
        problems.add(name, index, field, 'MISSING_REFERENCE');
      }
    });
  };

  if (tables.households.length !== 1) problems.add('households', 0, '*', 'COUNT_MISMATCH');
  if (tables.settings.length !== 1) problems.add('settings', 0, '*', 'COUNT_MISMATCH');

  const households = ids('households', tables.households);
  const people = ids('people', tables.people);
  refs('people', tables.people, 'householdId', households);

  for (const name of [
    'statusPeriods',
    'coveragePeriods',
    'ruleExceptions',
    'exclusionPeriods',
    'documents',
  ] as const) {
    ids(name, tables[name]);
    refs(name, tables[name], 'profileId', people);
  }

  const trips = ids('trips', tables.trips);
  ids('tripParticipations', tables.tripParticipations);
  refs('tripParticipations', tables.tripParticipations, 'tripId', trips);
  refs('tripParticipations', tables.tripParticipations, 'profileId', people);
  const withParticipation = new Set<Id>(tables.tripParticipations.map((row) => row.tripId));
  tables.trips.forEach((trip, index) => {
    if (!withParticipation.has(trip.id)) problems.add('trips', index, 'id', 'NO_PARTICIPATION');
  });

  const scenarios = ids('scenarios', tables.scenarios);
  const plannedTrips = ids('plannedTrips', tables.plannedTrips);
  refs('plannedTrips', tables.plannedTrips, 'scenarioId', scenarios);
  ids('plannedParticipations', tables.plannedParticipations);
  refs('plannedParticipations', tables.plannedParticipations, 'plannedTripId', plannedTrips);
  refs('plannedParticipations', tables.plannedParticipations, 'scenarioId', scenarios);
  refs('plannedParticipations', tables.plannedParticipations, 'profileId', people);
  if (tables.plannedTrips.length > BACKUP_MAX_PLANNED_TRIPS) {
    problems.add('plannedTrips', BACKUP_MAX_PLANNED_TRIPS, '*', 'LIMIT_EXCEEDED');
  }

  // 申请：id 不重复，指向存在的人，预设标识属于类型，每人不超过 50 个（每个申请的 40 步在逐行校验里查）。
  ids('applications', tables.applications);
  refs('applications', tables.applications, 'profileId', people);
  const perPerson = new Map<Id, number>();
  tables.applications.forEach((row, index) => {
    if (!applicationPresetsValid(row)) problems.add('applications', index, 'steps', 'INVALID');
    const count = (perPerson.get(row.profileId) ?? 0) + 1;
    perPerson.set(row.profileId, count);
    if (count === APPLICATION_MAX_PER_PERSON + 1) {
      problems.add('applications', index, 'profileId', 'LIMIT_EXCEEDED');
    }
  });

  return {
    table: state.table,
    row: state.row,
    problems: problems.list,
    problemCount: problems.count,
  };
}

// ── 第 5 段：冲突 ────────────────────────────────────────────────────────────

/** 同一个人的两次实际出行互相重叠：只报告，不阻止恢复。 */
export function findConflicts(tables: BackupTables): BackupConflict[] {
  const byPerson = new Map<Id, Array<TripCandidate & { readonly id: Id }>>();
  for (const row of tables.tripParticipations) {
    const list = byPerson.get(row.profileId) ?? [];
    list.push({ id: row.tripId, departureDate: row.departureDate, returnDate: row.returnDate });
    byPerson.set(row.profileId, list);
  }
  const conflicts: BackupConflict[] = [];
  const seen = new Set<string>();
  for (const [profileId, items] of byPerson) {
    if (items.length < 2) continue;
    const index = buildOverlapIndex(items);
    for (const item of items) {
      const other = findOverlapInIndex(index, item, item);
      if (other === null || other.id === item.id) continue;
      const [first, second] = item.id < other.id ? [item.id, other.id] : [other.id, item.id];
      const key = `${profileId}|${first}|${second}`;
      if (seen.has(key)) continue;
      seen.add(key);
      conflicts.push({ profileId, tripIds: [first, second] });
    }
  }
  return conflicts;
}

// ── 收尾 ─────────────────────────────────────────────────────────────────────

function invalid(state: ValidationState): Extract<BackupCheckResult, { ok: false }> {
  return {
    ok: false,
    reason: 'INVALID_FILE',
    problems: state.problems,
    problemCount: state.problemCount,
  };
}

/**
 * 逐行校验完成后的收尾：有问题就报告；没有就做关联检查，再找冲突，生成通过检查的备份对象。
 * `payload.schemaVersion` 是当前版本（升级之后），`exportedAt` 和 `appVersion` 沿用文件的。
 */
export function finishBackupCheck(
  file: BackupFile,
  tables: RawBackupTables,
  state: ValidationState,
): BackupCheckResult {
  if (state.problemCount > 0) return invalid(state);
  const checked = tables as unknown as BackupTables;
  const related = checkRelations(checked, state);
  if (related.problemCount > 0) return invalid(related);
  const payload: BackupPayload = {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: file.exportedAt,
    appVersion: file.appVersion,
    encrypted: false,
    data: tablesToData(checked),
  };
  return {
    ok: true,
    payload,
    counts: {
      people: checked.people.length,
      trips: checked.trips.length,
      plannedTrips: checked.plannedTrips.length,
    },
    conflicts: findConflicts(checked),
  };
}

const ROW_BUDGET = 2_000;

function checkParsed(parsed: ParsedBackup): BackupCheckResult {
  if (!parsed.ok) return rejected(parsed.reason);
  const prepared = prepareBackup(parsed.file);
  // 键本身不对时，行的校验没有意义：直接报告。
  if (prepared.state.problemCount > 0) return invalid(prepared.state);
  let state = prepared.state;
  while (!isValidationDone(state)) {
    state = validateRows(prepared.tables, state, ROW_BUDGET);
  }
  return finishBackupCheck(parsed.file, prepared.tables, state);
}

/** 一次做完全部检查（存储层入口再校验和测试用）。 */
export function checkBackupSync(text: string): BackupCheckResult {
  return checkParsed(parseBackupText(text));
}

/** 对已经解析好的对象做同样的检查（不再序列化）。 */
export function checkBackupValue(value: unknown): BackupCheckResult {
  return checkParsed(parseBackupValue(value));
}
