import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { Application, ApplicationInput, DomainError, Issue } from '@resiva/domain';
import {
  Button,
  DateField,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { issueMessage } from '../../lib/issues';
import { runSave } from '../../lib/save';
import { useApplicationText } from '../applications/useApplications';

/** 把已有申请原样变成保存用的输入（步骤按现有顺序，position 由校验重新写）。 */
export function applicationToInput(app: Application): ApplicationInput {
  return {
    id: app.id,
    profileId: app.profileId,
    kind: app.kind,
    ...(app.otherName !== undefined ? { otherName: app.otherName } : {}),
    status: app.status,
    endDate: app.endDate,
    steps: [...app.steps]
      .sort((a, b) => a.position - b.position)
      .map((step) => ({
        ...(step.presetKey !== undefined ? { presetKey: step.presetKey } : {}),
        ...(step.customName !== undefined ? { customName: step.customName } : {}),
        date: step.date,
      })),
    ...(app.notes !== undefined ? { notes: app.notes } : {}),
  };
}

/**
 * 申请校验错误的文字。结束日期的两条用申请自己的文案，
 * 不用按字段名查的通用键（那会影响身份、覆盖区间等别处的 endDate 提示）。
 */
export function applicationIssueMessage(t: TFunction, issue: Issue): string {
  if (issue.path[0] === 'endDate') {
    if (issue.code === 'END_BEFORE_START') return t('applications.end.beforeStep');
    if (issue.code === 'REQUIRED') return t('applications.end.required');
  }
  return issueMessage(t, issue);
}

function EndForm({ application, onDone }: { application: Application; onDone: () => void }) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const [endDate, setEndDate] = React.useState('');
  const [error, setError] = React.useState<string | undefined>();
  const [failed, setFailed] = React.useState(false);

  function showErrors(domainError: DomainError) {
    const first = domainError.issues[0];
    setError(first ? applicationIssueMessage(t, first) : t('errors.saveFailed'));
    document.getElementById('application-end-date')?.focus();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFailed(false);
    setError(undefined);
    const input: ApplicationInput = {
      ...applicationToInput(application),
      status: 'ended',
      endDate,
    };
    // 日期的格式、将来日期和不早于最晚步骤，由存储层保存前的同一套校验检查（FR1.2）。
    const outcome = await runSave(() => services.facts.saveApplication(input));
    if (outcome.kind === 'invalid') return showErrors(outcome.error);
    if (outcome.kind === 'failed') return setFailed(true);
    onDone();
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid="application-end-form">
      {failed ? (
        <p role="alert" className="text-destructive">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      <DateField
        id="application-end-date"
        label={t('applications.end.date')}
        value={endDate}
        onChange={setEndDate}
        testId="application-end-date"
        max={today()}
        {...(error ? { error } : {})}
        required
        autoFocus
      />
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="outline" data-testid="application-end-cancel-button">
            {t('common.cancel')}
          </Button>
        </DialogClose>
        <Button type="submit" data-testid="application-end-confirm-button">
          {t('applications.end.confirm')}
        </Button>
      </div>
    </form>
  );
}

/** "标记为已结束"弹窗（interaction-spec 第 4 节）：只问结束日期。 */
export function ApplicationEndDialog({
  application,
  onSaved,
  onClose,
  onCloseAutoFocus,
}: {
  application: Application | null;
  onSaved: () => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const { t } = useTranslation();
  const text = useApplicationText();
  return (
    <Dialog open={application !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        closeLabel={t('common.close')}
        data-testid="application-end-dialog"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle>{t('applications.end.title')}</DialogTitle>
        <DialogDescription>
          {application ? t('applications.end.description', { label: text.label(application) }) : ''}
        </DialogDescription>
        {application ? <EndForm application={application} onDone={onSaved} /> : null}
      </DialogContent>
    </Dialog>
  );
}
