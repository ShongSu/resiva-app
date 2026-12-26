import { describe, expect, it } from 'vitest';
import { parseOptions } from '../rollback-check.mjs';
import { renderRecord, stepSummary } from '../lib/rollbackRecord.mjs';
import { findSensitive } from '../lib/sensitivePatterns.mjs';

type Data = Parameters<typeof renderRecord>[0];
type Browsers = Data['browsers'];

const pass = (id: number) => ({
  id,
  title: `步骤 ${id}`,
  status: 'pass' as const,
  checks: [{ label: '核对 | 一', ok: true, detail: '人员 3\n计划 3' }],
});

function data(browsers: Browsers, dirtyPaths: string[] = []): Data {
  return {
    date: '2026-12-22',
    builds: [
      { label: 'v2', dataVersion: 2, commit: '92fbb78', note: 'U4' },
      { label: 'v4', dataVersion: 4, commit: 'abc1234', note: '当前' },
    ],
    dirtyPaths,
    browsers,
    totalSeconds: 100,
    worktreesRemoved: true,
  };
}

describe('parseOptions', () => {
  it('defaults to every installed browser and a clean-tree check', () => {
    expect(parseOptions([])).toEqual({ allowDirty: false, browsers: null });
  });

  it('reads --allow-dirty and --browsers', () => {
    expect(parseOptions(['--allow-dirty', '--browsers', 'chromium,webkit'])).toEqual({
      allowDirty: true,
      browsers: ['chromium', 'webkit'],
    });
  });

  it('rejects an unknown or empty browser list', () => {
    expect(() => parseOptions(['--browsers', 'edge'])).toThrow(/--browsers/);
    expect(() => parseOptions(['--browsers'])).toThrow(/--browsers/);
  });
});

describe('stepSummary', () => {
  it('counts only the browsers that ran', () => {
    const browsers: Browsers = [
      { name: 'chromium', ran: true, steps: [pass(1), { ...pass(2), status: 'fail' }] },
      { name: 'firefox', ran: false, reason: 'x' },
    ];
    expect(stepSummary(browsers, 1)).toEqual({ ran: 1, passed: 1 });
    expect(stepSummary(browsers, 2)).toEqual({ ran: 1, passed: 0 });
    expect(stepSummary(browsers, 3)).toEqual({ ran: 1, passed: 0 });
  });
});

describe('renderRecord', () => {
  const ran: Browsers = [
    {
      name: 'chromium',
      ran: true,
      userAgent: 'Chrome/1',
      steps: [pass(1), pass(2), pass(3)],
      seconds: 30,
    },
    { name: 'firefox', ran: false, reason: '本机没有安装这种浏览器（按要求不安装）。' },
  ];

  it('lists each browser result, the browsers that did not run, and the sign-off line', () => {
    const text = renderRecord(data(ran));
    expect(text).toContain('| 步骤 1 | 通过 |');
    expect(text).toContain('Firefox：没有运行');
    expect(text).toContain('1/1 个浏览器通过，与结论一致');
    expect(text).toContain('- 角色：产品负责人');
    expect(text).toContain('- 日期：');
    expect(text).toContain('核对 \\| 一');
    expect(text).not.toContain('人员 3\n计划 3');
  });

  it('flags a failed step as different from the fake-indexeddb result', () => {
    const failed: Browsers = [
      {
        name: 'chromium',
        ran: true,
        steps: [pass(1), { ...pass(2), status: 'fail', error: '出错' }],
        seconds: 1,
      },
    ];
    const text = renderRecord(data(failed));
    expect(text).toContain('**失败**');
    expect(text).toContain('**与结论不同**');
    expect(text).toContain('停止原因：出错');
    expect(text).toContain('| 步骤 3 | 未运行 |');
    expect(text).toContain('## 步骤 3 与结论不同：影响和处理');
  });

  it('leaves out the step 3 impact note when step 3 passes', () => {
    expect(renderRecord(data(ran))).not.toContain('步骤 3 与结论不同');
  });

  it('keeps the note about what U5 claimed once step 3 passes', () => {
    const text = renderRecord(data(ran));
    expect(text).toContain('## 步骤 3 的修复经过');
    expect(text).toContain('U5 的说法');
  });

  it('records that a dirty tree was allowed and which paths', () => {
    const text = renderRecord(data(ran, ['scripts/rollback-check.mjs']));
    expect(text).toContain('--allow-dirty');
    expect(text).toContain('`scripts/rollback-check.mjs`');
  });

  it('warns when the worktrees were not removed', () => {
    const text = renderRecord({ ...data(ran), worktreesRemoved: false });
    expect(text).toContain('工作树没有删干净');
  });

  it('writes nothing the sensitive-pattern scan flags', () => {
    expect(findSensitive(renderRecord(data(ran, ['scripts/rollback-check.mjs'])))).toEqual([]);
  });
});
