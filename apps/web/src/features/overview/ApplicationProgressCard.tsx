import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Circle } from 'lucide-react';
import { latestStep, sortApplications, waitingDays, type PersonProfile } from '@resiva/domain';
import { Card, CardContent } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { useDisplayDate } from '../../lib/useLanguage';
import { useApplications, useApplicationText } from '../applications/useApplications';

/**
 * 总览的"申请进度"卡片（FR3）：只在这个人有进行中申请时出现，每个申请一行。
 * 直接读申请，不经过计算入口（ADR-003、ADR-005）；只读，没有编辑能力。
 * "其他"类型没有预设的提交步骤，所以只显示最近一步，不显示天数和提交提示。
 */
export function ApplicationProgressCard({ person }: { person: PersonProfile }) {
  const { t } = useTranslation();
  const { today } = useApp();
  const display = useDisplayDate();
  const text = useApplicationText();
  const applications = useApplications(person.id);

  const active = sortApplications(applications ?? []).filter((app) => app.status === 'in-progress');
  if (active.length === 0) return null;

  const todayDate = today();
  const title = t('applications.title');
  return (
    <Card className="min-w-0" data-testid={`application-card-${person.id}`}>
      <CardContent className="grid min-w-0 gap-3 pt-5">
        <section
          className="grid min-w-0 gap-3"
          aria-label={t('applications.cardAria', { person: person.nickname, title })}
        >
          <div className="grid min-w-0 gap-1">
            <h3 className="min-w-0 break-words text-base font-semibold">{title}</h3>
            <p
              className="min-w-0 break-words text-sm text-muted-foreground"
              data-testid="application-card-note"
            >
              {t('applications.cardNote')}
            </p>
          </div>
          <ul className="grid min-w-0 gap-3" data-testid="application-card-list">
            {active.map((app) => {
              const days = waitingDays(app, todayDate);
              const latest = latestStep(app);
              return (
                <li
                  key={app.id}
                  className="grid min-w-0 gap-1 border-t border-border pt-3 first:border-t-0 first:pt-0"
                  data-testid="application-card-row"
                >
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="flex min-w-0 items-center gap-2 break-words font-medium">
                      <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words" data-testid="application-card-label">
                        {text.label(app)}
                      </span>
                    </p>
                    {days !== null ? (
                      <p className="text-sm font-medium" data-testid="application-card-days">
                        {t('applications.waiting', { count: days })}
                      </p>
                    ) : app.kind !== 'other' ? (
                      <p
                        className="text-sm text-muted-foreground"
                        data-testid="application-card-no-submitted"
                      >
                        {t('applications.noSubmitted')}
                      </p>
                    ) : null}
                  </div>
                  <p
                    className="min-w-0 break-words pl-5 text-sm text-muted-foreground"
                    data-testid="application-card-latest"
                  >
                    {latest
                      ? t('applications.latestStep', {
                          step: text.stepName(latest),
                          date: display(latest.date),
                        })
                      : t('applications.noSteps')}
                  </p>
                </li>
              );
            })}
          </ul>
          <Link
            to={{ pathname: `/family/${person.id}`, hash: '#section-applications' }}
            aria-label={t('applications.viewAllAria', { person: person.nickname })}
            data-testid="application-card-link"
            className="inline-flex min-h-11 min-w-0 items-center justify-self-start break-words py-2 text-sm underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('applications.viewAll')}
          </Link>
        </section>
      </CardContent>
    </Card>
  );
}
