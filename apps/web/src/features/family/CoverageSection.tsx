import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CircleHelp, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  validateCoveragePeriodInput,
  type CoveragePeriod,
  type CoveragePeriodInput,
  type DomainError,
  type Id,
} from '@resiva/domain';
import {
  Button,
  Card,
  Checkbox,
  DateField,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  Label,
  Select,
} from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { fieldErrorsFrom, focusFirstError, type FieldErrors } from '../../lib/issues';
import { logErrorCode } from '../../lib/logErrorCode';
import { runSave } from '../../lib/save';
import { useDisplayDate } from '../../lib/useLanguage';

/**
 * "记录覆盖"分组（functional-spec WF2 第 3 步）：列出、新增、编辑、删除覆盖区间；
 * 结束日期可以留空，显示"至今"；开始时所在国家 U1 固定为加拿大。
 */
function useCoveragePeriods(profileId: Id): CoveragePeriod[] | null {
  const { services } = useApp();
  const [periods, setPeriods] = React.useState<CoveragePeriod[] | null>(null);
  React.useEffect(() => {
    let active = true;
    const load = () =>
      services.facts.getPersonSnapshot(profileId).then(
        (result) => active && setPeriods(result.ok ? [...result.value.coveragePeriods] : []),
        () => logErrorCode('STORAGE_OPEN_FAILED'),
      );
    load();
    const unsubscribe = services.bus.subscribe((event) => {
      if (event.kind === 'coverage' && event.profileIds.includes(profileId)) load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services, profileId]);
  return periods;
}

function useRangeText(): (period: CoveragePeriod) => string {
  const { t } = useTranslation();
  const date = useDisplayDate();
  return (period) =>
    period.endDate
      ? t('common.range', { from: date(period.startDate), to: date(period.endDate) })
      : t('common.rangeUntilNow', { from: date(period.startDate) });
}

const FIELD_IDS: Array<[string, string]> = [
  ['startDate', 'coverage-form-start'],
  ['endDate', 'coverage-form-end'],
];

function CoverageForm({
  profileId,
  editing,
  onDone,
}: {
  profileId: Id;
  editing: CoveragePeriod | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const [startDate, setStartDate] = React.useState(editing?.startDate ?? '');
  const [endDate, setEndDate] = React.useState(editing?.endDate ?? '');
  const [attested, setAttested] = React.useState(editing?.completenessAttested ?? true);
  const [notes, setNotes] = React.useState(editing?.notes ?? '');
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [failed, setFailed] = React.useState(false);

  function showErrors(error: DomainError) {
    const next = fieldErrorsFrom(t, error);
    setErrors(next);
    focusFirstError(FIELD_IDS, next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFailed(false);
    const input: CoveragePeriodInput = {
      ...(editing ? { id: editing.id } : {}),
      profileId,
      startDate,
      endDate: endDate === '' ? null : endDate,
      initialLocation: 'CA',
      completenessAttested: attested,
      ...(notes ? { notes } : {}),
    };
    const checked = validateCoveragePeriodInput(input, today());
    if (!checked.ok) return showErrors(checked.error);
    const outcome = await runSave(() => services.facts.saveCoveragePeriod(input));
    if (outcome.kind === 'invalid') return showErrors(outcome.error);
    if (outcome.kind === 'failed') return setFailed(true);
    onDone();
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid="coverage-form">
      {failed ? (
        <p role="alert" className="text-destructive">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      <DateField
        id="coverage-form-start"
        label={t('coverage.startDate')}
        value={startDate}
        onChange={setStartDate}
        testId="coverage-form-start"
        max={today()}
        error={errors.startDate}
        required
        autoFocus
      />
      <DateField
        id="coverage-form-end"
        label={t('coverage.endDate')}
        value={endDate}
        onChange={setEndDate}
        testId="coverage-form-end"
        max={today()}
        error={errors.endDate}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="coverage-form-location">{t('coverage.initialLocation')}</Label>
        <Select
          id="coverage-form-location"
          value="CA"
          aria-describedby="coverage-form-location-hint"
          data-testid="coverage-form-location-select"
          onChange={() => undefined}
        >
          <option value="CA">{t('person.canada')}</option>
        </Select>
        <p id="coverage-form-location-hint" className="text-sm text-muted-foreground">
          {t('coverage.initialLocationHint')}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Checkbox
          id="coverage-form-attested"
          checked={attested}
          data-testid="coverage-form-attested-checkbox"
          onCheckedChange={(state) => setAttested(state === true)}
        />
        <Label htmlFor="coverage-form-attested">{t('coverage.attested')}</Label>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="coverage-form-notes">{t('coverage.notes')}</Label>
        <Input
          id="coverage-form-notes"
          value={notes}
          maxLength={2000}
          data-testid="coverage-form-notes-input"
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="outline" data-testid="coverage-form-cancel-button">
            {t('common.cancel')}
          </Button>
        </DialogClose>
        <Button type="submit" data-testid="coverage-form-save-button">
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}

function DeleteCoverageDialog({
  period,
  onClose,
}: {
  period: CoveragePeriod | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { services } = useApp();
  const rangeText = useRangeText();
  const [failed, setFailed] = React.useState(false);
  async function confirm() {
    if (!period) return;
    const outcome = await runSave(() => services.facts.deleteCoveragePeriod(period.id));
    if (outcome.kind === 'ok') onClose();
    else setFailed(true);
  }
  return (
    <Dialog open={period !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent closeLabel={t('common.close')} data-testid="coverage-delete-dialog">
        <DialogTitle>{t('coverage.deleteConfirmTitle')}</DialogTitle>
        <DialogDescription>
          {period ? t('coverage.deleteConfirmBody', { range: rangeText(period) }) : null}
        </DialogDescription>
        {failed ? (
          <p role="alert" className="text-destructive">
            {t('errors.saveFailed')}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline" data-testid="coverage-delete-cancel-button">
              {t('common.cancel')}
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            data-testid="coverage-delete-confirm-button"
            onClick={confirm}
          >
            {t('common.delete')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CoverageSection({ profileId }: { profileId: Id }) {
  const { t } = useTranslation();
  const periods = useCoveragePeriods(profileId);
  const rangeText = useRangeText();
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CoveragePeriod | null>(null);
  const [deleting, setDeleting] = React.useState<CoveragePeriod | null>(null);

  return (
    <div className="grid gap-3" data-testid="coverage-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-muted-foreground">{t('coverage.description')}</p>
        <Button
          variant="outline"
          data-testid="coverage-add-button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus aria-hidden="true" />
          {t('coverage.add')}
        </Button>
      </div>
      {periods && periods.length === 0 ? (
        <p data-testid="coverage-empty">{t('coverage.none')}</p>
      ) : null}
      <ul className="grid gap-2" data-testid="coverage-list">
        {(periods ?? []).map((period) => (
          <li key={period.id} data-testid="coverage-list-item">
            <Card className="flex items-center justify-between gap-2 p-3">
              <div className="grid gap-0.5">
                <p className="font-medium">{rangeText(period)}</p>
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  {period.completenessAttested ? (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <CircleHelp className="h-4 w-4" aria-hidden="true" />
                  )}
                  {period.completenessAttested ? t('coverage.complete') : t('coverage.notComplete')}
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('coverage.editAria', { range: rangeText(period) })}
                  data-testid="coverage-edit-button"
                  onClick={() => {
                    setEditing(period);
                    setFormOpen(true);
                  }}
                >
                  <Pencil aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('coverage.deleteAria', { range: rangeText(period) })}
                  data-testid="coverage-delete-button"
                  onClick={() => setDeleting(period)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent closeLabel={t('common.close')} data-testid="coverage-form-dialog">
          <DialogTitle>{editing ? t('coverage.editTitle') : t('coverage.addTitle')}</DialogTitle>
          <DialogDescription>{t('coverage.description')}</DialogDescription>
          {formOpen ? (
            <CoverageForm
              profileId={profileId}
              editing={editing}
              onDone={() => setFormOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <DeleteCoverageDialog period={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
