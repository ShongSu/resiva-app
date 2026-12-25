import { readFileSync, writeFileSync } from 'node:fs';
import type { PlannerPath } from './judge';
import { RESULTS_FILE } from './paths';

/** 一个测量的原始结果（毫秒；NFR7.1 是核对结果）。判定由 `report.ts` 按目录和 `judge.ts` 算。 */
export interface RawResult {
  readonly key: string;
  readonly samples: ReadonlyArray<number>;
  /** 每个样本读到的规划路径标记；不涉及规划的项为空数组。 */
  readonly paths: ReadonlyArray<PlannerPath | null>;
  readonly note: string;
  /** 这一项没测出来的原因。 */
  readonly error?: string;
  readonly check?: { readonly ok: boolean; readonly detail: string };
}

export interface RunMeta {
  browserName?: string;
  browserVersion?: string;
  repeats?: number;
  smoke?: boolean;
  only?: string;
  /** 自检：同一段固定计算，降速后耗时是不降速的几倍。 */
  selfcheckThrottleRatio?: number;
  /** 自检：删掉 `window.Worker` 时读到的规划路径标记。 */
  selfcheckPathWithoutWorker?: string;
  /** 自检：不删 `window.Worker` 时读到的规划路径标记。 */
  selfcheckPathWithWorker?: string;
}

interface ResultsFile {
  meta: RunMeta;
  results: RawResult[];
}

function load(): ResultsFile {
  try {
    return JSON.parse(readFileSync(RESULTS_FILE, 'utf8')) as ResultsFile;
  } catch {
    return { meta: {}, results: [] };
  }
}

export function loadResults(): ResultsFile {
  return load();
}

export function recordResult(result: RawResult): void {
  const file = load();
  file.results = [...file.results.filter((item) => item.key !== result.key), result];
  writeFileSync(RESULTS_FILE, JSON.stringify(file, null, 2));
}

export function recordMeta(meta: RunMeta): void {
  const file = load();
  file.meta = { ...file.meta, ...meta };
  writeFileSync(RESULTS_FILE, JSON.stringify(file, null, 2));
}
