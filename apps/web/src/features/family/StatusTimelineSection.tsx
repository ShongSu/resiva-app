import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { CircleHelp, Plus } from 'lucide-react';
import {
  CERTAINTIES,
  findStatusGaps,
  STATUS_TYPES,
  validateStatusPeriodInput,
  type Certainty,
  type DomainError,
  type Id,
  type StatusPeriod,
  type StatusPeriodInput,
  type StatusType,
} from '@resiva/domain';
import { Button, Card, DateField, Input, Label, Select } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import {
  fieldErrorsFrom,
  focusFirstError,
  overlapConflictId,
  type FieldErrors,
} from '../../lib/issues';
import { runSave } from '../../lib/save';
import { useDisplayDate } from '../../lib/useLanguage';
import {
  DeleteRecordDialog,
  FormButtons,
  FormDialog,
  RowActions,
  usePeriodText,
} from './RecordParts';

/** "身份时间线"分组（functional-spec WF3）：身份区间按开始日期升序，空档用虚线行标出。 */
const FIELD_IDS: Array<[string, string]> = [
  ['startDate', 'status-form-start'],
  ['endDate', 'status-form-end'],
  ['notes', 'status-form-notes'],
];

function useStatusText() {
  const { t } = useTranslation();
  const periodText = usePeriodText();
  return (period: StatusPeriod) =>
    periodText(t(`status.types.${period.statusType}`), period.startDate, period.endDate);
}

export function StatusPeriodForm({
  profileId,
  editing,
  periods,
  onDone,
}: {
  profileId: Id;
  editing: StatusPeriod | null;
  periods: ReadonlyArray<StatusPeriod>;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const statusText = useStatusText();
  const [statusType, setStatusType] = React.useState<StatusType>(
    editing?.statusType ?? 'permanent-resident',
  );
  const [startDate, setStartDate] = React.useState(editing?.startDate ?? '');
  const [endDate, setEndDate] = React.useState(editing?.endDate ?? '');
  const [certainty, setCertainty] = React.useState<Certainty>(editing?.certainty ?? 'confirmed');
  const [notes, setNotes] = React.useState(editing?.notes ?? '');
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [overlap, setOverlap] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);

  function showErrors(error: DomainError) {
    const conflictId = overlapConflictId(error);
    if (conflictId !== null) {
      const conflict = periods.find((period) => period.id === conflictId);
      setOverlap(t('validation.STATUS_OVERLAP', { period: conflict ? statusText(conflict) : '' }));
      return;
    }
    const next = fieldErrorsFrom(t, error);
    setErrors(next);
    focusFirstError(FIELD_IDS, next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFailed(false);
    setOverlap(null);
    setErrors({});
    const input: StatusPeriodInput = {
      ...(editing ? { id: editing.id } : {}),
      profileId,
      country: 'CA',
      statusType,
      startDate,
      endDate: endDate === '' ? null : endDate,
      certainty,
      ...(notes ? { notes } : {}),
    };
    const checked = validateStatusPeriodInput(input, today());
    if (!checked.ok) return showErrors(checked.error);
    const outcome = await runSave(() => services.facts.saveStatusPeriod(input));
    if (outcome.kind === 'invalid') return showErrors(outcome.error);
    if (outcome.kind === 'failed') return setFailed(true);
    onDone();
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid="status-form">
      {failed ? (
        <p role="alert" className="text-destructive">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      {overlap ? (
        <p role="alert" className="text-destructive" data-testid="status-form-overlap">
          {overlap}
        </p>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor="status-form-type">{t('status.type')}</Label>
        <Select
          id="status-form-type"
          value={statusType}
          data-testid="status-form-type-select"
          onChange={(event) => setStatusType(event.target.value as StatusType)}
        >
          {STATUS_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`status.types.${type}`)}
            </option>
          ))}
        </Select>
      </div>
      <DateField
        id="status-form-start"
        label={t('status.startDate')}
        value={startDate}
        onChange={setStartDate}
        testId="status-form-start"
        max={today()}
        error={errors.startDate}
        required
      />
      <DateField
        id="status-form-end"
        label={t('status.endDate')}
        value={endDate}
        onChange={setEndDate}
        testId="status-form-end"
        max={today()}
        error={errors.endDate}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="status-form-certainty">{t('status.certainty')}</Label>
        <Select
          id="status-form-certainty"
          value={certainty}
          data-testid="status-form-certainty-select"
          onChange={(event) => setCertainty(event.target.value as Certainty)}
        >
          {CERTAINTIES.map((value) => (
            <option key={value} value={value}>
              {t(`status.certainties.${value}`)}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="status-form-notes">{t('status.notes')}</Label>
        <Input
          id="status-form-notes"
          value={notes}
          aria-invalid={errors.notes ? true : undefined}
          data-testid="status-form-notes-input"
          onChange={(event) => setNotes(event.target.value)}
        />
        {errors.notes ? (
          <p className="text-sm text-destructive" data-testid="status-form-notes-error">
            {errors.notes}
          </p>
        ) : null}
      </div>
      <FormButtons testPrefix="status-form" />
    </form>
  );
}

type Row =
  | { readonly kind: 'period'; readonly key: string; readonly sort: string; period: StatusPeriod }
  | {
      readonly kind: 'gap';
      readonly key: string;
      readonly sort: string;
      from: string;
      to: string;
    };

export function StatusTimelineSection({
  profileId,
  periods,
}: {
  profileId: Id;
  periods: ReadonlyArray<StatusPeriod>;
}) {
  const { t } = useTranslation();
  const { services } = useApp();
  const date = useDisplayDate();
  const statusText = useStatusText();
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<StatusPeriod | null>(null);
  const [deleting, setDeleting] = React.useState<StatusPeriod | null>(null);
  const [announce, setAnnounce] = React.useState('');

  const rows: Row[] = [
    ...periods.map((period): Row => ({
      kind: 'period',
      key: period.id,
      sort: period.startDate,
      period,
    })),
    ...findStatusGaps(periods).map((gap): Row => ({
      kind: 'gap',
      key: `gap-${gap.from}`,
      sort: gap.from,
      from: gap.from,
      to: gap.to,
    })),
  ].sort((a, b) => a.sort.localeCompare(b.sort));

  return (
    <div className="grid gap-3" data-testid="status-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-muted-foreground">{t('status.description')}</p>
        <Button
          variant="outline"
          data-testid="status-add-button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus aria-hidden="true" />
          {t('status.add')}
        </Button>
      </div>
      <p className="sr-only" role="status" data-testid="status-announcement">
        {announce}
      </p>
      {periods.length === 0 ? <p data-testid="status-empty">{t('status.none')}</p> : null}
      <ul className="grid gap-2" data-testid="status-list">
        {rows.map((row) =>
          row.kind === 'gap' ? (
            <li
              key={row.key}
              className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground"
              data-testid="status-gap-row"
            >
              {t('status.gap', {
                range: t('common.range', { from: date(row.from), to: date(row.to) }),
              })}
            </li>
          ) : (
            <li key={row.key} data-testid="status-list-item">
              <Card className="flex items-center justify-between gap-2 p-3">
                <div className="grid gap-0.5">
                  <p className="font-medium">{statusText(row.period)}</p>
                  {row.period.certainty === 'estimated' ? (
                    <p
                      className="flex items-center gap-1 text-sm text-muted-foreground"
                      data-testid="status-estimated-badge"
                    >
                      <CircleHelp className="h-4 w-4" aria-hidden="true" />
                      {t('status.estimated')}
                    </p>
                  ) : null}
                </div>
                <RowActions
                  testPrefix="status"
                  editLabel={t('status.editAria', { period: statusText(row.period) })}
                  deleteLabel={t('status.deleteAria', { period: statusText(row.period) })}
                  onEdit={() => {
                    setEditing(row.period);
                    setFormOpen(true);
                  }}
                  onDelete={() => setDeleting(row.period)}
                />
              </Card>
            </li>
          ),
        )}
      </ul>
      <FormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? t('status.editTitle') : t('status.addTitle')}
        description={t('status.description')}
        testId="status-form-dialog"
      >
        <StatusPeriodForm
          profileId={profileId}
          editing={editing}
          periods={periods}
          onDone={() => {
            setFormOpen(false);
            setAnnounce(t('detail.saved'));
          }}
        />
      </FormDialog>
      <DeleteRecordDialog
        open={deleting !== null}
        title={t('status.deleteConfirmTitle')}
        body={deleting ? t('status.deleteConfirmBody', { period: statusText(deleting) }) : ''}
        testPrefix="status"
        onConfirm={() => services.facts.deleteStatusPeriod((deleting as StatusPeriod).id)}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
