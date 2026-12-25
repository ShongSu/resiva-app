import { useTranslation } from 'react-i18next';
import type { BackupCounts } from '@resiva/domain';

/** "3 个人、12 条出行、1 条计划"：数量用 `backup.count.*`（英文按单复数）。 */
export function useCountsText() {
  const { t } = useTranslation();
  return {
    people: (count: number): string => t('backup.count.people', { count }),
    trips: (count: number): string => t('backup.count.trips', { count }),
    line: (counts: BackupCounts): string =>
      t('backup.countsLine', {
        people: t('backup.count.people', { count: counts.people }),
        trips: t('backup.count.trips', { count: counts.trips }),
        plannedTrips: t('backup.count.plannedTrips', { count: counts.plannedTrips }),
      }),
  };
}
