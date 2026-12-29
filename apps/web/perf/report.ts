import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createRequire } from 'node:module';
import type { Reporter } from '@playwright/test/reporter';
import { CATALOG, type CatalogEntry } from './catalog';
import {
  exceedsDeviationLimit,
  judgeAgainstTarget,
  judgeOverhead,
  judgeU5All,
  median,
  paginationDecision,
  pathsValid,
  type Verdict,
} from './judge';
import { RELEASE_REPORT_FILE, SMOKE_REPORT_FILE } from './paths';
import { loadResults, type RawResult, type RunMeta } from './results';

const VERDICT_LABEL: Record<Verdict, string> = {
  pass: '达到',
  'known-deviation': '已知偏离',
  fail: '需要优化',
  invalid: '测量无效',
  reference: '参考',
  info: '—',
  'check-pass': '一致',
  'check-fail': '不一致',
  unmeasured: '没有测出来',
};

export interface ReportRow {
  readonly entry: CatalogEntry;
  readonly raw: RawResult | undefined;
  readonly median: number | null;
  readonly verdict: Verdict;
}

function rawOf(results: ReadonlyArray<RawResult>, key: string): RawResult | undefined {
  return results.find((item) => item.key === key);
}

export function medianOf(raw: RawResult | undefined): number | null {
  return raw && !raw.error ? median(raw.samples) : null;
}

/** 按目录和判定规则给每一项算出中位数和结论。 */
export function buildRows(results: ReadonlyArray<RawResult>): ReportRow[] {
  return CATALOG.map((entry) => {
    const raw = rawOf(results, entry.key);
    const med = medianOf(raw);
    let verdict: Verdict;
    if (!raw || raw.error) verdict = 'unmeasured';
    else if (entry.kind === 'check') verdict = raw.check?.ok ? 'check-pass' : 'check-fail';
    else if (entry.expectedPath && !pathsValid(entry.expectedPath, raw.paths)) verdict = 'invalid';
    else if (entry.kind === 'reference') verdict = 'reference';
    else if (entry.kind === 'info') verdict = 'info';
    else if (entry.key === 'NFR8.1:apps') {
      verdict = judgeOverhead(med, medianOf(rawOf(results, 'NFR8.1:base')));
    } else if (entry.key === 'NFR6.18:all') {
      verdict = judgeU5All(med, medianOf(rawOf(results, 'NFR6.18:first')));
    } else verdict = judgeAgainstTarget(med, entry.targetMs ?? Number.POSITIVE_INFINITY);
    return { entry, raw, median: med, verdict };
  });
}

function verdictOfKey(rows: ReadonlyArray<ReportRow>, key: string): Verdict {
  return rows.find((row) => row.entry.key === key)?.verdict ?? 'unmeasured';
}

/** NFR6.13 的结论，由 NFR6.9、NFR6.10、NFR6.22 的判定算出。 */
export function paginationConclusion(rows: ReadonlyArray<ReportRow>): string {
  return paginationDecision({
    open: verdictOfKey(rows, 'NFR6.9'),
    filter: verdictOfKey(rows, 'NFR6.10:filter'),
    search: verdictOfKey(rows, 'NFR6.10:search'),
    plannedTab: verdictOfKey(rows, 'NFR6.22'),
  }).text;
}

function ms(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)} ms`;
}

function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function noteOf(row: ReportRow): string {
  const parts: string[] = [];
  if (!row.raw) parts.push('本次没有运行');
  else {
    if (row.raw.error) parts.push(`没有测出来：${row.raw.error}`);
    if (row.raw.check) parts.push(row.raw.check.detail);
    if (row.raw.note) parts.push(row.raw.note);
    if (row.raw.samples.length > 0 && row.entry.kind !== 'check') {
      parts.push(`样本：${row.raw.samples.map((value) => Math.round(value)).join('、')}`);
    }
    if (row.entry.expectedPath) {
      parts.push(`路径：${row.entry.expectedPath === 'main' ? '主线程退回' : 'Worker'}`);
      if (row.verdict === 'invalid') {
        parts.push(`路径标记不符（读到 ${row.raw.paths.map((path) => path ?? '无').join('、')}）`);
      }
    }
  }
  if (
    row.verdict !== 'reference' &&
    exceedsDeviationLimit(row.median, row.entry.targetMs) &&
    row.entry.key !== 'NFR6.18:all'
  ) {
    parts.push('超出目标 20% 及以上');
  }
  return parts.join('；');
}

function playwrightVersion(): string {
  try {
    const require = createRequire(import.meta.url);
    return (require('@playwright/test/package.json') as { version: string }).version;
  } catch {
    return '未知';
  }
}

/** 渲染 Markdown 报告。只写相对路径、浏览器名称和版本，不写机器名和用户目录。 */
export function renderReport(results: ReadonlyArray<RawResult>, meta: RunMeta): string {
  const rows = buildRows(results);
  const smoke = meta.smoke === true;
  const lines: string[] = ['# 性能实测报告（NFR6.33）', ''];
  if (smoke) {
    lines.push(
      '> **快速运行（smoke），不是发布前的实测。** 重复次数或测量范围少于完整运行，数值只用来证明脚本能跑，不作判定依据。',
      '',
    );
  }
  lines.push(
    '## 测量环境',
    '',
    `- 浏览器：${meta.browserName ?? '未知'} ${meta.browserVersion ?? ''}（Playwright ${playwrightVersion()}）`,
    '- 构建：本地生产构建，`vite preview`，不注册 Service Worker',
    '- CPU 降速：4 倍（`Emulation.setCPUThrottlingRate`，只作用在页面主线程）',
    `- 重复次数：${meta.repeats ?? '未知'}，取中位数`,
    '- 设备日期：运行当天（夹具的日期都相对这一天生成，不固定设备时钟，以免改变 `performance.now()`）',
    `- 范围：${meta.only ? `只运行 ${meta.only}` : '全部项'}`,
    '- 规划路径：判定项删除 `window.Worker`，走主线程退回路径（4 倍降速）；Worker 路径只作参考（Worker 未降速）',
    '- 夹具：`packages/test-fixtures` 的规模夹具生成的备份文件，通过设置页的恢复流程导入；虚构人物，日期平移到最后一次出行落在运行当天之前 20 天',
    '',
    '## 结果',
    '',
    '| 编号 | 内容 | 夹具 | 目标 | 实测中位数 | 是否达到 | 备注 |',
    '|---|---|---|---|---|---|---|',
  );
  for (const row of rows) {
    const label = row.entry.part === '' ? row.entry.id : `${row.entry.id}（${row.entry.part}）`;
    lines.push(
      `| ${cell(label)} | ${cell(row.entry.title)} | ${cell(row.entry.fixture)} | ${cell(row.entry.target)} | ${
        row.entry.kind === 'check' ? '—' : ms(row.median)
      } | ${VERDICT_LABEL[row.verdict]} | ${cell(noteOf(row))} |`,
    );
  }

  const count = (verdict: Verdict) => rows.filter((row) => row.verdict === verdict).length;
  lines.push(
    '',
    '## 自检',
    '',
    `- 4 倍降速：同一段固定计算降速后耗时是不降速的 ${meta.selfcheckThrottleRatio ?? '—'} 倍（要求至少 2 倍）`,
    `- 删掉 \`window.Worker\`：规划路径标记 ${meta.selfcheckPathWithoutWorker ?? '—'}（要求 main）`,
    `- 保留 \`window.Worker\`：规划路径标记 ${meta.selfcheckPathWithWorker ?? '—'}（要求 worker）`,
    '',
    '## 汇总',
    '',
    `- 达到：${count('pass')}；已知偏离：${count('known-deviation')}；需要优化：${count('fail')}；测量无效：${count('invalid')}；没有测出来或没有运行：${count('unmeasured')}`,
    `- 正确性核对：一致 ${count('check-pass')}，不一致 ${count('check-fail')}；参考项：${count('reference')}`,
    '',
    '## NFR6.13：出行列表是否需要分页或虚拟滚动',
    '',
    paginationConclusion(rows),
    '',
    '## U5 对比的三档判定（NFR6.18）',
    '',
    '- 1 秒内全部更新为通过。',
    '- 1 至 2.5 秒，且第一个人 300 ms 内出现：已知偏离，写进发布说明，由产品负责人决定是否接受。',
    '- 超过 2.5 秒：不通过，优化后重测。',
    '',
    '## 判定规则',
    '',
    '- 一般项：达到目标为"达到"；超出目标不到 20% 为"已知偏离"，写进发布说明，由产品负责人决定；超出 20% 及以上为"需要优化"。',
    '- 规划相关项：每个样本读 `resiva:planner-path` 标记，不是期望的路径时整项记为"测量无效"，不记为通过。',
    '- 没有测出来的项不记为通过。',
    '',
    '## 测量方式与限制',
    '',
    '- 计时从用户操作的事件（点击、输入、选文件）开始，到应用打的 `performance.mark` 标记或页面里的目标元素出现为止；测的是内容更新到页面里，不含浏览器绘制。',
    '- 页面加载类的项（NFR6.2）从导航开始计时，含脚本加载和打开本地数据库。',
    '- 重复测量的评估日期每次不同，避免命中计算缓存。',
    '- NFR6.1 的页面操作同时重新计算 PR 和入籍两条规则，所以是单条规则耗时的上限。',
    '- NFR6.17 的证件提醒区域和总览结果在同一个页面里同时渲染，所以含总览渲染的时间，是上限。',
    '- 夹具里的出行互不重叠、平均每次约 3 天，1,000 次出行约覆盖 8 年。',
    '',
  );
  return lines.join('\n');
}

/** Playwright 自定义报告器：运行结束后读 `.tmp/perf/results.json`，写 Markdown 报告。 */
export default class PerfReporter implements Reporter {
  onEnd(): void {
    const { results, meta } = loadResults();
    const smoke = process.env['PERF_SMOKE'] === '1' || meta.smoke === true;
    const file = smoke ? SMOKE_REPORT_FILE : RELEASE_REPORT_FILE;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, renderReport(results, { ...meta, smoke }));
    process.stdout.write(
      `perf: wrote ${smoke ? '.tmp/perf/performance-smoke.md' : 'docs/release/performance.md'}\n`,
    );
  }

  printsToStdio(): boolean {
    return false;
  }
}
