import type { PlannerPath } from './judge';

/**
 * 性能实测清单（`tech-stack-decisions.md` 第 1 节）：每一行是一个要报告的测量。
 * 第 1 节表里的 25 个编号（NFR6.24 和 NFR6.32 合并为一行）拆成下面的条目；
 * 一个编号有两个目标时（NFR6.10、NFR6.18、NFR6.20、NFR6.29）各占一条。
 */
export type Group = 'single' | 'trips5' | 'family' | 'plan' | 'import' | 'check' | 'apps';

export type EntryKind =
  /** 用中位数和目标比。 */
  | 'time'
  /** 只作参考，不判定（Worker 路径）。 */
  | 'reference'
  /** 只给数值，结论由别的条目算出（NFR6.13）。 */
  | 'info'
  /** 正确性核对，通过或不通过（NFR7.1）。 */
  | 'check';

export interface CatalogEntry {
  readonly key: string;
  readonly id: string;
  readonly part: string;
  readonly unit: string;
  readonly title: string;
  readonly target: string;
  /** 目标的毫秒数；没有时为 null。 */
  readonly targetMs: number | null;
  readonly kind: EntryKind;
  readonly fixture: string;
  readonly group: Group;
  /** 规划相关的项：测量时必须在这条路径上，标记不对记为测量无效。 */
  readonly expectedPath?: PlannerPath;
}

const SINGLE = '单人（1,000 次出行，50 段身份，50 段例外和 50 段排除）';
const TRIPS5 = '出行页基准（5 人，共 1,500 条参与记录）';
const FAMILY = '家庭基准（20 人，每人 1,000 次出行，每人 20 个证件）';
const PLAN = '计划基准（家庭基准加 200 条计划，每条 20 人）';
const IMPORT = '导入基准（20 人，每人 1,000 次出行，加 5,000 行 CSV）';
const FAMILY_BASE = '家庭基准（20 人，没有申请）';
const FAMILY_APPS = '家庭基准加申请（20 人，每人 3 个申请、每个 8 步）';
const APPS_LIMIT = '申请上限（1 人，50 个申请，每个 40 步）';

function entry(
  id: string,
  part: string,
  group: Group,
  fixture: string,
  title: string,
  target: string,
  targetMs: number | null,
  kind: EntryKind = 'time',
  expectedPath?: PlannerPath,
  unit = 'ms',
): CatalogEntry {
  return {
    key: part === '' ? id : `${id}:${part}`,
    id,
    part,
    unit,
    title,
    target,
    targetMs,
    kind,
    fixture,
    group,
    ...(expectedPath ? { expectedPath } : {}),
  };
}

export const CATALOG: ReadonlyArray<CatalogEntry> = [
  entry(
    'NFR6.1',
    '',
    'single',
    SINGLE,
    '改计算日期到第一张结果卡片出现（两条规则的重新计算，上限）',
    '少于 250 ms',
    250,
  ),
  entry(
    'NFR6.2',
    '',
    'family',
    FAMILY,
    '打开总览（数据已在本地）到全部人的结果出现',
    '少于 2 秒',
    2000,
  ),
  entry(
    'NFR7.1',
    '',
    'check',
    FAMILY,
    '完整规模下的计算结果与只含窗口内出行的小规模等价数据一致',
    '一致',
    null,
    'check',
    undefined,
    '—',
  ),
  entry('NFR6.6', '', 'single', SINGLE, '打开人员详情', '少于 1 秒', 1000),
  entry('NFR6.7', '', 'single', SINGLE, '删除预览统计出现', '少于 500 ms', 500),
  entry('NFR6.9', '', 'trips5', TRIPS5, '打开出行页到列表出现', '少于 1 秒', 1000),
  entry(
    'NFR6.10',
    'filter',
    'trips5',
    TRIPS5,
    '改一个筛选条件（从一个人到全部人，1,500 行）到列表更新',
    '少于 300 ms',
    300,
  ),
  entry(
    'NFR6.10',
    'search',
    'trips5',
    TRIPS5,
    '输入一个搜索字符到列表更新（1,500 行）',
    '少于 100 ms',
    100,
  ),
  entry(
    'NFR6.13',
    '',
    'trips5',
    TRIPS5,
    '全部 1,500 行列表出现的时间（分页决定见下面的结论）',
    '见结论',
    null,
    'info',
  ),
  entry(
    'NFR6.14',
    '',
    'family',
    FAMILY,
    '改计算日期到 20 个人的两条规则全部更新',
    '约 800 ms 以内',
    800,
  ),
  entry('NFR6.15', '', 'family', FAMILY, '改计算日期到第一张卡片更新', '少于 1 秒', 1000),
  entry('NFR6.16', '', 'single', SINGLE, '"这是怎么算的"展开"显示全部"', '少于 200 ms', 200),
  entry(
    'NFR6.17',
    '',
    'family',
    FAMILY,
    '证件提醒区域出现（含总览渲染，上限）',
    '少于 100 ms',
    100,
  ),
  entry(
    'NFR6.18',
    'first',
    'plan',
    PLAN,
    '勾选计划或改评估日期（3 个日期，20 人）到第一个人的结果出现',
    '少于 300 ms',
    300,
    'time',
    'main',
  ),
  entry(
    'NFR6.18',
    'all',
    'plan',
    PLAN,
    '勾选计划或改评估日期（3 个日期，20 人）到对比表全部更新',
    '少于 1 秒（1 至 2.5 秒为已知偏离）',
    1000,
    'time',
    'main',
  ),
  entry(
    'NFR6.18',
    'worker-first',
    'plan',
    PLAN,
    '参考：Worker 路径（Worker 未降速），第一个人的结果出现',
    '参考',
    null,
    'reference',
    'worker',
  ),
  entry(
    'NFR6.18',
    'worker-all',
    'plan',
    PLAN,
    '参考：Worker 路径（Worker 未降速），对比表全部更新',
    '参考',
    null,
    'reference',
    'worker',
  ),
  entry(
    'NFR6.19',
    '',
    'single',
    SINGLE,
    '一个人两条规则的最早达标日期（搜满五年）加最晚返回日期（对比表全部出现）',
    '合计少于 2 秒',
    2000,
    'time',
    'main',
  ),
  entry(
    'NFR6.20',
    'longtask',
    'plan',
    PLAN,
    '搜索期间主线程上最长的长任务',
    '不超过 50 ms',
    50,
    'time',
    'main',
  ),
  entry(
    'NFR6.20',
    'response',
    'plan',
    PLAN,
    '搜索期间点击勾选框的反应（事件耗时）',
    '200 ms 内',
    200,
    'time',
    'main',
  ),
  entry('NFR6.22', '', 'plan', PLAN, '"计划"标签首屏渲染', '少于 1 秒', 1000),
  entry('NFR6.27', '', 'family', FAMILY, '导出完整备份，从确认到完成', '少于 2 秒', 2000),
  entry('NFR6.28', '', 'family', FAMILY, '恢复，从选好文件到预览出现', '少于 3 秒', 3000),
  entry(
    'NFR6.29',
    'restore',
    'family',
    FAMILY,
    '恢复的写入事务（从确认到完成）',
    '少于 4 秒',
    4000,
  ),
  entry(
    'NFR6.29',
    'reset',
    'family',
    FAMILY,
    '重置的写入事务（从确认到回到引导）',
    '少于 4 秒',
    4000,
  ),
  entry('NFR6.30', '', 'family', FAMILY, '全家 CSV 导出，从点击到完成', '少于 1 秒', 1000),
  entry('NFR6.31', '', 'single', SINGLE, '打开报告页到报告预览出现', '少于 1.5 秒', 1500),
  entry('NFR6.23', '', 'import', IMPORT, '选好文件到导入预览出现', '少于 2 秒', 2000),
  entry(
    'NFR6.24',
    '',
    'import',
    IMPORT,
    '5,000 行导入的写入事务（含导入前恢复点；NFR6.24 和 NFR6.32）',
    '少于 4 秒',
    4000,
  ),
  entry(
    'NFR8.1',
    'base',
    'apps',
    FAMILY_BASE,
    '申请对比：没有申请时打开总览到全部结果出现（同一次运行的基线）',
    '基线，不判定',
    null,
    'info',
  ),
  entry(
    'NFR8.1',
    'apps',
    'apps',
    FAMILY_APPS,
    '申请对比：有申请时打开总览到全部结果出现',
    '不超过基线的 1.2 倍，且多出不超过 150 ms',
    null,
  ),
  entry('NFR8.2', '', 'apps', APPS_LIMIT, '打开人员详情到 50 个申请都出现', '少于 1 秒', 1000),
  entry('NFR6.25', '', 'single', SINGLE, '日历换月到网格更新', '少于 200 ms', 200),
  entry(
    'NFR6.26',
    '',
    'import',
    IMPORT,
    '导入预览展开一块（"显示全部"，5,000 行错误）',
    '少于 500 ms',
    500,
  ),
];

export function entryOf(key: string): CatalogEntry {
  const found = CATALOG.find((item) => item.key === key);
  if (!found) throw new Error(`PERF_UNKNOWN_ENTRY: ${key}`);
  return found;
}

/** 本次要跑的编号（`PERF_ONLY`，逗号分隔，按编号或带部分的键匹配）；空表示全部。 */
export function selectedKeys(only: string | undefined): ReadonlySet<string> {
  const wanted = (only ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
  const matches = CATALOG.filter(
    (item) => wanted.length === 0 || wanted.includes(item.id) || wanted.includes(item.key),
  );
  if (wanted.length > 0 && matches.length === 0) {
    throw new Error(`PERF_ONLY matches nothing: ${wanted.join(',')}`);
  }
  return new Set(matches.map((item) => item.key));
}
