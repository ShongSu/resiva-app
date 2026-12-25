/**
 * 性能标记（security-design 10）：只写固定名称，`detail` 只能是固定的短词，不含个人数据；
 * 没有 `performance.mark` 的环境里什么都不做，也不发任何网络请求。
 */
export const PERF_MARKS = {
  overviewReady: 'resiva:overview-ready',
  tripsListReady: 'resiva:trips-list-ready',
  personDetailReady: 'resiva:person-detail-ready',
  compareFirstPerson: 'resiva:compare-first-person',
  compareDone: 'resiva:compare-done',
  plannerPath: 'resiva:planner-path',
  importPreviewReady: 'resiva:import-preview-ready',
  restorePreviewReady: 'resiva:restore-preview-ready',
  reportPreviewReady: 'resiva:report-preview-ready',
  calendarGridUpdated: 'resiva:calendar-grid-updated',
} as const;

export type PerfMarkName = (typeof PERF_MARKS)[keyof typeof PERF_MARKS];

/** 规划路径标记的取值。 */
export type PlannerPath = 'main' | 'worker';

export function mark(name: PerfMarkName, detail?: PlannerPath): void {
  try {
    if (typeof performance === 'undefined' || typeof performance.mark !== 'function') return;
    if (detail === undefined) performance.mark(name);
    else performance.mark(name, { detail });
  } catch {
    // 标记失败不影响功能。
  }
}
