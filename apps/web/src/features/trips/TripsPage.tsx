import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router';
import { CalendarDays, ListChecks, Map as MapIcon, type LucideIcon } from 'lucide-react';
import type { Id } from '@resiva/domain';
import { cn } from '@resiva/ui';
import { useCurrentPerson } from '../../app/AppContext';
import { PersonSwitcher } from '../people/PersonSwitcher';
import { ActualTripsTab } from './ActualTripsTab';
import { DEFAULT_TRIP_FILTERS, type TripFilterState } from './TripFilters';

// 计划标签和日历标签按需加载，不进出行页的首个块（U8 Step 6，首屏体积）。
const PlannedTripsTab = React.lazy(() =>
  import('../planner/PlannedTripsTab').then((module) => ({ default: module.PlannedTripsTab })),
);
const CalendarTab = React.lazy(() =>
  import('../calendar/CalendarTab').then((module) => ({ default: module.CalendarTab })),
);

function TabLoading() {
  const { t } = useTranslation();
  return <p role="status">{t('app.loading')}</p>;
}

type TripTab = 'actual' | 'planned' | 'calendar';

const TABS: ReadonlyArray<{ id: TripTab; label: string; icon: LucideIcon }> = [
  { id: 'actual', label: 'trips.actualTab', icon: ListChecks },
  { id: 'planned', label: 'trips.plannedTab', icon: MapIcon },
  { id: 'calendar', label: 'trips.calendarTab', icon: CalendarDays },
];

/**
 * 出行区域（functional-spec WF4）：三个标签，图标加文字；URL 里只有 tab 一个参数。
 * "计划"标签由 U5 的 PlannedTripsTab 负责，"日历"标签由 U7 的 CalendarTab 负责。筛选和搜索条件放在这个页面的内存里：切换标签时保留，刷新后回到默认。
 */
export function TripsPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const person = useCurrentPerson();
  const [filters, setFilters] = React.useState<TripFilterState>(DEFAULT_TRIP_FILTERS);
  const requested = params.get('tab');
  const tab: TripTab = TABS.some((item) => item.id === requested)
    ? (requested as TripTab)
    : 'actual';
  const focusTripId = (location.state as { focusTripId?: Id } | null)?.focusTripId;

  if (!person) {
    return (
      <div className="grid gap-4" data-testid="trips-page">
        <h1 className="text-2xl font-bold">{t('trips.title')}</h1>
        <p data-testid="trips-no-people">{t('trips.noPeople')}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-5" data-testid="trips-page">
      <h1 className="text-2xl font-bold">{t('trips.title')}</h1>
      <PersonSwitcher id="trips-person-switcher" />
      <div
        role="tablist"
        aria-label={t('trips.tabsLabel')}
        className="flex gap-1 border-b border-border"
      >
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`trips-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="trips-tabpanel"
            data-testid={`trips-tab-${id}`}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              tab === id
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground',
            )}
            onClick={() => setParams(id === 'actual' ? {} : { tab: id }, { replace: true })}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {t(label)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="trips-tabpanel" aria-labelledby={`trips-tab-${tab}`}>
        {tab === 'actual' ? (
          <ActualTripsTab
            filters={filters}
            onFiltersChange={(patch) => setFilters((current) => ({ ...current, ...patch }))}
            focusTripId={focusTripId}
          />
        ) : (
          <React.Suspense fallback={<TabLoading />}>
            {tab === 'planned' ? <PlannedTripsTab /> : <CalendarTab />}
          </React.Suspense>
        )}
      </div>
    </div>
  );
}
