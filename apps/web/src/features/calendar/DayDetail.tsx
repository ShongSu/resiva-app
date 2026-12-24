import { useTranslation } from 'react-i18next';
import type { DailyStatus, Id, IsoDate } from '@resiva/domain';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@resiva/ui';
import { useDisplayDate } from '../../lib/useLanguage';

export interface DayTrip {
  readonly tripId: Id;
  readonly from: IsoDate;
  /** null 表示进行中。 */
  readonly to: IsoDate | null;
}

export interface DayPlan {
  readonly plannedTripId: Id;
  readonly from: IsoDate;
  readonly to: IsoDate;
}

/**
 * 一天的详情（functional-spec 第 6.3 节）：日期、状态全称、身份类型、所在的出行和计划。
 * "查看出行"跳到实际标签并定位那条出行。沿用对话框的焦点管理：Esc 关闭，焦点回到那一天。
 * 调用方只在选了一天时才挂载它。
 */
export function DayDetail({
  date,
  status,
  beforeTracking,
  trips,
  plans,
  onClose,
  onViewTrip,
}: {
  date: IsoDate;
  status: DailyStatus | undefined;
  beforeTracking: boolean;
  trips: ReadonlyArray<DayTrip>;
  plans: ReadonlyArray<DayPlan>;
  onClose: () => void;
  onViewTrip: (tripId: Id) => void;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        closeLabel={t('calendar.detail.close')}
        data-testid="calendar-detail"
        onCloseAutoFocus={(event) => {
          // 焦点回到这一天的格子；格子不在了（换月）时用默认行为。
          const cell = document.querySelector<HTMLElement>(`[data-date="${date}"]`);
          if (cell) {
            event.preventDefault();
            cell.focus();
          }
        }}
      >
        <DialogTitle>{t('calendar.detail.title', { date: display(date) })}</DialogTitle>
        <DialogDescription asChild>
          <div className="grid gap-1">
            {beforeTracking || status === undefined ? (
              <p data-testid="calendar-detail-before-tracking">
                {t('calendar.detail.beforeTracking')}
              </p>
            ) : (
              <>
                <p data-testid="calendar-detail-state">
                  {t('calendar.detail.state', { state: t(`calendar.state.${status.state}`) })}
                </p>
                <p data-testid="calendar-detail-status">
                  {t('calendar.detail.immigrationStatus', {
                    status: t(`calendar.immigrationStatus.${status.qualifyingStatus}`),
                  })}
                </p>
              </>
            )}
          </div>
        </DialogDescription>
        {trips.length > 0 ? (
          <section className="grid gap-2" data-testid="calendar-detail-trips">
            <h3 className="font-semibold">{t('calendar.detail.tripsHeading')}</h3>
            <ul className="grid gap-2">
              {trips.map((trip) => (
                <li key={trip.tripId} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {trip.to === null
                      ? t('calendar.detail.tripOngoing', { from: display(trip.from) })
                      : t('calendar.detail.tripRange', {
                          from: display(trip.from),
                          to: display(trip.to),
                        })}
                  </span>
                  <Button
                    variant="outline"
                    data-testid="calendar-detail-view-trip"
                    onClick={() => onViewTrip(trip.tripId)}
                  >
                    {t('calendar.detail.viewTrip')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {plans.length > 0 ? (
          <section className="grid gap-2" data-testid="calendar-detail-plans">
            <h3 className="font-semibold">{t('calendar.detail.plannedHeading')}</h3>
            <ul className="grid gap-1">
              {plans.map((plan) => (
                <li key={plan.plannedTripId}>
                  {t('calendar.detail.plannedRange', {
                    from: display(plan.from),
                    to: display(plan.to),
                  })}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {trips.length === 0 && plans.length === 0 ? (
          <p data-testid="calendar-detail-none">{t('calendar.detail.none')}</p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
