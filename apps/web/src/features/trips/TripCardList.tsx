import { Card } from '@resiva/ui';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { companionsText, RowActions, type TripRowHandlers } from './TripRowParts';
import { useTripLabels, type TripRow } from './tripRows';

/** 手机宽度的出行卡片：显示的内容和表格相同，一张卡片是一个人的一次出行。 */
export function TripCardList({
  rows,
  onEdit,
  onDelete,
}: { rows: ReadonlyArray<TripRow> } & TripRowHandlers) {
  const labels = useTripLabels();
  const { t, personName, range, destinations } = labels;
  return (
    <ul className="grid gap-3" aria-label={t('trips.listCaption')} data-testid="trip-list">
      <PerfMark name={PERF_MARKS.tripsListReady} />
      {rows.map((row) => {
        const { participation, item } = row;
        const names = destinations(item.trip);
        return (
          <li
            key={row.key}
            id={`trip-row-${row.key}`}
            data-trip-id={item.trip.id}
            tabIndex={-1}
            data-testid="trip-list-row"
          >
            <Card className="flex items-start justify-between gap-2 p-4">
              <div className="grid gap-0.5">
                <p className="font-medium">{personName(participation.profileId)}</p>
                <p>{range(participation)}</p>
                <p className="text-sm text-muted-foreground">
                  {names.length > 0 ? labels.joinNames(names) : t('trips.destinationsNone')}
                </p>
                {item.trip.purpose ? (
                  <p className="text-sm text-muted-foreground">{item.trip.purpose}</p>
                ) : null}
                <p className="text-sm text-muted-foreground">{companionsText(labels, row, true)}</p>
              </div>
              <RowActions row={row} onEdit={onEdit} onDelete={onDelete} />
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
