import {
  BACKUP_MAX_FILE_BYTES,
  BACKUP_MAX_PROBLEMS,
  type BackupCheckResult,
  type BackupProblemCode,
  type BackupTables,
} from '@resiva/domain';
import {
  BACKUP_FAMILY_IDS,
  BACKUP_V2_COUNTS,
  BACKUP_V3_COUNTS,
  buildBackupFamily,
  buildBackupScaleFixture,
  buildBackupV2File,
  buildBackupV3File,
  buildCorruptRow,
  fixtureId,
} from '@resiva/test-fixtures';
import { describe, expect, it } from 'vitest';
import {
  checkBackupSync,
  checkBackupValue,
  checkRelations,
  createValidationState,
  dataToTables,
  isValidationDone,
  prepareBackup,
  validateRows,
} from '../src';

/** 备份检查（代码生成计划 Step 8，规格 T3 至 T8）：只用纯函数，不开数据库。 */

type Json = Record<string, unknown>;

/** 深拷贝一份家庭备份，改成测试要的样子，再序列化成文本。 */
function textOf(mutate: (root: Json, data: Json) => void): string {
  const root = structuredClone(buildBackupFamily().payload) as unknown as Json;
  mutate(root, root['data'] as Json);
  return JSON.stringify(root);
}

const rowsOf = (data: Json, key: string): Json[] => data[key] as Json[];

function failure(result: BackupCheckResult): Extract<BackupCheckResult, { ok: false }> {
  if (result.ok) throw new Error('expected the check to fail');
  return result;
}

function codesOf(result: BackupCheckResult): BackupProblemCode[] {
  return failure(result).problems.map((problem) => problem.code);
}

describe('备份检查：外层', () => {
  it('合法的家庭备份通过，返回数量和空的冲突列表', () => {
    const result = checkBackupSync(JSON.stringify(buildBackupFamily().payload));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.counts).toEqual({ people: 3, trips: 4, plannedTrips: 2 });
    expect(result.conflicts).toEqual([]);
    expect(result.payload.schemaVersion).toBe(5);
  });

  it('版本 6 返回 NEWER_BACKUP_VERSION', () => {
    const result = checkBackupSync(
      textOf((root) => {
        root['schemaVersion'] = 6;
      }),
    );
    expect(failure(result).reason).toBe('NEWER_BACKUP_VERSION');
  });

  it.each([
    ['版本 1', (root: Json) => void (root['schemaVersion'] = 1)],
    ['版本 0', (root: Json) => void (root['schemaVersion'] = 0)],
    ['format 错', (root: Json) => void (root['format'] = 'other-backup')],
    ['encrypted 为 true', (root: Json) => void (root['encrypted'] = true)],
    ['缺 exportedAt', (root: Json) => void delete root['exportedAt']],
    ['exportedAt 不是时间戳', (root: Json) => void (root['exportedAt'] = '2026-06-01')],
    ['外层多余字段', (root: Json) => void (root['extra'] = 1)],
  ])('%s返回 INVALID_FILE', (_name, mutate) => {
    const result = checkBackupSync(textOf((root) => mutate(root)));
    expect(failure(result).reason).toBe('INVALID_FILE');
  });

  it.each([
    ['非 JSON', 'not json at all'],
    ['空文本', ''],
    ['数组', '[]'],
    ['null', 'null'],
    ['字符串', '"backup"'],
  ])('%s返回 INVALID_FILE', (_name, text) => {
    expect(failure(checkBackupSync(text)).reason).toBe('INVALID_FILE');
  });

  it('文本超过 50 MB 返回 FILE_TOO_LARGE，恰好 50 MB 的垃圾文本只是格式错误', () => {
    expect(failure(checkBackupSync(' '.repeat(BACKUP_MAX_FILE_BYTES + 1))).reason).toBe(
      'FILE_TOO_LARGE',
    );
    expect(failure(checkBackupSync(' '.repeat(BACKUP_MAX_FILE_BYTES))).reason).toBe('INVALID_FILE');
  });

  it('checkBackupValue 对已解析的对象给出同样的结果', () => {
    const payload = buildBackupFamily().payload;
    expect(checkBackupValue(payload)).toEqual(checkBackupSync(JSON.stringify(payload)));
    expect(failure(checkBackupValue(42)).reason).toBe('INVALID_FILE');
    expect(failure(checkBackupValue({ ...payload, schemaVersion: 9 })).reason).toBe(
      'NEWER_BACKUP_VERSION',
    );
  });
});

describe('备份检查：结构（strict）', () => {
  it('行里的多余字段被拒绝，记为 EXTRA_FIELD', () => {
    const result = checkBackupSync(
      textOf((_root, data) => {
        rowsOf(data, 'people')[1]!['unexpected'] = 'x';
      }),
    );
    expect(failure(result).problems).toEqual([
      { table: 'people', index: 1, field: '*', code: 'EXTRA_FIELD' },
    ]);
  });

  it('行里的 __proto__ 键被拒绝（JSON.parse 会把它读成自己的键）', () => {
    const text = JSON.stringify(buildBackupFamily().payload).replace(
      '"nickname":"Test Mom"',
      '"nickname":"Test Mom","__proto__":{"isAdmin":true}',
    );
    expect(text).toContain('"__proto__"');
    const result = checkBackupSync(text);
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toEqual(['EXTRA_FIELD']);
  });

  it('data 里多余的键被拒绝，data 里缺键被拒绝', () => {
    const extra = checkBackupSync(
      textOf((_root, data) => {
        data['constructor'] = [];
      }),
    );
    expect(codesOf(extra)).toEqual(['EXTRA_FIELD']);
    const missing = checkBackupSync(
      textOf((_root, data) => {
        delete data['trips'];
      }),
    );
    expect(failure(missing).problems).toEqual([
      { table: 'trips', index: 0, field: '*', code: 'INVALID' },
    ]);
  });

  it('household 不是对象、people 不是数组都按 INVALID 报告', () => {
    const result = checkBackupSync(
      textOf((_root, data) => {
        data['household'] = [];
        data['people'] = {};
      }),
    );
    expect(failure(result).problems).toEqual([
      { table: 'households', index: 0, field: '*', code: 'INVALID' },
      { table: 'people', index: 0, field: '*', code: 'INVALID' },
    ]);
  });

  it('字段类型不对时记下字段名（不是值）', () => {
    const result = checkBackupSync(
      textOf((_root, data) => {
        rowsOf(data, 'trips')[2]!['createdAt'] = 'yesterday';
      }),
    );
    expect(failure(result).problems).toEqual([
      { table: 'trips', index: 2, field: 'createdAt', code: 'INVALID' },
    ]);
  });

  it('问题列表最多 20 条，总数照常计数，且不含任何字段值', () => {
    const secret = 'SECRET-VALUE-9f3a';
    const result = checkBackupSync(
      textOf((_root, data) => {
        const people = rowsOf(data, 'people');
        const template = people[0]!;
        for (let i = 0; i < 30; i += 1) {
          // 一半是多余字段，一半是字段类型不对；值里都带同一个标记。
          people.push(
            i % 2 === 0
              ? { ...template, id: fixtureId(0xf0000 + i), unexpected: secret }
              : { ...template, id: fixtureId(0xf0000 + i), homeCountry: secret },
          );
        }
      }),
    );
    const failed = failure(result);
    expect(failed.problems).toHaveLength(BACKUP_MAX_PROBLEMS);
    expect(failed.problemCount).toBe(30);
    expect(JSON.stringify(failed)).not.toContain(secret);
    for (const problem of failed.problems) {
      expect(Object.keys(problem).sort()).toEqual(['code', 'field', 'index', 'table']);
    }
  });
});

describe('备份检查：关联', () => {
  it.each<[string, (data: Json) => void, string, BackupProblemCode]>([
    [
      'people 的 id 重复',
      (data) => void (rowsOf(data, 'people')[1]!['id'] = rowsOf(data, 'people')[0]!['id']),
      'people',
      'DUPLICATE_ID',
    ],
    [
      'trips 的 id 重复',
      (data) => void (rowsOf(data, 'trips')[1]!['id'] = rowsOf(data, 'trips')[0]!['id']),
      'trips',
      'DUPLICATE_ID',
    ],
    [
      '人员指向不存在的家庭',
      (data) => void (rowsOf(data, 'people')[0]!['householdId'] = fixtureId(0xdead)),
      'people',
      'MISSING_REFERENCE',
    ],
    [
      '状态期指向不存在的人',
      (data) => void (rowsOf(data, 'statusPeriods')[0]!['profileId'] = fixtureId(0xdead)),
      'statusPeriods',
      'MISSING_REFERENCE',
    ],
    [
      '证件指向不存在的人',
      (data) => void (rowsOf(data, 'documents')[0]!['profileId'] = fixtureId(0xdead)),
      'documents',
      'MISSING_REFERENCE',
    ],
    [
      '参与记录指向不存在的出行',
      (data) => void (rowsOf(data, 'tripParticipations')[0]!['tripId'] = fixtureId(0xdead)),
      'tripParticipations',
      'MISSING_REFERENCE',
    ],
    [
      '参与记录指向不存在的人',
      (data) => void (rowsOf(data, 'tripParticipations')[0]!['profileId'] = fixtureId(0xdead)),
      'tripParticipations',
      'MISSING_REFERENCE',
    ],
    [
      '计划指向不存在的情景',
      (data) => void (rowsOf(data, 'plannedTrips')[0]!['scenarioId'] = fixtureId(0xdead)),
      'plannedTrips',
      'MISSING_REFERENCE',
    ],
    [
      '计划参与记录指向不存在的计划',
      (data) =>
        void (rowsOf(data, 'plannedParticipations')[0]!['plannedTripId'] = fixtureId(0xdead)),
      'plannedParticipations',
      'MISSING_REFERENCE',
    ],
    [
      '计划参与记录指向不存在的人',
      (data) => void (rowsOf(data, 'plannedParticipations')[0]!['profileId'] = fixtureId(0xdead)),
      'plannedParticipations',
      'MISSING_REFERENCE',
    ],
  ])('%s被拒绝', (_name, mutate, table, code) => {
    const result = checkBackupSync(textOf((_root, data) => mutate(data)));
    const failed = failure(result);
    expect(failed.reason).toBe('INVALID_FILE');
    expect(failed.problems.some((p) => p.table === table && p.code === code)).toBe(true);
  });

  it('没有任何参与记录的出行被拒绝（NO_PARTICIPATION）', () => {
    const result = checkBackupSync(
      textOf((_root, data) => {
        rowsOf(data, 'trips').push({
          id: fixtureId(0xf1000),
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        });
      }),
    );
    expect(failure(result).problems).toEqual([
      { table: 'trips', index: 4, field: 'id', code: 'NO_PARTICIPATION' },
    ]);
  });

  it('超过 200 条计划被拒绝，恰好 200 条通过', () => {
    const withPlans = (count: number) =>
      textOf((_root, data) => {
        const template = rowsOf(data, 'plannedTrips')[0]!;
        const plans = rowsOf(data, 'plannedTrips');
        for (let i = plans.length; i < count; i += 1) {
          plans.push({ ...template, id: fixtureId(0xf2000 + i) });
        }
      });
    expect(checkBackupSync(withPlans(200)).ok).toBe(true);
    const over = failure(checkBackupSync(withPlans(201)));
    expect(over.problems).toEqual([
      { table: 'plannedTrips', index: 200, field: '*', code: 'LIMIT_EXCEEDED' },
    ]);
  });

  it('households 或 settings 不是恰好一行时报告 COUNT_MISMATCH（checkRelations 直接测）', () => {
    const tables = structuredClone(buildBackupFamily().tables) as BackupTables;
    const doubled: BackupTables = {
      ...tables,
      households: [tables.households[0]!, { ...tables.households[0]!, id: fixtureId(0xf3000) }],
      settings: [],
    };
    const state = checkRelations(doubled, createValidationState());
    expect(state.problems.filter((p) => p.code === 'COUNT_MISMATCH')).toEqual([
      { table: 'households', index: 0, field: '*', code: 'COUNT_MISMATCH' },
      { table: 'settings', index: 0, field: '*', code: 'COUNT_MISMATCH' },
    ]);
  });

  it('同一个人的两次出行重叠时只报告冲突，不阻止通过', () => {
    const result = checkBackupSync(
      textOf((_root, data) => {
        // Mom 的单人出行挪到共享出行（2025-12-20 至 2026-01-05）里面。
        const own = rowsOf(data, 'tripParticipations').find(
          (row) => row['tripId'] === BACKUP_FAMILY_IDS.momTrip,
        )!;
        own['departureDate'] = '2026-01-01';
        own['returnDate'] = '2026-01-10';
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0]?.profileId).toBe(BACKUP_FAMILY_IDS.mom);
    expect([...(result.conflicts[0]?.tripIds ?? [])].sort()).toEqual(
      [BACKUP_FAMILY_IDS.sharedTrip, BACKUP_FAMILY_IDS.momTrip].sort(),
    );
  });
});

describe('备份检查：旧版本升级', () => {
  it('版本 2 的手写备份升级后通过：补空表，版本号改为 5', () => {
    const result = checkBackupSync(JSON.stringify(buildBackupV2File()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.counts).toEqual(BACKUP_V2_COUNTS);
    expect(result.payload.schemaVersion).toBe(5);
    expect(result.payload.data.household.schemaVersion).toBe(5);
    expect(result.payload.data.settings.schemaVersion).toBe(5);
    expect(result.payload.data.applications).toEqual([]);
    expect(result.payload.data.scenarios).toEqual([]);
    expect(result.payload.data.plannedTrips).toEqual([]);
    expect(result.payload.data.plannedParticipations).toEqual([]);
    // 升级只改版本号和补表，其余原样。
    expect(result.payload.data.people.map((p) => p.nickname)).toEqual(['Test Mom', 'Test Dad']);
  });

  it('版本 3 的手写备份升级后通过：计划保留，版本号改为 5', () => {
    const result = checkBackupSync(JSON.stringify(buildBackupV3File()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.counts).toEqual(BACKUP_V3_COUNTS);
    expect(result.payload.data.household.schemaVersion).toBe(5);
    expect(result.payload.data.settings.schemaVersion).toBe(5);
    expect(result.payload.data.plannedTrips).toHaveLength(1);
    expect(result.payload.data.applications).toEqual([]);
  });

  it('版本 4 的备份没有申请表也能通过，升级后补空表；带申请表是多余字段', () => {
    const v4 = JSON.parse(
      textOf((root, data) => {
        root['schemaVersion'] = 4;
        (data['household'] as Json)['schemaVersion'] = 4;
        (data['settings'] as Json)['schemaVersion'] = 4;
        delete data['applications'];
      }),
    ) as Json;
    const result = checkBackupSync(JSON.stringify(v4));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.schemaVersion).toBe(5);
    expect(result.payload.data.household.schemaVersion).toBe(5);
    expect(result.payload.data.applications).toEqual([]);
    const withExtra = { ...v4, data: { ...(v4['data'] as Json), applications: [] } };
    expect(failure(checkBackupSync(JSON.stringify(withExtra))).problems).toEqual([
      { table: 'applications', index: 0, field: '*', code: 'EXTRA_FIELD' },
    ]);
  });

  it('版本 5 的备份缺申请表是无效的', () => {
    const result = checkBackupSync(
      textOf((_root, data) => {
        delete data['applications'];
      }),
    );
    expect(failure(result).problems).toEqual([
      { table: 'applications', index: 0, field: '*', code: 'INVALID' },
    ]);
  });

  it('版本 2 的备份里带情景表是多余字段；版本 3 的备份里缺情景表是缺键', () => {
    const v2 = buildBackupV2File();
    const withExtra = { ...v2, data: { ...v2.data, scenarios: [] } };
    expect(codesOf(checkBackupSync(JSON.stringify(withExtra)))).toEqual(['EXTRA_FIELD']);
    const v3 = buildBackupV3File();
    const { scenarios: _dropped, ...rest } = v3.data;
    expect(failure(checkBackupSync(JSON.stringify({ ...v3, data: rest }))).problems).toEqual([
      { table: 'scenarios', index: 0, field: '*', code: 'INVALID' },
    ]);
  });

  it('升级后的损坏行照样被逐行校验发现', () => {
    const v2 = buildBackupV2File();
    const people = [...(v2.data['people'] as Json[])];
    people[0] = { ...people[0], nickname: 5 };
    const result = checkBackupSync(JSON.stringify({ ...v2, data: { ...v2.data, people } }));
    expect(failure(result).problems).toEqual([
      { table: 'people', index: 0, field: 'nickname', code: 'INVALID' },
    ]);
  });

  it('每种损坏行（夹具生成）都不能通过', () => {
    const tables = [
      'people',
      'statusPeriods',
      'coveragePeriods',
      'ruleExceptions',
      'exclusionPeriods',
      'documents',
      'trips',
      'tripParticipations',
      'scenarios',
      'plannedTrips',
      'plannedParticipations',
      'applications',
    ] as const;
    for (const table of tables) {
      const result = checkBackupSync(
        textOf((_root, data) => {
          rowsOf(data, table).push(buildCorruptRow(table));
        }),
      );
      expect(result.ok, table).toBe(false);
    }
    const household = checkBackupSync(
      textOf((_root, data) => {
        data['household'] = buildCorruptRow('households');
      }),
    );
    const settings = checkBackupSync(
      textOf((_root, data) => {
        data['settings'] = buildCorruptRow('settings');
      }),
    );
    expect(household.ok).toBe(false);
    expect(settings.ok).toBe(false);
  });
});

describe('备份检查：申请', () => {
  const APP_STAMP = '2026-06-01T00:00:00.000Z';
  const application = (sequence: number, extra: Json = {}): Json => ({
    id: fixtureId(0xf0000 + sequence),
    profileId: BACKUP_FAMILY_IDS.mom,
    kind: 'pr',
    status: 'in-progress',
    endDate: null,
    steps: [{ presetKey: 'submitted', date: '2026-01-05', position: 0 }],
    createdAt: APP_STAMP,
    updatedAt: APP_STAMP,
    ...extra,
  });
  const withApplications = (rows: Json[]): string =>
    textOf((_root, data) => {
      data['applications'] = rows;
    });

  it('合法的申请通过检查', () => {
    const result = checkBackupSync(withApplications([application(1)]));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.payload.data.applications).toHaveLength(1);
  });

  it('行里的多余字段被拒绝，记为 EXTRA_FIELD', () => {
    const result = checkBackupSync(withApplications([application(1, { extra: 1 })]));
    expect(failure(result).problems).toEqual([
      { table: 'applications', index: 0, field: '*', code: 'EXTRA_FIELD' },
    ]);
  });

  it('名称或备注太长、步骤日期不合法都记为 INVALID', () => {
    const longName = checkBackupSync(
      withApplications([application(1, { kind: 'other', otherName: 'x'.repeat(61) })]),
    );
    expect(failure(longName).problems).toEqual([
      { table: 'applications', index: 0, field: 'otherName', code: 'INVALID' },
    ]);
    const badDate = checkBackupSync(
      withApplications([
        application(2, { steps: [{ presetKey: 'submitted', date: '2026-02-31', position: 0 }] }),
      ]),
    );
    expect(codesOf(badDate)).toEqual(['INVALID']);
  });

  it('预设标识不属于该类型：INVALID', () => {
    const result = checkBackupSync(
      withApplications([
        application(1, { steps: [{ presetKey: 'oath', date: '2026-01-05', position: 0 }] }),
      ]),
    );
    expect(failure(result).problems).toEqual([
      { table: 'applications', index: 0, field: 'steps', code: 'INVALID' },
    ]);
  });

  it('引用不存在的人：MISSING_REFERENCE', () => {
    const result = checkBackupSync(
      withApplications([application(1, { profileId: fixtureId(0xfffff) })]),
    );
    expect(failure(result).problems).toEqual([
      { table: 'applications', index: 0, field: 'profileId', code: 'MISSING_REFERENCE' },
    ]);
  });

  it('申请 id 重复：DUPLICATE_ID', () => {
    const result = checkBackupSync(withApplications([application(1), application(1)]));
    expect(failure(result).problems).toEqual([
      { table: 'applications', index: 1, field: 'id', code: 'DUPLICATE_ID' },
    ]);
  });

  it('每人 50 个申请通过，第 51 个：LIMIT_EXCEEDED（已结束的申请不受唯一限制）', () => {
    const ended = (sequence: number): Json =>
      application(sequence, { status: 'ended', endDate: '2026-02-01' });
    const fifty = Array.from({ length: 50 }, (_, index) => ended(index + 1));
    expect(checkBackupSync(withApplications(fifty)).ok).toBe(true);
    const result = checkBackupSync(withApplications([...fifty, ended(51)]));
    expect(failure(result).problems).toEqual([
      { table: 'applications', index: 50, field: 'profileId', code: 'LIMIT_EXCEEDED' },
    ]);
  });

  it('每个申请 40 步通过，第 41 步：LIMIT_EXCEEDED', () => {
    const steps = (count: number): Json[] =>
      Array.from({ length: count }, (_, index) => ({
        customName: `Test step ${index + 1}`,
        date: '2026-01-05',
        position: index,
      }));
    expect(checkBackupSync(withApplications([application(1, { steps: steps(40) })])).ok).toBe(true);
    const result = checkBackupSync(withApplications([application(1, { steps: steps(41) })]));
    expect(failure(result).problems).toEqual([
      { table: 'applications', index: 0, field: 'steps', code: 'LIMIT_EXCEEDED' },
    ]);
  });

  it('不检查未来日期、进行中唯一和结束日期顺序（保存时才检查）', () => {
    const result = checkBackupSync(
      withApplications([
        application(1, { steps: [{ presetKey: 'submitted', date: '2099-01-01', position: 0 }] }),
        application(2),
        application(3, { status: 'ended', endDate: '2020-01-01' }),
      ]),
    );
    expect(result.ok).toBe(true);
  });
});

describe('备份检查：分段和规模', () => {
  it('分段检查（预算 1 行）与一次做完得到同样的问题', () => {
    const text = textOf((_root, data) => {
      rowsOf(data, 'people')[2]!['archived'] = 'no';
      rowsOf(data, 'trips')[0]!['unexpected'] = true;
      rowsOf(data, 'scenarios')[0]!['name'] = 7;
    });
    const prepared = prepareBackup(JSON.parse(text) as Parameters<typeof prepareBackup>[0]);
    expect(prepared.state.problemCount).toBe(0);
    let stepped = prepared.state;
    let steps = 0;
    while (!isValidationDone(stepped)) {
      stepped = validateRows(prepared.tables, stepped, 1);
      steps += 1;
    }
    const whole = validateRows(prepared.tables, prepared.state, 1_000_000);
    expect(stepped.problems).toEqual(whole.problems);
    expect(stepped.problemCount).toBe(3);
    // 每步检查一行，空表不占步数：步数等于 14 张表的总行数。
    const total = Object.values(prepared.tables).reduce((sum, rows) => sum + rows.length, 0);
    expect(steps).toBe(total);
    expect(dataToTables(prepared.file.data).people).toHaveLength(3);
  });

  it('规模文件（约 10 MB）通过检查，固定上限 3 秒', { timeout: 30_000 }, () => {
    const text = JSON.stringify(buildBackupScaleFixture().payload);
    expect(text.length).toBeGreaterThan(5_000_000);
    const started = performance.now();
    const result = checkBackupSync(text);
    const elapsed = performance.now() - started;
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.counts).toEqual({ people: 20, trips: 20_000, plannedTrips: 200 });
    }
    expect(elapsed).toBeLessThan(3000);
  });
});
