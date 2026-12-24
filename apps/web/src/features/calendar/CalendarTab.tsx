import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import {
  addDays,
  clipPlannedToFuture,
  compareIsoDate,
  normalizeDays,
  sameDayYearsAfter,
  summarizeDays,
  type DailyStatus,
  type Id,
  type IsoDate,
  type PersonProfile,
  type PlannedParticipationInput,
} from '@resiva/domain';
import { Button } from '@resiva/ui';
import { useCurrentPerson } from '../../app/AppContext';
import { useToday } from '../../lib/useToday';
import {
  clampMonth,
  firstDayOf,
  lastDayOf,
  monthIndex,
  monthOf,
  type MonthRef,
} from './calendarHelpers';
import { CalendarLegend } from './CalendarLegend';
import { DayDetail, type DayPlan, type DayTrip } from './DayDetail';
import { MonthGrid } from './MonthGrid';
import { MonthNavigator, useMonthTitle } from './MonthNavigator';
import { MonthSummary } from './MonthSummary';
import { useCalendarData } from './useCalendarData';

const HINT_ID = 'calendar-keyboard-hint';

/**
 * "日历"标签（US4.10）：一次看一个人（出行区域的人员切换），按月显示每天的状态。
 * 只算当前月份（约 31 天），换月只重算不重读；计划经 `clipPlannedToFuture` 裁剪后传入，
 * "记录到哪天"取今天的前一天，不使用投影，所以将来的日子只有"计划中"或"未知"。
 */
export function CalendarTab() {
  const { t } = useTranslation();
  const person = useCurrentPerson();
  if (!person) {
    return (
      <section className="grid gap-2" data-testid="trips-calendar-tab">
        <h2 className="text-lg font-semibold">{t('calendar.title')}</h2>
        <p data-testid="calendar-no-people">{t('calendar.noPeople')}</p>
      </section>
    );
  }
  return <PersonCalendar person={person} />;
}

function PersonCalendar({ person }: { person: PersonProfile }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const today = useToday();
  const monthTitle = useMonthTitle();
  const data = useCalendarData(person.id);
  const [monthState, setMonthState] = React.useState<MonthRef | null>(null);
  const [focusedState, setFocusedState] = React.useState<IsoDate | null>(null);
  const [selected, setSelected] = React.useState<IsoDate | null>(null);

  const knownThrough = addDays(today, -1);
  const trackingStart = person.trackingStartDate;
  const firstMonth = monthOf(trackingStart);
  const lastCandidate = monthOf(sameDayYearsAfter(today, 5));
  const lastMonth = monthIndex(lastCandidate) < monthIndex(firstMonth) ? firstMonth : lastCandidate;
  const currentMonth = clampMonth(monthOf(today), firstMonth, lastMonth);
  const month = clampMonth(monthState ?? currentMonth, firstMonth, lastMonth);
  const monthFirst = firstDayOf(month);
  const monthLast = lastDayOf(month);

  // 方向键之外没有人动过焦点时，Tab 顺序里的那一格：今天（在本月时），否则月初。
  const focusedDate =
    focusedState !== null && monthIndex(monthOf(focusedState)) === monthIndex(month)
      ? focusedState
      : compareIsoDate(today, monthFirst) >= 0 && compareIsoDate(today, monthLast) <= 0
        ? today
        : monthFirst;

  const { snapshot, planned } = data;

  // 此人状态为"计划中"的计划参与记录；换月不重算，换人时只重新筛选。
  const plannedInputs = React.useMemo<PlannedParticipationInput[]>(
    () =>
      (planned ?? [])
        .filter((item) => item.plannedTrip.status === 'planned')
        .flatMap((item) =>
          item.participations
            .filter((participation) => participation.profileId === person.id)
            .map((participation) => ({
              profileId: participation.profileId,
              plannedDepartureDate: participation.plannedDepartureDate,
              plannedReturnDate: participation.plannedReturnDate,
            })),
        ),
    [planned, person.id],
  );

  const days = React.useMemo<ReadonlyMap<IsoDate, DailyStatus> | null>(() => {
    if (snapshot === null || planned === null) return null;
    const clipped = clipPlannedToFuture(plannedInputs, knownThrough);
    const list = normalizeDays(snapshot, { from: monthFirst, to: monthLast }, clipped, {
      knownThrough,
    });
    return new Map(list.map((day) => [day.date, day]));
  }, [snapshot, planned, plannedInputs, knownThrough, monthFirst, monthLast]);

  const summary = React.useMemo(() => {
    if (days === null) return null;
    const from = compareIsoDate(trackingStart, monthFirst) > 0 ? trackingStart : monthFirst;
    const to = compareIsoDate(knownThrough, monthLast) < 0 ? knownThrough : monthLast;
    if (compareIsoDate(from, to) > 0) return null;
    return summarizeDays([...days.values()], { from, to });
  }, [days, trackingStart, knownThrough, monthFirst, monthLast]);
  const through =
    summary !== null && summary.totalDays > 0 && compareIsoDate(knownThrough, monthLast) < 0
      ? knownThrough
      : null;

  function changeFocus(date: IsoDate) {
    setFocusedState(date);
    const target = monthOf(date);
    if (monthIndex(target) !== monthIndex(month)) setMonthState(target);
  }

  function viewTrip(tripId: Id) {
    setSelected(null);
    navigate('/trips', { state: { focusTripId: tripId } });
  }

  const header = <h2 className="text-lg font-semibold">{t('calendar.title')}</h2>;

  if (data.failed) {
    return (
      <section className="grid justify-items-start gap-3" data-testid="trips-calendar-tab">
        {header}
        <p role="alert" data-testid="calendar-error">
          {t('calendar.error')}
        </p>
        <Button variant="outline" data-testid="calendar-retry-button" onClick={data.retry}>
          {t('calendar.retry')}
        </Button>
      </section>
    );
  }
  if (days === null || snapshot === null) {
    return (
      <section className="grid gap-2" data-testid="trips-calendar-tab">
        {header}
        <p role="status" data-testid="calendar-loading">
          {t('calendar.loading')}
        </p>
      </section>
    );
  }

  const selectedStatus = selected === null ? undefined : days.get(selected);
  const selectedTrips: DayTrip[] =
    selected === null
      ? []
      : snapshot.participations
          .filter(
            (participation) =>
              compareIsoDate(participation.departureDate, selected) <= 0 &&
              (participation.returnDate === null ||
                compareIsoDate(selected, participation.returnDate) <= 0),
          )
          .map((participation) => ({
            tripId: participation.tripId,
            from: participation.departureDate,
            to: participation.returnDate,
          }));
  const selectedPlans: DayPlan[] =
    selected === null
      ? []
      : (planned ?? [])
          .filter((item) => item.plannedTrip.status === 'planned')
          .flatMap((item) =>
            item.participations
              .filter(
                (participation) =>
                  participation.profileId === person.id &&
                  compareIsoDate(participation.plannedDepartureDate, selected) <= 0 &&
                  compareIsoDate(selected, participation.plannedReturnDate) <= 0,
              )
              .map((participation) => ({
                plannedTripId: item.plannedTrip.id,
                from: participation.plannedDepartureDate,
                to: participation.plannedReturnDate,
              })),
          );

  return (
    <section className="grid gap-4" data-testid="trips-calendar-tab">
      {header}
      <MonthNavigator
        month={month}
        firstMonth={firstMonth}
        lastMonth={lastMonth}
        currentMonth={currentMonth}
        onChange={(next) => {
          setMonthState(next);
          setFocusedState(null);
        }}
      />
      <p id={HINT_ID} className="text-sm text-muted-foreground">
        {t('calendar.keyboardHint')}
      </p>
      <MonthGrid
        month={month}
        caption={t('calendar.gridCaption', {
          name: person.nickname,
          month: monthTitle(month),
          interpolation: { escapeValue: false },
        })}
        hintId={HINT_ID}
        days={days}
        trackingStartDate={trackingStart}
        today={today}
        focusedDate={focusedDate}
        minDate={firstDayOf(firstMonth)}
        maxDate={lastDayOf(lastMonth)}
        onFocusedDateChange={changeFocus}
        onOpen={setSelected}
      />
      <MonthSummary summary={summary} through={through} />
      <CalendarLegend />
      {selected === null ? null : (
        <DayDetail
          date={selected}
          status={selectedStatus}
          beforeTracking={compareIsoDate(selected, trackingStart) < 0}
          trips={selectedTrips}
          plans={selectedPlans}
          onClose={() => setSelected(null)}
          onViewTrip={viewTrip}
        />
      )}
    </section>
  );
}
