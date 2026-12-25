import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import {
  buildTripCsv,
  compareIsoDate,
  isStorageFailure,
  isValidIsoDate,
  sameDayYearsAfter,
  type Id,
  type PersonProfile,
  type TripCsvRow,
  type TripListItem,
} from '@resiva/domain';
import { Button, DateField, Label, Select } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { downloadBlob } from '../../lib/download';
import { logErrorCode, type ErrorCode } from '../../lib/logErrorCode';
import { useToday } from '../../lib/useToday';

const RAW = { interpolation: { escapeValue: false } } as const;

type LoadState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'ready'; readonly rows: ReadonlyArray<TripCsvRow> }
  | { readonly phase: 'error'; readonly code: ErrorCode };

type ExportState = 'idle' | 'done' | 'failed';

/** 一个人的出行清单行：共享出行每人一行，进行中的出行没有返回日期。 */
function rowsOf(person: PersonProfile, items: ReadonlyArray<TripListItem>): TripCsvRow[] {
  const rows: TripCsvRow[] = [];
  for (const item of items) {
    const matched = new Set(item.matchedParticipationIds);
    for (const participation of item.participations) {
      if (participation.profileId !== person.id || !matched.has(participation.id)) continue;
      rows.push({
        person: person.nickname,
        departureDate: participation.departureDate,
        returnDate: participation.ongoing ? null : participation.returnDate,
        destinations: item.trip.destinations ?? [],
        purpose: item.trip.purpose,
        notes: item.trip.notes,
      });
    }
  }
  return rows;
}

/**
 * CSV 出行清单导出（functional-spec 第 7 节）：一个人或全家，日期范围默认最近五年。
 * 范围内与它有交集的实际出行：离开日期不晚于范围结束，并且返回日期不早于范围开始，或者还在进行中。
 */
export function TripCsvExportPanel() {
  const { t } = useTranslation();
  const { services, people, allPeople } = useApp();
  const today = useToday();
  const [scope, setScope] = React.useState<'all' | Id>('all');
  const [from, setFrom] = React.useState<string>(() => sameDayYearsAfter(today, -5));
  const [to, setTo] = React.useState<string>(today);
  const [load, setLoad] = React.useState<LoadState>({ phase: 'loading' });
  const [exportState, setExportState] = React.useState<ExportState>('idle');
  const [tick, setTick] = React.useState(0);

  const selected =
    scope === 'all' ? null : (allPeople.find((person) => person.id === scope) ?? null);
  const effectiveScope: 'all' | Id = selected === null ? 'all' : scope;

  // 有出行或人员改动、恢复、重置时重新读取。
  React.useEffect(
    () =>
      services.bus.subscribe((event) => {
        if (['trip', 'person', 'restore', 'reset'].includes(event.kind)) setTick((n) => n + 1);
      }),
    [services],
  );

  React.useEffect(() => {
    let active = true;
    const targets = selected === null ? people : [selected];
    setLoad({ phase: 'loading' });
    Promise.all(
      targets.map(async (person) =>
        rowsOf(person, await services.facts.listTrips({ profileId: person.id })),
      ),
    ).then(
      (groups) => {
        if (active) setLoad({ phase: 'ready', rows: groups.flat() });
      },
      (error: unknown) => {
        if (!active) return;
        const code: ErrorCode = isStorageFailure(error) ? error.reason : 'CSV_EXPORT_FAILED';
        logErrorCode(code);
        setLoad({ phase: 'error', code });
      },
    );
    return () => {
      active = false;
    };
  }, [services, people, selected, tick]);

  const validDates = isValidIsoDate(from) && isValidIsoDate(to);
  const rangeError = validDates && compareIsoDate(from, to) > 0;
  const usable = validDates && !rangeError;

  const inRange = React.useMemo(() => {
    if (load.phase !== 'ready' || !usable) return [];
    return load.rows.filter(
      (row) =>
        compareIsoDate(row.departureDate, to) <= 0 &&
        (row.returnDate === null || compareIsoDate(row.returnDate, from) >= 0),
    );
  }, [load, usable, from, to]);

  function exportCsv() {
    if (load.phase !== 'ready' || !usable) return;
    try {
      const csv = buildTripCsv(inRange);
      downloadBlob(
        new Blob([csv], { type: 'text/csv;charset=utf-8' }),
        `resiva-trips-${from}-${to}.csv`,
      );
      setExportState('done');
    } catch {
      logErrorCode('CSV_EXPORT_FAILED');
      setExportState('failed');
    }
  }

  const selectId = 'csv-person';
  const personName = (person: PersonProfile) =>
    person.archived ? t('trips.archivedName', { name: person.nickname, ...RAW }) : person.nickname;

  return (
    <section
      className="grid min-w-0 gap-3"
      data-testid="csv-export-panel"
      aria-labelledby="csv-title"
    >
      <h2 id="csv-title" className="text-xl font-semibold">
        {t('reports.csv.title')}
      </h2>
      <p className="text-sm text-muted-foreground">{t('reports.csv.description')}</p>

      <div className="grid gap-1.5">
        <Label htmlFor={selectId}>{t('reports.csv.person')}</Label>
        <Select
          id={selectId}
          value={effectiveScope}
          data-testid="csv-person-select"
          onChange={(event) => {
            setScope(event.target.value);
            setExportState('idle');
          }}
        >
          <option value="all">{t('reports.csv.allFamily')}</option>
          {allPeople.map((person) => (
            <option key={person.id} value={person.id}>
              {personName(person)}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <DateField
          id="csv-from"
          label={t('reports.csv.from')}
          value={from}
          onChange={(value) => {
            setFrom(value);
            setExportState('idle');
          }}
          testId="csv-from"
        />
        <DateField
          id="csv-to"
          label={t('reports.csv.to')}
          value={to}
          onChange={(value) => {
            setTo(value);
            setExportState('idle');
          }}
          testId="csv-to"
        />
      </div>

      {rangeError ? (
        <p role="alert" className="text-sm text-destructive" data-testid="csv-range-error">
          {t('reports.csv.rangeError')}
        </p>
      ) : null}

      {selected?.archived ? (
        <p className="text-sm" data-testid="csv-archived-note">
          {t('reports.csv.archivedNote')}
        </p>
      ) : null}

      {load.phase === 'error' ? (
        <p role="alert" className="text-sm text-destructive" data-testid="csv-load-error">
          {t('reports.csv.loadFailed', { code: load.code })}
        </p>
      ) : null}

      {load.phase === 'ready' && usable ? (
        <p className="text-sm" aria-live="polite" data-testid="csv-count">
          {inRange.length === 0
            ? t('reports.csv.noTrips')
            : t('reports.csv.count', { count: inRange.length })}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          className="min-h-11 min-w-11"
          disabled={load.phase !== 'ready' || !usable}
          data-testid="csv-export-button"
          onClick={exportCsv}
        >
          <Download aria-hidden="true" />
          {t('reports.csv.export')}
        </Button>
      </div>

      {exportState === 'done' ? (
        <p role="status" className="text-sm" data-testid="csv-exported">
          {t('reports.csv.exported')}
        </p>
      ) : null}
      {exportState === 'failed' ? (
        <p role="alert" className="text-sm text-destructive" data-testid="csv-export-failed">
          {t('reports.csv.exportFailed')}
        </p>
      ) : null}
    </section>
  );
}
