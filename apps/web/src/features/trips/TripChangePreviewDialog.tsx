import * as React from 'react';
import { isStorageFailure, type Id, type TripChange, type TripChangePreview } from '@resiva/domain';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';
import { runSave } from '../../lib/save';
import { describeConflicts, type ConflictInfo } from './tripConflicts';
import { useTripLabels } from './tripRows';

type FlowStatus = 'loading' | 'ready' | 'failed';

/**
 * 预览和确认的共用流程：打开时调用 previewTripChange（只读），确认时调用 applyTripChange。
 * 预览读取失败、有冲突或正在提交时都不能确认；所有错误只经 logErrorCode 记代码。
 */
export function useTripChangeFlow(
  change: TripChange,
  profileAt: (index: number) => Id | undefined,
  applyFailedKey: 'trips.applyFailed' | 'trips.deleteFailed',
) {
  const { services } = useApp();
  const { t } = useTripLabels();
  const [status, setStatus] = React.useState<FlowStatus>('loading');
  const [preview, setPreview] = React.useState<TripChangePreview | null>(null);
  const [conflicts, setConflicts] = React.useState<ConflictInfo[]>([]);
  const [message, setMessage] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const profileAtRef = React.useRef(profileAt);
  profileAtRef.current = profileAt;

  const messageFor = React.useCallback(
    (code: string) => {
      if (code === 'STALE') return t('trips.previewStale');
      if (code === 'NOT_FOUND') return t('trips.previewNotFound');
      return t('trips.previewFailed', { code });
    },
    [t],
  );

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await services.facts.previewTripChange(change);
        if (!active) return;
        if (!result.ok) {
          setMessage(messageFor(result.error.issues[0]?.code ?? result.error.code));
          setStatus('failed');
          return;
        }
        setPreview(result.value);
        if (result.value.kind === 'update' && result.value.conflicts.length > 0) {
          const found = await describeConflicts(services, result.value.conflicts, (index) =>
            profileAtRef.current(index),
          );
          if (active) setConflicts(found);
        }
        if (active) setStatus('ready');
      } catch (error) {
        const code = isStorageFailure(error) ? error.reason : 'STORAGE_WRITE_FAILED';
        logErrorCode(code);
        if (!active) return;
        setMessage(messageFor(code));
        setStatus('failed');
      }
    })();
    return () => {
      active = false;
    };
  }, [services, change, messageFor]);

  const hasConflicts =
    preview?.kind === 'update' && (preview.conflicts.length > 0 || conflicts.length > 0);

  async function apply(): Promise<boolean> {
    setSubmitting(true);
    setMessage(null);
    const outcome = await runSave(() => services.facts.applyTripChange(change));
    setSubmitting(false);
    if (outcome.kind === 'ok') return true;
    setMessage(
      outcome.kind === 'failed'
        ? t(applyFailedKey)
        : messageFor(outcome.error.issues[0]?.code ?? outcome.error.code),
    );
    return false;
  }

  return {
    status,
    preview,
    conflicts,
    message,
    submitting,
    canConfirm: status === 'ready' && !hasConflicts && !submitting,
    apply,
  };
}

function Group({
  title,
  children,
  testId,
}: {
  title: string;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <section className="grid gap-1" data-testid={testId}>
      <h3 className="font-medium">{title}</h3>
      <ul className="grid gap-1 pl-5 list-disc">{children}</ul>
    </section>
  );
}

/** 预览内容（更新和删除共用）：按"将改动、保持不变、新增、移除、冲突"分组。 */
export function TripChangePreviewBody({
  status,
  preview,
  conflicts,
  message,
}: Pick<ReturnType<typeof useTripChangeFlow>, 'status' | 'preview' | 'conflicts' | 'message'>) {
  const { t, personName, range, conflictText } = useTripLabels();
  return (
    <div className="grid gap-3" data-testid="trip-preview">
      {status === 'loading' ? <p role="status">{t('trips.previewLoading')}</p> : null}
      {message ? (
        <p role="alert" className="text-destructive" data-testid="trip-preview-error">
          {message}
        </p>
      ) : null}
      {preview?.kind === 'update' ? (
        <>
          {preview.changed.length === 0 &&
          preview.added.length === 0 &&
          preview.removed.length === 0 &&
          !preview.commonChanged ? (
            <p data-testid="trip-preview-no-changes">{t('trips.previewNoChanges')}</p>
          ) : null}
          {preview.changed.length > 0 ? (
            <Group title={t('trips.previewChanged')} testId="trip-preview-changed">
              {preview.changed.map((item) => (
                <li key={item.profileId}>
                  {t('trips.previewChangedItem', {
                    name: personName(item.profileId),
                    from: range(item.from),
                    to: range(item.to),
                  })}
                </li>
              ))}
            </Group>
          ) : null}
          {preview.unchanged.some((item) => item.reason === 'individually-set') ? (
            <Group title={t('trips.previewUnchanged')} testId="trip-preview-unchanged">
              {preview.unchanged
                .filter((item) => item.reason === 'individually-set')
                .map((item) => (
                  <li key={item.profileId}>
                    {t('trips.previewUnchangedIndividual', { name: personName(item.profileId) })}
                  </li>
                ))}
            </Group>
          ) : null}
          {preview.added.length > 0 ? (
            <Group title={t('trips.previewAdded')} testId="trip-preview-added">
              {preview.added.map((item) => (
                <li key={item.profileId}>
                  {t('trips.previewAddedItem', {
                    name: personName(item.profileId),
                    range: range(item),
                  })}
                </li>
              ))}
            </Group>
          ) : null}
          {preview.removed.length > 0 ? (
            <Group title={t('trips.previewRemoved')} testId="trip-preview-removed">
              {preview.removed.map((item) => (
                <li key={item.profileId}>{personName(item.profileId)}</li>
              ))}
            </Group>
          ) : null}
          {preview.commonChanged ? (
            <p data-testid="trip-preview-common-changed">{t('trips.previewCommonChanged')}</p>
          ) : null}
          {conflicts.length > 0 ? (
            <ul
              className="grid gap-1 text-destructive"
              role="alert"
              data-testid="trip-preview-conflicts"
            >
              {conflicts.map((conflict) => (
                <li key={`${conflict.profileId}-${conflict.tripId}`}>
                  {conflictText(conflict, 'preview')}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      {preview?.kind === 'delete' ? (
        <>
          <Group title={t('trips.deleteRemoved')} testId="trip-preview-removed">
            {preview.removed.map((item) => (
              <li key={item.profileId}>{personName(item.profileId)}</li>
            ))}
          </Group>
          {preview.kept.length > 0 ? (
            <Group title={t('trips.deleteKept')} testId="trip-preview-kept">
              {preview.kept.map((item) => (
                <li key={item.profileId}>{personName(item.profileId)}</li>
              ))}
            </Group>
          ) : null}
          {preview.tripDeleted ? (
            <p data-testid="trip-preview-trip-deleted">{t('trips.deleteTripDeleted')}</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** 编辑共享出行的预览对话框（WF2 第 5、6 步）：提交中不可关闭，所有按钮禁用。 */
export function TripChangePreviewDialog({
  change,
  profileAt,
  onClose,
  onApplied,
}: {
  change: TripChange;
  profileAt: (index: number) => Id | undefined;
  onClose: () => void;
  onApplied: () => void;
}) {
  const { t } = useTripLabels();
  const flow = useTripChangeFlow(change, profileAt, 'trips.applyFailed');
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !flow.submitting) onClose();
      }}
    >
      <DialogContent
        closeLabel={t('common.close')}
        dismissible={!flow.submitting}
        data-testid="trip-preview-dialog"
      >
        <DialogTitle>{t('trips.previewTitle')}</DialogTitle>
        <DialogDescription className="sr-only">{t('trips.previewTitle')}</DialogDescription>
        <TripChangePreviewBody
          status={flow.status}
          preview={flow.preview}
          conflicts={flow.conflicts}
          message={flow.message}
        />
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            disabled={flow.submitting}
            data-testid="trip-preview-cancel-button"
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!flow.canConfirm}
            data-testid="trip-preview-confirm-button"
            onClick={async () => {
              if (await flow.apply()) onApplied();
            }}
          >
            {flow.submitting ? t('common.saving') : t('trips.confirm')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
