import { compareIsoDate, daysBetween, type IsoDate } from '../calendar';
import {
  APPLICATION_LANDING_KEY,
  APPLICATION_SUBMITTED_KEY,
  type Application,
  type ApplicationStep,
  type StatusPeriod,
} from '../contracts';

/**
 * 申请的派生信息（FR2.4、FR3.2、FR4.1、FR4.3、FR5.1、FR5.2）。
 * 全是纯函数，不读系统日期："今天"由调用方传入；不修改传入的数据。
 */

/** 时间线排序：日期从早到晚，同一天按加入顺序（position）。 */
export function sortTimeline(steps: ReadonlyArray<ApplicationStep>): ApplicationStep[] {
  return [...steps].sort((a, b) => compareIsoDate(a.date, b.date) || a.position - b.position);
}

/** 最近一步：按时间线顺序排在最后的那一步；没有步骤时为 null。 */
export function latestStep(app: Pick<Application, 'steps'>): ApplicationStep | null {
  const timeline = sortTimeline(app.steps);
  return timeline[timeline.length - 1] ?? null;
}

/** 预设"提交（AOR）"步骤的日期，按预设标识识别；没有时为 null。 */
export function submittedDate(app: Pick<Application, 'steps'>): IsoDate | null {
  return app.steps.find((step) => step.presetKey === APPLICATION_SUBMITTED_KEY)?.date ?? null;
}

/**
 * 已等待天数：从提交日期到今天（进行中）或结束日期（已结束），纯日期差。
 * 没有提交步骤时为 null（"其他"类型没有预设，所以也是 null）。
 */
export function waitingDays(
  app: Pick<Application, 'steps' | 'status' | 'endDate'>,
  today: IsoDate,
): number | null {
  const submitted = submittedDate(app);
  if (submitted === null) {
    return null;
  }
  const end = app.status === 'ended' && app.endDate !== null ? app.endDate : today;
  return daysBetween(submitted, end);
}

/** 列表顺序：进行中在前；每组内按提交日期从新到旧，没有提交日期的排在组末；其余按创建时间从新到旧。 */
export function sortApplications(apps: ReadonlyArray<Application>): Application[] {
  const rank = (app: Application): number => (app.status === 'in-progress' ? 0 : 1);
  return [...apps].sort((a, b) => {
    const byStatus = rank(a) - rank(b);
    if (byStatus !== 0) {
      return byStatus;
    }
    const dateA = submittedDate(a);
    const dateB = submittedDate(b);
    if (dateA !== null && dateB !== null) {
      const byDate = compareIsoDate(dateB, dateA);
      if (byDate !== 0) {
        return byDate;
      }
    } else if (dateA !== null || dateB !== null) {
      return dateA === null ? 1 : -1;
    }
    return b.createdAt < a.createdAt ? -1 : b.createdAt > a.createdAt ? 1 : 0;
  });
}

/** PR 申请的"登陆"步骤日期；其他类型或没有该步骤时为 null。 */
export function landingDate(app: Pick<Application, 'kind' | 'steps'>): IsoDate | null {
  if (app.kind !== 'pr') {
    return null;
  }
  return app.steps.find((step) => step.presetKey === APPLICATION_LANDING_KEY)?.date ?? null;
}

/**
 * 保存后是否要询问"从这一天起新增一段 PR 身份"（FR5.1、FR5.2）：
 * PR 申请的登陆步骤是新加的或日期变了，并且这个人没有同一天开始的 PR 身份。
 * before 是保存前的申请（新增时为 null），after 是保存后的申请。
 */
export function needsLandingPrompt(
  before: Pick<Application, 'kind' | 'steps'> | null,
  after: Pick<Application, 'kind' | 'steps'>,
  statusPeriods: ReadonlyArray<Pick<StatusPeriod, 'statusType' | 'startDate'>>,
): boolean {
  const landing = landingDate(after);
  if (landing === null) {
    return false;
  }
  if (before !== null && landingDate(before) === landing) {
    return false;
  }
  return !statusPeriods.some(
    (period) => period.statusType === 'permanent-resident' && period.startDate === landing,
  );
}
