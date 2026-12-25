import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CITIZENSHIP_RULE_ID } from '../src/contracts';
import { PR_RULE_ID, listRuleDefinitions } from '../src/engine/rules';

// 规则核实清单与 rules.ts 的一致性检查（NFR13.9）。
// 不能只改代码不填清单，也不能在清单填了"不一致"之后还标 verified。

interface RuleLike {
  ruleId: string;
  boundaryStatus: string;
  reviewedOn: string;
  sourceLinks: readonly string[];
}

const SHORT_NAME: Record<string, string> = {
  [PR_RULE_ID]: 'PR',
  [CITIZENSHIP_RULE_ID]: '入籍',
};
const RULE_COLUMN_VALUES = ['PR', '入籍', '两者'];
const STATUS_VALUES = ['通过', '不通过', '待核实'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** 取出以 headerPrefix 开头的表格的数据行（跳过表头和分隔行），每行是去掉首尾空白的单元格。 */
function parseTable(markdown: string, headerPrefix: string): string[][] {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => line.startsWith(headerPrefix));
  if (start < 0) return [];
  const rows: string[][] = [];
  for (let i = start + 2; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (!line.startsWith('|')) break;
    rows.push(
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
  }
  return rows;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));
}

/** 返回全部不一致之处；空数组表示一致。 */
function verify(markdown: string, rules: RuleLike[]): string[] {
  const problems: string[] = [];
  const vRows = parseTable(markdown, '| 编号 | 规则 |');
  const stateRows = parseTable(markdown, '| 规则 id |');

  for (const row of vRows) {
    if (!RULE_COLUMN_VALUES.includes(row[1] ?? '')) {
      problems.push(`${row[0]}: 规则列取值不合法 "${row[1]}"`);
    }
  }

  const stateIds = stateRows.map((row) => row[0] ?? '');
  if (
    !sameSet(
      stateIds,
      rules.map((rule) => rule.ruleId),
    )
  ) {
    problems.push(`规则状态表的 id 与 listRuleDefinitions 不同: ${stateIds.join(',')}`);
  }

  for (const rule of rules) {
    const row = stateRows.find((candidate) => candidate[0] === rule.ruleId);
    if (!row) continue;
    const [, status = '', reviewer = '', date = '', urls = '', nextDate = ''] = row;
    const label = rule.ruleId;

    if (
      !sameSet(
        urls.split('<br>').map((url) => url.trim()),
        rule.sourceLinks,
      )
    ) {
      problems.push(`${label}: 来源网址与 sourceLinks 不同`);
    }
    if (!STATUS_VALUES.includes(status)) {
      problems.push(`${label}: 状态不合法 "${status}"`);
      continue;
    }

    if (status !== '通过') {
      if (rule.boundaryStatus !== 'pending') {
        problems.push(`${label}: 状态为${status}，boundaryStatus 必须是 pending`);
      }
      continue;
    }

    if (rule.boundaryStatus !== 'verified')
      problems.push(`${label}: 通过时 boundaryStatus 必须是 verified`);
    if (reviewer !== '产品负责人') problems.push(`${label}: 核对人必须写角色"产品负责人"`);
    if (!isValidDate(date)) problems.push(`${label}: 核对日期不是有效的 YYYY-MM-DD`);
    if (!isValidDate(nextDate) || nextDate <= date)
      problems.push(`${label}: 下次核对日期必须晚于核对日期`);
    if (rule.reviewedOn !== date) problems.push(`${label}: reviewedOn 与状态表的核对日期不同`);

    const short = SHORT_NAME[rule.ruleId];
    let latest = '';
    for (const v of vRows) {
      if (v[1] !== short && v[1] !== '两者') continue;
      const result = v[v.length - 2] ?? '';
      const vDate = v[v.length - 1] ?? '';
      if (result !== '一致' && result !== '官方未说明')
        problems.push(`${label}: ${v[0]} 核对结果是"${result}"`);
      if (!isValidDate(vDate)) problems.push(`${label}: ${v[0]} 核对日期无效`);
      else if (vDate > latest) latest = vDate;
    }
    if (latest && date < latest) problems.push(`${label}: 核对日期早于 V 表中最晚的核对日期`);
  }
  return problems;
}

const markdownPath = join(__dirname, '..', '..', '..', 'docs', 'rules', 'rules-verification.md');
const realMarkdown = readFileSync(markdownPath, 'utf8');
const realRules = listRuleDefinitions();

const FAKE_URL = 'https://example.test/a';
function fakeRules(boundaryStatus: string, reviewedOn = '2027-01-10'): RuleLike[] {
  return [
    { ruleId: PR_RULE_ID, boundaryStatus, reviewedOn, sourceLinks: [FAKE_URL] },
    { ruleId: CITIZENSHIP_RULE_ID, boundaryStatus, reviewedOn, sourceLinks: [FAKE_URL] },
  ];
}
function fakeMarkdown(options: {
  status?: string;
  result?: string;
  vDate?: string;
  stateDate?: string;
  next?: string;
  ruleColumn?: string;
  reviewer?: string;
}): string {
  const {
    status = '通过',
    result = '一致',
    vDate = '2027-01-05',
    stateDate = '2027-01-10',
    next = '2027-07-10',
    ruleColumn = '两者',
    reviewer = '产品负责人',
  } = options;
  return [
    '| 编号 | 规则 | 边界规则 | 当前口径 | 测试编号 | 官方来源 | 核对结果 | 核对日期 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    `| V1 | ${ruleColumn} | x | y | G1 | S1 | ${result} | ${vDate} |`,
    '',
    '| 规则 id | 状态 | 核对人 | 核对日期 | 来源网址 | 下次核对日期 |',
    '| --- | --- | --- | --- | --- | --- |',
    `| ${PR_RULE_ID} | ${status} | ${reviewer} | ${stateDate} | ${FAKE_URL} | ${next} |`,
    `| ${CITIZENSHIP_RULE_ID} | ${status} | ${reviewer} | ${stateDate} | ${FAKE_URL} | ${next} |`,
    '',
  ].join('\n');
}

describe('docs/rules/rules-verification.md 与规则定义一致', () => {
  it('仓库里的清单与 rules.ts 一致（当前两条规则都待核实）', () => {
    expect(verify(realMarkdown, realRules)).toEqual([]);
    expect(realRules.map((rule) => rule.boundaryStatus)).toEqual(['pending', 'pending']);
  });

  it('规则状态表的 id 集合和来源网址集合等于 listRuleDefinitions', () => {
    const rows = parseTable(realMarkdown, '| 规则 id |');
    expect(rows.map((row) => row[0]).sort()).toEqual(realRules.map((rule) => rule.ruleId).sort());
    for (const rule of realRules) {
      const row = rows.find((candidate) => candidate[0] === rule.ruleId);
      expect((row?.[4] ?? '').split('<br>').sort()).toEqual([...rule.sourceLinks].sort());
    }
  });

  it('V1 至 V16 都有合法的"规则"取值，核对结果和日期留空', () => {
    const rows = parseTable(realMarkdown, '| 编号 | 规则 |');
    expect(rows.map((row) => row[0])).toEqual(Array.from({ length: 16 }, (_, i) => `V${i + 1}`));
    for (const row of rows) {
      expect(RULE_COLUMN_VALUES).toContain(row[1]);
      expect(row[row.length - 1]).toBe('');
      expect(row[row.length - 2]).toBe('');
    }
  });

  it('全部条件满足时，通过 + verified 没有问题', () => {
    expect(verify(fakeMarkdown({}), fakeRules('verified'))).toEqual([]);
  });

  it('只改代码不填清单：状态待核实却标 verified 会报错', () => {
    const problems = verify(fakeMarkdown({ status: '待核实' }), fakeRules('verified'));
    expect(problems.length).toBe(2);
    expect(problems[0]).toContain('必须是 pending');
  });

  it('填了"不一致"还标 verified 会报错', () => {
    const problems = verify(fakeMarkdown({ result: '不一致（差一天）' }), fakeRules('verified'));
    expect(problems.some((p) => p.includes('核对结果'))).toBe(true);
  });

  it('通过但 boundaryStatus 仍是 pending 会报错', () => {
    const problems = verify(fakeMarkdown({}), fakeRules('pending'));
    expect(problems.some((p) => p.includes('必须是 verified'))).toBe(true);
  });

  it('日期条件：状态日期早于 V 表日期、下次核对不晚于核对日期、reviewedOn 不同都会报错', () => {
    expect(
      verify(fakeMarkdown({ vDate: '2027-02-01' }), fakeRules('verified')).some((p) =>
        p.includes('早于'),
      ),
    ).toBe(true);
    expect(
      verify(fakeMarkdown({ next: '2027-01-10' }), fakeRules('verified')).some((p) =>
        p.includes('下次核对日期'),
      ),
    ).toBe(true);
    expect(
      verify(fakeMarkdown({}), fakeRules('verified', '2027-01-11')).some((p) =>
        p.includes('reviewedOn'),
      ),
    ).toBe(true);
    expect(
      verify(fakeMarkdown({ vDate: '2027-13-40' }), fakeRules('verified')).some((p) =>
        p.includes('核对日期无效'),
      ),
    ).toBe(true);
  });

  it('"规则"列取值不合法、核对人写了姓名、id 或来源网址不符都会报错', () => {
    expect(
      verify(fakeMarkdown({ ruleColumn: '全部' }), fakeRules('verified')).some((p) =>
        p.includes('规则列'),
      ),
    ).toBe(true);
    expect(
      verify(fakeMarkdown({ reviewer: '某人' }), fakeRules('verified')).some((p) =>
        p.includes('核对人'),
      ),
    ).toBe(true);
    const wrongIds = fakeRules('verified').slice(0, 1);
    expect(verify(fakeMarkdown({}), wrongIds).some((p) => p.includes('id 与'))).toBe(true);
    const wrongLinks = fakeRules('verified').map((rule) => ({
      ...rule,
      sourceLinks: ['https://example.test/b'],
    }));
    expect(verify(fakeMarkdown({}), wrongLinks).some((p) => p.includes('sourceLinks'))).toBe(true);
  });

  it('状态值不合法会报错', () => {
    expect(
      verify(fakeMarkdown({ status: '完成' }), fakeRules('pending')).some((p) =>
        p.includes('状态不合法'),
      ),
    ).toBe(true);
  });
});
