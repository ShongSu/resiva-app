import * as React from 'react';
import {
  createImportValidator,
  parseTripCsvRows,
  type CsvRow,
  type Id,
  type ImportCheckResult,
  type ImportContext,
  type TripDates,
} from '@resiva/domain';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';
import { readCsvFile } from './readCsvFile';

/** 分段检查每批的行数（performance-design 第 2 节）。 */
export const IMPORT_BATCH_ROWS = 500;

/** 文件在进入预览前被拒绝的原因；界面据此选整句文案。 */
export type ImportFailure =
  | {
      readonly kind:
        | 'NOT_CSV'
        | 'TOO_LARGE'
        | 'BAD_ENCODING'
        | 'READ_FAILED'
        | 'INVALID_FILE'
        | 'TOO_MANY_ROWS'
        | 'CHECK_FAILED';
    }
  | { readonly kind: 'MISSING_COLUMNS'; readonly columns: ReadonlyArray<string> };

export type ImportCheckState =
  | { readonly phase: 'idle' }
  /** percent 只取 0、25、50、75（读屏不会每 500 行被打断一次）。 */
  | { readonly phase: 'checking'; readonly percent: 0 | 25 | 50 | 75 }
  | {
      readonly phase: 'ready';
      readonly fileName: string;
      readonly result: ImportCheckResult;
      /** 写入时发现数据已变化，这份预览是用最新数据重新生成的。 */
      readonly stale: boolean;
    }
  | { readonly phase: 'error'; readonly failure: ImportFailure };

/** 让出主线程一次，让界面有机会绘制和响应点击。 */
function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

type Bucket = 0 | 25 | 50 | 75;

function bucketOf(done: number, total: number): Bucket {
  if (total === 0) return 0;
  return (Math.min(3, Math.floor((done / total) * 4)) * 25) as Bucket;
}

/**
 * 导入检查（frontend-components 3，performance-design 第 2 节）：读文件、分段解析和检查。
 * 文件文字和解析出的行只放在这个钩子的引用里；`reset()` 和卸载时清空。
 * 每次检查有一个 AbortController 和序号：取消、换文件、重新检查后，旧检查的结果一律丢弃。
 */
export function useImportCheck() {
  const { services, today } = useApp();
  const [state, setState] = React.useState<ImportCheckState>({ phase: 'idle' });
  const sequence = React.useRef(0);
  const controller = React.useRef<AbortController | null>(null);
  const source = React.useRef<{ text: string; name: string } | null>(null);

  const cancelRunning = React.useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    sequence.current += 1;
  }, []);

  const runCheck = React.useCallback(
    async (text: string, name: string, stale: boolean): Promise<void> => {
      cancelRunning();
      const mine = sequence.current;
      const own = new AbortController();
      controller.current = own;
      const isCurrent = () => mine === sequence.current && !own.signal.aborted;
      setState({ phase: 'checking', percent: 0 });
      try {
        // 每次检查都读最新的人员和出行，这样"数据已变化"后重新检查用的是最新数据。
        const [people, items] = await Promise.all([
          services.facts.listPeople({ includeArchived: true }),
          services.facts.listTrips({ profileId: 'all' }),
        ]);
        if (!isCurrent()) return;
        const existing = new Map<Id, TripDates[]>();
        for (const item of items) {
          for (const participation of item.participations) {
            const dates: TripDates = {
              id: item.trip.id,
              departureDate: participation.departureDate,
              returnDate: participation.returnDate,
            };
            const list = existing.get(participation.profileId);
            if (list === undefined) existing.set(participation.profileId, [dates]);
            else list.push(dates);
          }
        }
        const context: ImportContext = {
          today: today(),
          people: people.map((person) => ({
            id: person.id,
            nickname: person.nickname,
            archived: person.archived,
          })),
          existingTripsByProfile: existing,
        };

        // 解析：每取 500 行让出一次；文件级错误立即停止。
        const rows: CsvRow[] = [];
        let sinceYield = 0;
        for (const event of parseTripCsvRows(text)) {
          if (event.type === 'error') {
            const { code, missingColumns } = event.error;
            setState({
              phase: 'error',
              failure:
                code === 'FILE_TOO_LARGE'
                  ? { kind: 'TOO_MANY_ROWS' }
                  : missingColumns && missingColumns.length > 0
                    ? { kind: 'MISSING_COLUMNS', columns: missingColumns }
                    : { kind: 'INVALID_FILE' },
            });
            return;
          }
          rows.push(event.row);
          sinceYield += 1;
          if (sinceYield >= IMPORT_BATCH_ROWS) {
            sinceYield = 0;
            await yieldToBrowser();
            if (!isCurrent()) return;
          }
        }

        // 检查：每 500 行 addRows 一次，批之间让出；进度只在 25% 的节点变化。
        const validator = createImportValidator(context);
        let shown: Bucket = 0;
        for (let start = 0; start < rows.length; start += IMPORT_BATCH_ROWS) {
          validator.addRows(rows.slice(start, start + IMPORT_BATCH_ROWS));
          const bucket = bucketOf(Math.min(start + IMPORT_BATCH_ROWS, rows.length), rows.length);
          if (bucket !== shown) {
            shown = bucket;
            setState({ phase: 'checking', percent: bucket });
          }
          await yieldToBrowser();
          if (!isCurrent()) return;
        }
        const result = validator.finish();
        if (!isCurrent()) return;
        setState({ phase: 'ready', fileName: name, result, stale });
      } catch {
        if (!isCurrent()) return;
        logErrorCode('IMPORT_FAILED');
        setState({ phase: 'error', failure: { kind: 'CHECK_FAILED' } });
      }
    },
    [cancelRunning, services, today],
  );

  /** 选了一个文件：读、解析、检查。 */
  const start = React.useCallback(
    async (file: File): Promise<void> => {
      cancelRunning();
      source.current = null;
      const mine = sequence.current;
      const own = new AbortController();
      controller.current = own;
      setState({ phase: 'checking', percent: 0 });
      const read = await readCsvFile(file);
      if (mine !== sequence.current || own.signal.aborted) return;
      if (!read.ok) {
        setState({ phase: 'error', failure: { kind: read.reason } });
        return;
      }
      source.current = { text: read.text, name: file.name };
      await runCheck(read.text, file.name, false);
    },
    [cancelRunning, runCheck],
  );

  /** 数据已变化：用最新数据重新检查同一个文件。 */
  const recheck = React.useCallback(async (): Promise<void> => {
    const current = source.current;
    if (current === null) return;
    await runCheck(current.text, current.name, true);
  }, [runCheck]);

  /** 关闭、取消：停止正在进行的检查，丢弃文件文字和结果。 */
  const reset = React.useCallback(() => {
    cancelRunning();
    source.current = null;
    setState({ phase: 'idle' });
  }, [cancelRunning]);

  React.useEffect(
    () => () => {
      controller.current?.abort();
      controller.current = null;
      sequence.current += 1;
      source.current = null;
    },
    [],
  );

  return { state, start, recheck, reset };
}
