import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { CircleSlash } from 'lucide-react';
import type { DailyState, DailyStatus, IsoDate } from '@resiva/domain';
import { cn } from '@resiva/ui';
import { useDisplayDate } from '../../lib/useLanguage';

/** 四种状态的图案：实心、斜线、点、虚线框；每种另有文字缩写，不只靠颜色（FR12.1）。 */
export const STATE_CLASS: Readonly<Record<DailyState, string>> = {
  'in-canada': 'bg-primary text-primary-foreground',
  'full-day-abroad': 'border border-input bg-background text-foreground',
  unknown: 'border border-input bg-background text-foreground',
  planned: 'border-2 border-dashed border-primary bg-background text-foreground',
};

export const STATE_STYLE: Readonly<Record<DailyState, React.CSSProperties | undefined>> = {
  'in-canada': undefined,
  'full-day-abroad': {
    backgroundImage:
      'repeating-linear-gradient(135deg, hsl(var(--muted-foreground) / 0.45) 0 2px, transparent 2px 7px)',
  },
  unknown: {
    backgroundImage: 'radial-gradient(hsl(var(--muted-foreground) / 0.6) 1px, transparent 1.5px)',
    backgroundSize: '6px 6px',
  },
  planned: undefined,
};

/** 状态的小样：图例用，和日子里的图案一致。 */
export function StateSwatch({ state }: { state: DailyState }) {
  const { t } = useTranslation();
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-xs font-medium',
        STATE_CLASS[state],
      )}
      style={STATE_STYLE[state]}
    >
      {t(`calendar.stateShort.${state}`)}
    </span>
  );
}

/**
 * 一天（frontend-components 2）：状态图案加文字缩写、无身份记录的小标记、今天的边框。
 * 开始记录之前的日子是灰色，只显示日期。整格是一个按钮，名称是整句（日期，状态，无身份记录）；
 * 同一时刻只有一格在 Tab 顺序里（roving tabindex）。
 */
export function DayCell({
  date,
  status,
  beforeTracking,
  isToday,
  tabbable,
  onOpen,
  onFocusDay,
}: {
  date: IsoDate;
  status: DailyStatus | undefined;
  beforeTracking: boolean;
  isToday: boolean;
  tabbable: boolean;
  onOpen: (date: IsoDate) => void;
  onFocusDay: (date: IsoDate) => void;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const dateText = isToday ? t('calendar.todayDate', { date: display(date) }) : display(date);
  const dayNumber = Number(date.slice(8, 10));
  const noStatus = !beforeTracking && status !== undefined && status.qualifyingStatus === 'none';
  const label =
    beforeTracking || status === undefined
      ? t('calendar.cellBeforeTracking', { date: dateText })
      : t(noStatus ? 'calendar.cellNoStatus' : 'calendar.cell', {
          date: dateText,
          state: t(`calendar.state.${status.state}`),
        });
  return (
    <button
      type="button"
      tabIndex={tabbable ? 0 : -1}
      aria-label={label}
      data-date={date}
      data-state={beforeTracking ? 'before-tracking' : status?.state}
      data-today={isToday ? 'true' : undefined}
      data-testid={`calendar-day-${date}`}
      className={cn(
        'relative flex h-11 w-full min-w-11 flex-col items-center justify-center rounded text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        beforeTracking || status === undefined
          ? 'bg-muted text-muted-foreground'
          : STATE_CLASS[status.state],
        isToday ? 'ring-2 ring-foreground ring-offset-1' : '',
      )}
      style={beforeTracking || status === undefined ? undefined : STATE_STYLE[status.state]}
      onClick={() => onOpen(date)}
      onFocus={() => onFocusDay(date)}
    >
      <span className="font-medium leading-none">{dayNumber}</span>
      {beforeTracking || status === undefined ? null : (
        // 缩写用 CSS 生成的内容显示，不进文字节点：按钮的可见文字只有日期数字，
        // 名称里的日期整句包含它，满足"名称包含可见文字"（WCAG 2.5.3）。
        <span
          className="text-[10px] leading-none after:content-[attr(data-short)]"
          aria-hidden="true"
          data-short={t(`calendar.stateShort.${status.state}`)}
          data-testid="calendar-state-short"
        />
      )}
      {noStatus ? (
        <CircleSlash
          className="absolute right-0.5 top-0.5 h-3 w-3"
          aria-hidden="true"
          data-testid="calendar-no-status-mark"
        />
      ) : null}
    </button>
  );
}
