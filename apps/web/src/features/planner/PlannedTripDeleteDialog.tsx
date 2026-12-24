import * as React from 'react';
import type { PlannedTripWithParticipations } from '@resiva/domain';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { runSave } from '../../lib/save';
import { useTripLabels } from '../trips/tripRows';
import { plannedRange } from './plannedHelpers';

/**
 * 删除计划行程的确认框（functional-spec 第 4 节）：写明计划的日期和参与人，确认后删除这条计划和它的全部参与记录；
 * 取消不改数据，默认焦点在"取消"。`remove` 是已转换的计划"从列表移除"：只删计划记录，实际出行保留。
 * 提交进行中不可关闭，所有按钮禁用。调用方只在要删除时才挂载它。
 */
export function PlannedTripDeleteDialog({
  item,
  kind,
  onClose,
}: {
  item: PlannedTripWithParticipations;
  kind: 'delete' | 'remove';
  onClose: () => void;
}) {
  const { t, date, personName, joinNames } = useTripLabels();
  const { services } = useApp();
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const range = plannedRange(item);
  const names = joinNames(item.participations.map((row) => personName(row.profileId)));

  async function confirm() {
    setBusy(true);
    setFailed(false);
    const outcome = await runSave(() => services.planner.deletePlannedTrip(item.plannedTrip.id));
    // 这条计划已经不在了（别处删掉了）也算完成。
    if (
      outcome.kind === 'ok' ||
      (outcome.kind === 'invalid' && outcome.error.code === 'NOT_FOUND')
    ) {
      onClose();
      return;
    }
    setBusy(false);
    setFailed(true);
  }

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
        data-testid="planned-delete-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document
            .querySelector<HTMLElement>('[data-testid="planned-delete-cancel-button"]')
            ?.focus();
        }}
      >
        <DialogTitle>
          {t(kind === 'delete' ? 'planner.deleteTitle' : 'planner.removeTitle')}
        </DialogTitle>
        <DialogDescription data-testid="planned-delete-description">
          {kind === 'delete'
            ? t('planner.deleteBody', { names, from: date(range.from), to: date(range.to) })
            : t('planner.removeBody')}
        </DialogDescription>
        {failed ? (
          <p role="alert" className="text-destructive" data-testid="planned-delete-failed">
            {t('planner.deleteFailed')}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            disabled={busy}
            data-testid="planned-delete-cancel-button"
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            data-testid="planned-delete-confirm-button"
            onClick={confirm}
          >
            {busy
              ? t('common.saving')
              : t(kind === 'delete' ? 'common.delete' : 'planner.removeFromList')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
