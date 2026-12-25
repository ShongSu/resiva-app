import type { IsoDate } from '../calendar';
import {
  tripCommonIssues,
  tripDateIssues,
  type CsvRow,
  type Id,
  type ImportColumn,
  type ImportConflictRef,
  type ImportPreview,
  type ImportRowIssue,
  type ImportRowReason,
  type ImportRowReport,
  type ImportValidRow,
  type IssueCode,
  type ValidatedImportGroup,
} from '../contracts';
import { type TripCandidate, type TripDates } from '../engine/overlap';
import { unguardCell } from './csvWriter';
import {
  buildOverlapIndex,
  findOverlapInIndex,
  overlapsAny,
  type OverlapIndex,
} from './overlapIndex';

/**
 * 导入检查（functional-spec 第 3 节，performance-design 第 2 节）。纯函数：
 * "今天"、人员和已有出行都由调用方放进 context，不读系统日期，不修改输入。
 *
 * 五步顺序，一行在某一步被跳过后不再参加后面的步骤，也不参加别的行的比较：
 * 1 字段检查，2 人员解析（addRows，逐批）；
 * 3 规范化和合并，4 与已有出行比较，5 文件内比较（finish，一次完成）。
 * 重叠的定义只有 `tripsOverlap` 一个；这里用与它等价的重叠索引查询，不做两两比较。
 */

export interface ImportPerson {
  readonly id: Id;
  readonly nickname: string;
  readonly archived: boolean;
}

export interface ImportContext {
  readonly today: IsoDate;
  readonly people: ReadonlyArray<ImportPerson>;
  /** 每个人已有的实际出行（离开日期和返回日期，进行中的返回日期为 null）。 */
  readonly existingTripsByProfile: ReadonlyMap<Id, ReadonlyArray<TripDates>>;
}

export interface ImportCheckResult {
  readonly preview: ImportPreview;
  readonly groups: ValidatedImportGroup[];
}

export type ImportRecheckReason =
  'NOT_FOUND' | 'PERSON_ARCHIVED' | 'DUPLICATE_EXISTING' | 'TRIP_OVERLAP';

export interface ImportRecheckProblem {
  readonly groupIndex: number;
  readonly profileId: Id;
  readonly reason: ImportRecheckReason;
}

export type ImportRecheckResult =
  { readonly ok: true } | { readonly ok: false; readonly problems: ImportRecheckProblem[] };

type ImportStatus = 'actual' | 'ongoing';

interface Candidate {
  readonly rowNumber: number;
  readonly person: string;
  readonly profileId: Id;
  readonly departureDate: IsoDate;
  readonly returnDate: IsoDate | null;
  readonly destinations: string[];
  readonly purpose: string | undefined;
  readonly notes: string | undefined;
  readonly status: ImportStatus;
}

/** 文件内比较用的一项：同一个人的一行（候选本身）。 */
interface RowItem extends TripCandidate {
  readonly candidate: Candidate;
  readonly groupKey: string;
}

/** 一个人已有出行的查找结构：精确匹配（重复）和重叠索引。 */
interface ExistingLookup {
  readonly exact: Map<string, TripDates>;
  readonly index: OverlapIndex<TripDates>;
}

const ISSUE_REASONS: ReadonlySet<IssueCode> = new Set<IssueCode>([
  'REQUIRED',
  'INVALID',
  'INVALID_DATE',
  'FUTURE_DATE',
  'TOO_LONG',
  'RETURN_BEFORE_DEPARTURE',
  'DUPLICATE',
]);

function toReason(code: IssueCode): ImportRowReason {
  return ISSUE_REASONS.has(code) ? (code as ImportRowReason) : 'INVALID';
}

const tripKey = (departure: string, returnDate: string | null): string =>
  `${departure}|${returnDate ?? ''}`;

function buildExistingLookup(trips: ReadonlyArray<TripDates>): ExistingLookup {
  const exact = new Map<string, TripDates>();
  for (const trip of trips) {
    const key = tripKey(trip.departureDate, trip.returnDate);
    if (!exact.has(key)) exact.set(key, trip);
  }
  return { exact, index: buildOverlapIndex(trips) };
}

function existingLookups(context: ImportContext): (profileId: Id) => ExistingLookup {
  const cache = new Map<Id, ExistingLookup>();
  return (profileId) => {
    let lookup = cache.get(profileId);
    if (lookup === undefined) {
      lookup = buildExistingLookup(context.existingTripsByProfile.get(profileId) ?? []);
      cache.set(profileId, lookup);
    }
    return lookup;
  };
}

function existingRef(trip: TripDates): ImportConflictRef {
  return {
    kind: 'existing',
    tripId: trip.id,
    departureDate: trip.departureDate,
    returnDate: trip.returnDate,
  };
}

function mergeKey(candidate: Candidate): string {
  return JSON.stringify([
    candidate.departureDate,
    candidate.returnDate,
    candidate.destinations,
    candidate.purpose ?? '',
    candidate.notes ?? '',
    candidate.status,
  ]);
}

function compareReports(a: ImportRowReport, b: ImportRowReport): number {
  return a.rowNumber - b.rowNumber;
}

export interface ImportValidator {
  /** 第 1、2 步：每次接收一批行（apps/web 每 500 行一批，批之间让出）。 */
  addRows(rows: ReadonlyArray<CsvRow>): void;
  /** 第 3 至 5 步：一次完成，返回预览和写入用的组。 */
  finish(): ImportCheckResult;
}

export function createImportValidator(context: ImportContext): ImportValidator {
  const byNickname = new Map<string, ImportPerson[]>();
  for (const person of context.people) {
    const list = byNickname.get(person.nickname);
    if (list === undefined) byNickname.set(person.nickname, [person]);
    else list.push(person);
  }

  let totalRows = 0;
  const errors: ImportRowReport[] = [];
  const candidates: Candidate[] = [];

  /** 第 1、2 步：一行的字段检查和人员解析；全部问题一起列出。 */
  function checkRow(row: CsvRow): void {
    totalRows += 1;
    const cells = row.cells;
    const issues: ImportRowIssue[] = [];
    const reported = new Set<string>();
    const push = (column: ImportColumn, reason: ImportRowReason): void => {
      const key = `${column}:${reason}`;
      if (reported.has(key)) return;
      reported.add(key);
      issues.push({ column, reason });
    };

    for (const column of row.tooLong) push(column, 'TOO_LONG');

    // person、purpose、notes：先 trim，再去掉导出时加的防公式单引号（与 csvWriter 对称）；
    // 字段长度在去掉前缀之后检查（tripCommonIssues）。
    const person = unguardCell(cells.person.trim());
    let profile: ImportPerson | null = null;
    if (person === '') {
      push('person', 'REQUIRED');
    } else {
      const matches = byNickname.get(person) ?? [];
      const only = matches[0];
      if (only === undefined) push('person', 'PERSON_NOT_FOUND');
      else if (matches.length > 1) push('person', 'PERSON_AMBIGUOUS');
      else if (only.archived) push('person', 'PERSON_ARCHIVED');
      else profile = only;
    }

    const statusText = cells.status.trim().toLowerCase();
    const status: ImportStatus | null =
      statusText === 'actual' || statusText === 'ongoing' ? statusText : null;
    if (statusText === '') push('status', 'REQUIRED');
    else if (status === null) push('status', 'INVALID');

    const departure = cells.departure_date.trim();
    const returnText = cells.return_date.trim();
    let returnForCheck: string | null;
    if (status === 'ongoing') {
      returnForCheck = null;
      if (returnText !== '') push('return_date', 'MUST_BE_EMPTY');
    } else if (status === 'actual') {
      returnForCheck = returnText;
    } else {
      returnForCheck = returnText === '' ? null : returnText;
    }
    for (const issue of tripDateIssues(
      [],
      { departureDate: departure, returnDate: returnForCheck },
      context.today,
    )) {
      push(
        issue.path[0] === 'departureDate' ? 'departure_date' : 'return_date',
        toReason(issue.code),
      );
    }

    const destinationsText = cells.destinations.trim();
    const destinations =
      destinationsText === ''
        ? []
        : destinationsText.split(';').map((code) => code.trim().toUpperCase());
    const purpose = unguardCell(cells.purpose.trim());
    const notes = unguardCell(cells.notes.trim());
    for (const issue of tripCommonIssues({ purpose, destinations, notes }, [])) {
      const key = issue.path[0];
      if (key === 'purpose' || key === 'destinations' || key === 'notes') {
        push(key, toReason(issue.code));
      }
    }

    if (issues.length > 0 || profile === null || status === null) {
      errors.push({ rowNumber: row.rowNumber, person, issues });
      return;
    }
    candidates.push({
      rowNumber: row.rowNumber,
      person,
      profileId: profile.id,
      departureDate: departure as IsoDate,
      returnDate: status === 'ongoing' ? null : (returnText as IsoDate),
      destinations: [...destinations].sort(),
      purpose: purpose === '' ? undefined : purpose,
      notes: notes === '' ? undefined : notes,
      status,
    });
  }

  function addRows(rows: ReadonlyArray<CsvRow>): void {
    for (const row of rows) checkRow(row);
  }

  function finish(): ImportCheckResult {
    const duplicates: ImportRowReport[] = [];
    const conflicts: ImportRowReport[] = [];

    // 第 3 步：按合并键分组；同一组里同一个人的第二行起是 DUPLICATE_ROW。
    interface Group {
      readonly key: string;
      readonly first: Candidate;
      readonly members: Candidate[];
      readonly rowByProfile: Map<Id, number>;
    }
    const groups = new Map<string, Group>();
    const survivors: Array<{ group: Group; candidate: Candidate }> = [];
    for (const candidate of candidates) {
      const key = mergeKey(candidate);
      let group = groups.get(key);
      if (group === undefined) {
        group = { key, first: candidate, members: [], rowByProfile: new Map() };
        groups.set(key, group);
      }
      const firstRow = group.rowByProfile.get(candidate.profileId);
      if (firstRow !== undefined) {
        duplicates.push({
          rowNumber: candidate.rowNumber,
          person: candidate.person,
          issues: [
            {
              column: 'person',
              reason: 'DUPLICATE_ROW',
              ref: { kind: 'row', rowNumber: firstRow },
            },
          ],
        });
        continue;
      }
      group.rowByProfile.set(candidate.profileId, candidate.rowNumber);
      survivors.push({ group, candidate });
    }

    // 第 4 步：与此人已有的实际出行比较，先判重复，再判冲突。
    const lookupOf = existingLookups(context);
    const afterStep4: Array<{ group: Group; candidate: Candidate }> = [];
    for (const item of survivors) {
      const { candidate } = item;
      const lookup = lookupOf(candidate.profileId);
      const same = lookup.exact.get(tripKey(candidate.departureDate, candidate.returnDate));
      if (same !== undefined) {
        duplicates.push({
          rowNumber: candidate.rowNumber,
          person: candidate.person,
          issues: [{ column: null, reason: 'DUPLICATE_EXISTING', ref: existingRef(same) }],
        });
        continue;
      }
      if (overlapsAny(lookup.index, candidate)) {
        const other = findOverlapInIndex(lookup.index, candidate);
        conflicts.push({
          rowNumber: candidate.rowNumber,
          person: candidate.person,
          issues: [
            {
              column: null,
              reason: 'TRIP_OVERLAP',
              ...(other === null ? {} : { ref: existingRef(other) }),
            },
          ],
        });
        continue;
      }
      afterStep4.push(item);
    }

    // 第 5 步：通过前四步的行，按人建索引，互相重叠的行都标 ROW_OVERLAP。
    const rowItemsByProfile = new Map<Id, RowItem[]>();
    const rowItemOf = new Map<Candidate, RowItem>();
    for (const { group, candidate } of afterStep4) {
      const rowItem: RowItem = {
        candidate,
        groupKey: group.key,
        departureDate: candidate.departureDate,
        returnDate: candidate.returnDate,
      };
      rowItemOf.set(candidate, rowItem);
      const list = rowItemsByProfile.get(candidate.profileId);
      if (list === undefined) rowItemsByProfile.set(candidate.profileId, [rowItem]);
      else list.push(rowItem);
    }
    const overlapped = new Set<Candidate>();
    for (const rowItems of rowItemsByProfile.values()) {
      if (rowItems.length < 2) continue;
      const index = buildOverlapIndex(rowItems);
      for (const rowItem of rowItems) {
        if (!overlapsAny(index, rowItem, rowItem)) continue;
        const other = findOverlapInIndex(index, rowItem, rowItem);
        overlapped.add(rowItem.candidate);
        conflicts.push({
          rowNumber: rowItem.candidate.rowNumber,
          person: rowItem.candidate.person,
          issues: [
            {
              column: null,
              reason: 'ROW_OVERLAP',
              ...(other === null
                ? {}
                : { ref: { kind: 'row', rowNumber: other.candidate.rowNumber } as const }),
            },
          ],
        });
      }
    }

    // 组：没有被跳过的参与人留下，全部被跳过的组不生成。
    const validGroups: ValidatedImportGroup[] = [];
    const validRows: ImportValidRow[] = [];
    const membersByGroup = new Map<string, Candidate[]>();
    for (const { group, candidate } of afterStep4) {
      if (overlapped.has(candidate)) continue;
      const list = membersByGroup.get(group.key);
      if (list === undefined) membersByGroup.set(group.key, [candidate]);
      else list.push(candidate);
      validRows.push({
        rowNumber: candidate.rowNumber,
        person: candidate.person,
        profileId: candidate.profileId,
        departureDate: candidate.departureDate,
        returnDate: candidate.returnDate,
      });
    }
    let sharedTripCount = 0;
    for (const group of groups.values()) {
      const members = membersByGroup.get(group.key);
      if (members === undefined || members.length === 0) continue;
      const first = group.first;
      if (members.length > 1) sharedTripCount += 1;
      validGroups.push({
        departureDate: first.departureDate,
        returnDate: first.returnDate,
        destinations: [...first.destinations],
        ...(first.purpose === undefined ? {} : { purpose: first.purpose }),
        ...(first.notes === undefined ? {} : { notes: first.notes }),
        participants: members.map((member) => ({
          profileId: member.profileId,
          rowNumber: member.rowNumber,
        })),
      });
    }
    validRows.sort((a, b) => a.rowNumber - b.rowNumber);

    return {
      preview: {
        totalRows,
        valid: validRows,
        errors: [...errors].sort(compareReports),
        duplicates: duplicates.sort(compareReports),
        conflicts: conflicts.sort(compareReports),
        validRowCount: validRows.length,
        tripCount: validGroups.length,
        sharedTripCount,
      },
      groups: validGroups,
    };
  }

  return { addRows, finish };
}

/** 一次检查全部行（逐批检查的便捷形式）。 */
export function validateImportRows(
  rows: ReadonlyArray<CsvRow>,
  context: ImportContext,
): ImportCheckResult {
  const validator = createImportValidator(context);
  validator.addRows(rows);
  return validator.finish();
}

/**
 * 确认时的重新检查（只读）：预览确认过的组是否仍然通过。人员仍存在且未归档、
 * 与已有出行不重复也不重叠；组与组之间的重叠预览时已排除，这里不再比较。
 * 与预览共用同一批函数（重叠索引、重复查找），保证预览和写入的判断一致。
 */
export function checkGroupsAgainstContext(
  groups: ReadonlyArray<ValidatedImportGroup>,
  context: ImportContext,
): ImportRecheckResult {
  const peopleById = new Map<Id, ImportPerson>();
  for (const person of context.people) peopleById.set(person.id, person);
  const lookupOf = existingLookups(context);
  const problems: ImportRecheckProblem[] = [];
  groups.forEach((group, groupIndex) => {
    for (const participant of group.participants) {
      const profileId = participant.profileId;
      const person = peopleById.get(profileId);
      if (person === undefined) {
        problems.push({ groupIndex, profileId, reason: 'NOT_FOUND' });
        continue;
      }
      if (person.archived) {
        problems.push({ groupIndex, profileId, reason: 'PERSON_ARCHIVED' });
        continue;
      }
      const lookup = lookupOf(profileId);
      const candidate: TripCandidate = {
        departureDate: group.departureDate,
        returnDate: group.returnDate,
      };
      if (lookup.exact.has(tripKey(group.departureDate, group.returnDate))) {
        problems.push({ groupIndex, profileId, reason: 'DUPLICATE_EXISTING' });
      } else if (overlapsAny(lookup.index, candidate)) {
        problems.push({ groupIndex, profileId, reason: 'TRIP_OVERLAP' });
      }
    }
  });
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}
