import type { EvaluationStatus } from '../contracts';

/**
 * 状态判断（functional-spec 第 3 节第 4、5 步，PR 和入籍共用）。
 * 单位由调用方决定（PR 用天，入籍用半天），所有数字必须是同一单位。
 * 前面的步骤（缺少 PR 区间、不适用、复杂情况）由各规则自己先处理。
 */
export interface DecideInput {
  /** 已确认的数量。 */
  readonly confirmed: number;
  /** 未知日子是否存在（只用于区分 met 和 met-with-unconfirmed）。 */
  readonly hasUnknown: boolean;
  /** 目标数量。 */
  readonly target: number;
  /** 最好情况：所有未知日子都变成已确认后的数量。 */
  readonly bestCase: number;
  /** PR 首五年内才有：评估日到首五年截止日的数量（假设今后一直在加拿大）。 */
  readonly remaining?: number;
}

export function decide(input: DecideInput): EvaluationStatus {
  const { confirmed, hasUnknown, target, bestCase, remaining } = input;
  if (confirmed >= target) {
    return hasUnknown ? 'met-with-unconfirmed' : 'met';
  }
  if (remaining === undefined) {
    return bestCase >= target ? 'needs-review' : 'below-target';
  }
  // 首五年内：先看"已确认 + 剩余"。未知日子只会增加，不改变 achievable 的结论。
  if (confirmed + remaining >= target) return 'first-five-years-achievable';
  if (bestCase + remaining >= target) return 'needs-review';
  return 'first-five-years-at-risk';
}
