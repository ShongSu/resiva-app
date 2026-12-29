import * as React from 'react';
import {
  addDays,
  type DataChangeBus,
  type HouseholdFactsRepository,
  type Id,
  type IsoDate,
  type MissingInfo,
  type PersonPlanResult,
  type PlannedTripWithParticipations,
  type PlannerRepository,
  type RuleId,
} from '@resiva/domain';
import { logErrorCode } from '../../lib/logErrorCode';
import { mark, PERF_MARKS } from '../../lib/perfMarks';
import { useToday } from '../../lib/useToday';
import {
  computeMissingInfo,
  groupByPerson,
  runPlanRequest,
  type PlanPersonRequest,
  type PlanRequest,
  type PlannerMessage,
} from './plannerRunner';

/**
 * 规划提供者（performance-design 3、4；security-design 1、6）。与 `CalculationProvider` 并列：
 * 这是 apps/web 里（连同 planner.worker.ts 和 plannerRunner.ts）唯一能调用规划函数的地方。
 *
 * - 读计划和快照；`knownThrough` 取 `useToday` 的前一天。
 * - 每个新请求都 `terminate()` 旧 Worker 并新建一个（Worker 是单线程，作废消息读不到）。
 * - Worker 创建失败，或在第一条消息之前出错，改走主线程退回路径：逐人计算，每人之间让出一次。
 * - 只接受最新请求号的结果；`DataChanged` 让当前请求作废并重新发起。
 * - 失败只记录错误代码 `PLANNER_FAILED`，不记录消息正文。
 */

/** Worker 的最小形状，测试可以替换。 */
export interface PlannerWorkerLike {
  onmessage: ((event: { data: PlannerMessage }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onmessageerror?: ((event: unknown) => void) | null;
  postMessage(message: PlanRequest): void;
  terminate(): void;
}

/** Vite 要求这个写法原样出现，才会把 Worker 打包成带哈希的同源文件。 */
const defaultCreateWorker = (): PlannerWorkerLike =>
  new Worker(new URL('./planner.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as PlannerWorkerLike;

export interface PlansState {
  readonly items: ReadonlyArray<PlannedTripWithParticipations>;
  /** 读出时无法解析而跳过的计划数。 */
  readonly skipped: number;
  readonly loaded: boolean;
  readonly failed: boolean;
  /** 每次计划加载完成加一；规划请求据此重新发起。 */
  readonly version: number;
}

export interface PlanRunParams {
  /** 所选计划（只取状态为 planned 的）。 */
  readonly planIds: ReadonlyArray<Id>;
  /** 1 到 3 个评估日期；第一个用于最晚返回日期。 */
  readonly evaluationDates: ReadonlyArray<IsoDate>;
}

export interface PlanRunHandlers {
  readonly onPerson: (result: PersonPlanResult) => void;
  readonly onDone: () => void;
  readonly onError: () => void;
}

export interface MissingInfoParams extends PlanRunParams {
  readonly profileId: Id;
  readonly ruleId: RuleId;
  readonly column: 'baseline' | 'plan';
  readonly evaluationDate: IsoDate;
}

interface PlannerContextValue {
  readonly knownThrough: IsoDate;
  readonly plans: PlansState;
  readonly reloadPlans: () => void;
  /** 发起一次规划，返回取消函数；新的 run 会作废旧的。 */
  readonly run: (params: PlanRunParams, handlers: PlanRunHandlers) => () => void;
  /** 某一格的缺失信息，只在用户展开这一格时调用。 */
  readonly loadMissingInfo: (params: MissingInfoParams) => Promise<MissingInfo[] | null>;
}

const PlannerContext = React.createContext<PlannerContextValue | null>(null);

export function PlannerProvider({
  planner,
  facts,
  bus,
  today: todaySource,
  createWorker = defaultCreateWorker,
  children,
}: {
  planner: PlannerRepository;
  facts: HouseholdFactsRepository;
  bus: DataChangeBus;
  today?: () => IsoDate;
  createWorker?: () => PlannerWorkerLike;
  children: React.ReactNode;
}) {
  const todayDate = useToday(todaySource);
  const knownThrough = addDays(todayDate, -1);

  const [plans, setPlans] = React.useState<PlansState>({
    items: [],
    skipped: 0,
    loaded: false,
    failed: false,
    version: 0,
  });
  const plansRef = React.useRef(plans);
  plansRef.current = plans;
  const [reloadTick, setReloadTick] = React.useState(0);

  // 读计划：挂载时、数据变化时、手动刷新时。结果只在最新一次读取里写入。
  const loadCounter = React.useRef(0);
  React.useEffect(() => {
    const id = ++loadCounter.current;
    planner.listPlannedTrips().then(
      ({ items, skipped }) => {
        if (id !== loadCounter.current) return;
        setPlans((current) => ({
          items,
          skipped,
          loaded: true,
          failed: false,
          version: current.version + 1,
        }));
      },
      () => {
        if (id !== loadCounter.current) return;
        logErrorCode('PLANNER_FAILED');
        setPlans((current) => ({
          items: [],
          skipped: 0,
          loaded: true,
          failed: true,
          version: current.version + 1,
        }));
      },
    );
  }, [planner, reloadTick]);

  React.useEffect(
    () =>
      bus.subscribe((event) => {
        // 设置改动不影响规划（安全余量只影响界面建议）。
        if (event.kind === 'settings' || event.kind === 'application') return;
        setReloadTick((tick) => tick + 1);
      }),
    [bus],
  );

  const requestCounter = React.useRef(0);
  const workerRef = React.useRef<PlannerWorkerLike | null>(null);
  const workerBroken = React.useRef(false);
  const knownThroughRef = React.useRef(knownThrough);
  knownThroughRef.current = knownThrough;

  const stopWorker = React.useCallback(() => {
    const worker = workerRef.current;
    workerRef.current = null;
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    }
  }, []);

  React.useEffect(() => () => stopWorker(), [stopWorker]);

  /** 所选计划按人分组；读不到某个人的快照时返回 null。 */
  const buildPeople = React.useCallback(
    async (
      planIds: ReadonlyArray<Id>,
      only?: Id,
    ): Promise<{ people: PlanPersonRequest[]; profileIds: Id[] } | null> => {
      const wanted = new Set(planIds);
      const selected = plansRef.current.items.filter(
        (item) => wanted.has(item.plannedTrip.id) && item.plannedTrip.status === 'planned',
      );
      const groups = groupByPerson(selected.flatMap((item) => item.participations));
      const profileIds = [...groups.keys()].filter((id) => only === undefined || id === only);
      const snapshots = await Promise.all(profileIds.map((id) => facts.getPersonSnapshot(id)));
      const people: PlanPersonRequest[] = [];
      for (const [index, snapshot] of snapshots.entries()) {
        if (!snapshot.ok) return null;
        people.push({
          snapshot: snapshot.value,
          planned: groups.get(profileIds[index] as Id) ?? [],
        });
      }
      return { people, profileIds };
    },
    [facts],
  );

  const run = React.useCallback(
    (params: PlanRunParams, handlers: PlanRunHandlers): (() => void) => {
      const requestId = ++requestCounter.current;
      stopWorker();
      const isCurrent = () => requestCounter.current === requestId;

      const fail = () => {
        if (!isCurrent()) return;
        stopWorker();
        logErrorCode('PLANNER_FAILED');
        handlers.onError();
      };
      const handle = (message: PlannerMessage) => {
        if (message.requestId !== requestId || !isCurrent()) return;
        if (message.type === 'person') handlers.onPerson(message.result);
        else if (message.type === 'done') {
          stopWorker();
          handlers.onDone();
        } else fail();
      };

      const runOnMainThread = (request: PlanRequest) => {
        mark(PERF_MARKS.plannerPath, 'main');
        void runPlanRequest(request, {
          emit: handle,
          isCurrent,
          yieldBetweenPeople: true,
        }).catch(fail);
      };

      const dispatch = (request: PlanRequest) => {
        if (workerBroken.current) return runOnMainThread(request);
        let worker: PlannerWorkerLike;
        try {
          worker = createWorker();
        } catch {
          workerBroken.current = true;
          return runOnMainThread(request);
        }
        workerRef.current = worker;
        mark(PERF_MARKS.plannerPath, 'worker');
        let received = false;
        const onWorkerFailure = () => {
          if (!isCurrent() || workerRef.current !== worker) return;
          stopWorker();
          if (!received) {
            // 第一条消息之前出错（模块 Worker 不支持、预缓存缺失）：改走主线程并重发当前请求。
            workerBroken.current = true;
            runOnMainThread(request);
          } else {
            fail();
          }
        };
        worker.onmessage = (event) => {
          received = true;
          handle(event.data);
        };
        worker.onerror = onWorkerFailure;
        worker.onmessageerror = onWorkerFailure;
        try {
          worker.postMessage(request);
        } catch {
          onWorkerFailure();
        }
      };

      void (async () => {
        try {
          const built = await buildPeople(params.planIds);
          if (!isCurrent()) return;
          if (!built) return fail();
          dispatch({
            requestId,
            people: built.people,
            knownThrough: knownThroughRef.current,
            evaluationDates: params.evaluationDates,
            selectedPlanCount: params.planIds.length,
          });
        } catch {
          fail();
        }
      })();

      return () => {
        if (isCurrent()) {
          requestCounter.current += 1;
          stopWorker();
        }
      };
    },
    [buildPeople, createWorker, stopWorker],
  );

  const loadMissingInfo = React.useCallback(
    async (params: MissingInfoParams): Promise<MissingInfo[] | null> => {
      try {
        const built = await buildPeople(params.planIds, params.profileId);
        const person = built?.people[0];
        if (!person) return null;
        return computeMissingInfo({
          person,
          knownThrough: knownThroughRef.current,
          evaluationDates: params.evaluationDates,
          selectedPlanCount: params.planIds.length,
          ruleId: params.ruleId,
          column: params.column,
          evaluationDate: params.evaluationDate,
        });
      } catch {
        logErrorCode('PLANNER_FAILED');
        return null;
      }
    },
    [buildPeople],
  );

  const reloadPlans = React.useCallback(() => setReloadTick((tick) => tick + 1), []);

  const value = React.useMemo<PlannerContextValue>(
    () => ({ knownThrough, plans, reloadPlans, run, loadMissingInfo }),
    [knownThrough, plans, reloadPlans, run, loadMissingInfo],
  );
  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}

export function usePlanner(): PlannerContextValue {
  const context = React.useContext(PlannerContext);
  if (!context) throw new Error('PLANNER_CONTEXT_MISSING');
  return context;
}

export interface PlanComparisonState {
  readonly status: 'idle' | 'computing' | 'done' | 'error';
  /** 参与所选计划的人，按第一次出现的顺序；结果到达前显示"正在计算"。 */
  readonly profileIds: ReadonlyArray<Id>;
  readonly results: Readonly<Record<Id, PersonPlanResult>>;
}

interface StoredComparison {
  readonly key: string;
  readonly status: PlanComparisonState['status'];
  readonly results: Readonly<Record<Id, PersonPlanResult>>;
}

/** 所选计划的对比、最早达标和最晚返回，逐人到达。所选计划或评估日期变了就重新计算。 */
export function usePlanComparison(params: PlanRunParams): PlanComparisonState {
  const { run, plans, knownThrough } = usePlanner();
  const { planIds, evaluationDates } = params;
  const key = [
    [...planIds].sort().join(','),
    evaluationDates.join(','),
    plans.version,
    knownThrough,
  ].join('|');
  const hasWork = planIds.length > 0 && evaluationDates.length > 0 && plans.loaded;

  const profileIds = React.useMemo(() => {
    const wanted = new Set(planIds);
    const selected = plans.items.filter(
      (item) => wanted.has(item.plannedTrip.id) && item.plannedTrip.status === 'planned',
    );
    return [...groupByPerson(selected.flatMap((item) => item.participations)).keys()];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 键已包含所选计划和计划版本
  }, [key]);

  const [state, setState] = React.useState<StoredComparison>({
    key: '',
    status: 'idle',
    results: {},
  });

  React.useEffect(() => {
    if (!hasWork) return;
    setState({ key, status: 'computing', results: {} });
    const cancel = run(
      { planIds, evaluationDates },
      {
        onPerson: (result) =>
          setState((current) =>
            current.key === key
              ? { ...current, results: { ...current.results, [result.profileId]: result } }
              : current,
          ),
        onDone: () =>
          setState((current) => (current.key === key ? { ...current, status: 'done' } : current)),
        onError: () =>
          setState((current) => (current.key === key ? { ...current, status: 'error' } : current)),
      },
    );
    return cancel;
    // 键包含所选计划、评估日期、计划版本和 knownThrough。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hasWork, run]);

  if (!hasWork) return { status: 'idle', profileIds: [], results: {} };
  if (state.key !== key) return { status: 'computing', profileIds, results: {} };
  return { status: state.status, profileIds, results: state.results };
}
