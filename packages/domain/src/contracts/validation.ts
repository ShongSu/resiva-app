import type { z } from 'zod';
import { compareIsoDate, isValidIsoDate, type IsoDate } from '../calendar';
import { err, ok, type Issue, type IssueCode, type Result } from './common';
import { isTripCountryCode } from './countries';
import {
  APPLICATION_MAX_PER_PERSON,
  APPLICATION_MAX_STEPS,
  APPLICATION_NAME_MAX_LENGTH,
  APPLICATION_NOTES_MAX_LENGTH,
  APPLICATION_PRESETS,
  DOCUMENT_NICKNAME_MAX_LENGTH,
  SHORT_NOTE_MAX_LENGTH,
  type Application,
} from './entities';
import {
  ApplicationInputSchema,
  type ApplicationInput,
  CoveragePeriodInputSchema,
  CreatePersonWithInitialFactsInputSchema,
  DocumentInputSchema,
  ExclusionPeriodInputSchema,
  PersonInputSchema,
  RuleExceptionInputSchema,
  StatusPeriodInputSchema,
  TripInputSchema,
  type CoveragePeriodInput,
  type CreatePersonWithInitialFactsInput,
  type DocumentInput,
  type ExclusionPeriodInput,
  type PersonInput,
  type RuleExceptionInput,
  type StatusPeriodInput,
  type TripInput,
} from './inputs';

/**
 * 输入校验（functional-spec 第 6 节）。纯函数："今天"作为参数传入，
 * 不读系统日期（NFR13）。存储接口用它做最终校验，界面用它提前提示。
 */

export const NICKNAME_MAX_LENGTH = 40;
export const TRIP_PURPOSE_MAX_LENGTH = 200;
export const TRIP_NOTES_MAX_LENGTH = 2000;

type Path = ReadonlyArray<string | number>;

function valueAtPath(input: unknown, path: Path): unknown {
  let current: unknown = input;
  for (const key of path) {
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

/** 把 zod 的错误换成契约的 Issue：缺值为 REQUIRED，其余为 INVALID。 */
export function shapeIssues(error: z.ZodError, input: unknown): Issue[] {
  return error.issues.map((issue) => {
    const path = issue.path.filter(
      (key): key is string | number => typeof key === 'string' || typeof key === 'number',
    );
    const value = valueAtPath(input, path);
    const code: IssueCode = value === undefined || value === null ? 'REQUIRED' : 'INVALID';
    return { path, code };
  });
}

function parseShape<T>(schema: z.ZodType<T>, input: unknown): Result<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return err('VALIDATION_FAILED', shapeIssues(parsed.error, input));
  }
  return ok(parsed.data);
}

/** 按用户看到的字符计数（字素簇），例如一个表情符号算一个字。 */
export function countGraphemes(value: string): number {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let count = 0;
  for (const _segment of segmenter.segment(value)) {
    count += 1;
  }
  return count;
}

interface DateRule {
  readonly path: Path;
  readonly value: string | null | undefined;
  readonly required: boolean;
}

function checkDate(rule: DateRule, today: IsoDate, allowFuture = false): Issue | null {
  const { path, value, required } = rule;
  if (value === undefined || value === null || value === '') {
    return required ? { path, code: 'REQUIRED' } : null;
  }
  if (!isValidIsoDate(value)) {
    return { path, code: 'INVALID_DATE' };
  }
  if (!allowFuture && compareIsoDate(value, today) > 0) {
    return { path, code: 'FUTURE_DATE' };
  }
  return null;
}

function checkOrder(
  start: string | null | undefined,
  end: string | null | undefined,
  issue: Issue,
): Issue | null {
  if (!start || !end || !isValidIsoDate(start) || !isValidIsoDate(end)) {
    return null;
  }
  return compareIsoDate(end, start) < 0 ? issue : null;
}

function collect(issues: ReadonlyArray<Issue | null>): Issue[] {
  return issues.filter((issue): issue is Issue => issue !== null);
}

function personIssues(person: PersonInput, today: IsoDate, prefix: Path): Issue[] {
  const nickname = person.nickname.trim();
  const nicknameIssue: Issue | null =
    nickname.length === 0
      ? { path: [...prefix, 'nickname'], code: 'REQUIRED' }
      : countGraphemes(nickname) > NICKNAME_MAX_LENGTH
        ? { path: [...prefix, 'nickname'], code: 'TOO_LONG' }
        : null;
  return collect([
    nicknameIssue,
    checkDate(
      { path: [...prefix, 'trackingStartDate'], value: person.trackingStartDate, required: true },
      today,
    ),
    checkDate({ path: [...prefix, 'birthDate'], value: person.birthDate, required: false }, today),
  ]);
}

function normalizePerson(person: PersonInput): PersonInput {
  const normalized: PersonInput = { ...person, nickname: person.nickname.trim() };
  if (normalized.birthDate === '') {
    delete normalized.birthDate;
  }
  return normalized;
}

export function validatePersonInput(input: unknown, today: IsoDate): Result<PersonInput> {
  const shape = parseShape(PersonInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const issues = personIssues(shape.value, today, []);
  return issues.length > 0 ? err('VALIDATION_FAILED', issues) : ok(normalizePerson(shape.value));
}

export function validateCreatePersonWithInitialFactsInput(
  input: unknown,
  today: IsoDate,
): Result<CreatePersonWithInitialFactsInput> {
  const shape = parseShape(CreatePersonWithInitialFactsInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const { person, prStartDate, coverageFromTrackingStart } = shape.value;
  const issues = [
    ...personIssues(person, today, ['person']),
    ...collect([checkDate({ path: ['prStartDate'], value: prStartDate, required: false }, today)]),
  ];
  if (issues.length > 0) {
    return err('VALIDATION_FAILED', issues);
  }
  return ok({
    person: normalizePerson(person),
    ...(prStartDate ? { prStartDate } : {}),
    coverageFromTrackingStart,
  });
}

export function validateStatusPeriodInput(
  input: unknown,
  today: IsoDate,
): Result<StatusPeriodInput> {
  const shape = parseShape(StatusPeriodInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const { startDate, endDate, notes } = shape.value;
  const issues = collect([
    checkDate({ path: ['startDate'], value: startDate, required: true }, today),
    checkDate({ path: ['endDate'], value: endDate, required: false }, today),
    checkOrder(startDate, endDate, { path: ['endDate'], code: 'END_BEFORE_START' }),
    checkLength(['notes'], notes, SHORT_NOTE_MAX_LENGTH),
  ]);
  if (issues.length > 0) {
    return err('VALIDATION_FAILED', issues);
  }
  return ok({ ...shape.value, endDate: endDate === '' ? null : endDate });
}

function checkLength(path: Path, value: string | undefined, max: number): Issue | null {
  return value !== undefined && countGraphemes(value) > max ? { path, code: 'TOO_LONG' } : null;
}

/** V4、V6：开始日期不晚于今天；结束日期可以留空或是将来的日期，但不早于开始日期。 */
function specialRangeIssues(
  startDate: string,
  endDate: string | null,
  today: IsoDate,
): Array<Issue | null> {
  return [
    checkDate({ path: ['startDate'], value: startDate, required: true }, today),
    checkDate({ path: ['endDate'], value: endDate, required: false }, today, true),
    checkOrder(startDate, endDate, { path: ['endDate'], code: 'END_BEFORE_START' }),
  ];
}

export function validateRuleExceptionInput(
  input: unknown,
  today: IsoDate,
): Result<RuleExceptionInput> {
  const shape = parseShape(RuleExceptionInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const { startDate, endDate, evidenceNote } = shape.value;
  const issues = collect([
    ...specialRangeIssues(startDate, endDate, today),
    checkLength(['evidenceNote'], evidenceNote, SHORT_NOTE_MAX_LENGTH),
  ]);
  if (issues.length > 0) {
    return err('VALIDATION_FAILED', issues);
  }
  return ok({ ...shape.value, endDate: endDate === '' ? null : endDate });
}

export function validateExclusionPeriodInput(
  input: unknown,
  today: IsoDate,
): Result<ExclusionPeriodInput> {
  const shape = parseShape(ExclusionPeriodInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const { startDate, endDate, notes } = shape.value;
  const issues = collect([
    ...specialRangeIssues(startDate, endDate, today),
    checkLength(['notes'], notes, SHORT_NOTE_MAX_LENGTH),
  ]);
  if (issues.length > 0) {
    return err('VALIDATION_FAILED', issues);
  }
  return ok({ ...shape.value, endDate: endDate === '' ? null : endDate });
}

/** V8：到期日必填，可以是将来的日期；昵称最多 40 个字符。 */
export function validateDocumentInput(input: unknown, today: IsoDate): Result<DocumentInput> {
  const shape = parseShape(DocumentInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const { expiryDate, nickname } = shape.value;
  const issues = collect([
    checkDate({ path: ['expiryDate'], value: expiryDate, required: true }, today, true),
    checkLength(['nickname'], nickname, DOCUMENT_NICKNAME_MAX_LENGTH),
  ]);
  if (issues.length > 0) {
    return err('VALIDATION_FAILED', issues);
  }
  const trimmed = nickname?.trim();
  const { nickname: _drop, ...rest } = shape.value;
  return ok(trimmed ? { ...rest, nickname: trimmed } : rest);
}

export function validateCoveragePeriodInput(
  input: unknown,
  today: IsoDate,
): Result<CoveragePeriodInput> {
  const shape = parseShape(CoveragePeriodInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const { startDate, endDate } = shape.value;
  const issues = collect([
    checkDate({ path: ['startDate'], value: startDate, required: true }, today),
    checkDate({ path: ['endDate'], value: endDate, required: false }, today),
    checkOrder(startDate, endDate, { path: ['endDate'], code: 'END_BEFORE_START' }),
  ]);
  if (issues.length > 0) {
    return err('VALIDATION_FAILED', issues);
  }
  return ok({ ...shape.value, endDate: endDate === '' ? null : endDate });
}

/**
 * V1、V2：一个人在一次出行里的日期。离开日期必填；返回日期为 null 表示进行中，
 * 否则必填，不能早于离开日期；两个日期都不能晚于今天。
 */
export function tripDateIssues(
  base: Path,
  dates: { readonly departureDate: string; readonly returnDate: string | null },
  today: IsoDate,
): Issue[] {
  const { departureDate, returnDate } = dates;
  if (returnDate === null) {
    return collect([
      checkDate({ path: [...base, 'departureDate'], value: departureDate, required: true }, today),
    ]);
  }
  return collect([
    checkDate({ path: [...base, 'departureDate'], value: departureDate, required: true }, today),
    checkDate({ path: [...base, 'returnDate'], value: returnDate, required: true }, today),
    checkOrder(departureDate, returnDate, {
      path: [...base, 'returnDate'],
      code: 'RETURN_BEFORE_DEPARTURE',
    }),
  ]);
}

/**
 * V7、V8：目的、备注、目的地。长度按 UTF-16 单位计，与读出时的 TripSchema 一致；
 * 目的地每项必须在国家代码清单里且不重复。
 */
export function tripCommonIssues(
  common: {
    readonly purpose?: string | undefined;
    readonly destinations?: ReadonlyArray<string> | undefined;
    readonly notes?: string | undefined;
  },
  prefix: Path,
): Issue[] {
  const issues: Issue[] = [];
  if (common.purpose !== undefined && common.purpose.length > TRIP_PURPOSE_MAX_LENGTH) {
    issues.push({ path: [...prefix, 'purpose'], code: 'TOO_LONG' });
  }
  if (common.notes !== undefined && common.notes.length > TRIP_NOTES_MAX_LENGTH) {
    issues.push({ path: [...prefix, 'notes'], code: 'TOO_LONG' });
  }
  const seen = new Set<string>();
  (common.destinations ?? []).forEach((code, index) => {
    const path: Path = [...prefix, 'destinations', index];
    if (!isTripCountryCode(code)) {
      issues.push({ path, code: 'INVALID' });
    } else if (seen.has(code)) {
      issues.push({ path, code: 'DUPLICATE' });
    }
    seen.add(code);
  });
  return issues;
}

/** V1 至 V3、V7、V8：保存出行的输入校验，单人和共享出行共用（V4、V5、V6 由 findTripParticipantIssues 检查）。 */
export function validateTripInput(input: unknown, today: IsoDate): Result<TripInput> {
  const shape = parseShape(TripInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const { participants } = shape.value;
  if (participants.length === 0) {
    return err('PARTICIPANT_REQUIRED', [{ path: ['participants'], code: 'REQUIRED' }]);
  }
  const seenProfiles = new Set<string>();
  const participantIssues = participants.flatMap((participant, index) => {
    const duplicate = seenProfiles.has(participant.profileId);
    seenProfiles.add(participant.profileId);
    return [
      ...tripDateIssues(['participants', index], participant, today),
      ...(duplicate
        ? [{ path: ['participants', index, 'profileId'], code: 'DUPLICATE' as const }]
        : []),
    ];
  });
  const issues = [...participantIssues, ...tripCommonIssues(shape.value, [])];
  return issues.length > 0 ? err('VALIDATION_FAILED', issues) : ok(shape.value);
}

/** "其他"申请的名称比较用：去首尾空格，不分大小写。 */
export function normalizeApplicationName(name: string): string {
  return name.trim().toLowerCase();
}

/** 名称必填、去空格后 1 至 60 字；返回去空格后的名称或问题。 */
function checkName(path: Path, value: string | undefined): Issue | null {
  const name = value?.trim() ?? '';
  if (name.length === 0) {
    return { path, code: 'REQUIRED' };
  }
  return countGraphemes(name) > APPLICATION_NAME_MAX_LENGTH ? { path, code: 'TOO_LONG' } : null;
}

/** 这个申请和已有的进行中申请是否算"同一种"（FR1.3）：PR 和入籍按类型，其他按名称。 */
function sameApplicationKey(
  a: { kind: string; otherName?: string | undefined },
  b: { kind: string; otherName?: string | undefined },
): boolean {
  if (a.kind !== b.kind) {
    return false;
  }
  return (
    a.kind !== 'other' ||
    normalizeApplicationName(a.otherName ?? '') === normalizeApplicationName(b.otherName ?? '')
  );
}

function applicationStepIssues(
  input: ApplicationInput,
  today: IsoDate,
): { issues: Issue[]; latest: string | null } {
  const issues: Issue[] = [];
  const presets: ReadonlyArray<string> = APPLICATION_PRESETS[input.kind];
  const seenPresets = new Set<string>();
  let latest: string | null = null;
  input.steps.forEach((step, index) => {
    const base: Path = ['steps', index];
    const hasPreset = step.presetKey !== undefined;
    const hasCustom = step.customName !== undefined;
    if (hasPreset && hasCustom) {
      issues.push({ path: [...base, 'customName'], code: 'INVALID' });
    } else if (hasPreset) {
      const key = step.presetKey as string;
      if (!presets.includes(key)) {
        issues.push({ path: [...base, 'presetKey'], code: 'INVALID' });
      } else if (seenPresets.has(key)) {
        issues.push({ path: [...base, 'presetKey'], code: 'DUPLICATE' });
      }
      seenPresets.add(key);
    } else {
      const nameIssue = checkName([...base, 'customName'], step.customName);
      if (nameIssue) {
        issues.push(nameIssue);
      }
    }
    const dateIssue = checkDate(
      { path: [...base, 'date'], value: step.date, required: true },
      today,
    );
    if (dateIssue) {
      issues.push(dateIssue);
    } else if (latest === null || compareIsoDate(step.date, latest) > 0) {
      latest = step.date;
    }
  });
  return { issues, latest };
}

/**
 * FR1、FR2：保存一个申请前的校验。existing 是这个人现有的全部申请，
 * 用来检查冲突和数量上限；编辑时其中带 input.id 的那一条会被排除。
 * 返回的 steps 已按传入顺序写入 position，名称和备注已去首尾空格。
 */
export function validateApplicationInput(
  input: unknown,
  today: IsoDate,
  existing: ReadonlyArray<Application>,
): Result<ApplicationInput> {
  const shape = parseShape(ApplicationInputSchema, input);
  if (!shape.ok) {
    return shape;
  }
  const value = shape.value;
  const issues: Issue[] = [];
  const others = existing.filter((app) => app.profileId === value.profileId && app.id !== value.id);

  if (others.length >= APPLICATION_MAX_PER_PERSON) {
    issues.push({ path: [], code: 'TOO_MANY' });
  }
  if (value.kind === 'other') {
    const nameIssue = checkName(['otherName'], value.otherName);
    if (nameIssue) {
      issues.push(nameIssue);
    }
  }
  const notesIssue = checkLength(['notes'], value.notes?.trim(), APPLICATION_NOTES_MAX_LENGTH);
  if (notesIssue) {
    issues.push(notesIssue);
  }
  if (value.steps.length > APPLICATION_MAX_STEPS) {
    issues.push({ path: ['steps'], code: 'TOO_MANY' });
  }
  const { issues: stepIssues, latest } = applicationStepIssues(value, today);
  issues.push(...stepIssues);

  const endDate = value.endDate === '' ? null : (value.endDate ?? null);
  if (value.status === 'ended') {
    const endIssue = checkDate({ path: ['endDate'], value: endDate, required: true }, today);
    if (endIssue) {
      issues.push(endIssue);
    } else if (latest !== null && compareIsoDate(endDate as string, latest) < 0) {
      issues.push({ path: ['endDate'], code: 'END_BEFORE_START' });
    }
  } else {
    if (endDate !== null) {
      issues.push({ path: ['endDate'], code: 'INVALID' });
    }
    const otherName = value.kind === 'other' ? value.otherName : undefined;
    const clash = others.find(
      (app) =>
        app.status === 'in-progress' && sameApplicationKey(app, { kind: value.kind, otherName }),
    );
    if (clash) {
      issues.push({
        path: [value.kind === 'other' ? 'otherName' : 'kind'],
        code: 'APPLICATION_CONFLICT',
        conflictingId: clash.id,
      });
    }
  }
  if (issues.length > 0) {
    return err('VALIDATION_FAILED', issues);
  }

  const notes = value.notes?.trim();
  const { otherName: _otherName, notes: _notes, endDate: _endDate, steps: _steps, ...rest } = value;
  return ok({
    ...rest,
    ...(value.kind === 'other' ? { otherName: (value.otherName as string).trim() } : {}),
    endDate: value.status === 'ended' ? endDate : null,
    steps: value.steps.map((step, position) => ({
      ...(step.presetKey !== undefined ? { presetKey: step.presetKey } : {}),
      ...(step.customName !== undefined ? { customName: step.customName.trim() } : {}),
      date: step.date,
      position,
    })),
    ...(notes ? { notes } : {}),
  });
}
