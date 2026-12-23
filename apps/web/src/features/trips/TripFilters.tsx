import { useTranslation } from 'react-i18next';
import {
  isTripCountryCode,
  isValidIsoDate,
  type Id,
  type TripFilter,
  type TripListItem,
} from '@resiva/domain';
import { formatCountryName, sortCountryCodes } from '@resiva/i18n';
import { Button, DateField, Label, Select } from '@resiva/ui';
import { useApp, useCurrentPerson } from '../../app/AppContext';
import { useLanguage } from '../../lib/useLanguage';

/**
 * 出行筛选条件（WF4 第 4 步）。只存在页面的内存里：不写 URL、不写 localStorage、不进日志（Q6）。
 * period 取 'all'、'custom' 或某一年（如 '2025'）。
 */
export interface TripFilterState {
  readonly person: 'current' | 'all' | Id;
  readonly period: string;
  readonly from: string;
  readonly to: string;
  readonly country: string;
  readonly status: 'all' | 'completed' | 'ongoing';
  readonly search: string;
}

export const DEFAULT_TRIP_FILTERS: TripFilterState = {
  person: 'current',
  period: 'all',
  from: '',
  to: '',
  country: '',
  status: 'all',
  search: '',
};

/** 搜索文字只在界面内存里过滤，不传给存储接口。 */
export function toStorageFilter(state: TripFilterState, currentId: Id | null): TripFilter {
  const profileId = state.person === 'current' ? currentId : state.person;
  let period: TripFilter['period'];
  if (state.period === 'custom') {
    const from = isValidIsoDate(state.from) ? state.from : undefined;
    const to = isValidIsoDate(state.to) ? state.to : undefined;
    if (from !== undefined || to !== undefined) {
      period = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
    }
  } else if (/^\d{4}$/.test(state.period)) {
    period = { from: `${state.period}-01-01`, to: `${state.period}-12-31` };
  }
  return {
    ...(profileId ? { profileId } : {}),
    ...(period ? { period } : {}),
    ...(state.country ? { country: state.country } : {}),
    ...(state.status !== 'all' ? { status: state.status } : {}),
  };
}

export function isDefaultFilters(state: TripFilterState): boolean {
  return (Object.keys(DEFAULT_TRIP_FILTERS) as Array<keyof TripFilterState>).every(
    (key) => state[key] === DEFAULT_TRIP_FILTERS[key],
  );
}

/** 年份和国家的选项来自"这个人的全部出行"，不受时间、国家、状态条件影响。 */
function optionsFrom(items: ReadonlyArray<TripListItem>, todayValue: string) {
  const years = new Set<number>();
  const countries = new Set<string>();
  for (const item of items) {
    for (const code of item.trip.destinations ?? []) {
      if (isTripCountryCode(code)) countries.add(code);
    }
    const matched = new Set(item.matchedParticipationIds);
    for (const participation of item.participations) {
      if (!matched.has(participation.id)) continue;
      const start = Number(participation.departureDate.slice(0, 4));
      const end = Number((participation.returnDate ?? todayValue).slice(0, 4));
      for (let year = start; year <= end; year += 1) years.add(year);
    }
  }
  return { years: [...years].sort((a, b) => b - a), countries: [...countries] };
}

export function TripFilters({
  state,
  onChange,
  baseItems,
}: {
  state: TripFilterState;
  onChange: (patch: Partial<TripFilterState>) => void;
  baseItems: ReadonlyArray<TripListItem>;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { people, today } = useApp();
  const current = useCurrentPerson();
  const { years, countries } = optionsFrom(baseItems, today());
  const yearChoices = /^\d{4}$/.test(state.period)
    ? [...new Set([...years, Number(state.period)])].sort((a, b) => b - a)
    : years;
  const countryChoices = sortCountryCodes(
    state.country && !countries.includes(state.country) ? [...countries, state.country] : countries,
    language,
  );
  const personValue = state.person === 'current' ? (current?.id ?? 'all') : state.person;

  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="trip-filters">
      <div className="grid gap-1.5">
        <Label htmlFor="trip-filter-person">{t('trips.filterPerson')}</Label>
        <Select
          id="trip-filter-person"
          value={personValue}
          data-testid="trip-filter-person-select"
          onChange={(event) => onChange({ person: event.target.value })}
        >
          <option value="all">{t('trips.filterAllPeople')}</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.nickname}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="trip-filter-period">{t('trips.filterPeriod')}</Label>
        <Select
          id="trip-filter-period"
          value={state.period}
          data-testid="trip-filter-period-select"
          onChange={(event) => onChange({ period: event.target.value })}
        >
          <option value="all">{t('trips.periodAll')}</option>
          {yearChoices.map((year) => (
            <option key={year} value={String(year)}>
              {t('trips.periodYear', { year: String(year) })}
            </option>
          ))}
          <option value="custom">{t('trips.periodCustom')}</option>
        </Select>
      </div>
      {state.period === 'custom' ? (
        <>
          <DateField
            id="trip-filter-from"
            label={t('trips.periodFrom')}
            value={state.from}
            onChange={(from) => onChange({ from })}
            testId="trip-filter-from"
          />
          <DateField
            id="trip-filter-to"
            label={t('trips.periodTo')}
            value={state.to}
            onChange={(to) => onChange({ to })}
            testId="trip-filter-to"
          />
        </>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor="trip-filter-country">{t('trips.filterCountry')}</Label>
        <Select
          id="trip-filter-country"
          value={state.country}
          data-testid="trip-filter-country-select"
          onChange={(event) => onChange({ country: event.target.value })}
        >
          <option value="">{t('trips.countryAll')}</option>
          {countryChoices.map((code) => (
            <option key={code} value={code}>
              {formatCountryName(code, language)}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="trip-filter-status">{t('trips.filterStatus')}</Label>
        <Select
          id="trip-filter-status"
          value={state.status}
          data-testid="trip-filter-status-select"
          onChange={(event) =>
            onChange({ status: event.target.value as TripFilterState['status'] })
          }
        >
          <option value="all">{t('trips.statusAll')}</option>
          <option value="completed">{t('trips.statusCompleted')}</option>
          <option value="ongoing">{t('trips.statusOngoing')}</option>
        </Select>
      </div>
      {!isDefaultFilters(state) ? (
        <Button
          variant="outline"
          className="justify-self-start"
          data-testid="trip-filters-clear-button"
          onClick={() => onChange(DEFAULT_TRIP_FILTERS)}
        >
          {t('trips.clearFilters')}
        </Button>
      ) : null}
    </div>
  );
}
