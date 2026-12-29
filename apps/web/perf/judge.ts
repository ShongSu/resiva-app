/**
 * 性能实测的判定（`tech-stack-decisions.md` 第 1 节）：纯函数，没有浏览器和文件依赖，
 * 由 `scripts/test/perfJudge.test.ts` 测试。
 */

export type Verdict =
  | 'pass' // 达到目标
  | 'known-deviation' // 已知偏离：写进发布说明，由产品负责人决定
  | 'fail' // 需要优化：在 U8 内优化后重测
  | 'invalid' // 测量无效：路径标记不对，修脚本后重测
  | 'reference' // 只作参考，不判定
  | 'info' // 只给出数值或结论，没有目标
  | 'check-pass' // 正确性核对通过
  | 'check-fail'
  | 'unmeasured'; // 没有测出来（或本次没有运行）

export type PlannerPath = 'main' | 'worker';

/** 超出目标多少比例以内记为已知偏离（含）；达到或超过这个比例要优化。 */
export const DEVIATION_LIMIT = 0.2;

/** U5 对比的三档（NFR6.18）：1 秒通过，1 至 2.5 秒且第一个人 300 ms 内出现为已知偏离，超过 2.5 秒不通过。 */
export const U5_PASS_MS = 1000;
export const U5_FALLBACK_MS = 2500;
export const U5_FIRST_PERSON_MS = 300;

export function median(values: ReadonlyArray<number>): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const low = sorted[middle - 1] as number;
  const high = sorted[middle] as number;
  return sorted.length % 2 === 1 ? high : (low + high) / 2;
}

/** 超出目标的比例（达到目标时为 0）。 */
export function excessRatio(value: number, target: number): number {
  return value <= target ? 0 : (value - target) / target;
}

/** 一般项：达到为通过，超出不到 20% 为已知偏离，20% 及以上要优化。 */
export function judgeAgainstTarget(median_: number | null, target: number): Verdict {
  if (median_ === null) return 'unmeasured';
  const ratio = excessRatio(median_, target);
  if (ratio === 0) return 'pass';
  return ratio < DEVIATION_LIMIT ? 'known-deviation' : 'fail';
}

/** U5 对比的"全部更新"：按三档判定，需要第一个人的中位数。 */
export function judgeU5All(allMedian: number | null, firstPersonMedian: number | null): Verdict {
  if (allMedian === null) return 'unmeasured';
  if (allMedian <= U5_PASS_MS) return 'pass';
  if (allMedian > U5_FALLBACK_MS) return 'fail';
  if (firstPersonMedian !== null && firstPersonMedian <= U5_FIRST_PERSON_MS) {
    return 'known-deviation';
  }
  return 'fail';
}

/** NFR8.1：有申请的中位数最多是无申请的 1.2 倍，且多出的部分不超过 150 ms。 */
export const OVERHEAD_MAX_RATIO = 1.2;
export const OVERHEAD_MAX_EXTRA_MS = 150;

/** NFR8.1 的判定：两个条件都满足为通过，否则不通过（要求没有"已知偏离"一档）。 */
export function judgeOverhead(withApps: number | null, baseline: number | null): Verdict {
  if (withApps === null || baseline === null) return 'unmeasured';
  const withinRatio = withApps <= baseline * OVERHEAD_MAX_RATIO;
  const withinExtra = withApps - baseline <= OVERHEAD_MAX_EXTRA_MS;
  return withinRatio && withinExtra ? 'pass' : 'fail';
}

/** 样本的路径标记是否都是期望的路径；任何一个不对，整项记为测量无效。 */
export function pathsValid(
  expected: PlannerPath,
  observed: ReadonlyArray<PlannerPath | null>,
): boolean {
  return observed.length > 0 && observed.every((path) => path === expected);
}

/** 备注里的"超出 20% 以上"标记。 */
export function exceedsDeviationLimit(median_: number | null, target: number | null): boolean {
  return median_ !== null && target !== null && excessRatio(median_, target) >= DEVIATION_LIMIT;
}

export interface PaginationInputs {
  /** NFR6.9：出行页打开到列表出现的判定。 */
  readonly open: Verdict;
  /** NFR6.10：筛选和搜索的判定（两部分）。 */
  readonly filter: Verdict;
  readonly search: Verdict;
  /** NFR6.22：计划标签首屏渲染的判定。 */
  readonly plannedTab: Verdict;
}

/**
 * NFR6.13 的决定：NFR6.9 或 NFR6.10 在 1,500 条参与记录下没达到目标时，要给出行列表加分页或虚拟滚动；
 * NFR6.22 沿用同一个决定。没有测出来的项不能当作通过。
 */
export function paginationDecision(inputs: PaginationInputs): { needed: boolean; text: string } {
  const listRelated = [inputs.open, inputs.filter, inputs.search];
  const unmeasured = [...listRelated, inputs.plannedTab].some(
    (verdict) => verdict === 'unmeasured' || verdict === 'invalid',
  );
  if (listRelated.some((verdict) => verdict === 'known-deviation' || verdict === 'fail')) {
    return {
      needed: true,
      text: '出行页在 1,500 条参与记录下没有全部达到目标：按 NFR6.13 给出行列表加分页或虚拟滚动后重测，计划标签沿用同一个决定。',
    };
  }
  if (unmeasured) {
    return {
      needed: false,
      text: '出行页或计划标签的项没有测出来，本次不能给出 NFR6.13 的结论。',
    };
  }
  if (inputs.plannedTab === 'known-deviation' || inputs.plannedTab === 'fail') {
    return {
      needed: true,
      text: '出行页达到目标，但计划标签首屏没有达到：按 NFR6.13 的同一个决定，给计划列表加分页或虚拟滚动后重测。',
    };
  }
  return {
    needed: false,
    text: '出行页在 1,500 条参与记录下达到 NFR6.9 和 NFR6.10 的目标，不需要分页或虚拟滚动；计划标签首屏也达到目标。',
  };
}
