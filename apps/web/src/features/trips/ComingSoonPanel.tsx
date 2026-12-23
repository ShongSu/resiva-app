import { useTranslation } from 'react-i18next';

/** "计划"和"日历"标签：只有说明文字，不含任何数据（WF4 第 1 步）。 */
export function ComingSoonPanel({ tab }: { tab: 'planned' | 'calendar' }) {
  const { t } = useTranslation();
  return (
    <section className="grid gap-2" data-testid={`trips-coming-soon-${tab}`}>
      <h2 className="text-lg font-semibold">{t('trips.comingSoonTitle')}</h2>
      <p>{t(tab === 'planned' ? 'trips.comingSoonPlanned' : 'trips.comingSoonCalendar')}</p>
    </section>
  );
}
