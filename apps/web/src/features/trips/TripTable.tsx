import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { companionsText, RowActions, type TripRowHandlers } from './TripRowParts';
import { useTripLabels, type TripRow } from './tripRows';

/** 桌面（不小于 768 px）的出行表格：一行是一个人的一次出行，不显示天数（WF4 第 2 步）。 */
export function TripTable({
  rows,
  onEdit,
  onDelete,
}: { rows: ReadonlyArray<TripRow> } & TripRowHandlers) {
  const labels = useTripLabels();
  const { t, date, personName, destinations } = labels;
  const headers = [
    'columnPerson',
    'columnDeparture',
    'columnReturn',
    'columnDestinations',
    'columnPurpose',
    'columnCompanions',
    'columnActions',
  ] as const;
  return (
    <table className="w-full text-left" data-testid="trip-list">
      <PerfMark name={PERF_MARKS.tripsListReady} />
      <caption className="sr-only">{t('trips.listCaption')}</caption>
      <thead>
        <tr className="border-b border-border">
          {headers.map((key) => (
            <th key={key} scope="col" className="py-2 pr-3">
              {t(`trips.${key}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const { participation, item } = row;
          const names = destinations(item.trip);
          return (
            <tr
              key={row.key}
              id={`trip-row-${row.key}`}
              data-trip-id={item.trip.id}
              tabIndex={-1}
              className="border-b border-border align-top"
              data-testid="trip-list-row"
            >
              <td className="py-2 pr-3">{personName(participation.profileId)}</td>
              <td className="py-2 pr-3">{date(participation.departureDate)}</td>
              <td className="py-2 pr-3">
                {participation.returnDate === null
                  ? t('trips.ongoing')
                  : date(participation.returnDate)}
              </td>
              <td className="py-2 pr-3">
                {names.length > 0 ? labels.joinNames(names) : t('trips.destinationsNone')}
              </td>
              <td className="py-2 pr-3">{item.trip.purpose ?? ''}</td>
              <td className="py-2 pr-3">{companionsText(labels, row, false)}</td>
              <td className="py-2">
                <RowActions row={row} onEdit={onEdit} onDelete={onDelete} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
