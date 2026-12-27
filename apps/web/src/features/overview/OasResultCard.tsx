import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { AlertCircle, CheckCircle2, CircleHelp, Clock, Hourglass } from 'lucide-react';
import {
  OAS_FORTY_YEARS,
  OAS_SOURCE_LINKS,
  OAS_TEN_YEARS,
  OAS_TWENTY_YEARS,
  type IsoDate,
  type OasComputedResult,
  type PersonProfile,
} from '@resiva/domain';
import { Card, CardContent, Skeleton } from '@resiva/ui';
import { useOasResidence } from '../../app/CalculationProvider';
import { OfficialLink } from '../../components/OfficialLink';
import { useDisplayDate } from '../../lib/useLanguage';

type OasCardState = 'computing' | 'failed' | 'computed' | 'missing-birth-date' | 'under-eighteen';

/** 一个门槛的差距行：差距为 0 时显示"已达到"。 */
function GapLine({ target, remaining }: { target: number; remaining: number }) {
  const { t } = useTranslation();
  return (
    <li className="min-w-0 break-words text-sm" data-testid={`oas-gap-${target}`}>
      {remaining > 0 ? t('oas.gap', { count: remaining, target }) : t('oas.gapReached', { target })}
    </li>
  );
}

function ComputedBody({ result }: { result: OasComputedResult }) {
  const { t } = useTranslation();
  return (
    <div className="grid min-w-0 gap-2" data-testid="oas-computed">
      <p className="break-words text-2xl font-bold" data-testid="oas-counted-years">
        {t('oas.countedYears', { count: result.countedYears })}
      </p>
      <ul className="grid min-w-0 gap-1" data-testid="oas-gaps">
        <GapLine target={OAS_TEN_YEARS} remaining={result.yearsToTen} />
        <GapLine target={OAS_TWENTY_YEARS} remaining={result.yearsToTwenty} />
        <GapLine target={OAS_FORTY_YEARS} remaining={result.yearsToForty} />
      </ul>
      <p className="break-words text-sm" data-testid="oas-fortieths">
        {t('oas.fortieths', { years: result.partialFortieths })}
      </p>
      <p className="break-words text-sm" data-testid="oas-current-year">
        {t('oas.currentYear', { count: result.currentYearConfirmedDays })}
      </p>
      {result.incompleteRecordYears > 0 ? (
        <p className="break-words text-sm" data-testid="oas-incomplete-years">
          {t('oas.incompleteYears', { count: result.incompleteRecordYears })}
        </p>
      ) : null}
      {result.longAbsenceYears > 0 ? (
        <p className="break-words text-sm" data-testid="oas-long-absence-years">
          {t('oas.longAbsenceYears', { count: result.longAbsenceYears })}
        </p>
      ) : null}
    </div>
  );
}

/** OAS 居住年限参考卡片（BR4.5 至 BR4.7）：只显示年数和差距，不给任何资格结论。 */
export function OasResultCard({
  person,
  evaluationDate,
}: {
  person: PersonProfile;
  evaluationDate: IsoDate;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const { result, computing, failed } = useOasResidence(person.id, evaluationDate);

  let state: OasCardState;
  if (computing) state = 'computing';
  else if (failed || !result) state = 'failed';
  else state = result.state;

  const title = t('oas.title');
  const stateText =
    state === 'computing'
      ? t('result.computing')
      : state === 'failed'
        ? t('result.state.cannot-calculate')
        : t(`oas.status.${state}`);
  const Icon =
    state === 'computing'
      ? Clock
      : state === 'failed'
        ? AlertCircle
        : state === 'computed'
          ? CheckCircle2
          : state === 'under-eighteen'
            ? Hourglass
            : CircleHelp;

  return (
    <Card className="min-w-0" data-testid={`oas-card-${person.id}`}>
      <CardContent className="grid min-w-0 gap-3 pt-5">
        <section
          className="grid min-w-0 gap-3"
          aria-label={t('result.cardAria', {
            person: person.nickname,
            rule: title,
            status: stateText,
          })}
          aria-busy={state === 'computing'}
        >
          <h3 className="min-w-0 break-words text-base font-semibold">{title}</h3>
          {state !== 'computed' ? (
            <p
              className="flex min-w-0 items-start gap-2 text-lg font-semibold"
              data-testid="oas-status"
              data-status={state}
            >
              <Icon className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{stateText}</span>
            </p>
          ) : null}

          {state === 'computing' ? (
            <div className="grid gap-2" data-testid="oas-skeleton">
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : null}

          {state === 'failed' ? (
            <p className="break-words text-sm" data-testid="oas-error">
              {t('result.state.cannot-calculate')}
            </p>
          ) : null}

          {result?.state === 'missing-birth-date' ? (
            <div className="grid min-w-0 gap-1" data-testid="oas-missing-birth">
              <p className="break-words text-sm">{t('oas.missingBirth')}</p>
              <Link
                to={{ pathname: `/family/${person.id}`, hash: '#section-profile' }}
                aria-label={t('oas.editBirthAria', { person: person.nickname })}
                data-testid="oas-edit-birth-link"
                className="inline-flex min-h-11 min-w-0 items-center break-words py-2 text-sm underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('oas.editBirth')}
              </Link>
            </div>
          ) : null}

          {result?.state === 'under-eighteen' ? (
            <p className="break-words text-sm" data-testid="oas-under-eighteen">
              {t('oas.underEighteen', { date: display(result.eighteenthBirthday) })}
            </p>
          ) : null}

          {result?.state === 'computed' ? <ComputedBody result={result} /> : null}

          {state !== 'computing' ? (
            <details open className="min-w-0" data-testid="oas-notes">
              <summary className="min-h-11 cursor-pointer break-words py-2 text-sm font-medium">
                {t('oas.notes.title')}
              </summary>
              <div className="grid min-w-0 gap-2">
                <p
                  className="break-words text-sm text-muted-foreground"
                  data-testid="oas-reference"
                >
                  {t('oas.notes.reference')}
                </p>
                <p className="break-words text-sm text-muted-foreground">
                  {t('oas.notes.residence')}
                </p>
                <p className="break-words text-sm text-muted-foreground">
                  {t('oas.notes.agreements')}
                </p>
                <p className="break-words text-sm text-muted-foreground">
                  {t('oas.notes.thresholds')}
                </p>
                <div className="flex min-w-0 flex-wrap gap-x-4">
                  <OfficialLink
                    url={OAS_SOURCE_LINKS[0]}
                    label={t('oas.links.service')}
                    testId="oas-link-service"
                  />
                  <OfficialLink
                    url={OAS_SOURCE_LINKS[1]}
                    label={t('oas.links.regulation')}
                    testId="oas-link-regulation"
                  />
                </div>
              </div>
            </details>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}
