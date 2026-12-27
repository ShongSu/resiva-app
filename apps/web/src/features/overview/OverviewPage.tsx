import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { addDays, type Id, type IsoDate } from '@resiva/domain';
import { Button } from '@resiva/ui';
import { useApp, useCurrentPerson } from '../../app/AppContext';
import { ErrorBoundary } from '../../app/ErrorBoundary';
import { useToday } from '../../lib/useToday';
import { PersonSwitcher } from '../people/PersonSwitcher';
import { TripForm } from '../trips/TripForm';
import { BackupReminderBanner } from './BackupReminderBanner';
import { CalculationDateBar } from './CalculationDateBar';
import { DocumentReminders } from './DocumentReminders';
import { PersonResultSection } from './PersonResultSection';
import { RestoreDoneNotice } from './RestoreDoneNotice';

function QuickAddTripButton({ profileId }: { profileId: Id }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        className="justify-self-start"
        data-testid="overview-quick-add-trip-button"
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" />
        {t('trips.quickAdd')}
      </Button>
      <TripForm
        open={open}
        onOpenChange={setOpen}
        defaultProfileId={profileId}
        onViewConflict={(tripId) => navigate('/trips', { state: { focusTripId: tripId } })}
      />
    </>
  );
}

function EmptyOverview() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { allPeople } = useApp();
  if (allPeople.length > 0) {
    return (
      <div className="grid gap-3" data-testid="overview-all-archived">
        <p className="text-lg">{t('family.allArchived')}</p>
        <Button
          className="justify-self-start"
          data-testid="overview-go-family-button"
          onClick={() => navigate('/family')}
        >
          {t('family.goToFamily')}
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-3" data-testid="overview-empty">
      <p className="text-lg">{t('overview.emptyTitle')}</p>
      <Button
        className="justify-self-start"
        data-testid="overview-add-person-button"
        onClick={() => navigate('/family/new')}
      >
        {t('overview.addPerson')}
      </Button>
    </div>
  );
}

/**
 * 总览（functional-spec 第 2 至 8 节）：计算日期、每位未归档的人一组结果（PR 和入籍两张卡片）、
 * 证件区域、快速添加出行。计算日期是页面状态：null 表示跟随今天，不保存。
 */
export function OverviewPage() {
  const { t } = useTranslation();
  const { people } = useApp();
  const person = useCurrentPerson();
  const today: IsoDate = useToday();
  const [calculationDate, setCalculationDate] = React.useState<IsoDate | null>(null);
  // 人员下拉框：默认"全部家人"，列出每位未归档的人（functional-spec U4）；
  // 选某个人时只显示这个人的结果和证件提醒。页面状态，不保存。
  const [showAll, setShowAll] = React.useState(true);
  const evaluationDate = calculationDate ?? today;
  const knownThrough = addDays(today, -1);
  const shown = showAll || !person ? people : people.filter((member) => member.id === person.id);

  return (
    <div className="grid min-w-0 gap-5" data-testid="overview-page">
      <h1 className="text-2xl font-bold">{t('overview.title')}</h1>
      <RestoreDoneNotice />
      <BackupReminderBanner />
      {person ? (
        <>
          <CalculationDateBar today={today} value={calculationDate} onChange={setCalculationDate} />
          <PersonSwitcher
            id="overview-person-switcher"
            allOption={{ selected: showAll, onChange: setShowAll }}
          />
          {shown.map((member) => (
            <ErrorBoundary key={member.id}>
              <PersonResultSection
                person={member}
                evaluationDate={evaluationDate}
                knownThrough={knownThrough}
              />
            </ErrorBoundary>
          ))}
          <ErrorBoundary>
            <DocumentReminders shown={shown} />
          </ErrorBoundary>
          <QuickAddTripButton profileId={person.id} />
        </>
      ) : (
        <EmptyOverview />
      )}
    </div>
  );
}
