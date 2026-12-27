import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, ShieldQuestion } from 'lucide-react';
import {
  EXCEPTION_CATEGORIES,
  EXCLUSION_TYPES,
  validateExclusionPeriodInput,
  validateRuleExceptionInput,
  type DomainError,
  type ExclusionPeriod,
  type Id,
  type Result,
  type RuleException,
  type SpecialRecordKind,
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
import {
  DeleteRecordDialog,
  FormButtons,
  FormDialog,
  RowActions,
  usePeriodText,
} from './RecordParts';

/**
 * "特殊情况"分组（functional-spec WF4）：PR 境外例外和入籍排除期两个子列表。
 * 两个表单字段相同（类别、起止日期、备注），用同一个组件，差别只在类别取值和保存方法。
 */
type Kind = 'exception' | 'exclusion';
type SpecialRecord = RuleException | ExclusionPeriod;

const CONFIG = {
  exception: {
    prefix: 'exception-form',
    categories: EXCEPTION_CATEGORIES as ReadonlyArray<string>,
    categoryKey: 'special.categories',
    categoryLabel: 'special.category',
    noteLabel: 'special.evidenceNote',
    noteField: 'evidenceNote',
    recordKind: 'rule-exception' as SpecialRecordKind,
    addTitle: 'special.exceptionAddTitle',
    editTitle: 'special.exceptionEditTitle',
    notice: 'special.exceptionsNotice',
  },
  exclusion: {
    prefix: 'exclusion-form',
    categories: EXCLUSION_TYPES as ReadonlyArray<string>,
    categoryKey: 'special.exclusionTypes',
    categoryLabel: 'special.exclusionType',
    noteLabel: 'special.notes',
    noteField: 'notes',
    recordKind: 'exclusion-period' as SpecialRecordKind,
    addTitle: 'special.exclusionAddTitle',
    editTitle: 'special.exclusionEditTitle',
    notice: 'special.exclusionsNotice',
  },
} as const;

const categoryOf = (record: SpecialRecord): string =>
  'category' in record ? record.category : record.exclusionType;
const noteOf = (record: SpecialRecord): string | undefined =>
  'category' in record ? record.evidenceNote : record.notes;

function useRecordText(kind: Kind) {
  const { t } = useTranslation();
  const periodText = usePeriodText();
  return (record: SpecialRecord) =>
    periodText(
      t(`${CONFIG[kind].categoryKey}.${categoryOf(record)}`),
      record.startDate,
      record.endDate,
      'openOngoing',
    );
}

export function SpecialRecordForm({
  kind,
  profileId,
  editing,
  records,
  onDone,
}: {
  kind: Kind;
  profileId: Id;
  editing: SpecialRecord | null;
  records: ReadonlyArray<SpecialRecord>;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const config = CONFIG[kind];
  const recordText = useRecordText(kind);
  const [category, setCategory] = React.useState<string>(
    editing ? categoryOf(editing) : (config.categories[0] as string),
  );
  const [startDate, setStartDate] = React.useState(editing?.startDate ?? '');
  const [endDate, setEndDate] = React.useState(editing?.endDate ?? '');
  const [note, setNote] = React.useState((editing && noteOf(editing)) ?? '');
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [overlap, setOverlap] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);
  const fieldIds: Array<[string, string]> = [
    ['startDate', `${config.prefix}-start`],
    ['endDate', `${config.prefix}-end`],
    [config.noteField, `${config.prefix}-note`],
  ];

  function showErrors(error: DomainError) {
    const conflictId = overlapConflictId(error);
    if (conflictId !== null) {
      const conflict = records.find((record) => record.id === conflictId);
      setOverlap(t('validation.SPECIAL_OVERLAP', { period: conflict ? recordText(conflict) : '' }));
      return;
    }
    const next = fieldErrorsFrom(t, error);
    setErrors(next);
    focusFirstError(fieldIds, next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFailed(false);
    setOverlap(null);
    setErrors({});
    const common = {
      ...(editing ? { id: editing.id } : {}),
      profileId,
      startDate,
      endDate: endDate === '' ? null : endDate,
    };
    let checked: Result<unknown>;
    let save: () => Promise<Result<unknown>>;
    if (kind === 'exception') {
      const input = {
        ...common,
        category: category as RuleException['category'],
        ...(note ? { evidenceNote: note } : {}),
      };
      checked = validateRuleExceptionInput(input, today());
      save = () => services.facts.saveRuleException(input);
    } else {
      const input = {
        ...common,
        exclusionType: category as ExclusionPeriod['exclusionType'],
        ...(note ? { notes: note } : {}),
      };
      checked = validateExclusionPeriodInput(input, today());
      save = () => services.facts.saveExclusionPeriod(input);
    }
    if (!checked.ok) return showErrors(checked.error);
    const outcome = await runSave(save);
    if (outcome.kind === 'invalid') return showErrors(outcome.error);
    if (outcome.kind === 'failed') return setFailed(true);
    onDone();
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid={config.prefix}>
      <p className="text-sm" data-testid={`${config.prefix}-notice`}>
        {t(config.notice)}
      </p>
      {failed ? (
        <p role="alert" className="text-destructive">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      {overlap ? (
        <p role="alert" className="text-destructive" data-testid={`${config.prefix}-overlap`}>
          {overlap}
        </p>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor={`${config.prefix}-category`}>{t(config.categoryLabel)}</Label>
        <Select
          id={`${config.prefix}-category`}
          value={category}
          data-testid={`${config.prefix}-category-select`}
          onChange={(event) => setCategory(event.target.value)}
        >
          {config.categories.map((value) => (
            <option key={value} value={value}>
              {t(`${config.categoryKey}.${value}`)}
            </option>
          ))}
        </Select>
      </div>
      <DateField
        id={`${config.prefix}-start`}
        label={t('special.startDate')}
        value={startDate}
        onChange={setStartDate}
        testId={`${config.prefix}-start`}
        max={today()}
        error={errors.startDate}
        required
      />
      <DateField
        id={`${config.prefix}-end`}
        label={t('special.endDate')}
        value={endDate}
        onChange={setEndDate}
        testId={`${config.prefix}-end`}
        error={errors.endDate}
      />
      <div className="grid gap-1.5">
        <Label htmlFor={`${config.prefix}-note`}>{t(config.noteLabel)}</Label>
        <Input
          id={`${config.prefix}-note`}
          value={note}
          aria-invalid={errors[config.noteField] ? true : undefined}
          data-testid={`${config.prefix}-note-input`}
          onChange={(event) => setNote(event.target.value)}
        />
        {errors[config.noteField] ? (
          <p className="text-sm text-destructive">{errors[config.noteField]}</p>
        ) : null}
      </div>
      <FormButtons testPrefix={config.prefix} />
    </form>
  );
}

function SpecialList({
  kind,
  profileId,
  records,
  title,
  addLabel,
  noneLabel,
  onSaved,
}: {
  kind: Kind;
  profileId: Id;
  records: ReadonlyArray<SpecialRecord>;
  title: string;
  addLabel: string;
  noneLabel: string;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { services } = useApp();
  const config = CONFIG[kind];
  const recordText = useRecordText(kind);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SpecialRecord | null>(null);
  const [deleting, setDeleting] = React.useState<SpecialRecord | null>(null);
  const testPrefix = kind;
  const titleId = `special-${kind}-title`;
  return (
    <section className="grid gap-2" aria-labelledby={titleId} data-testid={`${kind}-subsection`}>
      {/* 窄屏下标题和按钮放不下时按钮换到下一行，不撑出横向滚动（NFR5.2）。 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={titleId} className="min-w-0 break-words font-semibold">
          {title}
        </h3>
        <Button
          variant="outline"
          data-testid={`${kind}-add-button`}
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus aria-hidden="true" />
          {addLabel}
        </Button>
      </div>
      {records.length === 0 ? <p data-testid={`${kind}-empty`}>{noneLabel}</p> : null}
      <ul className="grid gap-2" data-testid={`${kind}-list`}>
        {records.map((record) => (
          <li key={record.id} data-testid={`${kind}-list-item`}>
            <Card className="flex items-center justify-between gap-2 p-3">
              <div className="grid gap-0.5">
                <p className="font-medium">{recordText(record)}</p>
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  <ShieldQuestion className="h-4 w-4" aria-hidden="true" />
                  {t('special.unverified')}
                </p>
              </div>
              <RowActions
                testPrefix={testPrefix}
                editLabel={t('special.editAria', { period: recordText(record) })}
                deleteLabel={t('special.deleteAria', { period: recordText(record) })}
                onEdit={() => {
                  setEditing(record);
                  setFormOpen(true);
                }}
                onDelete={() => setDeleting(record)}
              />
            </Card>
          </li>
        ))}
      </ul>
      <FormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? t(config.editTitle) : t(config.addTitle)}
        description={t(config.notice)}
        testId={`${config.prefix}-dialog`}
      >
        <SpecialRecordForm
          kind={kind}
          profileId={profileId}
          editing={editing}
          records={records}
          onDone={() => {
            setFormOpen(false);
            onSaved();
          }}
        />
      </FormDialog>
      <DeleteRecordDialog
        open={deleting !== null}
        title={t('special.deleteConfirmTitle')}
        body={deleting ? t('special.deleteConfirmBody', { period: recordText(deleting) }) : ''}
        testPrefix={testPrefix}
        onConfirm={() =>
          services.facts.deleteSpecialRecord(config.recordKind, (deleting as SpecialRecord).id)
        }
        onClose={() => setDeleting(null)}
      />
    </section>
  );
}

export function SpecialCasesSection({
  profileId,
  exceptions,
  exclusions,
}: {
  profileId: Id;
  exceptions: ReadonlyArray<RuleException>;
  exclusions: ReadonlyArray<ExclusionPeriod>;
}) {
  const { t } = useTranslation();
  const [announce, setAnnounce] = React.useState('');
  const saved = () => setAnnounce(t('detail.saved'));
  return (
    <div className="grid gap-5" data-testid="special-section">
      <p className="text-sm text-muted-foreground" data-testid="special-plain-storage">
        {t('special.plainStorage')}
      </p>
      <p className="sr-only" role="status">
        {announce}
      </p>
      <SpecialList
        kind="exception"
        profileId={profileId}
        records={exceptions}
        title={t('special.exceptionsTitle')}
        addLabel={t('special.addException')}
        noneLabel={t('special.exceptionNone')}
        onSaved={saved}
      />
      <SpecialList
        kind="exclusion"
        profileId={profileId}
        records={exclusions}
        title={t('special.exclusionsTitle')}
        addLabel={t('special.addExclusion')}
        noneLabel={t('special.exclusionNone')}
        onSaved={saved}
      />
    </div>
  );
}
