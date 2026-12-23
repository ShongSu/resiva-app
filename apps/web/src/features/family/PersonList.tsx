import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Archive, CircleAlert, CircleCheck } from 'lucide-react';
import { findPrStartDate, type Id, type IsoDate, type PersonProfile } from '@resiva/domain';
import { Card, Checkbox, Label } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';
import { yesterdayOf } from '../../lib/today';
import { useDisplayDate } from '../../lib/useLanguage';
import { hasCoverageGap } from './coverageGap';

interface Summary {
  readonly prDate: string | null;
  readonly gap: boolean;
}

/** 每个人的最早 PR 开始日期和记录覆盖是否有空缺；身份、覆盖或人员有改动时重新读取。 */
function useSummaries(people: ReadonlyArray<PersonProfile>): Readonly<Record<Id, Summary>> {
  const { services, today } = useApp();
  const [summaries, setSummaries] = React.useState<Readonly<Record<Id, Summary>>>({});
  React.useEffect(() => {
    let active = true;
    const upTo: IsoDate = yesterdayOf(today());
    const load = async () => {
      const entries = await Promise.all(
        people.map(async (person) => {
          const result = await services.facts.getPersonSnapshot(person.id);
          const summary: Summary = result.ok
            ? {
                prDate: findPrStartDate(result.value),
                gap: hasCoverageGap(person.trackingStartDate, result.value.coveragePeriods, upTo),
              }
            : { prDate: null, gap: false };
          return [person.id, summary] as const;
        }),
      );
      if (active) setSummaries(Object.fromEntries(entries));
    };
    const run = () => load().catch(() => logErrorCode('STORAGE_OPEN_FAILED'));
    run();
    const unsubscribe = services.bus.subscribe((event) => {
      if (event.kind === 'status' || event.kind === 'coverage') run();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services, people, today]);
  return summaries;
}

/** 人员列表（functional-spec WF1）：默认只列未归档的人，"显示已归档（N）"开关在 N 大于 0 时出现。 */
export function PersonList() {
  const { t } = useTranslation();
  const { people, allPeople } = useApp();
  const date = useDisplayDate();
  const [showArchived, setShowArchived] = React.useState(false);
  const summaries = useSummaries(allPeople);
  const archivedCount = allPeople.length - people.length;
  const shown = showArchived ? allPeople : people;
  return (
    <div className="grid gap-3">
      {allPeople.length > 0 && people.length === 0 && !showArchived ? (
        <p data-testid="family-all-archived">{t('family.allArchived')}</p>
      ) : null}
      <ul className="grid gap-3" data-testid="person-list">
        {shown.map((person) => {
          const summary = summaries[person.id];
          return (
            <li key={person.id}>
              <Card className="p-0">
                <Link
                  to={`/family/${person.id}`}
                  className="flex min-h-11 items-center gap-3 rounded-lg p-4 hover:bg-secondary"
                  data-testid="person-list-link"
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full"
                    style={{ backgroundColor: person.displayColor }}
                    aria-hidden="true"
                  />
                  <span className="grid gap-0.5">
                    <span className="font-medium">
                      {person.nickname}
                      {person.archived ? (
                        <span
                          className="ml-2 inline-flex items-center gap-1 text-sm font-normal text-muted-foreground"
                          data-testid="person-archived-badge"
                        >
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          {t('family.archivedBadge')}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {summary?.prDate
                        ? t('family.prDate', { date: date(summary.prDate) })
                        : t('family.noPrDate')}
                    </span>
                    {summary ? (
                      <span
                        className="flex items-center gap-1 text-sm text-muted-foreground"
                        data-testid="person-coverage-state"
                        data-gap={summary.gap}
                      >
                        {summary.gap ? (
                          <CircleAlert className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <CircleCheck className="h-4 w-4" aria-hidden="true" />
                        )}
                        {summary.gap ? t('family.coverageGap') : t('family.coverageComplete')}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </Card>
            </li>
          );
        })}
      </ul>
      {archivedCount > 0 ? (
        <div className="flex items-center gap-3">
          <Checkbox
            id="family-show-archived"
            checked={showArchived}
            data-testid="family-show-archived-toggle"
            onCheckedChange={(state) => setShowArchived(state === true)}
          />
          <Label htmlFor="family-show-archived">
            {t('family.showArchived', { count: archivedCount })}
          </Label>
        </div>
      ) : null}
    </div>
  );
}
