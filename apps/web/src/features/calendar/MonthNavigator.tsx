import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthName } from '@resiva/i18n';
import { Button } from '@resiva/ui';
import { useLanguage } from '../../lib/useLanguage';
import { monthFromIndex, monthIndex, type MonthRef } from './calendarHelpers';

/**
 * 月份标题：中文"2026年六月"，英文"June 2026"（整句模板在 calendar.monthTitle）。
 * 月份名取 `Intl` 的 `month: 'long'`，与日期选择器一致（`formatMonthName`）；中文写成"六月"而不是"6月"。
 */
export function useMonthTitle(): (month: MonthRef) => string {
  const { t } = useTranslation();
  const language = useLanguage();
  return (month) =>
    t('calendar.monthTitle', {
      year: month.year,
      month: formatMonthName(month.month, language),
    });
}

/**
 * 月份导航：上一月、下一月、回到本月。范围的首月时"上一月"不可用，末月时"下一月"不可用。
 * 月份标题放在 aria-live="polite" 里，换月时读屏会读出新的月份。
 */
export function MonthNavigator({
  month,
  firstMonth,
  lastMonth,
  currentMonth,
  onChange,
}: {
  month: MonthRef;
  firstMonth: MonthRef;
  lastMonth: MonthRef;
  currentMonth: MonthRef;
  onChange: (month: MonthRef) => void;
}) {
  const { t } = useTranslation();
  const title = useMonthTitle();
  const index = monthIndex(month);
  return (
    <nav
      aria-label={t('calendar.navLabel')}
      className="flex flex-wrap items-center gap-2"
      data-testid="calendar-nav"
    >
      <Button
        variant="outline"
        size="icon"
        aria-label={t('calendar.previousMonth')}
        disabled={index <= monthIndex(firstMonth)}
        data-testid="calendar-prev-month"
        onClick={() => onChange(monthFromIndex(index - 1))}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <h3
        className="min-w-32 flex-1 text-center text-lg font-semibold"
        aria-live="polite"
        data-testid="calendar-month-title"
      >
        {title(month)}
      </h3>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('calendar.nextMonth')}
        disabled={index >= monthIndex(lastMonth)}
        data-testid="calendar-next-month"
        onClick={() => onChange(monthFromIndex(index + 1))}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        data-testid="calendar-this-month"
        onClick={() => onChange(currentMonth)}
      >
        {t('calendar.thisMonth')}
      </Button>
    </nav>
  );
}
