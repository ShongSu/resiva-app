/**
 * 入籍的建议天数 = 法定门槛 + 安全余量。余量只影响这句建议，不影响状态，
 * 也不进缓存键，所以改余量不会调用引擎（functional-spec 第 4 节）。
 */
export function suggestedCitizenshipDays(
  counts: { readonly targetDays: number },
  marginDays: number,
): number {
  return counts.targetDays + marginDays;
}
