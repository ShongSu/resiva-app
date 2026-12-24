import { useTranslation } from 'react-i18next';
import type { DaySummary, IsoDate } from '@resiva/domain';
import { useDisplayDate } from '../../lib/useLanguage';

/**
 * 月汇总（AC4.10.2）：本月在加拿大、整天在外、未知的天数和其中无身份记录的天数。
 * 本月还没过完时写明"统计到"；范围为空时说明没有已记录的日子。
 * 范围说明和"计划中"的说明是固定文案，始终显示；文字里没有"合格 / 不合格"。
 */
export function MonthSummary({
  summary,
  through,
}: {
  /** 为 null 表示这个月没有可统计的日子（全在开始记录之前，或全在"统计到"之后）。 */
  summary: DaySummary | null;
  /** 本月还没过完时的统计截止日；本月已完整统计时为 null。 */
  through: IsoDate | null;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  return (
    <section className="grid gap-1 text-sm" data-testid="calendar-summary">
      <h3 className="text-base font-semibold">{t('calendar.summary.title')}</h3>
      {summary === null || summary.totalDays === 0 ? (
        <p data-testid="calendar-summary-empty">{t('calendar.summary.empty')}</p>
      ) : (
        <>
          <p data-testid="calendar-summary-counts">
            {t('calendar.summary.counts', {
              inDays: summary.totals['in-canada'],
              outDays: summary.totals['full-day-abroad'],
              unknownDays: summary.totals.unknown,
              noStatusDays: summary.withoutStatusDays,
            })}
          </p>
          {through === null ? null : (
            <p data-testid="calendar-summary-through">
              {t('calendar.summary.through', { date: display(through) })}
            </p>
          )}
        </>
      )}
      <p className="text-muted-foreground" data-testid="calendar-summary-range-note">
        {t('calendar.summary.rangeNote')}
      </p>
      <p className="text-muted-foreground">{t('calendar.summary.plannedNote')}</p>
    </section>
  );
}
