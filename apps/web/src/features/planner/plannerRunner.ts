import {
  PlanScenarioInputSchema,
  missingInfoForCell,
  planScenario,
  preparePlan,
  type Id,
  type IsoDate,
  type MissingInfo,
  type PersonFactsSnapshot,
  type PersonPlanResult,
  type PlannedParticipationInput,
  type RuleId,
} from '@resiva/domain';

/**
 * 规划执行器（performance-design 3、4）：逐人调用 `planScenario`，每人结果回调一次。
 * Worker 和主线程退回路径共用这一份代码，所以两条路径的结果相同。
 * 不读系统时间，不访问存储；输入都由调用方（规划提供者）读好后传入。
 */

/** 一个人的规划输入：这个人的快照和所选计划里他的参与记录。 */
export interface PlanPersonRequest {
  readonly snapshot: PersonFactsSnapshot;
  readonly planned: ReadonlyArray<PlannedParticipationInput>;
}

/** 一次规划请求；请求号由提供者递增，界面只接受最新的。 */
export interface PlanRequest {
  readonly requestId: number;
  readonly people: ReadonlyArray<PlanPersonRequest>;
  readonly knownThrough: IsoDate;
  readonly evaluationDates: ReadonlyArray<IsoDate>;
  /** 勾选了几条计划（所有人合计）。 */
  readonly selectedPlanCount: number;
}

/** Worker 发给主线程的消息。错误消息不带正文，只有请求号（security-design 6）。 */
export type PlannerMessage =
  | { readonly type: 'person'; readonly requestId: number; readonly result: PersonPlanResult }
  | { readonly type: 'done'; readonly requestId: number }
  | { readonly type: 'error'; readonly requestId: number };

export interface RunOptions {
  /** 每个人的结果、完成和失败都经这里发出。 */
  readonly emit: (message: PlannerMessage) => void;
  /** 请求是否仍是最新的；作废后停止，不再发消息。缺省总是最新。 */
  readonly isCurrent?: () => boolean;
  /** 主线程模式：每算完一个人用 `setTimeout(0)` 让出一次，再检查请求号。 */
  readonly yieldBetweenPeople?: boolean;
}

const yieldToEventLoop = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

/** 逐人计算；失败（输入没通过校验或抛错）发一条 `error` 后停止。 */
export async function runPlanRequest(request: PlanRequest, options: RunOptions): Promise<void> {
  const { emit, isCurrent = () => true, yieldBetweenPeople = false } = options;
  const { requestId } = request;
  for (const person of request.people) {
    if (!isCurrent()) return;
    try {
      const result = planScenario({
        snapshot: person.snapshot,
        planned: [...person.planned],
        knownThrough: request.knownThrough,
        evaluationDates: [...request.evaluationDates],
        selectedPlanCount: request.selectedPlanCount,
      });
      if (!result.ok) {
        emit({ type: 'error', requestId });
        return;
      }
      emit({ type: 'person', requestId, result: result.value });
    } catch {
      emit({ type: 'error', requestId });
      return;
    }
    if (yieldBetweenPeople) {
      await yieldToEventLoop();
      if (!isCurrent()) return;
    }
  }
  if (isCurrent()) emit({ type: 'done', requestId });
}

export interface MissingInfoRequest {
  readonly person: PlanPersonRequest;
  readonly knownThrough: IsoDate;
  readonly evaluationDates: ReadonlyArray<IsoDate>;
  readonly selectedPlanCount: number;
  readonly ruleId: RuleId;
  readonly column: 'baseline' | 'plan';
  readonly evaluationDate: IsoDate;
}

/**
 * 某一格的缺失信息：只在用户展开这一格时才算，并且只对这一格做一次完整计算
 * （对比和搜索本身只返回状态和数量）。输入没通过校验时返回 null。
 */
export function computeMissingInfo(request: MissingInfoRequest): MissingInfo[] | null {
  const parsed = PlanScenarioInputSchema.safeParse({
    snapshot: request.person.snapshot,
    planned: [...request.person.planned],
    knownThrough: request.knownThrough,
    evaluationDates: [...request.evaluationDates],
    selectedPlanCount: request.selectedPlanCount,
  });
  if (!parsed.success) return null;
  const context = preparePlan(parsed.data);
  return missingInfoForCell(context, request.ruleId, request.column, request.evaluationDate);
}

/** 把所选计划的参与记录按人分组，保持第一次出现的顺序（输出顺序确定）。 */
export function groupByPerson(
  participations: ReadonlyArray<PlannedParticipationInput & { readonly profileId: Id }>,
): Map<Id, PlannedParticipationInput[]> {
  const groups = new Map<Id, PlannedParticipationInput[]>();
  for (const participation of participations) {
    const group = groups.get(participation.profileId);
    if (group) group.push(participation);
    else groups.set(participation.profileId, [participation]);
  }
  return groups;
}
