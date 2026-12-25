import * as React from 'react';
import {
  BACKUP_FORMAT,
  BACKUP_MAX_FILE_BYTES,
  type BackupCheckResult,
  type BackupProblem,
  type BackupRejectReason,
} from '@resiva/domain';
import {
  finishBackupCheck,
  isValidationDone,
  MIN_BACKUP_SCHEMA_VERSION,
  parseBackupValue,
  prepareBackup,
  validateRows,
} from '@resiva/persistence';
import { logErrorCode } from '../../lib/logErrorCode';
import { readBackupFile } from './readBackupFile';

/** 分段检查每批的行数（performance-design 第 3 节）。 */
export const RESTORE_BATCH_ROWS = 2_000;

/** 文件在进入预览前被拒绝的原因；界面据此选整句文案（`backup.restore.reason.*`）。 */
export type RestoreFailureReason =
  | BackupRejectReason
  | 'NOT_JSON_FILE'
  | 'BAD_ENCODING'
  | 'READ_FAILED'
  | 'UNSUPPORTED_VERSION'
  | 'CHECK_FAILED';

export interface RestoreFailure {
  readonly reason: RestoreFailureReason;
  /** 最多 20 条，不含字段值。 */
  readonly problems: ReadonlyArray<BackupProblem>;
  /** 问题总数，可能大于 `problems` 的长度。 */
  readonly problemCount: number;
}

export type RestoreCheckState =
  | { readonly phase: 'idle' }
  | { readonly phase: 'checking' }
  | {
      readonly phase: 'ready';
      readonly fileName: string;
      readonly result: Extract<BackupCheckResult, { ok: true }>;
    }
  | { readonly phase: 'error'; readonly failure: RestoreFailure };

/** 让出主线程一次，让界面有机会绘制和响应点击。 */
function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

const failure = (reason: RestoreFailureReason): RestoreFailure => ({
  reason,
  problems: [],
  problemCount: 0,
});

/**
 * 恢复检查（frontend-components 2、performance-design 第 3 节）：读文件，再分段检查。
 * 文件文字只在检查函数的局部变量里，检查结束即丢弃；通过检查的备份对象放在状态里，
 * `reset()` 和卸载时清空。每次检查有一个 AbortController 和序号：取消、换文件后，旧检查的结果一律丢弃。
 */
export function useRestoreCheck() {
  const [state, setState] = React.useState<RestoreCheckState>({ phase: 'idle' });
  const sequence = React.useRef(0);
  const controller = React.useRef<AbortController | null>(null);

  const cancelRunning = React.useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    sequence.current += 1;
  }, []);

  const start = React.useCallback(
    async (file: File): Promise<void> => {
      cancelRunning();
      const mine = sequence.current;
      const own = new AbortController();
      controller.current = own;
      const isCurrent = () => mine === sequence.current && !own.signal.aborted;
      setState({ phase: 'checking' });
      try {
        const read = await readBackupFile(file);
        if (!isCurrent()) return;
        if (!read.ok) {
          setState({ phase: 'error', failure: failure(read.reason) });
          return;
        }
        // 先让出一次：界面先显示"正在检查"，再开始解析。
        await yieldToBrowser();
        if (!isCurrent()) return;

        let parsed: unknown;
        if (read.text.length > BACKUP_MAX_FILE_BYTES) {
          setState({ phase: 'error', failure: failure('FILE_TOO_LARGE') });
          return;
        }
        try {
          parsed = JSON.parse(read.text);
        } catch {
          setState({ phase: 'error', failure: failure('INVALID_FILE') });
          return;
        }
        // 版本 1 的备份不存在：说明"不支持这个备份版本"，而不是笼统的"不是有效备份"。
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const raw = parsed as Record<string, unknown>;
          const version = raw['schemaVersion'];
          if (
            raw['format'] === BACKUP_FORMAT &&
            typeof version === 'number' &&
            Number.isInteger(version) &&
            version >= 1 &&
            version < MIN_BACKUP_SCHEMA_VERSION
          ) {
            setState({ phase: 'error', failure: failure('UNSUPPORTED_VERSION') });
            return;
          }
        }
        const envelope = parseBackupValue(parsed);
        if (!envelope.ok) {
          setState({ phase: 'error', failure: failure(envelope.reason) });
          return;
        }
        await yieldToBrowser();
        if (!isCurrent()) return;

        const prepared = prepareBackup(envelope.file);
        if (prepared.state.problemCount > 0) {
          setState({
            phase: 'error',
            failure: {
              reason: 'INVALID_FILE',
              problems: prepared.state.problems,
              problemCount: prepared.state.problemCount,
            },
          });
          return;
        }
        let validation = prepared.state;
        while (!isValidationDone(validation)) {
          validation = validateRows(prepared.tables, validation, RESTORE_BATCH_ROWS);
          await yieldToBrowser();
          if (!isCurrent()) return;
        }
        const result = finishBackupCheck(envelope.file, prepared.tables, validation);
        if (!isCurrent()) return;
        if (!result.ok) {
          setState({
            phase: 'error',
            failure: {
              reason: result.reason,
              problems: result.problems,
              problemCount: result.problemCount,
            },
          });
          return;
        }
        setState({ phase: 'ready', fileName: file.name, result });
      } catch {
        if (!isCurrent()) return;
        logErrorCode('RESTORE_FAILED');
        setState({ phase: 'error', failure: failure('CHECK_FAILED') });
      }
    },
    [cancelRunning],
  );

  /** 关闭、取消：停止正在进行的检查，丢弃检查结果。 */
  const reset = React.useCallback(() => {
    cancelRunning();
    setState({ phase: 'idle' });
  }, [cancelRunning]);

  React.useEffect(
    () => () => {
      controller.current?.abort();
      controller.current = null;
      sequence.current += 1;
    },
    [],
  );

  return { state, start, reset };
}
