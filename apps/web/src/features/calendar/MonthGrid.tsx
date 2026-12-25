import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  addDays,
  compareIsoDate,
  daysInMonth,
  formatIsoDate,
  parseIsoDate,
  type DailyStatus,
  type IsoDate,
} from '@resiva/domain';
import { formatWeekdayNames } from '@resiva/i18n';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { useLanguage } from '../../lib/useLanguage';
import { buildWeeks, weekdayOf, WEEKDAY_KEYS, type MonthRef } from './calendarHelpers';
import { DayCell } from './DayCell';

/** 同一天数在另一个月里的日期（PageUp、PageDown）；月份没有这一天时取月末。 */
function sameDayInMonth(date: IsoDate, delta: number): IsoDate {
  const parsed = parseIsoDate(date);
  if (parsed === null) return date;
  const index = parsed.year * 12 + parsed.month - 1 + delta;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return formatIsoDate({ year, month, day: Math.min(parsed.day, daysInMonth(year, month)) });
}

/** 键盘移动的目标日期；不是移动键时返回 null。 */
function targetOf(key: string, date: IsoDate): IsoDate | null {
  switch (key) {
    case 'ArrowLeft':
      return addDays(date, -1);
    case 'ArrowRight':
      return addDays(date, 1);
    case 'ArrowUp':
      return addDays(date, -7);
    case 'ArrowDown':
      return addDays(date, 7);
    case 'Home':
      return addDays(date, -weekdayOf(date));
    case 'End':
      return addDays(date, 6 - weekdayOf(date));
    case 'PageUp':
      return sameDayInMonth(date, -1);
    case 'PageDown':
      return sameDayInMonth(date, 1);
    default:
      return null;
  }
}

/**
 * 月网格（frontend-components 2）：原生 `<table>`，表头是星期，每天一个按钮。
 * 只有一格在 Tab 顺序里（roving tabindex）；方向键移动一天或一周，Home 和 End 到周首周末，
 * PageUp 和 PageDown 换月；回车或空格打开当天详情（按钮的原生行为）。
 * 窄屏下每格至少 44 px，只有网格容器横向滚动。
 */
export function MonthGrid({
  month,
  caption,
  hintId,
  days,
  trackingStartDate,
  today,
  focusedDate,
  minDate,
  maxDate,
  onFocusedDateChange,
  onOpen,
}: {
  month: MonthRef;
  caption: string;
  hintId: string;
  days: ReadonlyMap<IsoDate, DailyStatus>;
  trackingStartDate: IsoDate;
  today: IsoDate;
  focusedDate: IsoDate;
  minDate: IsoDate;
  maxDate: IsoDate;
  /** 键盘或点击使焦点落在另一天；键盘移动到别的月时，由调用方换月。 */
  onFocusedDateChange: (date: IsoDate) => void;
  onOpen: (date: IsoDate) => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const gridRef = React.useRef<HTMLDivElement>(null);
  const pendingFocus = React.useRef(false);
  const weeks = React.useMemo(() => buildWeeks(month), [month]);
  const narrowNames = React.useMemo(() => formatWeekdayNames(language), [language]);

  // 键盘移动之后，等新的一格渲染出来再把焦点放上去。
  React.useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${focusedDate}"]`)?.focus();
  }, [focusedDate, month]);

  function onKeyDown(event: React.KeyboardEvent<HTMLTableElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = targetOf(event.key, focusedDate);
    if (target === null) return;
    event.preventDefault();
    if (compareIsoDate(target, minDate) < 0 || compareIsoDate(target, maxDate) > 0) return;
    pendingFocus.current = true;
    onFocusedDateChange(target);
  }

  return (
    <div ref={gridRef} className="overflow-x-auto" data-testid="calendar-grid-scroll">
      <PerfMark name={PERF_MARKS.calendarGridUpdated} version={days} />
      <table
        className="w-full min-w-[19.25rem] table-fixed border-separate border-spacing-0.5"
        aria-describedby={hintId}
        data-testid="calendar-grid"
        onKeyDown={onKeyDown}
      >
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {WEEKDAY_KEYS.map((key, index) => (
              <th key={key} scope="col" className="h-8 text-center text-xs font-medium">
                <span aria-hidden="true">{narrowNames[index]}</span>
                <span className="sr-only">{t(`calendar.weekday.${key}`)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week.find((cell) => cell !== null) ?? 'empty'}>
              {week.map((date, index) =>
                date === null ? (
                  <td key={`blank-${index}`} aria-hidden="true" />
                ) : (
                  <td key={date} className="p-0">
                    <DayCell
                      date={date}
                      status={days.get(date)}
                      beforeTracking={compareIsoDate(date, trackingStartDate) < 0}
                      isToday={date === today}
                      tabbable={date === focusedDate}
                      onOpen={onOpen}
                      onFocusDay={onFocusedDateChange}
                    />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
