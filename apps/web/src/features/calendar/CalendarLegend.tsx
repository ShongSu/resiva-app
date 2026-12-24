import { useTranslation } from 'react-i18next';
import { CircleSlash } from 'lucide-react';
import type { DailyState } from '@resiva/domain';
import { StateSwatch } from './DayCell';

const STATES: ReadonlyArray<DailyState> = ['in-canada', 'full-day-abroad', 'unknown', 'planned'];

/** 图例（FR12.1）：四种状态各有图案和文字，加上无身份记录标记、今天和开始记录之前的说明。 */
export function CalendarLegend() {
  const { t } = useTranslation();
  return (
    <section
      className="grid gap-2"
      aria-labelledby="calendar-legend-title"
      data-testid="calendar-legend"
    >
      <h3 id="calendar-legend-title" className="text-base font-semibold">
        {t('calendar.legend.title')}
      </h3>
      <ul className="grid gap-2 text-sm sm:grid-cols-2">
        {STATES.map((state) => (
          <li key={state} className="flex items-center gap-2">
            <StateSwatch state={state} />
            <span>{t(`calendar.state.${state}`)}</span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <CircleSlash className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('calendar.legend.noStatus')}</span>
        </li>
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-4 w-4 shrink-0 rounded ring-2 ring-foreground"
          />
          <span>{t('calendar.legend.today')}</span>
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-4 w-4 shrink-0 rounded bg-muted" />
          <span>{t('calendar.legend.beforeTracking')}</span>
        </li>
      </ul>
    </section>
  );
}
