import * as React from 'react';
import {
  computeTripBasis,
  type TripChange,
  type TripChangeScope,
  type TripListItem,
} from '@resiva/domain';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@resiva/ui';
import { TripChangePreviewBody, useTripChangeFlow } from './TripChangePreviewDialog';
import { useTripLabels, type TripRow } from './tripRows';
import { useFreshTrip } from './useFreshTrip';

const NO_PROFILE = () => undefined;

function DeleteContent({
  row,
  item,
  scope,
  onClose,
  onBusy,
}: {
  row: TripRow;
  item: TripListItem;
  scope: TripChangeScope;
  onClose: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const { t, date } = useTripLabels();
  const [change] = React.useState<TripChange>(() => ({
    kind: 'delete',
    tripId: item.trip.id,
    scope,
    profileId: row.participation.profileId,
    basis: computeTripBasis(item),
  }));
  const flow = useTripChangeFlow(change, NO_PROFILE, 'trips.deleteFailed');
  React.useEffect(() => onBusy(flow.submitting), [flow.submitting, onBusy]);
  const { departureDate, returnDate } = row.participation;
  return (
    <>
      <DialogDescription data-testid="trip-delete-description">
        {returnDate === null
          ? t('trips.deleteConfirmBodyOngoing', { from: date(departureDate) })
          : t('trips.deleteConfirmBody', { from: date(departureDate), to: date(returnDate) })}
      </DialogDescription>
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
          autoFocus
          data-testid="trip-delete-cancel-button"
          onClick={onClose}
        >
          {t('common.cancel')}
        </Button>
        <Button
          variant="destructive"
          disabled={!flow.canConfirm}
          data-testid="trip-delete-confirm-button"
          onClick={async () => {
            if (await flow.apply()) onClose();
          }}
        >
          {flow.submitting ? t('common.saving') : t('common.delete')}
        </Button>
      </div>
    </>
  );
}

/**
 * 删除确认（WF3）：打开时重新读取这次出行，先预览再确认；默认焦点在"取消"。
 * 提交进行中不可关闭，所有按钮禁用。调用方只在要删除时才挂载它。
 */
export function TripDeleteDialog({
  row,
  scope,
  onClose,
}: {
  row: TripRow;
  scope: TripChangeScope;
  onClose: () => void;
}) {
  const { t } = useTripLabels();
  const fresh = useFreshTrip(row.item.trip.id, row.participation.profileId);
  const [busy, setBusy] = React.useState(false);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        closeLabel={t('common.close')}
        dismissible={!busy}
        data-testid="trip-delete-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document.querySelector<HTMLElement>('[data-testid="trip-delete-cancel-button"]')?.focus();
        }}
      >
        <DialogTitle>{t('trips.deleteConfirmTitle')}</DialogTitle>
        {fresh.status === 'ready' ? (
          <DeleteContent
            row={row}
            item={fresh.item}
            scope={scope}
            onClose={onClose}
            onBusy={setBusy}
          />
        ) : (
          <>
            <DialogDescription>
              {fresh.status === 'loading'
                ? t('trips.previewLoading')
                : fresh.status === 'missing'
                  ? t('trips.previewNotFound')
                  : t('trips.loadFailed', { code: fresh.code })}
            </DialogDescription>
            <div className="flex justify-end">
              <Button
                variant="outline"
                autoFocus
                data-testid="trip-delete-cancel-button"
                onClick={onClose}
              >
                {t('common.cancel')}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
