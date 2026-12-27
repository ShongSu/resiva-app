import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { Id, TripChangeScope } from '@resiva/domain';
import { Button } from '@resiva/ui';
import { addDays } from '@resiva/domain';
import { useApp, useCurrentPerson } from '../../app/AppContext';
import { TABLE_QUERY, useMediaQuery } from '../../lib/useMediaQuery';
import { useLanguage } from '../../lib/useLanguage';
import { ImportCsvButton } from '../import/ImportCsvButton';
import { TripCardList } from './TripCardList';
import { TripDeleteDialog } from './TripDeleteDialog';
import {
  DEFAULT_TRIP_FILTERS,
  isDefaultFilters,
  toStorageFilter,
  TripFilters,
  type TripFilterState,
} from './TripFilters';
import { TripForm, type EditingTrip } from './TripForm';
import { TripScopeDialog } from './TripScopeDialog';
import { TripSearchBox } from './TripSearchBox';
import { TripTable } from './TripTable';
import {
  expandRows,
  sumFullDaysAbroad,
  tripMatchesSearch,
  useTripLabels,
  type TripRow,
} from './tripRows';
import { useTripList } from './useTripList';

function EmptyState({ filtered, onClear }: { filtered: boolean; onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="grid justify-items-start gap-3" data-testid="trip-list-empty">
      <p>{filtered ? t('trips.noMatches') : t('trips.none')}</p>
      {filtered ? (
        <Button variant="outline" data-testid="trip-empty-clear-button" onClick={onClear}>
          {t('trips.clearFilters')}
        </Button>
      ) : null}
    </div>
  );
}

/** 列表底部的合计：按当前筛选和搜索列出的行，整天在外天数之和。 */
function FullDaysTotalLine({
  rows,
  period,
}: {
  rows: ReadonlyArray<TripRow>;
  period: { from?: string; to?: string } | undefined;
}) {
  const { t } = useTranslation();
  const { date } = useTripLabels();
  const { today } = useApp();
  const knownThrough = addDays(today(), -1);
  const total = sumFullDaysAbroad(rows, knownThrough, period);
  return (
    <div className="grid gap-1 border-t border-border pt-3" data-testid="trip-full-days-total">
      <p className="font-semibold" data-testid="trip-full-days-total-value">
        {t('trips.fullDaysTotal', { count: total.days })}
        {total.people > 1 ? t('trips.fullDaysTotalPeople', { people: total.people }) : null}
      </p>
      {period ? (
        <p className="text-sm text-muted-foreground">{t('trips.fullDaysTotalPeriod')}</p>
      ) : null}
      {total.ongoing > 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('trips.fullDaysTotalOngoing', { date: date(knownThrough) })}
        </p>
      ) : null}
    </div>
  );
}

/**
 * "实际"标签（WF4）：筛选、搜索、表格或卡片、添加、编辑、删除。
 * 一行是一条参与记录；筛选和搜索条件只在内存里，搜索不调用存储。
 */
export function ActualTripsTab({
  filters,
  onFiltersChange,
  focusTripId,
}: {
  filters: TripFilterState;
  onFiltersChange: (patch: Partial<TripFilterState>) => void;
  focusTripId?: Id | undefined;
}) {
  const { t, personName } = useTripLabels();
  const language = useLanguage();
  const person = useCurrentPerson();
  const isTable = useMediaQuery(TABLE_QUERY);
  const [form, setForm] = React.useState<{ editing?: EditingTrip } | null>(null);
  const [scopePrompt, setScopePrompt] = React.useState<{
    row: TripRow;
    action: 'update' | 'delete';
  } | null>(null);
  const [deleting, setDeleting] = React.useState<{ row: TripRow; scope: TripChangeScope } | null>(
    null,
  );

  const currentId = person?.id ?? null;
  const shownFilter = toStorageFilter(filters, currentId);
  // 年份和国家选项来自这个人的全部出行；时间、国家、状态条件不为空时才多读一次。
  const base = useTripList({
    ...(shownFilter.profileId ? { profileId: shownFilter.profileId } : {}),
  });
  const onlyPerson =
    shownFilter.period === undefined && !shownFilter.country && !shownFilter.status;
  const filtered = useTripList(shownFilter, !onlyPerson);
  const result = onlyPerson ? base : filtered;

  const rows = React.useMemo(
    () =>
      result.items
        ? expandRows(result.items).filter((row) =>
            tripMatchesSearch(row.item.trip, filters.search, language),
          )
        : null,
    [result.items, filters.search, language],
  );

  // "查看那次出行"：列表出来后把焦点移到冲突的那一条。
  React.useEffect(() => {
    if (focusTripId && rows) {
      document.querySelector<HTMLElement>(`[data-trip-id="${focusTripId}"]`)?.focus();
    }
  }, [focusTripId, rows]);

  function edit(row: TripRow) {
    if (row.item.participations.length > 1) {
      setScopePrompt({ row, action: 'update' });
    } else {
      setForm({
        editing: {
          tripId: row.item.trip.id,
          profileId: row.participation.profileId,
          scope: 'all-participants',
        },
      });
    }
  }

  function remove(row: TripRow) {
    if (row.item.participations.length > 1) {
      setScopePrompt({ row, action: 'delete' });
    } else {
      setDeleting({ row, scope: 'all-participants' });
    }
  }

  function choose(scope: TripChangeScope) {
    if (!scopePrompt) return;
    const { row, action } = scopePrompt;
    setScopePrompt(null);
    if (action === 'delete') {
      setDeleting({ row, scope });
    } else {
      setForm({
        editing: { tripId: row.item.trip.id, profileId: row.participation.profileId, scope },
      });
    }
  }

  function viewConflict(tripId: Id) {
    setForm(null);
    onFiltersChange({ ...DEFAULT_TRIP_FILTERS, person: 'all' });
    // 等对话框关闭、焦点归还、列表重新读取后再移动焦点。
    window.setTimeout(
      () => document.querySelector<HTMLElement>(`[data-trip-id="${tripId}"]`)?.focus(),
      50,
    );
  }

  const handlers = { onEdit: edit, onDelete: remove };
  return (
    <section className="grid gap-4" data-testid="trips-actual-tab">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('trips.actualTab')}</h2>
        <div className="flex flex-wrap justify-end gap-2">
          <ImportCsvButton />
          <Button data-testid="trips-add-button" onClick={() => setForm({})}>
            <Plus aria-hidden="true" />
            {t('trips.add')}
          </Button>
        </div>
      </div>
      <TripFilters state={filters} onChange={onFiltersChange} baseItems={base.items ?? []} />
      <TripSearchBox value={filters.search} onChange={(search) => onFiltersChange({ search })} />
      {result.errorCode ? (
        <p role="alert" data-testid="trip-list-error">
          {t('trips.loadFailed', { code: result.errorCode })}
        </p>
      ) : rows === null ? (
        <p role="status">{t('app.loading')}</p>
      ) : rows.length === 0 ? (
        <EmptyState
          filtered={!isDefaultFilters(filters)}
          onClear={() => onFiltersChange(DEFAULT_TRIP_FILTERS)}
        />
      ) : (
        <>
          <p className="sr-only" aria-live="polite" data-testid="trip-result-count">
            {t('trips.resultCount', { count: rows.length })}
          </p>
          {isTable ? (
            <TripTable rows={rows} {...handlers} />
          ) : (
            <TripCardList rows={rows} {...handlers} />
          )}
          <FullDaysTotalLine rows={rows} period={shownFilter.period} />
        </>
      )}
      {person ? (
        <TripForm
          open={form !== null}
          onOpenChange={(open) => {
            if (!open) setForm(null);
          }}
          defaultProfileId={person.id}
          {...(form?.editing ? { editing: form.editing } : {})}
          onViewConflict={viewConflict}
        />
      ) : null}
      {scopePrompt ? (
        <TripScopeDialog
          open
          action={scopePrompt.action}
          name={personName(scopePrompt.row.participation.profileId)}
          onChoose={choose}
          onCancel={() => setScopePrompt(null)}
        />
      ) : null}
      {deleting ? (
        <TripDeleteDialog
          row={deleting.row}
          scope={deleting.scope}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </section>
  );
}
