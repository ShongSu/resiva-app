import * as React from 'react';
import { useNavigate } from 'react-router';
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { Id, PlannedTripWithParticipations } from '@resiva/domain';
import { Button, Checkbox } from '@resiva/ui';
import { destinationName, useTripLabels } from '../trips/tripRows';
import { plannedRange, type OverlapFlags } from './plannedHelpers';

/** 计划列表的共同输入：当前人员（决定显示谁的日期）。 */
interface RowContext {
  readonly profileId: Id;
}

function usePlannedText(item: PlannedTripWithParticipations, profileId: Id) {
  const labels = useTripLabels();
  const { t, language, personName, joinNames, date } = labels;
  const { from, to } = plannedRange(item, profileId);
  const range = t('common.range', { from: date(from), to: date(to) });
  const names = joinNames(item.participations.map((row) => personName(row.profileId)));
  const places = (item.plannedTrip.destinations ?? []).map((value) =>
    destinationName(value, language),
  );
  return { t, range, names, places, purpose: item.plannedTrip.purpose };
}

export interface PlannedRowHandlers {
  readonly onEdit: (item: PlannedTripWithParticipations) => void;
  readonly onDelete: (item: PlannedTripWithParticipations) => void;
  readonly onConvert: (item: PlannedTripWithParticipations) => void;
}

/** 一条未转换的计划：勾选框、日期、参与人、目的地、"计划中"标记、重叠提醒、三个操作。 */
export function PlannedTripRow({
  item,
  profileId,
  selected,
  selectDisabled,
  flags,
  onToggle,
  onEdit,
  onDelete,
  onConvert,
}: RowContext &
  PlannedRowHandlers & {
    item: PlannedTripWithParticipations;
    selected: boolean;
    /** 已选满上限且这条没选中：勾选框不可用。 */
    selectDisabled: boolean;
    flags: OverlapFlags | undefined;
    onToggle: (id: Id, checked: boolean) => void;
  }) {
  const { t, range, names, places, purpose } = usePlannedText(item, profileId);
  const id = item.plannedTrip.id;
  return (
    <li
      className="grid gap-2 rounded-md border border-border p-3"
      data-testid="planned-row"
      data-planned-id={id}
    >
      <div className="flex items-start gap-3">
        <label className="flex min-h-11 min-w-11 shrink-0 items-center justify-center">
          <Checkbox
            id={`planned-select-${id}`}
            checked={selected}
            disabled={selectDisabled}
            aria-label={t('planner.selectForCompare', { range, names })}
            data-testid="planned-select-checkbox"
            onCheckedChange={(checked) => onToggle(id, checked === true)}
          />
        </label>
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="min-w-0 break-words font-medium" data-testid="planned-row-range">
            {range}
          </p>
          <p className="min-w-0 break-words text-sm" data-testid="planned-row-names">
            {names}
          </p>
          {places.length > 0 || purpose ? (
            <p className="min-w-0 break-words text-sm text-muted-foreground">
              {[...places, ...(purpose ? [purpose] : [])].join(' · ')}
            </p>
          ) : null}
          <p
            className="flex items-center gap-2 text-sm font-medium"
            data-testid="planned-row-status"
          >
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t('planner.statusPlanned')}
          </p>
          {flags?.plan ? (
            <p
              className="flex items-center gap-2 text-sm text-amber-800 dark:text-amber-300"
              data-testid="planned-row-overlap-plan"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('planner.overlapPlan')}
            </p>
          ) : null}
          {flags?.actual ? (
            <p
              className="flex items-center gap-2 text-sm text-amber-800 dark:text-amber-300"
              data-testid="planned-row-overlap-actual"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('planner.overlapActual')}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-1">
        <Button
          variant="outline"
          size="sm"
          aria-label={t('planner.convertAria', { range })}
          data-testid="planned-convert-button"
          onClick={() => onConvert(item)}
        >
          {t('planner.convert')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('planner.editAria', { range })}
          data-testid="planned-edit-button"
          onClick={() => onEdit(item)}
        >
          <Pencil aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('planner.deleteAria', { range })}
          data-testid="planned-delete-button"
          onClick={() => onDelete(item)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}

/** 已转为实际的分组：默认折叠；"查看实际出行"跳到实际标签；实际出行已删除时只显示文字。 */
export function ConvertedPlansGroup({
  items,
  profileId,
  actualTripIds,
  onRemove,
}: RowContext & {
  items: ReadonlyArray<PlannedTripWithParticipations>;
  /** 现有实际出行的 id；用来判断对应的实际出行是否还在。 */
  actualTripIds: ReadonlySet<Id>;
  onRemove: (item: PlannedTripWithParticipations) => void;
}) {
  const { t } = useTripLabels();
  const navigate = useNavigate();
  const [open, setOpen] = React.useState(false);
  if (items.length === 0) return null;
  return (
    <section className="grid gap-2" data-testid="planned-converted-group">
      <h3 className="text-base font-semibold">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="planned-converted-list"
          data-testid="planned-converted-toggle"
          className="flex min-h-11 items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setOpen((current) => !current)}
        >
          {open ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          )}
          {t('planner.convertedGroup', { count: items.length })}
        </button>
      </h3>
      {open ? (
        <ul id="planned-converted-list" className="grid gap-2">
          {items.map((item) => (
            <ConvertedRow
              key={item.plannedTrip.id}
              item={item}
              profileId={profileId}
              actualExists={
                item.plannedTrip.convertedTripId !== undefined &&
                actualTripIds.has(item.plannedTrip.convertedTripId)
              }
              onView={() =>
                navigate('/trips', { state: { focusTripId: item.plannedTrip.convertedTripId } })
              }
              onRemove={() => onRemove(item)}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function ConvertedRow({
  item,
  profileId,
  actualExists,
  onView,
  onRemove,
}: RowContext & {
  item: PlannedTripWithParticipations;
  actualExists: boolean;
  onView: () => void;
  onRemove: () => void;
}) {
  const { t, range, names } = usePlannedText(item, profileId);
  return (
    <li
      className="grid gap-2 rounded-md border border-border p-3"
      data-testid="planned-converted-row"
      data-planned-id={item.plannedTrip.id}
    >
      <p className="min-w-0 break-words font-medium">{range}</p>
      <p className="min-w-0 break-words text-sm">{names}</p>
      <p className="text-sm">{t('planner.statusConverted')}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {actualExists ? (
          <Button
            variant="link"
            className="px-0"
            data-testid="planned-view-actual-button"
            onClick={onView}
          >
            {t('planner.viewActual')}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground" data-testid="planned-actual-deleted">
            {t('planner.actualDeleted')}
          </p>
        )}
        <Button variant="outline" size="sm" data-testid="planned-remove-button" onClick={onRemove}>
          {t('planner.removeFromList')}
        </Button>
      </div>
    </li>
  );
}
