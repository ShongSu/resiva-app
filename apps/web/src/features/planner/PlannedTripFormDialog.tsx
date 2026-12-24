import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  addDays,
  compareIsoDate,
  isValidIsoDate,
  MAX_PLANNED_TRIPS,
  sameDayYearsAfter,
  sameDayYearsBefore,
  type DomainError,
  type Id,
  type Issue,
  type PlannedTripInput,
  type PlannedTripWithParticipations,
} from '@resiva/domain';
import {
  Button,
  Checkbox,
  DateField,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  Label,
} from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { issueMessage } from '../../lib/issues';
import { runSave } from '../../lib/save';
import { CountryMultiSelect } from '../trips/CountryMultiSelect';
import { FullDaysPreview } from '../trips/TripForm';
import { describeConflicts, type ConflictInfo } from '../trips/tripConflicts';
import { useTripLabels } from '../trips/tripRows';
import { usePlanner } from './PlannerProvider';

/**
 * 计划行程表单（functional-spec 第 4 节；frontend-components 2）：添加和编辑共用。
 * 与 U3 的出行表单同一套字段和布局（参与人、共用日期、每人可展开的单独日期、目的地、目的、备注），
 * 计划模式：没有"还没回来"，日期范围按计划规则（今天前五年到今天后五年减一天）。
 * 保存失败时已填内容保留；TRIP_OVERLAP 指出冲突的实际出行。
 */
interface PlannedFormProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly defaultProfileId: Id;
  /** 编辑时传入这条计划（列表里的最新内容）。 */
  readonly editing?: PlannedTripWithParticipations | undefined;
}

interface PersonDates {
  readonly open: boolean;
  readonly initialized: boolean;
  readonly departure: string;
  readonly returned: string;
}

interface SharedDates {
  readonly departure: string;
  readonly returned: string;
}

const PURPOSE_MAX = 200;
const NOTES_MAX = 2000;
const PURPOSE_OPTIONS = [
  'trips.purposeVisit',
  'trips.purposeTravel',
  'trips.purposeWork',
  'trips.purposeStudy',
  'trips.purposeOther',
] as const;

type Errors = Partial<Record<string, string>>;

function initialState(existing: PlannedTripWithParticipations | undefined, defaultId: Id) {
  if (!existing) {
    return {
      selected: [defaultId],
      shared: { departure: '', returned: '' } as SharedDates,
      perPerson: {} as Record<Id, PersonDates>,
      purpose: '',
      notes: '',
      destinations: [] as string[],
    };
  }
  const { plannedTrip, participations } = existing;
  const first = participations[0];
  const shared: SharedDates = {
    departure: first?.plannedDepartureDate ?? '',
    returned: first?.plannedReturnDate ?? '',
  };
  const perPerson: Record<Id, PersonDates> = {};
  for (const item of participations) {
    const differs =
      item.plannedDepartureDate !== shared.departure || item.plannedReturnDate !== shared.returned;
    perPerson[item.profileId] = differs
      ? {
          open: true,
          initialized: true,
          departure: item.plannedDepartureDate,
          returned: item.plannedReturnDate,
        }
      : { open: false, initialized: false, ...shared };
  }
  return {
    selected: participations.map((item) => item.profileId),
    shared,
    perPerson,
    purpose: plannedTrip.purpose ?? '',
    notes: plannedTrip.notes ?? '',
    destinations: [...(plannedTrip.destinations ?? [])],
  };
}

function PlannedFormBody({
  defaultProfileId,
  editing,
  onOpenChange,
  onSavingChange,
}: PlannedFormProps & { onSavingChange: (saving: boolean) => void }) {
  const { t, personName, conflictText, date } = useTripLabels();
  const { services, people } = useApp();
  const { knownThrough } = usePlanner();
  const today = addDays(knownThrough, 1);
  const earliest = sameDayYearsBefore(today, 5);
  const latest = addDays(sameDayYearsAfter(today, 5), -1);
  const rangeMessage = t('planner.dateOutOfRange', { from: date(earliest), to: date(latest) });

  const initial = React.useMemo(
    () => initialState(editing, defaultProfileId),
    [editing, defaultProfileId],
  );
  const [selected, setSelected] = React.useState<Id[]>(initial.selected);
  const [shared, setShared] = React.useState<SharedDates>(initial.shared);
  const [perPerson, setPerPerson] = React.useState<Record<Id, PersonDates>>(initial.perPerson);
  const [purpose, setPurpose] = React.useState(initial.purpose);
  const [notes, setNotes] = React.useState(initial.notes);
  const [destinations, setDestinations] = React.useState<string[]>(initial.destinations);
  const [errors, setErrors] = React.useState<Errors>({});
  const [conflicts, setConflicts] = React.useState<ConflictInfo[]>([]);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [saving, setSavingState] = React.useState(false);

  function setSaving(next: boolean) {
    setSavingState(next);
    onSavingChange(next);
  }

  // 可选的人：未归档的人，加上已在这条计划里的已归档的人（只读，保留）。
  const existingIds = React.useMemo(
    () => new Set(editing?.participations.map((item) => item.profileId) ?? []),
    [editing],
  );
  const choices = React.useMemo(() => {
    const archivedInPlan = (editing?.participations ?? [])
      .map((item) => item.profileId)
      .filter((id) => !people.some((person) => person.id === id));
    return [...people.map((person) => person.id), ...archivedInPlan];
  }, [people, editing]);
  const isArchivedMember = (id: Id) => existingIds.has(id) && !people.some((p) => p.id === id);
  const several = selected.length > 1;

  /** 结果名单的顺序：原有参与人（按原顺序）在前，新加入的在后。 */
  function orderedIds(): Id[] {
    if (!editing) return choices.filter((id) => selected.includes(id));
    const kept = editing.participations
      .map((item) => item.profileId)
      .filter((id) => selected.includes(id));
    return [...kept, ...choices.filter((id) => selected.includes(id) && !existingIds.has(id))];
  }

  const usesOwnDates = (id: Id) => several && perPerson[id]?.open === true;

  function datesOf(id: Id): { departure: string; returned: string } {
    const own = perPerson[id];
    if (usesOwnDates(id) && own) return { departure: own.departure, returned: own.returned };
    return shared;
  }

  function updatePerson(id: Id, patch: Partial<PersonDates>) {
    setPerPerson((current) => {
      const base: PersonDates = current[id] ?? {
        open: false,
        initialized: false,
        departure: '',
        returned: '',
      };
      return { ...current, [id]: { ...base, ...patch } };
    });
  }

  function togglePersonOpen(id: Id, open: boolean) {
    const person = perPerson[id];
    if (person?.open === open) return;
    if (open && !person?.initialized) {
      updatePerson(id, {
        open: true,
        initialized: true,
        departure: shared.departure,
        returned: shared.returned,
      });
    } else {
      updatePerson(id, { open });
    }
  }

  function errorKeyOf(issue: Issue, ordered: Id[]): string {
    const [head, index, field] = issue.path;
    if (head === 'participants') {
      if (typeof index !== 'number' || field === 'profileId' || field === undefined) {
        return 'participants';
      }
      const id = ordered[index];
      return id && usesOwnDates(id) ? `p.${id}.${String(field)}` : `shared.${String(field)}`;
    }
    return typeof head === 'string' ? head : 'form';
  }

  function messageOf(issue: Issue, key: string): string {
    if (issue.code === 'TOO_LONG' && key === 'purpose') {
      return t('trips.purposeTooLong', { max: PURPOSE_MAX });
    }
    if (issue.code === 'TOO_LONG' && key === 'notes') {
      return t('trips.notesTooLong', { max: NOTES_MAX });
    }
    if (key === 'participants') return t('trips.participantRequired');
    if (issue.code === 'INVALID' && /Date$/.test(key)) return rangeMessage;
    return issueMessage(t, issue);
  }

  function focusFirst(next: Errors, ordered: Id[]) {
    const targets: Array<[string, string]> = [
      ['participants', `planned-form-participant-${choices[0] ?? ''}`],
      ['shared.plannedDepartureDate', 'planned-form-departure'],
      ['shared.plannedReturnDate', 'planned-form-return'],
      ...ordered.flatMap((id): Array<[string, string]> => [
        [`p.${id}.plannedDepartureDate`, `planned-form-p-${id}-departure`],
        [`p.${id}.plannedReturnDate`, `planned-form-p-${id}-return`],
      ]),
      ['destinations', 'trip-form-destination-search'],
      ['purpose', 'planned-form-purpose'],
      ['notes', 'planned-form-notes'],
    ];
    const first = targets.find(([key]) => next[key]);
    if (first) document.getElementById(first[1])?.focus();
  }

  async function showIssues(error: DomainError, ordered: Id[]) {
    if (error.code === 'LIMIT_REACHED') {
      setNotice(t('planner.limitReached', { max: MAX_PLANNED_TRIPS }));
      return;
    }
    if (error.code === 'CONVERSION_ALREADY_DONE') {
      setNotice(t('planner.convertAlreadyDone'));
      return;
    }
    if (error.code === 'NOT_FOUND') {
      setNotice(t('planner.notFound'));
      return;
    }
    const overlapping = error.issues.filter(
      (issue) => issue.code === 'TRIP_OVERLAP' || issue.code === 'PERSON_ARCHIVED',
    );
    if (overlapping.length > 0) {
      setConflicts(await describeConflicts(services, overlapping, (index) => ordered[index]));
      return;
    }
    const next: Errors = {};
    for (const issue of error.issues) {
      const key = errorKeyOf(issue, ordered);
      next[key] ??= messageOf(issue, key);
    }
    if (Object.keys(next).length === 0) {
      setNotice(t('planner.saveFailed'));
      return;
    }
    setErrors(next);
    focusFirst(next, ordered);
  }

  /** 界面先校验一遍（日期必填、顺序、范围）；存储层再校验一次（functional-spec 2.1）。 */
  function validate(ordered: Id[]): Errors {
    const next: Errors = {};
    for (const id of ordered) {
      const { departure, returned } = datesOf(id);
      const own = usesOwnDates(id);
      const keyOf = (field: string) => (own ? `p.${id}.${field}` : `shared.${field}`);
      const check = (field: 'plannedDepartureDate' | 'plannedReturnDate', value: string) => {
        const key = keyOf(field);
        if (next[key]) return;
        if (value === '') {
          next[key] = t(
            field === 'plannedDepartureDate'
              ? 'validation.REQUIRED_departureDate'
              : 'validation.REQUIRED_returnDate',
          );
        } else if (!isValidIsoDate(value)) {
          next[key] = t('validation.INVALID_DATE');
        } else if (compareIsoDate(value, earliest) < 0 || compareIsoDate(value, latest) > 0) {
          next[key] = rangeMessage;
        }
      };
      check('plannedDepartureDate', departure);
      check('plannedReturnDate', returned);
      const returnKey = keyOf('plannedReturnDate');
      if (
        !next[returnKey] &&
        !next[keyOf('plannedDepartureDate')] &&
        compareIsoDate(returned, departure) < 0
      ) {
        next[returnKey] = t('validation.RETURN_BEFORE_DEPARTURE');
      }
    }
    return next;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setConflicts([]);
    setNotice(null);
    const ordered = orderedIds();
    if (ordered.length === 0) {
      const next = { participants: t('trips.participantRequired') };
      setErrors(next);
      focusFirst(next, ordered);
      return;
    }
    const invalid = validate(ordered);
    if (Object.keys(invalid).length > 0) {
      setErrors(invalid);
      focusFirst(invalid, ordered);
      return;
    }
    const input: PlannedTripInput = {
      ...(editing ? { id: editing.plannedTrip.id } : {}),
      ...(purpose ? { purpose } : {}),
      destinations: [...destinations],
      ...(notes ? { notes } : {}),
      participants: ordered.map((id) => ({
        profileId: id,
        plannedDepartureDate: datesOf(id).departure,
        plannedReturnDate: datesOf(id).returned,
      })),
    };
    setSaving(true);
    const outcome = await runSave(() => services.planner.savePlannedTrip(input));
    setSaving(false);
    if (outcome.kind === 'invalid') return showIssues(outcome.error, ordered);
    if (outcome.kind === 'failed') return setNotice(t('planner.saveFailed'));
    onOpenChange(false);
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid="planned-form">
      <fieldset disabled={saving} className="grid min-w-0 gap-4 border-0 p-0">
        {conflicts.length > 0 ? (
          <div
            role="alert"
            className="grid gap-1 text-destructive"
            data-testid="planned-form-overlap"
          >
            {conflicts.map((conflict) => (
              <p key={`${conflict.profileId}-${conflict.tripId}`}>
                {conflictText(conflict, 'form')}
              </p>
            ))}
          </div>
        ) : null}
        {notice ? (
          <p role="alert" className="text-destructive" data-testid="planned-form-notice">
            {notice}
          </p>
        ) : null}

        <fieldset className="grid gap-1 border-0 p-0" data-testid="planned-form-participants">
          <legend className="mb-1 text-sm font-medium">{t('planner.participants')}</legend>
          <p className="text-sm text-muted-foreground">{t('trips.participantsHint')}</p>
          {choices.map((id) => (
            <div key={id} className="flex min-h-11 items-center gap-3">
              <Checkbox
                id={`planned-form-participant-${id}`}
                checked={selected.includes(id)}
                disabled={isArchivedMember(id)}
                data-testid={`planned-form-participant-${id}`}
                onCheckedChange={(checked) =>
                  setSelected((current) =>
                    checked === true
                      ? [...current.filter((item) => item !== id), id]
                      : current.filter((item) => item !== id),
                  )
                }
              />
              <Label htmlFor={`planned-form-participant-${id}`} className="min-h-11 flex-1 py-2.5">
                {personName(id)}
              </Label>
            </div>
          ))}
          {errors.participants ? (
            <p className="text-sm text-destructive" data-testid="planned-form-participants-error">
              {errors.participants}
            </p>
          ) : null}
        </fieldset>

        <fieldset className="grid gap-3 border-0 p-0" data-testid="planned-form-shared-dates">
          <legend className="mb-1 text-sm font-medium">{t('trips.sharedDates')}</legend>
          <DateField
            id="planned-form-departure"
            label={t('planner.departureDate')}
            value={shared.departure}
            onChange={(departure) => setShared((current) => ({ ...current, departure }))}
            testId="planned-form-departure"
            min={earliest}
            max={latest}
            maxMessage={rangeMessage}
            referenceDate={today}
            error={errors['shared.plannedDepartureDate']}
            required
            autoFocus
          />
          <DateField
            id="planned-form-return"
            label={t('planner.returnDate')}
            value={shared.returned}
            onChange={(returned) => setShared((current) => ({ ...current, returned }))}
            testId="planned-form-return"
            min={earliest}
            max={latest}
            maxMessage={rangeMessage}
            referenceDate={today}
            error={errors['shared.plannedReturnDate']}
            required
          />
          <FullDaysPreview departure={shared.departure} returnDate={shared.returned} />
        </fieldset>

        {several
          ? choices
              .filter((id) => selected.includes(id))
              .map((id) => {
                const person = perPerson[id];
                const name = personName(id);
                return (
                  <details
                    key={id}
                    open={person?.open === true}
                    className="rounded-md border border-border p-3"
                    data-testid={`planned-form-person-${id}-details`}
                    onToggle={(event) => togglePersonOpen(id, event.currentTarget.open)}
                  >
                    <summary
                      className="flex min-h-11 cursor-pointer items-center font-medium"
                      data-testid={`planned-form-person-${id}-summary`}
                    >
                      {t('trips.separateDates', { name })}
                    </summary>
                    <div className="mt-3 grid gap-3">
                      <DateField
                        id={`planned-form-p-${id}-departure`}
                        label={t('planner.departureDate')}
                        value={person?.departure ?? ''}
                        onChange={(departure) => updatePerson(id, { departure })}
                        testId={`planned-form-p-${id}-departure`}
                        min={earliest}
                        max={latest}
                        maxMessage={rangeMessage}
                        referenceDate={today}
                        error={errors[`p.${id}.plannedDepartureDate`]}
                        required
                      />
                      <DateField
                        id={`planned-form-p-${id}-return`}
                        label={t('planner.returnDate')}
                        value={person?.returned ?? ''}
                        onChange={(returned) => updatePerson(id, { returned })}
                        testId={`planned-form-p-${id}-return`}
                        min={earliest}
                        max={latest}
                        maxMessage={rangeMessage}
                        referenceDate={today}
                        error={errors[`p.${id}.plannedReturnDate`]}
                        required
                      />
                    </div>
                  </details>
                );
              })
          : null}

        <CountryMultiSelect
          value={destinations}
          onChange={setDestinations}
          error={errors.destinations}
        />

        <div className="grid gap-1.5">
          <Label htmlFor="planned-form-purpose">{t('trips.purpose')}</Label>
          <Input
            id="planned-form-purpose"
            list="planned-form-purpose-options"
            value={purpose}
            autoComplete="off"
            aria-invalid={errors.purpose ? true : undefined}
            aria-describedby="planned-form-purpose-hint"
            data-testid="planned-form-purpose-input"
            onChange={(event) => setPurpose(event.target.value)}
          />
          <datalist id="planned-form-purpose-options">
            {PURPOSE_OPTIONS.map((key) => (
              <option key={key} value={t(key)} />
            ))}
          </datalist>
          <p id="planned-form-purpose-hint" className="text-sm text-muted-foreground">
            {t('trips.charCount', { count: purpose.length, max: PURPOSE_MAX })}
          </p>
          {errors.purpose ? (
            <p className="text-sm text-destructive" data-testid="planned-form-purpose-error">
              {errors.purpose}
            </p>
          ) : null}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="planned-form-notes">{t('trips.notes')}</Label>
          <textarea
            id="planned-form-notes"
            rows={3}
            value={notes}
            aria-invalid={errors.notes ? true : undefined}
            aria-describedby="planned-form-notes-hint"
            className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive"
            data-testid="planned-form-notes-input"
            onChange={(event) => setNotes(event.target.value)}
          />
          <p id="planned-form-notes-hint" className="text-sm text-muted-foreground">
            {t('trips.charCount', { count: notes.length, max: NOTES_MAX })}
          </p>
          {errors.notes ? (
            <p className="text-sm text-destructive" data-testid="planned-form-notes-error">
              {errors.notes}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            data-testid="planned-form-cancel-button"
            onClick={() => onOpenChange(false)}
          >
            {t('common.cancel')}
          </Button>
          <Button type="submit" data-testid="planned-form-save-button">
            {saving ? t('common.saving') : t('planner.save')}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

export function PlannedTripFormDialog(props: PlannedFormProps) {
  const { t } = useTranslation();
  const [saving, setSaving] = React.useState(false);
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!saving) props.onOpenChange(open);
      }}
    >
      <DialogContent
        closeLabel={t('common.close')}
        dismissible={!saving}
        data-testid="planned-form-dialog"
      >
        <DialogTitle>{props.editing ? t('planner.editTitle') : t('planner.addTitle')}</DialogTitle>
        <DialogDescription>{t('planner.dateRangeHint')}</DialogDescription>
        {/* 每次打开都重新建立表单，保证焦点在第一个日期字段、内容从头开始。 */}
        {props.open ? <PlannedFormBody {...props} onSavingChange={setSaving} /> : null}
      </DialogContent>
    </Dialog>
  );
}
