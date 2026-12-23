import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@resiva/ui';
import { useTripLabels, type TripRow } from './tripRows';

export interface TripRowHandlers {
  readonly onEdit: (row: TripRow) => void;
  readonly onDelete: (row: TripRow) => void;
}

/** 一行的"编辑"和"删除"：作用于这一行所属的出行，这一行的人是"只改（删）这一个人"里的那个人。 */
export function RowActions({ row, onEdit, onDelete }: { row: TripRow } & TripRowHandlers) {
  const { t, personName, range } = useTripLabels();
  const name = personName(row.participation.profileId);
  const text = range(row.participation);
  return (
    <div className="flex gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('trips.rowEditAria', { name, range: text })}
        data-testid="trip-list-edit-button"
        onClick={() => onEdit(row)}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('trips.rowDeleteAria', { name, range: text })}
        data-testid="trip-list-delete-button"
        onClick={() => onDelete(row)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  );
}

/** 同行人一栏：没有其他人时写明。 */
export function companionsText(
  labels: ReturnType<typeof useTripLabels>,
  row: TripRow,
  withPrefix: boolean,
): string {
  const names = labels.companions(row);
  if (names.length === 0) return labels.t('trips.companionsNone');
  const joined = labels.joinNames(names);
  return withPrefix ? labels.t('trips.companions', { names: joined }) : joined;
}
