import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { TripChangeScope } from '@resiva/domain';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@resiva/ui';

/**
 * "改谁 / 删谁"（WF2 第 2 步、WF3 第 2 步）：只改这一个人，或所有同行人。
 * 默认选中并聚焦"只改这一个人"。只有一个参与人的出行不会打开这个对话框（由调用方判断）。
 */
export function TripScopeDialog({
  open,
  action,
  name,
  onChoose,
  onCancel,
}: {
  open: boolean;
  action: 'update' | 'delete';
  name: string;
  onChoose: (scope: TripChangeScope) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [scope, setScope] = React.useState<TripChangeScope>('this-person');
  const firstRef = React.useRef<HTMLInputElement>(null);
  const del = action === 'delete';
  const options: Array<{ value: TripChangeScope; label: string; hint: string }> = [
    {
      value: 'this-person',
      label: t('trips.scopeThisPerson', { name }),
      hint: t(del ? 'trips.scopeDeleteThisPersonHint' : 'trips.scopeThisPersonHint', { name }),
    },
    {
      value: 'all-participants',
      label: t('trips.scopeAll'),
      hint: t(del ? 'trips.scopeDeleteAllHint' : 'trips.scopeAllHint'),
    },
  ];
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent
        closeLabel={t('common.close')}
        data-testid="trip-scope-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          firstRef.current?.focus();
        }}
      >
        <DialogTitle>{t(del ? 'trips.scopeDeleteTitle' : 'trips.scopeTitle')}</DialogTitle>
        <DialogDescription className="sr-only">{t('trips.participantsHint')}</DialogDescription>
        <fieldset className="grid gap-2">
          <legend className="sr-only">
            {t(del ? 'trips.scopeDeleteTitle' : 'trips.scopeTitle')}
          </legend>
          {options.map((option, index) => (
            <label
              key={option.value}
              className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border p-3"
            >
              <input
                ref={index === 0 ? firstRef : undefined}
                type="radio"
                name="trip-scope"
                value={option.value}
                checked={scope === option.value}
                className="mt-1 h-5 w-5"
                data-testid={`trip-scope-${option.value}-radio`}
                onChange={() => setScope(option.value)}
              />
              <span className="grid gap-0.5">
                <span className="font-medium">{option.label}</span>
                <span className="text-sm text-muted-foreground">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button variant="outline" data-testid="trip-scope-cancel-button" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button data-testid="trip-scope-continue-button" onClick={() => onChoose(scope)}>
            {t('common.continue')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
