import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BACKUP_FIXTURE_FORMAT,
  BACKUP_FIXTURE_SCHEMA_VERSION,
  buildBackupScaleFixture,
  buildImportCsv,
  buildImportScaleFixture,
  fixtureId,
  generateScaleApplications,
  isoToEpochDay,
  shiftIso,
} from '@resiva/test-fixtures';
import { FIXTURE_DIR } from './paths';

/**
 * 性能实测的夹具（tech-stack-decisions 第 1 节）：用 `packages/test-fixtures` 的规模夹具生成备份文件（C7），
 * 通过设置页的恢复流程导入，这样测的是真实的生产代码路径。全部只用虚构人物，同一组参数得到同样的数据。
 *
 * 规模夹具的日期从 2000 年起，出行互相不重叠、平均每次出行约 3 天。为了让计算窗口里有数据，
 * 整体平移日期，让最后一次返回落在今天之前 20 天。
 */

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

export const FIXTURE_NAMES = [
  'single',
  'trips5',
  'family',
  'plan',
  'import-base',
  'trimmed',
  'family-apps',
  'apps-limit',
] as const;
export type FixtureName = (typeof FIXTURE_NAMES)[number];

export const FIXTURE_FILES: Readonly<Record<FixtureName, string>> = {
  single: join(FIXTURE_DIR, 'single.json'),
  trips5: join(FIXTURE_DIR, 'trips5.json'),
  family: join(FIXTURE_DIR, 'family.json'),
  plan: join(FIXTURE_DIR, 'plan.json'),
  'import-base': join(FIXTURE_DIR, 'import-base.json'),
  trimmed: join(FIXTURE_DIR, 'trimmed.json'),
  'family-apps': join(FIXTURE_DIR, 'family-apps.json'),
  'apps-limit': join(FIXTURE_DIR, 'apps-limit.json'),
};

export const IMPORT_CSV_FILE = join(FIXTURE_DIR, 'import-5000.csv');
export const IMPORT_ERRORS_CSV_FILE = join(FIXTURE_DIR, 'import-errors-5000.csv');

function localToday(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * 夹具和浏览器共用的"今天"：运行当天的本地日期。
 * 不固定设备时钟：Playwright 的 `page.clock` 会改 `performance.now()`，那样标记的时间和计时对不上。
 * 夹具里的日期都相对这一天，所以每次运行的数据形状相同。
 */
export const PERF_TODAY = localToday();
/** 平移后最后一次出行返回的日期：今天之前 20 天。 */
const LAST_RETURN = shiftIso(PERF_TODAY, -20);
const STAMP = '2026-01-01T00:00:00.000Z';
/** NFR7.1 核对的三个人（昵称）。 */
export const CHECKED_NICKNAMES = ['Scale Person 01', 'Scale Person 10', 'Scale Person 20'] as const;
/** NFR7.1 的小规模数据只保留这一天之后的出行（早于 5 年窗口的开头）。 */
const TRIM_FROM = shiftIso(PERF_TODAY, -2200);

function clone(tables: unknown): Tables {
  return structuredClone(tables) as Tables;
}

function rows(tables: Tables, name: string): Row[] {
  const found = tables[name];
  if (!found) throw new Error(`PERF_FIXTURE_MISSING_TABLE: ${name}`);
  return found;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 把表里每个形如 `YYYY-MM-DD` 的字符串平移若干天（时间戳不是这个形状，所以不动）。 */
function shiftTables(tables: Tables, days: number, skip: ReadonlySet<string>): void {
  for (const [name, list] of Object.entries(tables)) {
    if (skip.has(name)) continue;
    for (const row of list) {
      for (const [key, value] of Object.entries(row)) {
        if (typeof value === 'string' && ISO_DATE.test(value)) row[key] = shiftIso(value, days);
      }
    }
  }
}

function alignToToday(tables: Tables): void {
  const returns = rows(tables, 'tripParticipations')
    .map((row) => row['returnDate'])
    .filter((value): value is string => typeof value === 'string');
  if (returns.length === 0) return;
  const last = returns.reduce((a, b) => (a > b ? a : b));
  shiftTables(tables, isoToEpochDay(LAST_RETURN) - isoToEpochDay(last), new Set());
}

function personRows(tables: Tables): Row[] {
  return rows(tables, 'people');
}

/** 每人 20 个证件，到期日从已过期到一年多以后，让提醒区域有内容。 */
function addDocuments(tables: Tables, perPerson: number): void {
  const documents = rows(tables, 'documents');
  const types = ['passport', 'pr-card', 'other'];
  personRows(tables).forEach((person, p) => {
    for (let j = 0; j < perPerson; j += 1) {
      documents.push({
        id: fixtureId(0xe8000 + p * 100 + j),
        profileId: person['id'],
        documentType: types[j % types.length],
        expiryDate: shiftIso(PERF_TODAY, -30 + 20 * j),
        nickname: `Test document ${j + 1}`,
      });
    }
  });
}

/** 单人夹具的附加数据：50 段身份、50 段例外、50 段排除期间。 */
function addSinglePersonExtras(tables: Tables): void {
  const person = personRows(tables)[0] as Row;
  const profileId = person['id'];
  const start = isoToEpochDay(person['trackingStartDate'] as string);
  const end = isoToEpochDay(LAST_RETURN);
  const span = end - start;
  const statuses = rows(tables, 'statusPeriods');
  statuses.length = 0;
  for (let i = 0; i < 50; i += 1) {
    const from = start + Math.floor((span * i) / 50);
    const next = start + Math.floor((span * (i + 1)) / 50);
    statuses.push({
      id: fixtureId(0xe1000 + i),
      profileId,
      country: 'CA',
      statusType: 'permanent-resident',
      startDate: shiftIso('1970-01-01', from),
      endDate: i < 49 ? shiftIso('1970-01-01', next - 1) : null,
    });
  }
  const exceptions = rows(tables, 'ruleExceptions');
  const exclusions = rows(tables, 'exclusionPeriods');
  for (let i = 0; i < 50; i += 1) {
    const from = start + 400 + 30 * i;
    exceptions.push({
      id: fixtureId(0xe2000 + i),
      profileId,
      ruleId: 'CA_PR_RESIDENCY',
      category: 'accompanying-citizen',
      startDate: shiftIso('1970-01-01', from),
      endDate: shiftIso('1970-01-01', from + 9),
      reviewState: 'unverified',
    });
    exclusions.push({
      id: fixtureId(0xe3000 + i),
      profileId,
      ruleId: 'CA_CITIZENSHIP_PRESENCE',
      exclusionType: 'probation',
      startDate: shiftIso('1970-01-01', from + 10),
      endDate: shiftIso('1970-01-01', from + 19),
      reviewState: 'unverified',
    });
  }
}

/**
 * 计划：每条计划所有人都参加（计划基准 200 条、20 人），日期互不重叠，从 2027-01-15 起每 5 天一条、每条 3 天。
 * 这样勾选任何一条计划，对比里都有全部 20 个人。
 */
function addPlans(tables: Tables, count: number): void {
  const scenarioId = (rows(tables, 'scenarios')[0] as Row)['id'];
  const trips = rows(tables, 'plannedTrips');
  const participations = rows(tables, 'plannedParticipations');
  const people = personRows(tables);
  for (let k = 0; k < count; k += 1) {
    const plannedTripId = fixtureId(0x3000000 + k);
    const departure = shiftIso(PERF_TODAY, 30 + 5 * k);
    trips.push({
      id: plannedTripId,
      scenarioId,
      purpose: `Test plan ${k + 1}`,
      destinations: ['FR'],
      status: 'planned',
      createdAt: STAMP,
      updatedAt: STAMP,
    });
    people.forEach((person, p) => {
      participations.push({
        id: fixtureId(0x4000000 + k * 100 + p),
        plannedTripId,
        scenarioId,
        profileId: person['id'],
        plannedDepartureDate: departure,
        plannedReturnDate: shiftIso(departure, 3),
      });
    });
  }
}

export interface BackupFileData {
  readonly format: string;
  readonly schemaVersion: number;
  readonly exportedAt: string;
  readonly appVersion: string;
  readonly encrypted: false;
  readonly data: Record<string, unknown>;
}

function toBackupFile(tables: Tables): BackupFileData {
  const one = (name: string) => rows(tables, name)[0];
  return {
    format: BACKUP_FIXTURE_FORMAT,
    schemaVersion: BACKUP_FIXTURE_SCHEMA_VERSION,
    exportedAt: '2026-12-01T12:00:00.000Z',
    appVersion: '0.1.0',
    encrypted: false,
    data: {
      household: one('households'),
      people: rows(tables, 'people'),
      statusPeriods: rows(tables, 'statusPeriods'),
      coveragePeriods: rows(tables, 'coveragePeriods'),
      ruleExceptions: rows(tables, 'ruleExceptions'),
      exclusionPeriods: rows(tables, 'exclusionPeriods'),
      documents: rows(tables, 'documents'),
      trips: rows(tables, 'trips'),
      tripParticipations: rows(tables, 'tripParticipations'),
      scenarios: rows(tables, 'scenarios'),
      plannedTrips: rows(tables, 'plannedTrips'),
      plannedParticipations: rows(tables, 'plannedParticipations'),
      settings: one('settings'),
      applications: rows(tables, 'applications'),
    },
  };
}

function scale(people: number, tripsPerPerson: number): Tables {
  const built = buildBackupScaleFixture({ people, tripsPerPerson, plannedTrips: 0 });
  const tables = clone(built.tables);
  alignToToday(tables);
  return tables;
}

export function buildSingle(): Tables {
  const tables = scale(1, 1000);
  addSinglePersonExtras(tables);
  // 一条未来的计划，供 NFR6.19 的对比使用。
  const scenarioId = (rows(tables, 'scenarios')[0] as Row)['id'];
  const person = personRows(tables)[0] as Row;
  rows(tables, 'plannedTrips').push({
    id: fixtureId(0x3000000),
    scenarioId,
    purpose: 'Test plan 1',
    destinations: ['FR'],
    status: 'planned',
    createdAt: STAMP,
    updatedAt: STAMP,
  });
  rows(tables, 'plannedParticipations').push({
    id: fixtureId(0x4000000),
    plannedTripId: fixtureId(0x3000000),
    scenarioId,
    profileId: person['id'],
    plannedDepartureDate: shiftIso(PERF_TODAY, 60),
    plannedReturnDate: shiftIso(PERF_TODAY, 69),
  });
  return tables;
}

/**
 * 回滚核对用的小家庭基准备份（security-design 13）：3 人，每人 30 次出行，
 * 3 条人人参加的计划。只用虚构人物；不写文件，由回滚核对自己存放。
 */
export function buildRollbackBackup(): BackupFileData {
  const tables = scale(3, 30);
  addPlans(tables, 3);
  return toBackupFile(tables);
}

export function buildTrips5(): Tables {
  return scale(5, 300);
}

export function buildFamily(): Tables {
  const tables = scale(20, 1000);
  addDocuments(tables, 20);
  return tables;
}

/** 申请基准：每人加的申请和步骤，最后一步在今天之前一天（NFR8.1）。 */
function addApplications(
  tables: Tables,
  perPerson: number,
  stepsPerApplication: number,
  idBase: number,
): void {
  const generated = generateScaleApplications({
    profileIds: personRows(tables).map((person) => person['id'] as string),
    perPerson,
    stepsPerApplication,
    lastStepDate: shiftIso(PERF_TODAY, -1),
    idBase,
  });
  rows(tables, 'applications').push(...(generated as unknown as Row[]));
}

/** 家庭基准加申请：20 人，每人 3 个申请，每个申请 8 步（NFR8.1，和 `buildFamily` 成对测量）。 */
export function buildFamilyWithApplications(): Tables {
  const tables = buildFamily();
  addApplications(tables, 3, 8, 0xf0000);
  return tables;
}

/** 申请上限：1 个人，50 个申请，每个申请 40 步（NFR8.2）。 */
export function buildApplicationsLimit(): Tables {
  const tables = scale(1, 20);
  addApplications(tables, 50, 40, 0xf0000);
  return tables;
}

export function buildPlan(): Tables {
  const tables = buildFamily();
  addPlans(tables, 200);
  return tables;
}

/** 导入基准：20 人，每人 1,000 次已有出行（与导入文件的日期衔接），日期不平移。 */
export function buildImportBase(): { tables: Tables; csv: string } {
  const importFixture = buildImportScaleFixture();
  const built = buildBackupScaleFixture({ people: 20, tripsPerPerson: 0, plannedTrips: 0 });
  const tables = clone(built.tables);
  const trips = rows(tables, 'trips');
  const participations = rows(tables, 'tripParticipations');
  for (const row of [
    ...rows(tables, 'people').map((person) => ({ row: person, key: 'trackingStartDate' })),
    ...rows(tables, 'statusPeriods').map((status) => ({ row: status, key: 'startDate' })),
    ...rows(tables, 'coveragePeriods').map((coverage) => ({ row: coverage, key: 'startDate' })),
  ]) {
    row.row[row.key] = '1990-01-01';
  }
  personRows(tables).forEach((person, p) => {
    const source = importFixture.people[p];
    const existing = source ? (importFixture.existingTrips[source.id] ?? []) : [];
    existing.forEach((trip, j) => {
      const tripId = fixtureId(0x5000000 + p * 1000 + j);
      trips.push({
        id: tripId,
        purpose: 'Test trip',
        destinations: ['CN'],
        createdAt: STAMP,
        updatedAt: STAMP,
      });
      participations.push({
        id: fixtureId(0x6000000 + p * 1000 + j),
        tripId,
        profileId: person['id'],
        departureDate: trip.departureDate,
        returnDate: trip.returnDate,
        ongoing: false,
        source: 'manual',
        confidence: 'confirmed',
      });
    });
  });
  return { tables, csv: importFixture.csv };
}

/** 5,000 行都是错误行（日期写不出来），用来测预览里展开一块（NFR6.26）。 */
export function buildErrorsCsv(): string {
  const csvRows = [];
  for (let i = 0; i < 5000; i += 1) {
    csvRows.push({
      person: 'Scale Person 01',
      departure_date: 'not-a-date',
      return_date: shiftIso('2000-01-01', i),
      destinations: 'CN',
      notes: `Test row ${i + 1}`,
      status: 'actual',
    });
  }
  return buildImportCsv(csvRows);
}

/** NFR7.1 的小规模等价数据：只保留三个人，每个人只保留窗口前后的出行；其余数据不变。 */
export function buildTrimmed(): Tables {
  const tables = buildFamily();
  const keep = new Set(
    personRows(tables)
      .filter((person) =>
        (CHECKED_NICKNAMES as ReadonlyArray<string>).includes(person['nickname'] as string),
      )
      .map((person) => person['id']),
  );
  const keepPerson = (row: Row) => keep.has(row['profileId']);
  tables['people'] = personRows(tables).filter((person) => keep.has(person['id']));
  for (const name of ['statusPeriods', 'coveragePeriods', 'documents']) {
    tables[name] = rows(tables, name).filter(keepPerson);
  }
  tables['tripParticipations'] = rows(tables, 'tripParticipations').filter(
    (row) => keepPerson(row) && (row['departureDate'] as string) >= TRIM_FROM,
  );
  const tripIds = new Set(rows(tables, 'tripParticipations').map((row) => row['tripId']));
  tables['trips'] = rows(tables, 'trips').filter((trip) => tripIds.has(trip['id']));
  return tables;
}

/** 生成全部夹具文件到 `.tmp/perf/fixtures/`（重复生成得到同样的内容）。 */
export function writeFixtures(): void {
  mkdirSync(FIXTURE_DIR, { recursive: true });
  const write = (file: string, text: string) => writeFileSync(file, text);
  write(FIXTURE_FILES.single, JSON.stringify(toBackupFile(buildSingle())));
  write(FIXTURE_FILES.trips5, JSON.stringify(toBackupFile(buildTrips5())));
  write(FIXTURE_FILES.family, JSON.stringify(toBackupFile(buildFamily())));
  write(FIXTURE_FILES.plan, JSON.stringify(toBackupFile(buildPlan())));
  write(FIXTURE_FILES['family-apps'], JSON.stringify(toBackupFile(buildFamilyWithApplications())));
  write(FIXTURE_FILES['apps-limit'], JSON.stringify(toBackupFile(buildApplicationsLimit())));
  write(FIXTURE_FILES.trimmed, JSON.stringify(toBackupFile(buildTrimmed())));
  const importBase = buildImportBase();
  write(FIXTURE_FILES['import-base'], JSON.stringify(toBackupFile(importBase.tables)));
  write(IMPORT_CSV_FILE, importBase.csv);
  write(IMPORT_ERRORS_CSV_FILE, buildErrorsCsv());
}
