import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { ReportFacts as ReportFactsData } from '@resiva/domain';
import { useDisplayDate, useLanguage } from '../../lib/useLanguage';
import { destinationName } from '../trips/tripRows';

interface FactRow {
  readonly key: string;
  readonly label: string;
  readonly from: string;
  readonly to: string | null;
}

function useRangeText() {
  const { t } = useTranslation();
  const display = useDisplayDate();
  return (from: string, to: string | null) =>
    to === null
      ? t('common.rangeUntilNow', { from: display(from) })
      : t('common.range', { from: display(from), to: display(to) });
}

function FactList({
  title,
  rows,
  testId,
}: {
  title: string;
  rows: ReadonlyArray<FactRow>;
  testId: string;
}) {
  const { t } = useTranslation();
  const rangeText = useRangeText();
  return (
    <section className="grid min-w-0 gap-1" data-testid={testId}>
      <h4 className="text-sm font-semibold">{title}</h4>
      {rows.length === 0 ? (
        <p className="text-sm">{t('reports.facts.none')}</p>
      ) : (
        <ul className="grid min-w-0 gap-1 pl-4">
          {rows.map((row) => (
            <li
              key={row.key}
              className="list-disc break-words text-sm"
              data-testid={`${testId}-row`}
            >
              <span className="font-medium">{row.label}</span>{' '}
              <span>{rangeText(row.from, row.to)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 报告的事实清单：昵称、开始记录日期、身份和覆盖区间、例外和排除期、范围内的实际出行。 */
export function ReportFacts({ facts }: { facts: ReportFactsData }) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const language = useLanguage();
  const list = React.useMemo(
    () =>
      new Intl.ListFormat(language === 'zh-Hans' ? 'zh-Hans' : 'en-CA', {
        style: 'long',
        type: 'conjunction',
      }),
    [language],
  );

  const status: FactRow[] = facts.statusPeriods.map((period) => ({
    key: period.id,
    label: t(`status.types.${period.statusType}`),
    from: period.startDate,
    to: period.endDate,
  }));
  const coverage: FactRow[] = facts.coveragePeriods.map((period) => ({
    key: period.id,
    label: period.completenessAttested ? t('coverage.complete') : t('coverage.notComplete'),
    from: period.startDate,
    to: period.endDate,
  }));
  const exceptions: FactRow[] = facts.ruleExceptions.map((record) => ({
    key: record.id,
    label: t(`special.categories.${record.category}`),
    from: record.startDate,
    to: record.endDate,
  }));
  const exclusions: FactRow[] = facts.exclusionPeriods.map((record) => ({
    key: record.id,
    label: t(`special.exclusionTypes.${record.exclusionType}`),
    from: record.startDate,
    to: record.endDate,
  }));

  return (
    <section className="grid min-w-0 gap-3" data-testid="report-facts">
      <h3 className="text-base font-semibold">{t('reports.facts.title')}</h3>
      <p className="break-words text-sm" data-testid="report-tracking-start">
        {t('reports.facts.trackingStart', { date: display(facts.trackingStartDate) })}
      </p>
      <FactList title={t('reports.facts.statusTitle')} rows={status} testId="report-status" />
      <FactList title={t('reports.facts.coverageTitle')} rows={coverage} testId="report-coverage" />
      <FactList
        title={t('reports.facts.exceptionsTitle')}
        rows={exceptions}
        testId="report-exceptions"
      />
      <FactList
        title={t('reports.facts.exclusionsTitle')}
        rows={exclusions}
        testId="report-exclusions"
      />

      <section className="grid min-w-0 gap-1" data-testid="report-trips">
        <h4 className="text-sm font-semibold">{t('reports.facts.tripsTitle')}</h4>
        {facts.dateRange ? (
          <p className="break-words text-sm" data-testid="report-trips-range">
            {t('reports.facts.tripsRange', {
              from: display(facts.dateRange.from),
              to: display(facts.dateRange.to),
            })}
          </p>
        ) : null}
        {facts.trips.length === 0 ? (
          <p className="text-sm" data-testid="report-trips-empty">
            {t('reports.facts.noTrips')}
          </p>
        ) : (
          <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="py-1 pr-2 font-semibold">
                  {t('reports.facts.columnDeparture')}
                </th>
                <th scope="col" className="py-1 pr-2 font-semibold">
                  {t('reports.facts.columnReturn')}
                </th>
                <th scope="col" className="py-1 pr-2 font-semibold">
                  {t('reports.facts.columnDestinations')}
                </th>
                <th scope="col" className="py-1 pr-2 font-semibold">
                  {t('reports.facts.columnPurpose')}
                </th>
                <th scope="col" className="py-1 font-semibold">
                  {t('reports.facts.columnNotes')}
                </th>
              </tr>
            </thead>
            <tbody>
              {facts.trips.map((trip) => (
                <tr
                  key={`${trip.tripId}-${trip.departureDate}`}
                  className="border-b border-border align-top"
                  data-testid="report-trip-row"
                >
                  <td className="py-1 pr-2">{display(trip.departureDate)}</td>
                  <td className="py-1 pr-2">
                    {trip.returnDate === null
                      ? t('reports.facts.ongoing')
                      : display(trip.returnDate)}
                  </td>
                  <td className="break-words py-1 pr-2">
                    {list.format(
                      trip.destinations.map((value) => destinationName(value, language)),
                    )}
                  </td>
                  <td className="break-words py-1 pr-2">{trip.purpose ?? ''}</td>
                  <td className="break-words py-1">{trip.notes ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
