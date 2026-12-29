import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { Id, IsoDate } from '@resiva/domain';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { runSave } from '../../lib/save';
import { useDisplayDate } from '../../lib/useLanguage';

/** 询问的结果：新增了身份、因冲突没有新增，或者没有新增。 */
export type LandingOutcome = 'added' | 'conflict' | 'skipped';

/**
 * 登陆询问（FR5、interaction-spec 第 5 节）：保存了带"登陆"步骤的 PR 申请后，
 * 问要不要从这一天起新增一段 PR 身份。新增走现有的 saveStatusPeriod，沿用它的重叠检查。
 * "不用"或按 Esc：关闭，什么都不改。
 */
export function LandingStatusPrompt({
  profileId,
  date,
  onDone,
  onCloseAutoFocus,
}: {
  profileId: Id;
  /** 登陆日期；null 表示不显示。 */
  date: IsoDate | null;
  onDone: (outcome: LandingOutcome) => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const { t } = useTranslation();
  const { services } = useApp();
  const display = useDisplayDate();
  const [failed, setFailed] = React.useState(false);
  const [adding, setAdding] = React.useState(false);

  async function add() {
    if (date === null) return;
    setFailed(false);
    setAdding(true);
    const outcome = await runSave(() =>
      services.facts.saveStatusPeriod({
        profileId,
        country: 'CA',
        statusType: 'permanent-resident',
        startDate: date,
        endDate: null,
        certainty: 'confirmed',
      }),
    );
    setAdding(false);
    if (outcome.kind === 'ok') return onDone('added');
    if (outcome.kind === 'invalid') return onDone('conflict');
    setFailed(true);
  }

  function close() {
    setFailed(false);
    onDone('skipped');
  }

  return (
    <Dialog open={date !== null} onOpenChange={(next) => !next && close()}>
      <DialogContent
        closeLabel={t('common.close')}
        data-testid="landing-prompt-dialog"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle>{t('applications.landing.title')}</DialogTitle>
        <DialogDescription>
          {date ? t('applications.landing.body', { date: display(date) }) : ''}
        </DialogDescription>
        <p>{t('applications.landing.question')}</p>
        {failed ? (
          <p role="alert" className="text-destructive" data-testid="landing-prompt-failed">
            {t('errors.saveFailed')}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline" data-testid="landing-prompt-skip-button">
              {t('applications.landing.skip')}
            </Button>
          </DialogClose>
          <Button disabled={adding} data-testid="landing-prompt-add-button" onClick={add}>
            {t('applications.landing.add')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
