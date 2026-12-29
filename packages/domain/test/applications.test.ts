import { fixtureId } from '@resiva/test-fixtures';
import { describe, expect, it } from 'vitest';
import {
  APPLICATION_MAX_PER_PERSON,
  APPLICATION_MAX_STEPS,
  APPLICATION_PRESETS,
  ApplicationSchema,
  ApplicationStepSchema,
  BACKUP_ROW_SCHEMAS,
  BACKUP_TABLE_NAMES,
  DATA_CHANGE_KINDS,
  landingDate,
  latestStep,
  needsLandingPrompt,
  normalizeApplicationName,
  sortApplications,
  sortTimeline,
  submittedDate,
  validateApplicationInput,
  waitingDays,
  type Application,
  type ApplicationInput,
  type Issue,
} from '../src';

/** 所有日期都写死，不依赖系统当天日期。 */
const TODAY = '2026-12-27';
const PROFILE = fixtureId(100);
const OTHER_PROFILE = fixtureId(101);
const STAMP = '2026-01-01T00:00:00.000Z';

let counter = 0;
function app(overrides: Partial<Application> = {}): Application {
  counter += 1;
  return {
    id: fixtureId(1000 + counter),
    profileId: PROFILE,
    kind: 'pr',
    status: 'in-progress',
    endDate: null,
    steps: [],
    createdAt: STAMP,
    updatedAt: STAMP,
    ...overrides,
  };
}

function input(overrides: Partial<ApplicationInput> = {}): ApplicationInput {
  return { profileId: PROFILE, kind: 'pr', status: 'in-progress', steps: [], ...overrides };
}

function preset(presetKey: string, date: string, position = 0) {
  return { presetKey, date, position };
}

function issuesOf(result: ReturnType<typeof validateApplicationInput>): Issue[] {
  if (result.ok) throw new Error('expected failure');
  return [...result.error.issues];
}

function codes(result: ReturnType<typeof validateApplicationInput>): string[] {
  if (result.ok) return [];
  return issuesOf(result).map((issue) => `${issue.path.join('.')}:${issue.code}`);
}

describe('申请契约', () => {
  const valid = app({ steps: [preset('submitted', '2026-06-01')] });

  it('接受完整的申请，拒绝多余栏位（含步骤里的多余栏位）', () => {
    expect(ApplicationSchema.safeParse(valid).success).toBe(true);
    expect(ApplicationSchema.safeParse({ ...valid, ucinumber: 'x' }).success).toBe(false);
    expect(
      ApplicationSchema.safeParse({ ...valid, steps: [{ ...valid.steps[0], extra: 1 }] }).success,
    ).toBe(false);
  });

  it('步骤的预设标识和自定义名称必须二选一', () => {
    expect(ApplicationStepSchema.safeParse({ date: TODAY, position: 0 }).success).toBe(false);
    expect(
      ApplicationStepSchema.safeParse({
        presetKey: 'submitted',
        customName: 'x',
        date: TODAY,
        position: 0,
      }).success,
    ).toBe(false);
    expect(
      ApplicationStepSchema.safeParse({ customName: '补材料', date: TODAY, position: 0 }).success,
    ).toBe(true);
  });

  it('预设清单、通知种类和备份表名都包含申请', () => {
    expect(APPLICATION_PRESETS.pr).toHaveLength(7);
    expect(APPLICATION_PRESETS.citizenship).toEqual(['submitted', 'test', 'interview', 'oath']);
    expect(APPLICATION_PRESETS.other).toEqual([]);
    expect(DATA_CHANGE_KINDS).toContain('application');
    expect(BACKUP_TABLE_NAMES).toContain('applications');
    expect(BACKUP_ROW_SCHEMAS.applications.safeParse(valid).success).toBe(true);
  });
});

describe('validateApplicationInput：基本形状和类型', () => {
  it('通过最简单的 PR 申请，状态进行中，没有结束日期', () => {
    const result = validateApplicationInput(input(), TODAY, []);
    expect(result).toEqual({
      ok: true,
      value: { profileId: PROFILE, kind: 'pr', status: 'in-progress', endDate: null, steps: [] },
    });
  });

  it('缺少必填栏位按 REQUIRED 报告', () => {
    const { profileId: _drop, ...rest } = input();
    expect(codes(validateApplicationInput(rest, TODAY, []))).toEqual(['profileId:REQUIRED']);
    expect(codes(validateApplicationInput({ ...input(), kind: 'visa' }, TODAY, []))).toEqual([
      'kind:INVALID',
    ]);
  });

  it('按传入顺序写入 position，名称和备注去首尾空格', () => {
    const result = validateApplicationInput(
      input({
        kind: 'other',
        otherName: '  工签延期  ',
        notes: '  备注  ',
        steps: [
          { customName: '  补材料 ', date: '2026-03-02' },
          { customName: '递交', date: '2026-03-01', position: 99 },
        ],
      }),
      TODAY,
      [],
    );
    expect(result).toEqual({
      ok: true,
      value: {
        profileId: PROFILE,
        kind: 'other',
        otherName: '工签延期',
        status: 'in-progress',
        endDate: null,
        notes: '备注',
        steps: [
          { customName: '补材料', date: '2026-03-02', position: 0 },
          { customName: '递交', date: '2026-03-01', position: 1 },
        ],
      },
    });
  });

  it('只有空格的备注被丢弃；非"其他"类型丢弃 otherName', () => {
    const result = validateApplicationInput(input({ notes: '   ', otherName: '多余' }), TODAY, []);
    expect(result).toEqual({
      ok: true,
      value: { profileId: PROFILE, kind: 'pr', status: 'in-progress', endDate: null, steps: [] },
    });
  });

  it('保留传入的 id（编辑）', () => {
    const id = fixtureId(7);
    const result = validateApplicationInput(input({ id }), TODAY, []);
    expect(result.ok && result.value.id).toBe(id);
  });

  it('"其他"必须有 1 到 60 个字的名称', () => {
    expect(codes(validateApplicationInput(input({ kind: 'other' }), TODAY, []))).toEqual([
      'otherName:REQUIRED',
    ]);
    expect(
      codes(validateApplicationInput(input({ kind: 'other', otherName: '   ' }), TODAY, [])),
    ).toEqual(['otherName:REQUIRED']);
    expect(
      codes(
        validateApplicationInput(input({ kind: 'other', otherName: 'a'.repeat(61) }), TODAY, []),
      ),
    ).toEqual(['otherName:TOO_LONG']);
    expect(
      validateApplicationInput(input({ kind: 'other', otherName: 'a'.repeat(60) }), TODAY, []).ok,
    ).toBe(true);
  });

  it('备注最多 500 个字', () => {
    expect(codes(validateApplicationInput(input({ notes: 'a'.repeat(501) }), TODAY, []))).toEqual([
      'notes:TOO_LONG',
    ]);
    expect(validateApplicationInput(input({ notes: 'a'.repeat(500) }), TODAY, []).ok).toBe(true);
  });
});

describe('validateApplicationInput：步骤', () => {
  it('自定义步骤名称 1 到 60 个字，必填', () => {
    const run = (customName: string | undefined) =>
      codes(
        validateApplicationInput(
          input({ steps: [{ ...(customName === undefined ? {} : { customName }), date: TODAY }] }),
          TODAY,
          [],
        ),
      );
    expect(run(undefined)).toEqual(['steps.0.customName:REQUIRED']);
    expect(run('  ')).toEqual(['steps.0.customName:REQUIRED']);
    expect(run('a'.repeat(61))).toEqual(['steps.0.customName:TOO_LONG']);
    expect(run('a'.repeat(60))).toEqual([]);
  });

  it('预设标识和自定义名称不能同时给', () => {
    const result = validateApplicationInput(
      input({ steps: [{ presetKey: 'submitted', customName: 'x', date: TODAY }] }),
      TODAY,
      [],
    );
    expect(codes(result)).toEqual(['steps.0.customName:INVALID']);
  });

  it('预设标识必须属于这种类型（FR2.2）', () => {
    const pr = validateApplicationInput(
      input({ steps: [{ presetKey: 'oath', date: TODAY }] }),
      TODAY,
      [],
    );
    expect(codes(pr)).toEqual(['steps.0.presetKey:INVALID']);
    const citizenship = validateApplicationInput(
      input({ kind: 'citizenship', steps: [{ presetKey: 'landing', date: TODAY }] }),
      TODAY,
      [],
    );
    expect(codes(citizenship)).toEqual(['steps.0.presetKey:INVALID']);
    const other = validateApplicationInput(
      input({ kind: 'other', otherName: '工签', steps: [{ presetKey: 'submitted', date: TODAY }] }),
      TODAY,
      [],
    );
    expect(codes(other)).toEqual(['steps.0.presetKey:INVALID']);
    expect(
      validateApplicationInput(
        input({ kind: 'citizenship', steps: [{ presetKey: 'oath', date: TODAY }] }),
        TODAY,
        [],
      ).ok,
    ).toBe(true);
  });

  it('同一个预设在一个申请里只能有一次，自定义名称可以重复（FR2.5）', () => {
    const dup = validateApplicationInput(
      input({
        steps: [
          { presetKey: 'medical', date: '2026-02-01' },
          { presetKey: 'biometrics', date: '2026-02-02' },
          { presetKey: 'medical', date: '2026-02-03' },
        ],
      }),
      TODAY,
      [],
    );
    expect(codes(dup)).toEqual(['steps.2.presetKey:DUPLICATE']);
    const custom = validateApplicationInput(
      input({
        steps: [
          { customName: '补材料', date: '2026-02-01' },
          { customName: '补材料', date: '2026-02-02' },
        ],
      }),
      TODAY,
      [],
    );
    expect(custom.ok).toBe(true);
  });

  it('步骤日期不能晚于今天，今天可以（FR2.3）', () => {
    const run = (date: string) =>
      codes(
        validateApplicationInput(input({ steps: [{ presetKey: 'submitted', date }] }), TODAY, []),
      );
    expect(run('2027-01-05')).toEqual(['steps.0.date:FUTURE_DATE']);
    expect(run('2026-12-28')).toEqual(['steps.0.date:FUTURE_DATE']);
    expect(run(TODAY)).toEqual([]);
    expect(run('2026-02-30')).toEqual(['steps.0.date:INVALID_DATE']);
    expect(run('')).toEqual(['steps.0.date:REQUIRED']);
  });

  it('每个申请最多 40 步', () => {
    const steps = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ customName: `步骤${index}`, date: TODAY }));
    expect(
      validateApplicationInput(input({ steps: steps(APPLICATION_MAX_STEPS) }), TODAY, []).ok,
    ).toBe(true);
    expect(
      codes(
        validateApplicationInput(input({ steps: steps(APPLICATION_MAX_STEPS + 1) }), TODAY, []),
      ),
    ).toEqual(['steps:TOO_MANY']);
  });
});

describe('validateApplicationInput：数量上限', () => {
  const fifty = (profileId: string) =>
    Array.from({ length: APPLICATION_MAX_PER_PERSON }, () =>
      app({ profileId, status: 'ended', endDate: '2025-01-01' }),
    );

  it('每人最多 50 个申请：第 51 个被拒绝', () => {
    expect(codes(validateApplicationInput(input(), TODAY, fifty(PROFILE)))).toEqual([':TOO_MANY']);
  });

  it('编辑其中一个不受上限影响，别人的申请不计入', () => {
    const existing = fifty(PROFILE);
    const target = existing[0] as Application;
    expect(
      validateApplicationInput(
        input({ id: target.id, status: 'ended', endDate: '2025-02-01' }),
        TODAY,
        existing,
      ).ok,
    ).toBe(true);
    expect(validateApplicationInput(input(), TODAY, fifty(OTHER_PROFILE)).ok).toBe(true);
  });
});

describe('validateApplicationInput：状态和结束日期', () => {
  const ended = (overrides: Partial<ApplicationInput>) => input({ status: 'ended', ...overrides });

  it('已结束必须有结束日期', () => {
    expect(codes(validateApplicationInput(ended({}), TODAY, []))).toEqual(['endDate:REQUIRED']);
    expect(codes(validateApplicationInput(ended({ endDate: null }), TODAY, []))).toEqual([
      'endDate:REQUIRED',
    ]);
    expect(codes(validateApplicationInput(ended({ endDate: '' }), TODAY, []))).toEqual([
      'endDate:REQUIRED',
    ]);
  });

  it('结束日期不能晚于今天，也不能不合法', () => {
    expect(codes(validateApplicationInput(ended({ endDate: '2026-12-28' }), TODAY, []))).toEqual([
      'endDate:FUTURE_DATE',
    ]);
    expect(codes(validateApplicationInput(ended({ endDate: '2026-13-01' }), TODAY, []))).toEqual([
      'endDate:INVALID_DATE',
    ]);
  });

  it('结束日期不早于最晚的步骤，相同日期可以', () => {
    const steps = [
      { presetKey: 'submitted', date: '2026-03-01' },
      { presetKey: 'medical', date: '2026-05-10' },
    ];
    expect(
      codes(validateApplicationInput(ended({ steps, endDate: '2026-05-09' }), TODAY, [])),
    ).toEqual(['endDate:END_BEFORE_START']);
    const same = validateApplicationInput(ended({ steps, endDate: '2026-05-10' }), TODAY, []);
    expect(same.ok && same.value.endDate).toBe('2026-05-10');
  });

  it('没有步骤，或步骤日期本身不合法时，不再比较结束日期顺序', () => {
    expect(validateApplicationInput(ended({ endDate: '2026-01-01' }), TODAY, []).ok).toBe(true);
    expect(
      codes(
        validateApplicationInput(
          ended({ endDate: '2026-01-01', steps: [{ customName: 'x', date: '2027-01-01' }] }),
          TODAY,
          [],
        ),
      ),
    ).toEqual(['steps.0.date:FUTURE_DATE']);
  });

  it('进行中不能带结束日期；空字符串和缺省都按没有处理', () => {
    expect(codes(validateApplicationInput(input({ endDate: '2026-01-01' }), TODAY, []))).toEqual([
      'endDate:INVALID',
    ]);
    const empty = validateApplicationInput(input({ endDate: '' }), TODAY, []);
    expect(empty.ok && empty.value.endDate).toBeNull();
    const nothing = validateApplicationInput(input({ endDate: null }), TODAY, []);
    expect(nothing.ok && nothing.value.endDate).toBeNull();
  });
});

describe('validateApplicationInput：同类型只能有一个进行中（FR1.3）', () => {
  it('添加第二个进行中的 PR 申请被拒绝，并指出冲突的那一条', () => {
    const current = app({ kind: 'pr' });
    const result = validateApplicationInput(input(), TODAY, [current]);
    expect(issuesOf(result)).toEqual([
      { path: ['kind'], code: 'APPLICATION_CONFLICT', conflictingId: current.id },
    ]);
  });

  it('已结束的可以保留多条，也可以再添加新的', () => {
    const old = app({ kind: 'pr', status: 'ended', endDate: '2025-03-10' });
    expect(validateApplicationInput(input(), TODAY, [old]).ok).toBe(true);
    expect(
      validateApplicationInput(input({ status: 'ended', endDate: '2025-04-01' }), TODAY, [
        app({ kind: 'pr' }),
      ]).ok,
    ).toBe(true);
  });

  it('不同类型、不同的人互不冲突', () => {
    expect(validateApplicationInput(input({ kind: 'citizenship' }), TODAY, [app()]).ok).toBe(true);
    expect(validateApplicationInput(input(), TODAY, [app({ profileId: OTHER_PROFILE })]).ok).toBe(
      true,
    );
  });

  it('编辑自己不算冲突', () => {
    const current = app();
    expect(validateApplicationInput(input({ id: current.id }), TODAY, [current]).ok).toBe(true);
  });

  it('改类型：改成已有进行中申请的类型时冲突', () => {
    const pr = app({ kind: 'pr' });
    const citizenship = app({ kind: 'citizenship' });
    const result = validateApplicationInput(input({ id: citizenship.id, kind: 'pr' }), TODAY, [
      pr,
      citizenship,
    ]);
    expect(issuesOf(result)).toEqual([
      { path: ['kind'], code: 'APPLICATION_CONFLICT', conflictingId: pr.id },
    ]);
  });

  it('改回进行中：已有同类型进行中申请时冲突', () => {
    const running = app({ kind: 'pr' });
    const finished = app({ kind: 'pr', status: 'ended', endDate: '2025-03-10' });
    const result = validateApplicationInput(
      input({ id: finished.id, status: 'in-progress' }),
      TODAY,
      [running, finished],
    );
    expect(codes(result)).toEqual(['kind:APPLICATION_CONFLICT']);
  });

  it('"其他"按名称比较，不分大小写、忽略首尾空格', () => {
    const current = app({ kind: 'other', otherName: 'Work Permit' });
    const clash = validateApplicationInput(
      input({ kind: 'other', otherName: '  work permit ' }),
      TODAY,
      [current],
    );
    expect(issuesOf(clash)).toEqual([
      { path: ['otherName'], code: 'APPLICATION_CONFLICT', conflictingId: current.id },
    ]);
    expect(
      validateApplicationInput(input({ kind: 'other', otherName: '学签' }), TODAY, [current]).ok,
    ).toBe(true);
  });

  it('改名称：改成已有进行中申请的名称时冲突', () => {
    const a = app({ kind: 'other', otherName: '工签' });
    const b = app({ kind: 'other', otherName: '学签' });
    const result = validateApplicationInput(
      input({ id: b.id, kind: 'other', otherName: '工签' }),
      TODAY,
      [a, b],
    );
    expect(codes(result)).toEqual(['otherName:APPLICATION_CONFLICT']);
  });

  it('"其他"和 PR 之间不比较名称；缺名称的旧数据按空名称比较', () => {
    expect(
      validateApplicationInput(input({ kind: 'other', otherName: 'PR' }), TODAY, [app()]).ok,
    ).toBe(true);
    const nameless = app({ kind: 'other' });
    expect(
      validateApplicationInput(input({ kind: 'other', otherName: '工签' }), TODAY, [nameless]).ok,
    ).toBe(true);
  });

  it('normalizeApplicationName 去空格并转小写', () => {
    expect(normalizeApplicationName('  AbC ')).toBe('abc');
  });
});

describe('sortTimeline、latestStep、submittedDate', () => {
  const steps = [
    preset('medical', '2026-05-10', 2),
    { customName: '补材料', date: '2026-05-10', position: 1 },
    preset('submitted', '2026-03-01', 0),
  ];

  it('日期升序，同一天按加入顺序，且不修改传入的列表', () => {
    const copy = structuredClone(steps);
    expect(sortTimeline(steps).map((step) => step.position)).toEqual([0, 1, 2]);
    expect(steps).toEqual(copy);
  });

  it('可以先记体检再记提交，不强制先后', () => {
    const out = sortTimeline([
      preset('medical', '2026-01-10', 0),
      preset('submitted', '2026-02-01', 1),
    ]);
    expect(out.map((step) => step.presetKey)).toEqual(['medical', 'submitted']);
  });

  it('最近一步是时间线最后一个；没有步骤为 null', () => {
    expect(latestStep({ steps })).toEqual(preset('medical', '2026-05-10', 2));
    expect(latestStep({ steps: [] })).toBeNull();
  });

  it('提交日期按预设标识识别，自定义名称叫"提交"不算', () => {
    expect(submittedDate({ steps })).toBe('2026-03-01');
    expect(
      submittedDate({ steps: [{ customName: 'submitted', date: TODAY, position: 0 }] }),
    ).toBeNull();
  });
});

describe('waitingDays', () => {
  it('进行中：提交日期到今天（2026-06-01 到 2026-12-27 为 209 天）', () => {
    const current = app({ steps: [preset('submitted', '2026-06-01')] });
    expect(waitingDays(current, TODAY)).toBe(209);
  });

  it('提交就在今天为 0 天', () => {
    expect(waitingDays(app({ steps: [preset('submitted', TODAY)] }), TODAY)).toBe(0);
  });

  it('已结束：提交日期到结束日期（2024-02-02 到 2025-03-10 为 402 天），不随今天变化', () => {
    const finished = app({
      status: 'ended',
      endDate: '2025-03-10',
      steps: [preset('submitted', '2024-02-02')],
    });
    expect(waitingDays(finished, TODAY)).toBe(402);
    expect(waitingDays(finished, '2030-01-01')).toBe(402);
  });

  it('已结束但缺结束日期的异常数据按今天算', () => {
    const odd = app({ status: 'ended', endDate: null, steps: [preset('submitted', '2026-12-17')] });
    expect(waitingDays(odd, TODAY)).toBe(10);
  });

  it('没有提交步骤，或"其他"类型，为 null', () => {
    expect(waitingDays(app({ steps: [preset('medical', '2026-05-10')] }), TODAY)).toBeNull();
    expect(
      waitingDays(
        app({
          kind: 'other',
          otherName: '工签',
          steps: [{ customName: '递交', date: TODAY, position: 0 }],
        }),
        TODAY,
      ),
    ).toBeNull();
  });
});

describe('sortApplications', () => {
  const submitted = (date: string) => [preset('submitted', date)];

  it('进行中在前，已结束在后，不修改传入的列表', () => {
    const done = app({
      kind: 'pr',
      status: 'ended',
      endDate: '2025-01-01',
      steps: submitted('2026-01-01'),
    });
    const running = app({ kind: 'citizenship', steps: submitted('2020-01-01') });
    const list = [done, running];
    expect(sortApplications(list)).toEqual([running, done]);
    expect(list).toEqual([done, running]);
  });

  it('组内按提交日期从新到旧', () => {
    const a = app({ status: 'ended', endDate: '2025-01-01', steps: submitted('2023-01-01') });
    const b = app({ status: 'ended', endDate: '2025-01-01', steps: submitted('2024-01-01') });
    expect(sortApplications([a, b]).map((x) => x.id)).toEqual([b.id, a.id]);
    expect(sortApplications([b, a]).map((x) => x.id)).toEqual([b.id, a.id]);
  });

  it('没有提交日期的排在该组末尾，两种比较方向都成立', () => {
    const none = app({ status: 'ended', endDate: '2025-01-01', steps: [] });
    const dated = app({ status: 'ended', endDate: '2025-01-01', steps: submitted('2023-01-01') });
    expect(sortApplications([none, dated]).map((x) => x.id)).toEqual([dated.id, none.id]);
    expect(sortApplications([dated, none]).map((x) => x.id)).toEqual([dated.id, none.id]);
  });

  it('提交日期相同或都没有时，按创建时间从新到旧', () => {
    const older = app({
      status: 'ended',
      endDate: '2025-01-01',
      createdAt: '2026-01-01T00:00:00.000Z',
      steps: submitted('2023-01-01'),
    });
    const newer = app({
      status: 'ended',
      endDate: '2025-01-01',
      createdAt: '2026-02-01T00:00:00.000Z',
      steps: submitted('2023-01-01'),
    });
    expect(sortApplications([older, newer]).map((x) => x.id)).toEqual([newer.id, older.id]);
    expect(sortApplications([newer, older]).map((x) => x.id)).toEqual([newer.id, older.id]);
    const noneOld = { ...older, steps: [] };
    const noneNew = { ...newer, steps: [] };
    expect(sortApplications([noneOld, noneNew]).map((x) => x.id)).toEqual([newer.id, older.id]);
    const twin = { ...older, id: fixtureId(5000) };
    expect(sortApplications([older, twin]).map((x) => x.id)).toEqual([older.id, twin.id]);
  });
});

describe('登陆询问判定（FR5）', () => {
  const landing = (date: string) => ({ kind: 'pr' as const, steps: [preset('landing', date)] });
  const noPeriods: Array<{ statusType: 'permanent-resident'; startDate: string }> = [];

  it('landingDate 只看 PR 申请的登陆步骤', () => {
    expect(landingDate(landing('2026-12-01'))).toBe('2026-12-01');
    expect(landingDate({ kind: 'pr', steps: [preset('medical', '2026-12-01')] })).toBeNull();
    expect(
      landingDate({ kind: 'citizenship', steps: [preset('landing', '2026-12-01')] }),
    ).toBeNull();
  });

  it('新增登陆步骤：询问', () => {
    expect(needsLandingPrompt(null, landing('2026-12-01'), noPeriods)).toBe(true);
    expect(needsLandingPrompt({ kind: 'pr', steps: [] }, landing('2026-12-01'), noPeriods)).toBe(
      true,
    );
  });

  it('登陆日期改变：询问；没变：不询问', () => {
    expect(needsLandingPrompt(landing('2026-12-01'), landing('2026-12-02'), noPeriods)).toBe(true);
    expect(needsLandingPrompt(landing('2026-12-01'), landing('2026-12-01'), noPeriods)).toBe(false);
  });

  it('已有同一天开始的 PR 身份：不询问', () => {
    const periods = [{ statusType: 'permanent-resident' as const, startDate: '2026-12-01' }];
    expect(needsLandingPrompt(null, landing('2026-12-01'), periods)).toBe(false);
  });

  it('同一天开始的不是 PR 身份，或 PR 身份在别的日子开始：仍然询问', () => {
    const periods = [
      { statusType: 'temporary-worker' as const, startDate: '2026-12-01' },
      { statusType: 'permanent-resident' as const, startDate: '2026-11-30' },
    ];
    expect(needsLandingPrompt(null, landing('2026-12-01'), periods)).toBe(true);
  });

  it('没有登陆步骤，或不是 PR 申请：不询问', () => {
    expect(needsLandingPrompt(null, { kind: 'pr', steps: [] }, noPeriods)).toBe(false);
    expect(
      needsLandingPrompt(
        null,
        { kind: 'citizenship', steps: [preset('landing', '2026-12-01')] },
        noPeriods,
      ),
    ).toBe(false);
  });

  it('删除登陆步骤不触发询问', () => {
    expect(needsLandingPrompt(landing('2026-12-01'), { kind: 'pr', steps: [] }, noPeriods)).toBe(
      false,
    );
  });
});
