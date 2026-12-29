import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Circle, Pencil, Trash2 } from 'lucide-react';
import {
  APPLICATION_KINDS,
  APPLICATION_MAX_STEPS,
  APPLICATION_NAME_MAX_LENGTH,
  APPLICATION_PRESETS,
  compareIsoDate,
  countGraphemes,
  isValidIsoDate,
  sortTimeline,
  validateApplicationInput,
  type Application,
  type ApplicationInput,
  type ApplicationKind,
  type DomainError,
  type Id,
} from '@resiva/domain';
import {
  Button,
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
import { focusFirstError, type FieldErrors } from '../../lib/issues';
import { runSave } from '../../lib/save';
import { useDisplayDate } from '../../lib/useLanguage';
import { useApplicationText } from '../applications/useApplications';
import { applicationIssueMessage } from './ApplicationEndDialog';
import { FormDialog } from './RecordParts';

/** 弹窗里一步的草稿：预设步骤带 presetKey，自定义步骤的 presetKey 为 null。 */
interface StepDraft {
  readonly presetKey: string | null;
  readonly customName: string;
  readonly date: string;
}

interface BarErrors {
  readonly custom?: string;
  readonly date?: string;
}

const CUSTOM = 'custom';

/** 出错栏位对应的页面元素，焦点移到第一个出错的栏位（interaction-spec 第 3 节）。 */
const FIELD_IDS: Array<[string, string]> = [
  ['kind', 'application-form-type'],
  ['name', 'application-form-name'],
  ['steps', 'application-form-steps-heading'],
  ['notes', 'application-form-notes'],
];

function presetsOf(kind: ApplicationKind): ReadonlyArray<string> {
  return APPLICATION_PRESETS[kind];
}

/** 这种申请里还没有用过的第一个预设；都用过了（或没有预设）就是"自定义"。 */
function firstFree(kind: ApplicationKind, steps: ReadonlyArray<StepDraft>): string {
  const used = new Set(steps.map((step) => step.presetKey));
  return presetsOf(kind).find((key) => !used.has(key)) ?? CUSTOM;
}

function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} className="text-sm text-destructive" data-testid={`${id}-error`}>
      {message}
    </p>
  );
}

function ApplicationForm({
  profileId,
  editing,
  existing,
  dirtyRef,
  onRequestClose,
  onSaved,
}: {
  profileId: Id;
  editing: Application | null;
  existing: ReadonlyArray<Application>;
  dirtyRef: React.MutableRefObject<boolean>;
  onRequestClose: () => void;
  onSaved: (saved: Application, before: Application | null) => void;
}) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const display = useDisplayDate();
  const text = useApplicationText();

  const [kind, setKind] = React.useState<ApplicationKind>(editing?.kind ?? 'pr');
  const [otherName, setOtherName] = React.useState(editing?.otherName ?? '');
  const [steps, setSteps] = React.useState<StepDraft[]>(() =>
    sortTimeline(editing?.steps ?? []).map((step) => ({
      presetKey: step.presetKey ?? null,
      customName: step.customName ?? '',
      date: step.date,
    })),
  );
  const [notes, setNotes] = React.useState(editing?.notes ?? '');
  const [stepChoice, setStepChoice] = React.useState(() => firstFree(editing?.kind ?? 'pr', steps));
  const [stepCustom, setStepCustom] = React.useState('');
  const [stepDate, setStepDate] = React.useState('');
  const [barErrors, setBarErrors] = React.useState<BarErrors>({});
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [converted, setConverted] = React.useState(0);
  const [failed, setFailed] = React.useState(false);

  // 取消和关闭时要不要先问"放弃这些改动"。
  const [initialKey] = React.useState(() => JSON.stringify({ kind, otherName, steps, notes }));
  const barDirty = stepDate !== '' || (stepChoice === CUSTOM && stepCustom.trim() !== '');
  const dirty = barDirty || JSON.stringify({ kind, otherName, steps, notes }) !== initialKey;
  React.useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty, dirtyRef]);
  React.useEffect(
    () => () => {
      dirtyRef.current = false;
    },
    [dirtyRef],
  );

  const used = new Set(steps.map((step) => step.presetKey));
  const shownSteps = steps
    .map((step, index) => ({ step, index }))
    .sort((a, b) => compareIsoDate(a.step.date, b.step.date) || a.index - b.index);

  function changeKind(next: ApplicationKind) {
    const allowed = presetsOf(next);
    let count = 0;
    // 不属于新类型的预设步骤变成自定义步骤，保留名称和日期。
    const nextSteps = steps.map((step): StepDraft => {
      if (step.presetKey !== null && !allowed.includes(step.presetKey)) {
        count += 1;
        return { presetKey: null, customName: text.presetName(step.presetKey), date: step.date };
      }
      return step;
    });
    const taken = new Set(nextSteps.map((step) => step.presetKey));
    setKind(next);
    setSteps(nextSteps);
    setConverted(count);
    setStepChoice((current) =>
      current === CUSTOM || (allowed.includes(current) && !taken.has(current))
        ? current
        : firstFree(next, nextSteps),
    );
    setErrors({});
  }

  /** 检查"添加一步"一栏；通过时返回这一步，不通过时返回各栏位的错误。 */
  function checkBar(current: ReadonlyArray<StepDraft>): {
    step: StepDraft | null;
    errs: BarErrors;
  } {
    const isCustom = stepChoice === CUSTOM;
    const name = stepCustom.trim();
    let custom: string | undefined;
    let date: string | undefined;
    if (isCustom) {
      if (name === '') custom = t('validation.REQUIRED_customName');
      else if (countGraphemes(name) > APPLICATION_NAME_MAX_LENGTH) {
        custom = t('validation.TOO_LONG_customName');
      }
    }
    if (stepDate === '') date = t('validation.REQUIRED');
    else if (!isValidIsoDate(stepDate)) date = t('validation.INVALID_DATE');
    else if (compareIsoDate(stepDate, today()) > 0) date = t('validation.FUTURE_DATE');
    const errs: BarErrors = {
      ...(custom ? { custom } : {}),
      ...(date ? { date } : {}),
    };
    if (current.length >= APPLICATION_MAX_STEPS) {
      return { step: null, errs: { ...errs, date: t('validation.TOO_MANY') } };
    }
    if (custom || date) return { step: null, errs };
    return {
      step: {
        presetKey: isCustom ? null : stepChoice,
        customName: isCustom ? name : '',
        date: stepDate,
      },
      errs,
    };
  }

  function focusBarError(errs: BarErrors) {
    const id = errs.custom ? 'application-form-step-custom' : 'application-form-step-date';
    document.getElementById(id)?.focus();
  }

  function resetBar(next: ReadonlyArray<StepDraft>) {
    setStepCustom('');
    setStepDate('');
    setBarErrors({});
    setStepChoice(kind === 'other' ? CUSTOM : firstFree(kind, next));
  }

  function addStep() {
    const { step, errs } = checkBar(steps);
    setBarErrors(errs);
    if (!step) return focusBarError(errs);
    const next = [...steps, step];
    setSteps(next);
    resetBar(next);
  }

  function editStep(index: number) {
    const step = steps[index];
    if (!step) return;
    setSteps(steps.filter((_, position) => position !== index));
    setStepChoice(step.presetKey ?? CUSTOM);
    setStepCustom(step.customName);
    setStepDate(step.date);
    setBarErrors({});
  }

  function showErrors(error: DomainError) {
    const next: FieldErrors = {};
    for (const issue of error.issues) {
      const first = issue.path[0];
      let field: string;
      let message: string;
      if (issue.code === 'APPLICATION_CONFLICT') {
        field = first === 'otherName' ? 'name' : 'kind';
        const label = text.label({ kind, otherName: otherName.trim() });
        message = t('applications.conflict', { type: kind === 'other' ? `“${label}”` : label });
      } else {
        field =
          issue.path.length === 0
            ? 'form'
            : first === 'otherName'
              ? 'name'
              : first === 'endDate'
                ? 'steps'
                : String(first);
        message = applicationIssueMessage(t, issue);
      }
      next[field] ??= message;
    }
    if (Object.keys(next).length === 0) {
      next.form = error.code === 'NOT_FOUND' ? t('validation.NOT_FOUND') : t('errors.saveFailed');
    }
    setErrors(next);
    focusFirstError(FIELD_IDS, next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFailed(false);
    setErrors({});
    setBarErrors({});
    // "添加一步"栏里有还没加入的内容：先校验并加入；校验不过就提示，不保存（界面审阅 R-02）。
    let working = steps;
    if (barDirty) {
      const { step, errs } = checkBar(steps);
      if (!step) {
        setBarErrors(errs);
        return focusBarError(errs);
      }
      working = [...steps, step];
      setSteps(working);
      resetBar(working);
    }
    const input: ApplicationInput = {
      ...(editing ? { id: editing.id } : {}),
      profileId,
      kind,
      ...(kind === 'other' ? { otherName } : {}),
      status: editing?.status ?? 'in-progress',
      endDate: editing?.endDate ?? null,
      steps: working.map((step) =>
        step.presetKey !== null
          ? { presetKey: step.presetKey, date: step.date }
          : { customName: step.customName, date: step.date },
      ),
      ...(notes.trim() ? { notes } : {}),
    };
    const checked = validateApplicationInput(input, today(), existing);
    if (!checked.ok) return showErrors(checked.error);
    const outcome = await runSave(() => services.facts.saveApplication(input));
    if (outcome.kind === 'invalid') return showErrors(outcome.error);
    if (outcome.kind === 'failed') return setFailed(true);
    onSaved(outcome.value, editing);
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid="application-form">
      <p className="text-sm" data-testid="application-form-no-numbers">
        {t('applications.noNumbers')}
      </p>
      {failed ? (
        <p role="alert" className="text-destructive" data-testid="application-form-failed">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      {errors.form ? (
        <p role="alert" className="text-destructive" data-testid="application-form-form-error">
          {errors.form}
        </p>
      ) : null}

      <div className="grid gap-1.5">
        <Label htmlFor="application-form-type">{t('applications.form.type')}</Label>
        <Select
          id="application-form-type"
          value={kind}
          aria-invalid={errors.kind ? true : undefined}
          aria-describedby={errors.kind ? 'application-form-kind-error' : undefined}
          data-testid="application-form-type-select"
          onChange={(event) => changeKind(event.target.value as ApplicationKind)}
        >
          {APPLICATION_KINDS.map((value) => (
            <option key={value} value={value}>
              {text.kindLabel(value)}
            </option>
          ))}
        </Select>
        <FieldError id="application-form-kind" message={errors.kind} />
      </div>

      {kind === 'other' ? (
        <div className="grid gap-1.5">
          <Label htmlFor="application-form-name">{t('applications.form.name')}</Label>
          <Input
            id="application-form-name"
            value={otherName}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'application-form-name-error' : undefined}
            data-testid="application-form-name-input"
            onChange={(event) => setOtherName(event.target.value)}
          />
          <FieldError id="application-form-name" message={errors.name} />
        </div>
      ) : null}

      <div className="grid gap-2" role="group" aria-labelledby="application-form-steps-heading">
        <h3
          id="application-form-steps-heading"
          tabIndex={-1}
          className="text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('applications.form.timeline')}
        </h3>
        <p role="status" className="text-sm" data-testid="application-form-converted-note">
          {converted > 0 ? t('applications.form.converted', { count: converted }) : ''}
        </p>
        {steps.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="application-form-no-steps">
            {t('applications.noSteps')}
          </p>
        ) : (
          <ol className="grid gap-1" data-testid="application-form-steps">
            {shownSteps.map(({ step, index }) => {
              const name = text.stepName({
                ...(step.presetKey !== null ? { presetKey: step.presetKey } : {}),
                customName: step.customName,
              });
              const when = display(step.date);
              return (
                <li
                  key={`${index}-${step.date}`}
                  className="flex min-w-0 items-center justify-between gap-2"
                  data-testid="application-form-step-item"
                >
                  <span className="flex min-w-0 items-center gap-2 break-words text-sm">
                    <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{when}</span>
                    <span className="sr-only">, </span>
                    <span className="min-w-0 break-words">{name}</span>
                  </span>
                  <span className="flex shrink-0 gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('applications.form.editStepAria', { step: name, date: when })}
                      data-testid="application-form-step-edit-button"
                      onClick={() => editStep(index)}
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('applications.form.deleteStepAria', { step: name, date: when })}
                      data-testid="application-form-step-delete-button"
                      onClick={() => setSteps(steps.filter((_, position) => position !== index))}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <FieldError id="application-form-steps" message={errors.steps} />

        <div
          className="grid gap-3 rounded-md border border-border p-3"
          role="group"
          aria-label={t('applications.form.addStep')}
          data-testid="application-form-step-bar"
          onKeyDown={(event) => {
            // 在这一栏里按 Enter 是"添加"，不是保存整个申请。
            if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
              event.preventDefault();
              addStep();
            }
          }}
        >
          <p className="text-sm font-medium">{t('applications.form.addStep')}</p>
          <div className="grid gap-1.5">
            <Label htmlFor="application-form-step">{t('applications.form.step')}</Label>
            <Select
              id="application-form-step"
              value={stepChoice}
              data-testid="application-form-step-select"
              onChange={(event) => setStepChoice(event.target.value)}
            >
              {presetsOf(kind).map((key) => {
                const recorded = used.has(key);
                return (
                  <option
                    key={key}
                    value={key}
                    disabled={recorded}
                    aria-disabled={recorded ? true : undefined}
                  >
                    {recorded
                      ? t('applications.form.recorded', { label: text.presetName(key) })
                      : text.presetName(key)}
                  </option>
                );
              })}
              <option value={CUSTOM}>{t('applications.form.custom')}</option>
            </Select>
          </div>
          {stepChoice === CUSTOM ? (
            <div className="grid gap-1.5">
              <Label htmlFor="application-form-step-custom">
                {t('applications.form.customName')}
              </Label>
              <Input
                id="application-form-step-custom"
                value={stepCustom}
                autoComplete="off"
                aria-invalid={barErrors.custom ? true : undefined}
                aria-describedby={
                  barErrors.custom ? 'application-form-step-custom-error' : undefined
                }
                data-testid="application-form-step-custom-input"
                onChange={(event) => setStepCustom(event.target.value)}
              />
              <FieldError id="application-form-step-custom" message={barErrors.custom} />
            </div>
          ) : null}
          <DateField
            id="application-form-step-date"
            label={t('applications.form.date')}
            value={stepDate}
            onChange={setStepDate}
            testId="application-form-step-date"
            max={today()}
            {...(barErrors.date ? { error: barErrors.date } : {})}
          />
          <Button
            variant="outline"
            className="justify-self-start"
            data-testid="application-form-step-add-button"
            onClick={addStep}
          >
            {t('applications.form.addStepButton')}
          </Button>
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="application-form-notes">{t('applications.form.notes')}</Label>
        <Input
          id="application-form-notes"
          value={notes}
          autoComplete="off"
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={errors.notes ? 'application-form-notes-error' : undefined}
          data-testid="application-form-notes-input"
          onChange={(event) => setNotes(event.target.value)}
        />
        <FieldError id="application-form-notes" message={errors.notes} />
      </div>

      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          data-testid="application-form-cancel-button"
          onClick={onRequestClose}
        >
          {t('common.cancel')}
        </Button>
        <Button type="submit" data-testid="application-form-save-button">
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}

/**
 * 添加或编辑申请的大弹窗（Q1 B）：申请信息和全部步骤在一起，点"保存"一次写入。
 * 有未保存的改动时，取消、关闭按钮和 Esc 都先问"放弃这些改动？"。
 */
export function ApplicationFormDialog({
  open,
  profileId,
  editing,
  existing,
  onSaved,
  onClose,
}: {
  open: boolean;
  profileId: Id;
  editing: Application | null;
  existing: ReadonlyArray<Application>;
  onSaved: (saved: Application, before: Application | null) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const dirtyRef = React.useRef(false);
  const [discardOpen, setDiscardOpen] = React.useState(false);

  function requestClose() {
    if (dirtyRef.current) setDiscardOpen(true);
    else onClose();
  }

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
        title={editing ? t('applications.editTitle') : t('applications.addTitle')}
        description={t('applications.noNumbers')}
        testId="application-form-dialog"
      >
        <ApplicationForm
          profileId={profileId}
          editing={editing}
          existing={existing}
          dirtyRef={dirtyRef}
          onRequestClose={requestClose}
          onSaved={onSaved}
        />
      </FormDialog>
      <Dialog open={discardOpen} onOpenChange={(next) => !next && setDiscardOpen(false)}>
        <DialogContent closeLabel={t('common.close')} data-testid="application-discard-dialog">
          <DialogTitle>{t('applications.form.discardTitle')}</DialogTitle>
          <DialogDescription>{t('applications.form.discardBody')}</DialogDescription>
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose asChild>
              <Button variant="outline" data-testid="application-discard-keep-button">
                {t('applications.form.discardKeep')}
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              data-testid="application-discard-confirm-button"
              onClick={() => {
                setDiscardOpen(false);
                onClose();
              }}
            >
              {t('applications.form.discardConfirm')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
