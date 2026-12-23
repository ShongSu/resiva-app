import { useTranslation } from 'react-i18next';
import {
  isTripCountryCode,
  type Id,
  type PersonProfile,
  type Trip,
  type TripListItem,
  type TripParticipation,
} from '@resiva/domain';
import { formatCountryName, type SupportedLanguage } from '@resiva/i18n';
import { useApp } from '../../app/AppContext';
import { useDisplayDate, useLanguage } from '../../lib/useLanguage';
import type { ConflictInfo } from './tripConflicts';

/** 列表的一行是一条参与记录（WF4 第 2 步），带它所属的出行和这次出行的全部参与记录。 */
export interface TripRow {
  readonly key: string;
  readonly item: TripListItem;
  readonly participation: TripParticipation;
}

/** 只为 matchedParticipationIds 里的参与记录各生成一行；进行中的在最前，再按离开日期倒序。 */
export function expandRows(items: ReadonlyArray<TripListItem>): TripRow[] {
  return items
    .flatMap((item) => {
      const matched = new Set(item.matchedParticipationIds);
      return item.participations
        .filter((participation) => matched.has(participation.id))
        .map((participation) => ({ key: participation.id, item, participation }));
    })
    .sort(
      (a, b) =>
        Number(b.participation.ongoing) - Number(a.participation.ongoing) ||
        b.participation.departureDate.localeCompare(a.participation.departureDate) ||
        a.key.localeCompare(b.key),
    );
}

/** 国家代码按语言显示名称；旧数据里的自由文本原样显示。 */
export function destinationName(value: string, language: SupportedLanguage): string {
  return isTripCountryCode(value) ? formatCountryName(value, language) : value;
}

/** 搜索：目的、备注和按当前语言显示的目的地名称里包含即可，不区分大小写（WF4 第 5 步）。 */
export function tripMatchesSearch(trip: Trip, text: string, language: SupportedLanguage): boolean {
  const needle = text.trim().toLowerCase();
  if (needle === '') return true;
  const haystack = [
    trip.purpose ?? '',
    trip.notes ?? '',
    ...(trip.destinations ?? []).map((value) => destinationName(value, language)),
  ];
  return haystack.some((part) => part.toLowerCase().includes(needle));
}

export interface TripDates {
  readonly departureDate: string;
  readonly returnDate: string | null;
}

/** 出行文字的共用格式：人名（已归档的加标记）、日期区间、目的地名称、同行人。 */
export function useTripLabels() {
  const { t } = useTranslation();
  const { allPeople } = useApp();
  const date = useDisplayDate();
  const language = useLanguage();
  const list = new Intl.ListFormat(language === 'zh-Hans' ? 'zh-Hans' : 'en-CA', {
    style: 'long',
    type: 'conjunction',
  });
  const findPerson = (id: Id): PersonProfile | undefined =>
    allPeople.find((person) => person.id === id);
  const personName = (id: Id): string => {
    const person = findPerson(id);
    if (!person) return '';
    return person.archived ? t('trips.archivedName', { name: person.nickname }) : person.nickname;
  };
  const range = (dates: TripDates): string =>
    dates.returnDate === null
      ? t('trips.ongoingFrom', { from: date(dates.departureDate) })
      : t('common.range', { from: date(dates.departureDate), to: date(dates.returnDate) });
  const destinations = (trip: Trip): string[] =>
    (trip.destinations ?? []).map((value) => destinationName(value, language));
  const companions = (row: TripRow): string[] =>
    row.item.participations
      .filter((participation) => participation.profileId !== row.participation.profileId)
      .map((participation) => personName(participation.profileId));
  /** 冲突的整句提示：form 是保存失败时（"没有保存"），preview 是预览里（"不能保存"）。 */
  const conflictText = (conflict: ConflictInfo, mode: 'form' | 'preview'): string => {
    const name = personName(conflict.profileId);
    if (conflict.kind === 'archived') return t('trips.archivedMessage', { name });
    const from = date(conflict.from);
    if (conflict.to === null) {
      return t(mode === 'form' ? 'trips.overlapOngoing' : 'trips.previewConflictOngoing', {
        name,
        from,
      });
    }
    return t(mode === 'form' ? 'trips.overlapMessage' : 'trips.previewConflict', {
      name,
      from,
      to: date(conflict.to),
    });
  };
  return {
    t,
    date,
    language,
    conflictText,
    personName,
    range,
    destinations,
    companions,
    joinNames: (names: string[]) => list.format(names),
  };
}
