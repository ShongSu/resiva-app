import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Circle, Plus, Trash2 } from 'lucide-react';
import {
  landingDate,
  needsLandingPrompt,
  sortApplications,
  sortTimeline,
  waitingDays,
  type Application,
  type ApplicationInput,
  type Id,
  type IsoDate,
  type StatusPeriod,
} from '@resiva/domain';
import { Button, Card } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { runSave } from '../../lib/save';
import { useDisplayDate } from '../../lib/useLanguage';
import { useApplications, useApplicationText } from '../applications/useApplications';
import {
  ApplicationEndDialog,
  applicationIssueMessage,
  applicationToInput,
} from './ApplicationEndDialog';
import { ApplicationFormDialog } from './ApplicationFormDialog';
import { LandingStatusPrompt, type LandingOutcome } from './LandingStatusPrompt';
import { DeleteRecordDialog } from './RecordParts';

/** 状态行的内容：visible 为真时显示出来（冲突、失败、新增身份），否则只读给读屏软件。 */
interface Notice {
  readonly text: string;
  readonly visible: boolean;
  readonly error: boolean;
}

/** "申请"分组（FR4、FR1、FR5）：列出、添加、编辑、结束、改回进行中和删除申请。 */
export function ApplicationsSection({
  profileId,
  statusPeriods,
}: {
  profileId: Id;
  statusPeriods: ReadonlyArray<StatusPeriod>;
}) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const display = useDisplayDate();
  const text = useApplicationText();
  const applications = useApplications(profileId);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Application | null>(null);
  const [ending, setEnding] = React.useState<Application | null>(null);
  const [deleting, setDeleting] = React.useState<Application | null>(null);
  const [landing, setLanding] = React.useState<IsoDate | null>(null);
  const [notice, setNotice] = React.useState<Notice>({ text: '', visible: false, error: false });
  const statusRef = React.useRef<HTMLParagraphElement | null>(null);
  // 结束、删除成功后，弹窗关闭时把焦点移到状态行（界面审阅 R-05）。
  const focusStatusOnClose = React.useRef(false);

  const say = (message: string, options: { visible?: boolean; error?: boolean } = {}) =>
    setNotice({ text: message, visible: options.visible ?? false, error: options.error ?? false });
  const focusStatus = () => statusRef.current?.focus();
  function handleCloseAutoFocus(event: Event) {
    if (!focusStatusOnClose.current) return;
    focusStatusOnClose.current = false;
    event.preventDefault();
    focusStatus();
  }

  const all = applications ?? [];
  const sorted = sortApplications(all);
  const active = sorted.filter((app) => app.status === 'in-progress');
  const ended = sorted.filter((app) => app.status === 'ended');

  function openForm(app: Application | null) {
    setEditing(app);
    setFormOpen(true);
  }

  function saved(app: Application, before: Application | null) {
    setFormOpen(false);
    say(t('detail.saved'));
    if (needsLandingPrompt(before, app, statusPeriods)) setLanding(landingDate(app));
  }

  function landingDone(outcome: LandingOutcome) {
    setLanding(null);
    if (outcome === 'added') say(t('applications.landing.added'), { visible: true });
    if (outcome === 'conflict') {
      say(t('applications.landing.conflict'), { visible: true, error: true });
    }
  }

  async function reopen(app: Application) {
    const input: ApplicationInput = {
      ...applicationToInput(app),
      status: 'in-progress',
      endDate: null,
    };
    const outcome = await runSave(() => services.facts.saveApplication(input));
    if (outcome.kind === 'ok') {
      say(t('applications.reopened'));
    } else if (outcome.kind === 'invalid') {
      const conflict = outcome.error.issues.find((issue) => issue.code === 'APPLICATION_CONFLICT');
      const first = outcome.error.issues[0];
      const label = text.label(app);
      say(
        conflict
          ? t('applications.conflict', { type: app.kind === 'other' ? `“${label}”` : label })
          : first
            ? applicationIssueMessage(t, first)
            : t('errors.saveFailed'),
        { visible: true, error: true },
      );
    } else {
      say(t('errors.saveFailed'), { visible: true, error: true });
    }
    focusStatus();
  }

  function card(app: Application) {
    const days = waitingDays(app, today());
    const label = text.label(app);
    const isActive = app.status === 'in-progress';
    const timeline = sortTimeline(app.steps);
    const aria = (action: string) => t('applications.actionAria', { action, label });
    return (
      <li key={app.id} data-testid="application-list-item">
        <Card className="grid min-w-0 gap-2 p-3">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="min-w-0 break-words font-medium" data-testid="application-heading">
              {isActive
                ? t('applications.kindWithStatus', {
                    kind: label,
                    status: t('applications.statuses.in-progress'),
                  })
                : t('applications.kindEnded', {
                    kind: label,
                    date: app.endDate ? display(app.endDate) : '',
                  })}
            </p>
            {days !== null ? (
              <p className="text-sm font-medium" data-testid="application-days">
                {isActive
                  ? t('applications.waiting', { count: days })
                  : t('applications.totalDays', { count: days })}
              </p>
            ) : isActive && app.kind !== 'other' ? (
              <p className="text-sm text-muted-foreground" data-testid="application-no-submitted">
                {t('applications.noSubmitted')}
              </p>
            ) : null}
          </div>
          {timeline.length === 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="application-no-steps">
              {t('applications.noSteps')}
            </p>
          ) : (
            <ol
              className="grid gap-1"
              aria-label={t('applications.timelineAria', { label })}
              data-testid="application-timeline"
            >
              {timeline.map((step) => (
                <li
                  key={`${step.position}-${step.date}`}
                  className="flex min-w-0 items-center gap-2 text-sm"
                  data-testid="application-step-item"
                >
                  <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{display(step.date)}</span>
                  <span className="sr-only">, </span>
                  <span className="min-w-0 break-words">{text.stepName(step)}</span>
                </li>
              ))}
            </ol>
          )}
          {app.notes ? (
            <p className="min-w-0 break-words text-sm" data-testid="application-notes">
              {t('applications.notesLine', { notes: app.notes })}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              aria-label={aria(t('applications.edit'))}
              data-testid="application-edit-button"
              onClick={() => openForm(app)}
            >
              {t('applications.edit')}
            </Button>
            {isActive ? (
              <Button
                variant="outline"
                aria-label={aria(t('applications.markEnded'))}
                data-testid="application-end-button"
                onClick={() => setEnding(app)}
              >
                {t('applications.markEnded')}
              </Button>
            ) : (
              <Button
                variant="outline"
                aria-label={aria(t('applications.reopen'))}
                data-testid="application-reopen-button"
                onClick={() => reopen(app)}
              >
                {t('applications.reopen')}
              </Button>
            )}
            <Button
              variant="outline"
              aria-label={aria(t('common.delete'))}
              data-testid="application-delete-button"
              onClick={() => setDeleting(app)}
            >
              <Trash2 aria-hidden="true" />
              {t('common.delete')}
            </Button>
          </div>
        </Card>
      </li>
    );
  }

  return (
    <div className="grid gap-3" data-testid="applications-section">
      <p className="text-sm text-muted-foreground" data-testid="applications-plain-storage">
        {t('applications.plainStorage')}
      </p>
      <p className="text-sm" data-testid="applications-no-numbers">
        {t('applications.noNumbers')}
      </p>
      <Button
        variant="outline"
        className="justify-self-start"
        data-testid="application-add-button"
        onClick={() => openForm(null)}
      >
        <Plus aria-hidden="true" />
        {t('applications.add')}
      </Button>
      <p
        ref={statusRef}
        role="status"
        tabIndex={-1}
        className={
          notice.visible
            ? `text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${notice.error ? 'text-destructive' : ''}`
            : 'sr-only'
        }
        data-testid="applications-status"
      >
        {notice.text}
      </p>
      {applications === null ? <p role="status">{t('app.loading')}</p> : null}
      {applications !== null && all.length === 0 ? (
        <p data-testid="application-empty">{t('applications.none')}</p>
      ) : null}
      {active.length > 0 ? (
        <div className="grid gap-2" data-testid="applications-active-group">
          {ended.length > 0 ? (
            <h3 className="text-base font-semibold">{t('applications.inProgressHeading')}</h3>
          ) : null}
          <ul className="grid gap-2" data-testid="application-list">
            {active.map(card)}
          </ul>
        </div>
      ) : null}
      {ended.length > 0 ? (
        <div className="grid gap-2" data-testid="applications-ended-group">
          {active.length > 0 ? (
            <h3 className="text-base font-semibold">{t('applications.endedHeading')}</h3>
          ) : null}
          <ul className="grid gap-2" data-testid="application-ended-list">
            {ended.map(card)}
          </ul>
        </div>
      ) : null}

      <ApplicationFormDialog
        open={formOpen}
        profileId={profileId}
        editing={editing}
        existing={all}
        onSaved={saved}
        onClose={() => setFormOpen(false)}
      />
      <ApplicationEndDialog
        application={ending}
        onSaved={() => {
          focusStatusOnClose.current = true;
          setEnding(null);
          say(t('applications.endedAnnounce'));
        }}
        onClose={() => setEnding(null)}
        onCloseAutoFocus={handleCloseAutoFocus}
      />
      <DeleteRecordDialog
        open={deleting !== null}
        title={t('applications.deleteConfirmTitle')}
        body={deleting ? t('applications.deleteConfirmBody', { label: text.label(deleting) }) : ''}
        testPrefix="application"
        onConfirm={async () => {
          const result = await services.facts.deleteApplication((deleting as Application).id);
          if (result.ok) {
            focusStatusOnClose.current = true;
            say(t('applications.deleted'));
          }
          return result;
        }}
        onClose={() => setDeleting(null)}
        onCloseAutoFocus={handleCloseAutoFocus}
      />
      <LandingStatusPrompt
        profileId={profileId}
        date={landing}
        onDone={landingDone}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          focusStatus();
        }}
      />
    </div>
  );
}
