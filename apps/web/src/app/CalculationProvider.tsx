import * as React from 'react';
import {
  CITIZENSHIP_RULE_ID,
  CITIZENSHIP_RULE_VERSION,
  PR_RULE_ID,
  PR_RULE_VERSION,
  OAS_STAT_VERSION,
  addDays,
  evaluateCitizenshipResidency,
  evaluateOasResidence,
  evaluatePrResidency,
  isStorageFailure,
  type DataChangeBus,
  type HouseholdFactsRepository,
  type Id,
  type IsoDate,
  type OasResidenceResult,
  type PersonFactsSnapshot,
  type Result,
  type RuleEvaluation,
  type RuleId,
} from '@resiva/domain';
import { logErrorCode, type ErrorCode } from '../lib/logErrorCode';
import { useToday } from '../lib/useToday';

/**
 * 计算缓存（performance-design 2、7）。这是 apps/web 里唯一调用计算引擎的文件（NFR10.5）。
 *
 * - 快照缓存：`Map<人员 id, Promise<Result<快照>>>`，存的是 Promise，所以两张卡片冷启动只读一次。
 *   读取失败或返回失败结果时立即删除，下次请求重试；`DataChanged` 删除受影响人员的条目，
 *   在途的旧读取永远不会把自己写回缓存（缓存里只在发起读取时写一次）。
 * - 结果缓存：键 = 人员 id | 评估日 | 规则 id | 规则版本 | knownThrough。安全余量不在键里。
 *   今天变了（knownThrough 变了）就清掉 knownThrough 不同的旧条目。
 * - knownThrough = 今天的前一天，每次调用引擎都传（functional-spec 第 2 节）。
 * 只在内存中，刷新页面后清空。
 */
type SnapshotResult = Result<PersonFactsSnapshot>;

interface CalculationContextValue {
  readonly knownThrough: IsoDate;
  readonly versionOf: (profileId: Id) => number;
  readonly evaluate: (
    ruleId: RuleId,
    profileId: Id,
    evaluationDate: IsoDate,
  ) => Promise<RuleEvaluation | null>;
  readonly peek: (ruleId: RuleId, profileId: Id, evaluationDate: IsoDate) => RuleEvaluation | null;
  readonly computeReport: (
    profileId: Id,
    evaluationDate: IsoDate,
    rules: ReadonlyArray<RuleId>,
  ) => Promise<Result<ReportComputation>>;
  /** OAS 居住年限参考统计：单独的缓存，不属于 RuleId（BR5.1）。失败返回 null。 */
  readonly evaluateOas: (
    profileId: Id,
    evaluationDate: IsoDate,
  ) => Promise<OasResidenceResult | null>;
  readonly peekOas: (profileId: Id, evaluationDate: IsoDate) => OasResidenceResult | null;
}

/** 报告用的计算结果：同一份快照加上每条规则的结果（顺序同 `rules`）。 */
export interface ReportComputation {
  readonly snapshot: PersonFactsSnapshot;
  readonly results: ReadonlyArray<RuleEvaluation>;
}

const CalculationContext = React.createContext<CalculationContextValue | null>(null);

const RULE_VERSIONS: Readonly<Record<RuleId, string>> = {
  [PR_RULE_ID]: PR_RULE_VERSION,
  [CITIZENSHIP_RULE_ID]: CITIZENSHIP_RULE_VERSION,
};

export function cacheKey(
  profileId: Id,
  evaluationDate: IsoDate,
  ruleId: RuleId,
  knownThrough: IsoDate,
): string {
  return [profileId, evaluationDate, ruleId, RULE_VERSIONS[ruleId], knownThrough].join('|');
}

/** OAS 缓存键：人员 id | 评估日期 | oas | 统计版本 | knownThrough。 */
export function oasCacheKey(profileId: Id, evaluationDate: IsoDate, knownThrough: IsoDate): string {
  return [profileId, evaluationDate, 'oas', OAS_STAT_VERSION, knownThrough].join('|');
}

/** 键的最后一段是 knownThrough。 */
function knownThroughOf(key: string): string {
  return key.slice(key.lastIndexOf('|') + 1);
}

export function CalculationProvider({
  facts,
  bus,
  today: todaySource,
  children,
}: {
  facts: HouseholdFactsRepository;
  bus: DataChangeBus;
  /** 缺省时取 AppContext 里注入的 today()。 */
  today?: () => IsoDate;
  children: React.ReactNode;
}) {
  const todayDate = useToday(todaySource);
  const knownThrough = addDays(todayDate, -1);

  const [resultCache] = React.useState(() => new Map<string, RuleEvaluation>());
  const [oasCache] = React.useState(() => new Map<string, OasResidenceResult>());
  const [snapshotCache] = React.useState(() => new Map<Id, Promise<SnapshotResult>>());
  const [versions, setVersions] = React.useState<Readonly<Record<Id, number>>>({});
  const knownThroughRef = React.useRef(knownThrough);

  // 今天变了：清掉 knownThrough 不同的旧结果；快照和今天无关，保留。
  React.useEffect(() => {
    knownThroughRef.current = knownThrough;
    for (const key of [...resultCache.keys()]) {
      if (knownThroughOf(key) !== knownThrough) resultCache.delete(key);
    }
    for (const key of [...oasCache.keys()]) {
      if (knownThroughOf(key) !== knownThrough) oasCache.delete(key);
    }
  }, [knownThrough, resultCache, oasCache]);

  React.useEffect(
    () =>
      bus.subscribe((event) => {
        // 设置改动不影响规则结果；安全余量只影响界面上的建议天数。
        if (event.kind === 'settings' || event.kind === 'application') return;
        const affected = new Set(event.profileIds);
        for (const id of affected) snapshotCache.delete(id);
        for (const key of [...resultCache.keys()]) {
          if (affected.has(key.slice(0, key.indexOf('|')))) resultCache.delete(key);
        }
        for (const key of [...oasCache.keys()]) {
          if (affected.has(key.slice(0, key.indexOf('|')))) oasCache.delete(key);
        }
        setVersions((current) => {
          const next = { ...current };
          for (const id of affected) next[id] = (next[id] ?? 0) + 1;
          return next;
        });
      }),
    [bus, resultCache, oasCache, snapshotCache],
  );

  const getSnapshot = React.useCallback(
    (profileId: Id): Promise<SnapshotResult> => {
      const existing = snapshotCache.get(profileId);
      if (existing) return existing;
      const drop = () => {
        // 只删自己：期间 DataChanged 之后可能已经有了新的读取。
        if (snapshotCache.get(profileId) === promise) snapshotCache.delete(profileId);
      };
      const promise: Promise<SnapshotResult> = facts.getPersonSnapshot(profileId).then(
        (result) => {
          if (!result.ok) drop();
          return result;
        },
        (error: unknown) => {
          drop();
          throw error;
        },
      );
      snapshotCache.set(profileId, promise);
      return promise;
    },
    [facts, snapshotCache],
  );

  const evaluate = React.useCallback(
    async (ruleId: RuleId, profileId: Id, evaluationDate: IsoDate) => {
      const key = cacheKey(profileId, evaluationDate, ruleId, knownThrough);
      const hit = resultCache.get(key);
      if (hit) return hit;
      const pending = getSnapshot(profileId);
      const snapshot = await pending;
      if (!snapshot.ok) return null;
      const input = { snapshot: snapshot.value, evaluationDate, knownThrough };
      const result =
        ruleId === CITIZENSHIP_RULE_ID
          ? evaluateCitizenshipResidency(input)
          : evaluatePrResidency(input);
      if (!result.ok) return null;
      // 读取期间数据变了（缓存里已是别的 Promise）或今天变了：结果只给这次调用用，不写缓存。
      if (snapshotCache.get(profileId) === pending && knownThroughRef.current === knownThrough) {
        resultCache.set(key, result.value);
      }
      return result.value;
    },
    [getSnapshot, knownThrough, resultCache, snapshotCache],
  );

  const peek = React.useCallback(
    (ruleId: RuleId, profileId: Id, evaluationDate: IsoDate) =>
      resultCache.get(cacheKey(profileId, evaluationDate, ruleId, knownThrough)) ?? null,
    [knownThrough, resultCache],
  );

  const evaluateOas = React.useCallback(
    async (profileId: Id, evaluationDate: IsoDate) => {
      const key = oasCacheKey(profileId, evaluationDate, knownThrough);
      const hit = oasCache.get(key);
      if (hit) return hit;
      const pending = getSnapshot(profileId);
      const snapshot = await pending;
      if (!snapshot.ok) return null;
      const result = evaluateOasResidence({
        snapshot: snapshot.value,
        evaluationDate,
        knownThrough,
      });
      if (!result.ok) return null;
      // 同 evaluate：读取期间数据或今天变了，结果只给这次调用用，不写缓存。
      if (snapshotCache.get(profileId) === pending && knownThroughRef.current === knownThrough) {
        oasCache.set(key, result.value);
      }
      return result.value;
    },
    [getSnapshot, knownThrough, oasCache, snapshotCache],
  );

  const peekOas = React.useCallback(
    (profileId: Id, evaluationDate: IsoDate) =>
      oasCache.get(oasCacheKey(profileId, evaluationDate, knownThrough)) ?? null,
    [knownThrough, oasCache],
  );

  // 报告：与总览共用快照缓存和 knownThrough；结果不写缓存，由调用方持有。
  const computeReport = React.useCallback(
    async (
      profileId: Id,
      evaluationDate: IsoDate,
      rules: ReadonlyArray<RuleId>,
    ): Promise<Result<ReportComputation>> => {
      const snapshot = await getSnapshot(profileId);
      if (!snapshot.ok) return snapshot;
      const results: RuleEvaluation[] = [];
      for (const ruleId of rules) {
        const input = { snapshot: snapshot.value, evaluationDate, knownThrough };
        const result =
          ruleId === CITIZENSHIP_RULE_ID
            ? evaluateCitizenshipResidency(input)
            : evaluatePrResidency(input);
        if (!result.ok) return result;
        results.push(result.value);
      }
      return { ok: true, value: { snapshot: snapshot.value, results } };
    },
    [getSnapshot, knownThrough],
  );

  const value = React.useMemo<CalculationContextValue>(
    () => ({
      knownThrough,
      evaluate,
      peek,
      computeReport,
      evaluateOas,
      peekOas,
      versionOf: (profileId) => versions[profileId] ?? 0,
    }),
    [knownThrough, evaluate, peek, computeReport, evaluateOas, peekOas, versions],
  );
  return <CalculationContext.Provider value={value}>{children}</CalculationContext.Provider>;
}

export interface RuleEvaluationState {
  readonly evaluation: RuleEvaluation | null;
  readonly computing: boolean;
  readonly errorCode?: ErrorCode;
}

/** U1 起的名字，保留给已有调用方。 */
export type PrEvaluationState = RuleEvaluationState;

/** 某个人在某个评估日、某条规则下的结果；命中缓存时不重新计算。 */
export function useRuleEvaluation(
  ruleId: RuleId,
  profileId: Id | null,
  evaluationDate: IsoDate,
): RuleEvaluationState {
  const context = React.useContext(CalculationContext);
  if (!context) throw new Error('CALCULATION_CONTEXT_MISSING');
  const { evaluate, peek, knownThrough, versionOf } = context;
  const version = profileId ? versionOf(profileId) : 0;
  const key = profileId
    ? `${cacheKey(profileId, evaluationDate, ruleId, knownThrough)}#${version}`
    : null;
  const [state, setState] = React.useState<RuleEvaluationState & { key: string | null }>({
    key: null,
    evaluation: null,
    computing: true,
  });

  React.useEffect(() => {
    if (!profileId || !key) return;
    const cached = peek(ruleId, profileId, evaluationDate);
    if (cached) {
      setState({ key, evaluation: cached, computing: false });
      return;
    }
    let active = true;
    setState({ key, evaluation: null, computing: true });
    evaluate(ruleId, profileId, evaluationDate).then(
      (evaluation) => {
        if (!active) return;
        if (!evaluation) {
          logErrorCode('ENGINE_ERROR');
          setState({ key, evaluation: null, computing: false, errorCode: 'ENGINE_ERROR' });
          return;
        }
        setState({ key, evaluation, computing: false });
      },
      (error: unknown) => {
        if (!active) return;
        const code: ErrorCode = isStorageFailure(error) ? error.reason : 'ENGINE_ERROR';
        logErrorCode(code);
        setState({ key, evaluation: null, computing: false, errorCode: code });
      },
    );
    return () => {
      active = false;
    };
  }, [evaluate, peek, ruleId, profileId, evaluationDate, key]);

  // 键变了但新结果还没出来时显示骨架占位，不显示上一个人的结果。
  if (state.key !== key) return { evaluation: null, computing: true };
  return state;
}

export interface OasResidenceState {
  readonly result: OasResidenceResult | null;
  readonly computing: boolean;
  readonly failed: boolean;
}

/** 某个人在某个评估日的 OAS 居住年限参考统计；命中缓存时不重新计算。 */
export function useOasResidence(profileId: Id | null, evaluationDate: IsoDate): OasResidenceState {
  const context = React.useContext(CalculationContext);
  if (!context) throw new Error('CALCULATION_CONTEXT_MISSING');
  const { evaluateOas, peekOas, knownThrough, versionOf } = context;
  const version = profileId ? versionOf(profileId) : 0;
  const key = profileId
    ? `${oasCacheKey(profileId, evaluationDate, knownThrough)}#${version}`
    : null;
  const [state, setState] = React.useState<OasResidenceState & { key: string | null }>({
    key: null,
    result: null,
    computing: true,
    failed: false,
  });

  React.useEffect(() => {
    if (!profileId || !key) return;
    const cached = peekOas(profileId, evaluationDate);
    if (cached) {
      setState({ key, result: cached, computing: false, failed: false });
      return;
    }
    let active = true;
    setState({ key, result: null, computing: true, failed: false });
    evaluateOas(profileId, evaluationDate).then(
      (result) => {
        if (!active) return;
        if (!result) {
          logErrorCode('ENGINE_ERROR');
          setState({ key, result: null, computing: false, failed: true });
          return;
        }
        setState({ key, result, computing: false, failed: false });
      },
      (error: unknown) => {
        if (!active) return;
        logErrorCode(isStorageFailure(error) ? error.reason : 'ENGINE_ERROR');
        setState({ key, result: null, computing: false, failed: true });
      },
    );
    return () => {
      active = false;
    };
  }, [evaluateOas, peekOas, profileId, evaluationDate, key]);

  if (state.key !== key) return { result: null, computing: true, failed: false };
  return { result: state.result, computing: state.computing, failed: state.failed };
}

/** 报告页用：读取快照并计算所选规则（引擎只在本文件调用）。 */
export function useComputeReport(): CalculationContextValue['computeReport'] {
  const context = React.useContext(CalculationContext);
  if (!context) throw new Error('CALCULATION_CONTEXT_MISSING');
  return context.computeReport;
}

/** 当前人员在某个评估日的 PR 结果。 */
export function usePrEvaluation(profileId: Id | null, evaluationDate: IsoDate): PrEvaluationState {
  return useRuleEvaluation(PR_RULE_ID, profileId, evaluationDate);
}

/** 当前人员在某个评估日（签字日）的入籍结果。 */
export function useCitizenshipEvaluation(
  profileId: Id | null,
  evaluationDate: IsoDate,
): RuleEvaluationState {
  return useRuleEvaluation(CITIZENSHIP_RULE_ID, profileId, evaluationDate);
}
