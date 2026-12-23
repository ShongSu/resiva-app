import { buildSnapshot, fixtureId, type SnapshotSpec } from '@resiva/test-fixtures';
import {
  evaluateCitizenshipResidency,
  evaluatePrResidency,
  type ExclusionType,
  type PersonFactsSnapshot,
  type RuleEvaluation,
  type StatusType,
} from '../src';

/** 测试用：在 buildSnapshot 之上补充临时身份、排除期、例外和"估计"的身份。 */
export interface Extras {
  readonly statuses?: ReadonlyArray<{
    readonly type: StatusType;
    readonly start: string;
    readonly end?: string | null;
    readonly certainty?: 'estimated' | 'confirmed';
  }>;
  readonly exclusions?: ReadonlyArray<{
    readonly type: ExclusionType;
    readonly start: string;
    readonly end?: string | null;
  }>;
  readonly exceptions?: ReadonlyArray<{ readonly start: string; readonly end?: string | null }>;
  /** 把 PR 身份区间的可信度都设为"估计"。 */
  readonly estimatedPr?: boolean;
}

export function snapshotWith(spec: SnapshotSpec, extras: Extras = {}): PersonFactsSnapshot {
  const base = buildSnapshot(spec);
  const profileId = base.profile.id;
  let sequence = 500;
  const nextId = () => fixtureId((sequence += 1));
  return {
    ...base,
    statusPeriods: [
      ...base.statusPeriods.map((period) =>
        extras.estimatedPr ? { ...period, certainty: 'estimated' as const } : period,
      ),
      ...(extras.statuses ?? []).map((status) => ({
        id: nextId(),
        profileId,
        country: 'CA' as const,
        statusType: status.type,
        startDate: status.start,
        endDate: status.end ?? null,
        ...(status.certainty ? { certainty: status.certainty } : {}),
      })),
    ],
    exclusionPeriods: (extras.exclusions ?? []).map((period) => ({
      id: nextId(),
      profileId,
      ruleId: 'CA_CITIZENSHIP_PRESENCE' as const,
      exclusionType: period.type,
      startDate: period.start,
      endDate: period.end ?? null,
      reviewState: 'unverified' as const,
    })),
    ruleExceptions: (extras.exceptions ?? []).map((period) => ({
      id: nextId(),
      profileId,
      ruleId: 'CA_PR_RESIDENCY' as const,
      category: 'accompanying-citizen' as const,
      startDate: period.start,
      endDate: period.end ?? null,
      reviewState: 'unverified' as const,
    })),
  };
}

function unwrap(result: ReturnType<typeof evaluatePrResidency>): RuleEvaluation {
  if (!result.ok) throw new Error(`unexpected error ${result.error.code}`);
  return result.value;
}

export function evalPr(
  snapshot: PersonFactsSnapshot,
  evaluationDate: string,
  knownThrough?: string,
): RuleEvaluation {
  return unwrap(
    evaluatePrResidency({
      snapshot,
      evaluationDate,
      ...(knownThrough !== undefined ? { knownThrough } : {}),
    }),
  );
}

export function evalCit(
  snapshot: PersonFactsSnapshot,
  evaluationDate: string,
  knownThrough?: string,
): RuleEvaluation {
  return unwrap(
    evaluateCitizenshipResidency({
      snapshot,
      evaluationDate,
      ...(knownThrough !== undefined ? { knownThrough } : {}),
    }),
  );
}

/** 递归冻结，用来证明引擎不修改输入。 */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
