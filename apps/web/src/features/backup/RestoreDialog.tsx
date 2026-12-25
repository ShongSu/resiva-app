import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { BackupCheckResult, BackupCounts, Id, RestoreSummary } from '@resiva/domain';
import { countUnreadable, migrateTables } from '@resiva/persistence';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Label } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { useDisplayDate, useDisplayDateTime } from '../../lib/useLanguage';
import { RestoreProblems } from './RestoreProblems';
import { useCountsText } from './useCountsText';
import { useRestoreCheck, type RestoreFailureReason } from './useRestoreCheck';

/** 恢复的来源：用户选的备份文件，或设备上的一个恢复点（跳过选文件）。 */
export type RestoreSource = { readonly kind: 'file' } | { readonly kind: 'point'; readonly id: Id };

/** 用户文件里的文字（昵称、版本号）进入文案时不再转义：React 文本节点本身已经安全。 */
const RAW = { interpolation: { escapeValue: false } } as const;

/** 预览里最多列出的冲突组数。 */
const MAX_CONFLICT_LINES = 10;

type CheckedBackup = Extract<BackupCheckResult, { ok: true }>;

type PointState =
  | { readonly phase: 'idle' }
  | { readonly phase: 'loading' }
  | {
      readonly phase: 'ready';
      readonly createdAt: string;
      readonly counts: BackupCounts;
      /** 恢复点里应用读不出来的行数（它们会照原样恢复）。 */
      readonly unreadable: number;
    }
  | { readonly phase: 'error' };

type Step = 'pick' | 'checking' | 'loading' | 'preview' | 'writing' | 'result' | 'error';

/** 有重叠出行的人和日期，供预览列出。 */
function useConflictLines(result: CheckedBackup | null) {
  const { t } = useTranslation();
  const date = useDisplayDate();
  return React.useMemo(() => {
    if (result === null) return [];
    const data = result.payload.data;
    const names = new Map(data.people.map((person) => [person.id, person.nickname]));
    const participation = new Map(
      data.tripParticipations.map((row) => [`${row.tripId}|${row.profileId}`, row]),
    );
    const show = (value: string | null | undefined) =>
      value === null || value === undefined ? t('common.untilNow') : date(value);
    return result.conflicts.slice(0, MAX_CONFLICT_LINES).map((conflict) => {
      const [firstId, secondId] = conflict.tripIds;
      const first = participation.get(`${firstId}|${conflict.profileId}`);
      const second = participation.get(`${secondId}|${conflict.profileId}`);
      return {
        key: `${conflict.profileId}|${firstId}|${secondId}`,
        text: t('backup.restore.conflictItem', {
          name: names.get(conflict.profileId) ?? '',
          from: first ? date(first.departureDate) : '',
          to: show(first?.returnDate),
          otherFrom: second ? date(second.departureDate) : '',
          otherTo: show(second?.returnDate),
          ...RAW,
        }),
      };
    });
  }, [result, t, date]);
}

/**
 * 恢复对话框（frontend-components 2）：选文件（或恢复点）、检查中、预览、写入中、结果。
 * 检查不通过时只能关闭；取消或关闭不写任何数据；写入中不可关闭。
 * 备份对象只放在 `useRestoreCheck` 的状态里，关闭、取消、恢复完成后全部清空。
 */
export function RestoreDialog({
  open,
  onOpenChange,
  source,
  returnFocusRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: RestoreSource;
  returnFocusRef: React.RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const { services } = useApp();
  const dateTime = useDisplayDateTime();
  const counts = useCountsText();
  const check = useRestoreCheck();
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [point, setPoint] = React.useState<PointState>({ phase: 'idle' });
  const [device, setDevice] = React.useState<BackupCounts | null>(null);
  const [deviceUnreadable, setDeviceUnreadable] = React.useState(0);
  const [writing, setWriting] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [result, setResult] = React.useState<RestoreSummary | null>(null);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const inputId = React.useId();

  const pointId = source.kind === 'point' ? source.id : null;
  const { state } = check;
  const checked = state.phase === 'ready' ? state.result : null;
  const conflictLines = useConflictLines(checked);

  // 打开时读出恢复点（只在恢复到恢复点时），并读出这台设备上现在的数量。
  React.useEffect(() => {
    if (!open) return;
    let active = true;
    if (pointId !== null) {
      setPoint({ phase: 'loading' });
      services.dataTransaction.getRestorePoint(pointId).then(
        (outcome) => {
          if (!active) return;
          if (!outcome.ok) {
            setPoint({ phase: 'error' });
            return;
          }
          const { summary, tables } = outcome.value;
          // 与"下载为备份文件"同一条路径：先升级，再数有多少行读不出来。
          setPoint({
            phase: 'ready',
            createdAt: summary.createdAt,
            counts: summary.counts,
            unreadable: countUnreadable(migrateTables(tables, summary.schemaVersion)),
          });
        },
        () => {
          if (!active) return;
          logErrorCode('RESTORE_FAILED');
          setPoint({ phase: 'error' });
        },
      );
    }
    // 这台设备上读不出来的行数：读取失败时不显示提示，也不阻止恢复。
    setDeviceUnreadable(0);
    services.dataTransaction.countUnreadableRows().then(
      (outcome) => {
        if (!active) return;
        if (outcome.ok) setDeviceUnreadable(outcome.value);
        else logErrorCode('RESTORE_FAILED');
      },
      () => {
        if (active) logErrorCode('RESTORE_FAILED');
      },
    );
    Promise.all([
      services.facts.listPeople({ includeArchived: true }),
      services.facts.listTrips({ profileId: 'all' }),
      services.planner.listPlannedTrips(),
    ]).then(
      ([people, trips, planned]) => {
        if (active) {
          setDevice({
            people: people.length,
            trips: trips.length,
            plannedTrips: planned.items.length,
          });
        }
      },
      () => {
        if (active) setDevice(null);
      },
    );
    return () => {
      active = false;
    };
  }, [open, pointId, services]);

  const step: Step = result
    ? 'result'
    : writing
      ? 'writing'
      : pointId !== null
        ? point.phase === 'ready'
          ? 'preview'
          : point.phase === 'error'
            ? 'error'
            : 'loading'
        : state.phase === 'ready'
          ? 'preview'
          : state.phase === 'checking'
            ? 'checking'
            : state.phase === 'error'
              ? 'error'
              : 'pick';

  function clearAll() {
    check.reset();
    setFileName(null);
    setPoint({ phase: 'idle' });
    setDevice(null);
    setWriting(false);
    setFailed(false);
    setResult(null);
  }

  function close() {
    clearAll();
    onOpenChange(false);
  }

  function chooseFile(file: File) {
    setFileName(file.name);
    setFailed(false);
    void check.start(file);
  }

  async function confirm() {
    if (writing) return;
    if (pointId === null && checked === null) return;
    setWriting(true);
    setFailed(false);
    try {
      const outcome = await services.dataTransaction.replaceAll(
        pointId !== null
          ? { source: 'restorePoint', id: pointId }
          : { source: 'file', payload: (checked as CheckedBackup).payload },
      );
      if (outcome.ok) {
        // 恢复完成：丢弃备份对象，只留下结果摘要。
        check.reset();
        setFileName(null);
        setWriting(false);
        setResult(outcome.value);
        return;
      }
      logErrorCode('RESTORE_FAILED');
    } catch {
      logErrorCode('RESTORE_FAILED');
    }
    setWriting(false);
    setFailed(true);
  }

  const errorReason: RestoreFailureReason | null =
    state.phase === 'error' ? state.failure.reason : null;

  const description =
    step === 'pick'
      ? t('backup.restore.fileHint')
      : step === 'checking' || step === 'loading'
        ? t('backup.restore.checking')
        : step === 'preview'
          ? t('backup.restore.replaceNote')
          : step === 'writing'
            ? t('backup.restore.restoring')
            : step === 'result' && result
              ? t('backup.restore.done', {
                  people: counts.people(result.people),
                  trips: counts.trips(result.trips),
                })
              : pointId === null
                ? t('backup.restore.fileHint')
                : t('backup.restore.failed');

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else if (!writing) close();
      }}
    >
      <DialogContent
        closeLabel={t('common.close')}
        dismissible={!writing}
        className="max-w-2xl"
        data-testid="restore-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusRef.current?.focus();
        }}
      >
        <DialogTitle ref={titleRef} tabIndex={-1} data-testid="restore-title">
          {pointId !== null ? t('backup.restore.pointTitle') : t('backup.restore.title')}
        </DialogTitle>
        <DialogDescription data-testid="restore-step">{description}</DialogDescription>

        {pointId === null && (step === 'pick' || step === 'checking' || step === 'error') ? (
          <div className="grid gap-1.5" data-testid="restore-file-picker">
            <Label htmlFor={inputId}>{t('backup.restore.chooseFile')}</Label>
            {fileName === null ? null : (
              <p className="text-sm" data-testid="restore-selected-file">
                {fileName}
              </p>
            )}
            <input
              id={inputId}
              type="file"
              accept=".json,application/json"
              data-testid="restore-file-input"
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm file:mr-3 file:min-h-8 file:rounded file:border-0 file:bg-secondary file:px-3 file:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onChange={(event) => {
                const file = event.target.files?.[0];
                // 清空取值，同一个文件可以再选一次。
                const input = event.target;
                if (file) chooseFile(file);
                input.value = '';
              }}
            />
          </div>
        ) : null}

        {step === 'checking' || step === 'loading' ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p aria-live="polite" data-testid="restore-status">
              {t('backup.restore.checking')}
            </p>
            {step === 'checking' ? (
              <Button
                variant="outline"
                data-testid="restore-cancel-check-button"
                onClick={() => {
                  check.reset();
                  setFileName(null);
                }}
              >
                {t('backup.restore.stopChecking')}
              </Button>
            ) : null}
          </div>
        ) : null}

        {step === 'error' ? (
          <div role="alert" className="grid gap-2" data-testid="restore-rejected">
            {errorReason === null ? (
              <p>{t('backup.restore.failed')}</p>
            ) : (
              <>
                <p className="font-semibold">{t('backup.restore.rejected')}</p>
                <p data-testid="restore-reject-reason">
                  {errorReason === 'CHECK_FAILED'
                    ? t('backup.restore.failed')
                    : t(`backup.restore.reason.${errorReason}`)}
                </p>
                {state.phase === 'error' && state.failure.problemCount > 0 ? (
                  <RestoreProblems
                    problems={state.failure.problems}
                    problemCount={state.failure.problemCount}
                  />
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {step === 'preview' ? (
          <div className="grid gap-3" data-testid="restore-preview">
            <PerfMark name={PERF_MARKS.restorePreviewReady} />
            <h3 className="font-semibold">{t('backup.restore.previewTitle')}</h3>
            {checked !== null ? (
              <p data-testid="restore-backup-info">
                {t('backup.restore.backupInfo', {
                  time: dateTime(checked.payload.exportedAt),
                  version: checked.payload.appVersion,
                  ...RAW,
                })}
              </p>
            ) : point.phase === 'ready' ? (
              <p data-testid="restore-backup-info">
                {t('backup.restore.pointInfo', { time: dateTime(point.createdAt) })}
              </p>
            ) : null}
            <p data-testid="restore-in-backup">
              {t('backup.restore.inBackup', {
                counts: counts.line(
                  checked !== null ? checked.counts : point.phase === 'ready' ? point.counts : zero,
                ),
              })}
            </p>
            {device !== null ? (
              <p data-testid="restore-on-device">
                {t('backup.restore.onDevice', { counts: counts.line(device) })}
              </p>
            ) : null}
            {checked !== null && checked.conflicts.length > 0 ? (
              <section className="grid gap-1" data-testid="restore-conflicts">
                <h4 className="font-semibold">
                  {t('backup.restore.conflictsTitle', { count: checked.conflicts.length })}
                </h4>
                <ul className="grid list-disc gap-1 pl-5 text-sm">
                  {conflictLines.map((line) => (
                    <li key={line.key}>{line.text}</li>
                  ))}
                </ul>
                {checked.conflicts.length > MAX_CONFLICT_LINES ? (
                  <p className="text-sm text-muted-foreground">
                    {t('backup.restore.problemsShown', { shown: MAX_CONFLICT_LINES })}
                  </p>
                ) : null}
                <p className="text-sm">{t('backup.restore.conflictNote')}</p>
              </section>
            ) : null}
            {point.phase === 'ready' && point.unreadable > 0 ? (
              <p data-testid="restore-corrupt-note">
                {t('backup.restore.corruptNote', { count: point.unreadable })}
              </p>
            ) : null}
            {deviceUnreadable > 0 ? (
              <p data-testid="restore-device-unreadable-note">
                {t('backup.restore.deviceUnreadable', { count: deviceUnreadable })}
              </p>
            ) : null}
            <p data-testid="restore-other-tabs-note">{t('backup.restore.otherTabNote')}</p>
            {failed ? (
              <p role="alert" className="text-destructive" data-testid="restore-failed">
                {t('backup.restore.failed')}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" data-testid="restore-cancel-button" onClick={close}>
                {t('common.cancel')}
              </Button>
              <Button data-testid="restore-confirm-button" onClick={() => void confirm()}>
                {t('backup.restore.confirm')}
              </Button>
            </div>
          </div>
        ) : null}

        {step === 'writing' ? (
          <p role="status" data-testid="restore-writing">
            {t('backup.restore.restoring')}
          </p>
        ) : null}

        {step === 'result' && result ? (
          <div className="grid gap-3" data-testid="restore-result">
            <p role="status" data-testid="restore-result-summary">
              {t('backup.restore.done', {
                people: counts.people(result.people),
                trips: counts.trips(result.trips),
              })}
            </p>
            <p className="text-sm text-muted-foreground">{t('backup.restore.doneHint')}</p>
            <div className="flex justify-end">
              <Button data-testid="restore-done-button" onClick={close}>
                {t('common.close')}
              </Button>
            </div>
          </div>
        ) : null}

        {step === 'pick' || step === 'checking' || step === 'error' || step === 'loading' ? (
          <div className="flex justify-end">
            <Button variant="outline" data-testid="restore-close-button" onClick={close}>
              {step === 'error' ? t('common.close') : t('common.cancel')}
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

const zero: BackupCounts = { people: 0, trips: 0, plannedTrips: 0 };
