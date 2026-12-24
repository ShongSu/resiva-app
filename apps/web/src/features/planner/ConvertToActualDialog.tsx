import * as React from 'react';
import {
  type DomainError,
  type Id,
  type Issue,
  type PlannedTripWithParticipations,
  type TripParticipantInput,
} from '@resiva/domain';
import {
  Button,
  Checkbox,
  DateField,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Label,
} from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { issueMessage } from '../../lib/issues';
import { runSave } from '../../lib/save';
import { describeConflicts, type ConflictInfo } from '../trips/tripConflicts';
import { useTripLabels } from '../trips/tripRows';
import { usePlanner } from './PlannerProvider';

/**
 * 计划转为实际（functional-spec 第 7 节）：勾选实际去了的人（已归档的人不可勾选），
 * 日期预填计划日期、可以修改，也可以选"还没回来"。提交期间按钮不可再点；失败时对话框保持打开，
 * 填写的内容保留，计划不变；`CONVERSION_ALREADY_DONE` 提示并刷新列表。
 */
interface PersonState {
  readonly checked: boolean;
  readonly departure: string;
  readonly returned: string;
  readonly ongoing: boolean;
}

type Errors = Partial<Record<string, string>>;

export function ConvertToActualDialog({
  item,
  onClose,
}: {
  item: PlannedTripWithParticipations;
  onClose: () => void;
}) {
  const { t, personName, conflictText } = useTripLabels();
  const { services, people, today } = useApp();
  const { reloadPlans } = usePlanner();
  const isArchived = (id: Id) => !people.some((person) => person.id === id);

  const [state, setState] = React.useState<Record<Id, PersonState>>(() =>
    Object.fromEntries(
      item.participations.map((row) => [
        row.profileId,
        {
          checked: !isArchived(row.profileId),
          departure: row.plannedDepartureDate,
          returned: row.plannedReturnDate,
          ongoing: false,
        } satisfies PersonState,
      ]),
    ),
  );
  const [errors, setErrors] = React.useState<Errors>({});
  const [conflicts, setConflicts] = React.useState<ConflictInfo[]>([]);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  /** 这条计划已经转换或已不存在：不能再提交。 */
  const [finished, setFinished] = React.useState(false);

  const profileIds = item.participations.map((row) => row.profileId);
  const allArchived = profileIds.every(isArchived);
  const chosen = profileIds.filter((id) => state[id]?.checked && !isArchived(id));

  function update(id: Id, patch: Partial<PersonState>) {
    setState((current) => {
      const base = current[id];
      return base ? { ...current, [id]: { ...base, ...patch } } : current;
    });
  }

  function showIssues(error: DomainError, ordered: Id[]): Promise<void> | void {
    if (error.code === 'CONVERSION_ALREADY_DONE') {
      setNotice(t('planner.convertAlreadyDone'));
      setFinished(true);
      reloadPlans();
      return;
    }
    if (error.code === 'NOT_FOUND') {
      setNotice(t('planner.notFound'));
      setFinished(true);
      reloadPlans();
      return;
    }
    const overlapping = error.issues.filter(
      (issue: Issue) => issue.code === 'TRIP_OVERLAP' || issue.code === 'PERSON_ARCHIVED',
    );
    if (overlapping.length > 0) {
      return describeConflicts(services, overlapping, (index) => ordered[index]).then(setConflicts);
    }
    const next: Errors = {};
    for (const issue of error.issues) {
      const [head, index, field] = issue.path;
      const id = head === 'participants' && typeof index === 'number' ? ordered[index] : undefined;
      const key = id ? `${id}.${String(field)}` : 'form';
      next[key] ??= issueMessage(t, issue);
    }
    if (Object.keys(next).length === 0) next.form = t('planner.convertFailed');
    setErrors(next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting || finished || chosen.length === 0) return;
    setErrors({});
    setConflicts([]);
    setNotice(null);
    const participants: TripParticipantInput[] = chosen.map((id) => {
      const own = state[id] as PersonState;
      return {
        profileId: id,
        departureDate: own.departure,
        returnDate: own.ongoing ? null : own.returned,
      };
    });
    setSubmitting(true);
    const outcome = await runSave(() =>
      services.planner.convertToActual(item.plannedTrip.id, participants),
    );
    if (outcome.kind === 'ok') {
      onClose();
      return;
    }
    if (outcome.kind === 'failed') {
      setSubmitting(false);
      setNotice(t('planner.convertFailed'));
      return;
    }
    await showIssues(outcome.error, chosen);
    setSubmitting(false);
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
    >
      <DialogContent
        closeLabel={t('common.close')}
        dismissible={!submitting}
        data-testid="convert-dialog"
      >
        <DialogTitle>{t('planner.convertTitle')}</DialogTitle>
        <DialogDescription data-testid="convert-notice">
          {t('planner.convertNotice')}
        </DialogDescription>
        <form className="grid gap-4" noValidate onSubmit={submit} data-testid="convert-form">
          <fieldset disabled={submitting} className="grid min-w-0 gap-3 border-0 p-0">
            <legend className="mb-1 text-sm font-medium">{t('planner.convertWho')}</legend>
            {conflicts.length > 0 ? (
              <div
                role="alert"
                className="grid gap-1 text-destructive"
                data-testid="convert-overlap"
              >
                {conflicts.map((conflict) => (
                  <p key={`${conflict.profileId}-${conflict.tripId}`}>
                    {conflictText(conflict, 'form')}
                  </p>
                ))}
              </div>
            ) : null}
            {notice ? (
              <p role="alert" className="text-destructive" data-testid="convert-message">
                {notice}
              </p>
            ) : null}
            {errors.form ? (
              <p role="alert" className="text-destructive" data-testid="convert-error">
                {errors.form}
              </p>
            ) : null}
            {allArchived ? (
              <p role="alert" data-testid="convert-all-archived">
                {t('planner.convertAllArchived')}
              </p>
            ) : null}
            {profileIds.map((id) => {
              const own = state[id];
              if (!own) return null;
              const archived = isArchived(id);
              return (
                <div
                  key={id}
                  className="grid gap-3 rounded-md border border-border p-3"
                  data-testid={`convert-person-${id}`}
                >
                  <div className="flex min-h-11 items-center gap-3">
                    <Checkbox
                      id={`convert-person-${id}-check`}
                      checked={own.checked && !archived}
                      disabled={archived}
                      data-testid={`convert-person-${id}-checkbox`}
                      onCheckedChange={(checked) => update(id, { checked: checked === true })}
                    />
                    <Label
                      htmlFor={`convert-person-${id}-check`}
                      className="min-h-11 flex-1 py-2.5"
                    >
                      {personName(id)}
                    </Label>
                  </div>
                  {archived ? (
                    <p
                      className="text-sm text-muted-foreground"
                      data-testid={`convert-person-${id}-archived`}
                    >
                      {t('planner.convertArchived')}
                    </p>
                  ) : null}
                  {own.checked && !archived ? (
                    <div className="grid gap-3">
                      <DateField
                        id={`convert-p-${id}-departure`}
                        label={t('trips.departureDate')}
                        value={own.departure}
                        onChange={(departure) => update(id, { departure })}
                        testId={`convert-p-${id}-departure`}
                        max={today()}
                        error={errors[`${id}.departureDate`]}
                        required
                      />
                      <DateField
                        id={`convert-p-${id}-return`}
                        label={t('trips.returnDate')}
                        value={own.returned}
                        onChange={(returned) => update(id, { returned })}
                        testId={`convert-p-${id}-return`}
                        max={today()}
                        error={errors[`${id}.returnDate`]}
                        disabled={own.ongoing}
                        required={!own.ongoing}
                      />
                      <div className="flex min-h-11 items-center gap-3">
                        <Checkbox
                          id={`convert-p-${id}-ongoing`}
                          checked={own.ongoing}
                          data-testid={`convert-p-${id}-ongoing-checkbox`}
                          onCheckedChange={(checked) =>
                            update(id, {
                              ongoing: checked === true,
                              ...(checked === true ? { returned: '' } : {}),
                            })
                          }
                        />
                        <Label
                          htmlFor={`convert-p-${id}-ongoing`}
                          className="min-h-11 flex-1 py-2.5"
                        >
                          {t('trips.stillAbroadFor', { name: personName(id) })}
                        </Label>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
            <div className="flex justify-end gap-2">
              <Button variant="outline" data-testid="convert-cancel-button" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={chosen.length === 0 || finished || submitting}
                data-testid="convert-confirm-button"
              >
                {submitting ? t('planner.converting') : t('planner.convertConfirm')}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
