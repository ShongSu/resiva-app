import * as React from 'react';
import { useTranslation } from 'react-i18next';
import {
  addDays,
  computeOriginalShared,
  computeTripBasis,
  countFullDaysAbroad,
  validateTripInput,
  type DomainError,
  type Id,
  type Issue,
  type TripChange,
  type TripChangeScope,
  type TripDateRange,
  type TripListItem,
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
import { useDisplayDate } from '../../lib/useLanguage';
import { CountryMultiSelect } from './CountryMultiSelect';
import { TripChangePreviewDialog } from './TripChangePreviewDialog';
import { describeConflicts, type ConflictInfo } from './tripConflicts';
import { useTripLabels } from './tripRows';
import { useFreshTrip } from './useFreshTrip';

/**
 * 出行表单（functional-spec WF1、WF2；frontend-components 2）：添加和编辑共用。
 * 同行人复选框、共用日期（可勾"仍在境外"）、每人可展开的单独日期、目的地、目的和备注。
 * 编辑时先重新读取这次出行，由此算出 originalShared 和 basis；
 * "只改这一个人"时同行人名单和共同内容只读，只改这个人自己的日期。
 */
export interface EditingTrip {
  readonly tripId: Id;
  /** 这一行所属的人：这次编辑里"只改这一个人"指的就是他。 */
  readonly profileId: Id;
  readonly scope: TripChangeScope;
}

interface TripFormProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly defaultProfileId: Id;
  readonly editing?: EditingTrip;
  /** 用户点了"查看那次出行"。 */
  readonly onViewConflict?: (tripId: Id) => void;
}

/** 每个人"单独设置日期"的状态；折叠时用共用日期，值保留不变。 */
interface PersonDates {
  readonly open: boolean;
  /** 是否已经有过自己的值；第一次展开时从共用日期复制。 */
  readonly initialized: boolean;
  readonly departure: string;
  readonly returned: string;
  readonly ongoing: boolean;
}

interface SharedDates {
  readonly departure: string;
  readonly returned: string;
  readonly ongoing: boolean;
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

const toRange = (dates: SharedDates): TripDateRange => ({
  departureDate: dates.departure,
  returnDate: dates.ongoing ? null : dates.returned,
});

const fromRange = (dates: TripDateRange): SharedDates => ({
  departure: dates.departureDate,
  returned: dates.returnDate ?? '',
  ongoing: dates.returnDate === null,
});

/** 实时"整天在外"：两个日期都有效且顺序正确时才显示天数。 */
export function FullDaysPreview({
  departure,
  returnDate,
}: {
  departure: string;
  returnDate: string;
}) {
  const { t } = useTranslation();
  const date = useDisplayDate();
  const count = countFullDaysAbroad(departure, returnDate);
  if (count === null) return null;
  return (
    <p aria-live="polite" className="font-medium" data-testid="trip-form-full-days">
      {count === 0
        ? t('trips.fullDaysZero')
        : t('trips.fullDays', {
            count,
            from: date(addDays(departure, 1)),
            to: date(addDays(returnDate, -1)),
          })}
    </p>
  );
}

function initialState(
  existing: TripListItem | undefined,
  editing: EditingTrip | undefined,
  defaultProfileId: Id,
) {
  if (!existing) {
    return {
      selected: [defaultProfileId],
      shared: { departure: '', returned: '', ongoing: false } as SharedDates,
      perPerson: {} as Record<Id, PersonDates>,
      purpose: '',
      notes: '',
      destinations: [] as string[],
    };
  }
  const { trip, participations } = existing;
  const own = participations.find((item) => item.profileId === editing?.profileId);
  const common = {
    purpose: trip.purpose ?? '',
    notes: trip.notes ?? '',
    destinations: [...(trip.destinations ?? [])],
    selected: participations.map((item) => item.profileId),
  };
  if (editing?.scope === 'this-person' && own) {
    return { ...common, shared: fromRange(own), perPerson: {} as Record<Id, PersonDates> };
  }
  const original = computeOriginalShared(participations) ?? {
    departureDate: '',
    returnDate: null,
  };
  const shared = fromRange(original);
  const perPerson: Record<Id, PersonDates> = {};
  for (const item of participations) {
    const differs =
      item.departureDate !== original.departureDate || item.returnDate !== original.returnDate;
    perPerson[item.profileId] = differs
      ? {
          open: true,
          initialized: true,
          departure: item.departureDate,
          returned: item.returnDate ?? '',
          ongoing: item.returnDate === null,
        }
      : {
          open: false,
          initialized: false,
          departure: shared.departure,
          returned: shared.returned,
          ongoing: shared.ongoing,
        };
  }
  return { ...common, shared, perPerson };
}

function TripFormBody({
  defaultProfileId,
  editing,
  existing,
  onOpenChange,
  onViewConflict,
  onSavingChange,
}: TripFormProps & {
  existing?: TripListItem | undefined;
  onSavingChange: (saving: boolean) => void;
}) {
  const { t, personName, conflictText } = useTripLabels();
  const { services, today, people } = useApp();
  const thisPerson = editing?.scope === 'this-person';
  const initial = React.useMemo(
    () => initialState(existing, editing, defaultProfileId),
    [existing, editing, defaultProfileId],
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
  const [pending, setPending] = React.useState<{
    change: TripChange;
    ordered: Id[];
  } | null>(null);

  function setSaving(next: boolean) {
    setSavingState(next);
    onSavingChange(next);
  }

  // 可选的人：未归档的人，加上已在这次出行里的已归档的人（只读）。
  const existingIds = React.useMemo(
    () => new Set(existing?.participations.map((item) => item.profileId) ?? []),
    [existing],
  );
  const choices = React.useMemo(() => {
    const archivedInTrip = (existing?.participations ?? [])
      .map((item) => item.profileId)
      .filter((id) => !people.some((person) => person.id === id));
    return [...people.map((person) => person.id), ...archivedInTrip];
  }, [people, existing]);
  const isArchivedMember = (id: Id) => existingIds.has(id) && !people.some((p) => p.id === id);
  const several = selected.length > 1 && !thisPerson;

  /** 结果名单的顺序：原有参与人（按原顺序）在前，新加入的在后；与存储层的计划一致。 */
  function orderedIds(): Id[] {
    if (!existing) return choices.filter((id) => selected.includes(id));
    if (thisPerson) return existing.participations.map((item) => item.profileId);
    const kept = existing.participations
      .map((item) => item.profileId)
      .filter((id) => selected.includes(id));
    return [...kept, ...choices.filter((id) => selected.includes(id) && !existingIds.has(id))];
  }

  const usesOwnDates = (id: Id) => several && perPerson[id]?.open === true;

  function datesOf(id: Id): TripDateRange {
    const own = perPerson[id];
    if (usesOwnDates(id) && own) {
      return { departureDate: own.departure, returnDate: own.ongoing ? null : own.returned };
    }
    return toRange(shared);
  }

  function updatePerson(id: Id, patch: Partial<PersonDates>) {
    setPerPerson((current) => {
      const base: PersonDates = current[id] ?? {
        open: false,
        initialized: false,
        departure: '',
        returned: '',
        ongoing: false,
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
        ongoing: shared.ongoing,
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
    return issueMessage(t, issue);
  }

  function focusFirst(next: Errors, ordered: Id[]) {
    const targets: Array<[string, string]> = [
      ['participants', `trip-form-participant-${choices[0] ?? ''}`],
      ['shared.departureDate', 'trip-form-departure'],
      ['shared.returnDate', 'trip-form-return'],
      ...ordered.flatMap((id): Array<[string, string]> => [
        [`p.${id}.departureDate`, `trip-form-p-${id}-departure`],
        [`p.${id}.returnDate`, `trip-form-p-${id}-return`],
      ]),
      ['destinations', 'trip-form-destination-search'],
      ['purpose', 'trip-form-purpose'],
      ['notes', 'trip-form-notes'],
    ];
    const first = targets.find(([key]) => next[key]);
    if (first) document.getElementById(first[1])?.focus();
  }

  async function showIssues(error: DomainError, ordered: Id[]) {
    const overlapping = error.issues.filter(
      (issue) => issue.code === 'TRIP_OVERLAP' || issue.code === 'PERSON_ARCHIVED',
    );
    if (overlapping.length > 0) {
      setConflicts(await describeConflicts(services, overlapping, (index) => ordered[index]));
      return;
    }
    if (error.issues.some((issue) => issue.code === 'STALE')) {
      setNotice(t('trips.previewStale'));
      return;
    }
    if (error.issues.some((issue) => issue.code === 'NOT_FOUND')) {
      setNotice(t('trips.previewNotFound'));
      return;
    }
    const next: Errors = {};
    for (const issue of error.issues) {
      const key = errorKeyOf(issue, ordered);
      next[key] ??= messageOf(issue, key);
    }
    setErrors(next);
    focusFirst(next, ordered);
  }

  function buildChange(ordered: Id[]): TripChange | null {
    if (!existing || !editing) return null;
    const basis = computeTripBasis(existing);
    if (thisPerson) {
      return {
        kind: 'update',
        scope: 'this-person',
        tripId: editing.tripId,
        profileId: editing.profileId,
        basis,
        dates: toRange(shared),
      };
    }
    const originalShared = computeOriginalShared(existing.participations) ?? toRange(shared);
    const same = (a: TripDateRange, b: TripDateRange) =>
      a.departureDate === b.departureDate && a.returnDate === b.returnDate;
    // 曾被单独设置、这次又没有动过的人不算新的单独日期：不带 override，预览才会把他列在"保持不变"里（WF2 第 3 步，T11）。
    const untouched = (id: Id): boolean => {
      const current = existing.participations.find((item) => item.profileId === id);
      return current !== undefined && same(current, datesOf(id)) && !same(current, originalShared);
    };
    return {
      kind: 'update',
      scope: 'all-participants',
      tripId: editing.tripId,
      profileId: editing.profileId,
      basis,
      common: {
        ...(purpose ? { purpose } : {}),
        destinations: [...destinations],
        ...(notes ? { notes } : {}),
      },
      participantIds: ordered,
      originalShared,
      newShared: toRange(shared),
      overrides: ordered
        .filter((id) => usesOwnDates(id) && !untouched(id))
        .map((id) => ({ profileId: id, ...datesOf(id) })),
    };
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
    const input = {
      ...(!thisPerson && purpose ? { purpose } : {}),
      ...(!thisPerson ? { destinations } : {}),
      ...(!thisPerson && notes ? { notes } : {}),
      participants: (thisPerson && editing ? [editing.profileId] : ordered).map((id) => ({
        profileId: id,
        ...datesOf(id),
      })),
    };
    const checked = validateTripInput(input, today());
    if (!checked.ok)
      return showIssues(checked.error, thisPerson && editing ? [editing.profileId] : ordered);

    const change = buildChange(ordered);
    if (change === null) {
      setSaving(true);
      const outcome = await runSave(() => services.facts.saveTrip(checked.value));
      setSaving(false);
      return finish(outcome, ordered);
    }
    const addsPeople = ordered.some((id) => !existingIds.has(id));
    if ((existing?.participations.length ?? 0) > 1 || addsPeople) {
      setPending({ change, ordered });
      return;
    }
    // 单人出行且没有加同行人：保存即应用（frontend-components 3）。
    setSaving(true);
    const outcome = await runSave(() => services.facts.applyTripChange(change));
    setSaving(false);
    return finish(outcome, ordered);
  }

  async function finish(
    outcome: Awaited<ReturnType<typeof runSave>>,
    ordered: Id[],
  ): Promise<void> {
    if (outcome.kind === 'invalid') return showIssues(outcome.error, ordered);
    if (outcome.kind === 'failed') return setNotice(t('errors.saveFailed'));
    onOpenChange(false);
  }

  const sharedErrorId = (field: string) => errors[field];
  const overlap = conflicts.find((conflict) => conflict.kind === 'overlap' && conflict.tripId);

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid="trip-form">
      <fieldset disabled={saving} className="grid min-w-0 gap-4 border-0 p-0">
        {conflicts.length > 0 ? (
          <div role="alert" className="grid gap-1 text-destructive" data-testid="trip-form-overlap">
            {conflicts.map((conflict) => (
              <p key={`${conflict.profileId}-${conflict.tripId}`}>
                {conflictText(conflict, 'form')}
              </p>
            ))}
            {overlap && onViewConflict ? (
              <Button
                variant="link"
                className="justify-self-start px-0"
                data-testid="trip-form-view-conflict-button"
                onClick={() => onViewConflict(overlap.tripId)}
              >
                {t('validation.viewTrip')}
              </Button>
            ) : null}
          </div>
        ) : null}
        {notice ? (
          <p role="alert" className="text-destructive" data-testid="trip-form-save-failed">
            {notice}
          </p>
        ) : null}

        <fieldset className="grid gap-1 border-0 p-0" data-testid="trip-form-participants">
          <legend className="mb-1 text-sm font-medium">{t('trips.participants')}</legend>
          <p className="text-sm text-muted-foreground">{t('trips.participantsHint')}</p>
          {choices.map((id) => {
            const archived = isArchivedMember(id);
            return (
              <div key={id} className="flex min-h-11 items-center gap-3">
                <Checkbox
                  id={`trip-form-participant-${id}`}
                  checked={selected.includes(id)}
                  disabled={thisPerson || archived}
                  data-testid={`trip-form-participant-${id}`}
                  onCheckedChange={(checked) =>
                    setSelected((current) =>
                      checked === true
                        ? [...current.filter((item) => item !== id), id]
                        : current.filter((item) => item !== id),
                    )
                  }
                />
                <Label htmlFor={`trip-form-participant-${id}`} className="min-h-11 flex-1 py-2.5">
                  {personName(id)}
                </Label>
              </div>
            );
          })}
          {errors.participants ? (
            <p className="text-sm text-destructive" data-testid="trip-form-participants-error">
              {errors.participants}
            </p>
          ) : null}
        </fieldset>

        <fieldset className="grid gap-3 border-0 p-0" data-testid="trip-form-shared-dates">
          {thisPerson ? null : (
            <legend className="mb-1 text-sm font-medium">{t('trips.sharedDates')}</legend>
          )}
          <DateField
            id="trip-form-departure"
            label={t('trips.departureDate')}
            value={shared.departure}
            onChange={(departure) => setShared((current) => ({ ...current, departure }))}
            testId="trip-form-departure"
            max={today()}
            error={sharedErrorId('shared.departureDate')}
            required
            autoFocus
          />
          <DateField
            id="trip-form-return"
            label={t('trips.returnDate')}
            value={shared.returned}
            onChange={(returned) => setShared((current) => ({ ...current, returned }))}
            testId="trip-form-return"
            max={today()}
            error={sharedErrorId('shared.returnDate')}
            disabled={shared.ongoing}
            required={!shared.ongoing}
          />
          <div className="flex min-h-11 items-center gap-3">
            <Checkbox
              id="trip-form-ongoing"
              checked={shared.ongoing}
              data-testid="trip-form-ongoing-checkbox"
              onCheckedChange={(checked) =>
                setShared((current) => ({
                  ...current,
                  ongoing: checked === true,
                  returned: checked === true ? '' : current.returned,
                }))
              }
            />
            <Label htmlFor="trip-form-ongoing" className="min-h-11 flex-1 py-2.5">
              {t('trips.stillAbroad')}
            </Label>
          </div>
          {shared.ongoing ? null : (
            <FullDaysPreview departure={shared.departure} returnDate={shared.returned} />
          )}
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
                    data-testid={`trip-form-person-${id}-details`}
                    onToggle={(event) => togglePersonOpen(id, event.currentTarget.open)}
                  >
                    <summary
                      className="flex min-h-11 cursor-pointer items-center font-medium"
                      data-testid={`trip-form-person-${id}-summary`}
                    >
                      {t('trips.separateDates', { name })}
                    </summary>
                    <div className="mt-3 grid gap-3">
                      <DateField
                        id={`trip-form-p-${id}-departure`}
                        label={t('trips.departureDate')}
                        value={person?.departure ?? ''}
                        onChange={(departure) => updatePerson(id, { departure })}
                        testId={`trip-form-p-${id}-departure`}
                        max={today()}
                        error={errors[`p.${id}.departureDate`]}
                        required
                      />
                      <DateField
                        id={`trip-form-p-${id}-return`}
                        label={t('trips.returnDate')}
                        value={person?.returned ?? ''}
                        onChange={(returned) => updatePerson(id, { returned })}
                        testId={`trip-form-p-${id}-return`}
                        max={today()}
                        error={errors[`p.${id}.returnDate`]}
                        disabled={person?.ongoing === true}
                        required={person?.ongoing !== true}
                      />
                      <div className="flex min-h-11 items-center gap-3">
                        <Checkbox
                          id={`trip-form-p-${id}-ongoing`}
                          checked={person?.ongoing === true}
                          data-testid={`trip-form-p-${id}-ongoing-checkbox`}
                          onCheckedChange={(checked) =>
                            updatePerson(id, {
                              ongoing: checked === true,
                              ...(checked === true ? { returned: '' } : {}),
                            })
                          }
                        />
                        <Label
                          htmlFor={`trip-form-p-${id}-ongoing`}
                          className="min-h-11 flex-1 py-2.5"
                        >
                          {t('trips.stillAbroadFor', { name })}
                        </Label>
                      </div>
                    </div>
                  </details>
                );
              })
          : null}

        <CountryMultiSelect
          value={destinations}
          onChange={setDestinations}
          readOnly={thisPerson}
          error={errors.destinations}
        />

        <div className="grid gap-1.5">
          <Label htmlFor="trip-form-purpose">{t('trips.purpose')}</Label>
          <Input
            id="trip-form-purpose"
            list="trip-form-purpose-options"
            value={purpose}
            readOnly={thisPerson}
            autoComplete="off"
            aria-invalid={errors.purpose ? true : undefined}
            aria-describedby="trip-form-purpose-hint"
            data-testid="trip-form-purpose-input"
            onChange={(event) => setPurpose(event.target.value)}
          />
          <datalist id="trip-form-purpose-options">
            {PURPOSE_OPTIONS.map((key) => (
              <option key={key} value={t(key)} />
            ))}
          </datalist>
          <p id="trip-form-purpose-hint" className="text-sm text-muted-foreground">
            {t('trips.charCount', { count: purpose.length, max: PURPOSE_MAX })}
          </p>
          {errors.purpose ? (
            <p className="text-sm text-destructive" data-testid="trip-form-purpose-error">
              {errors.purpose}
            </p>
          ) : null}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="trip-form-notes">{t('trips.notes')}</Label>
          <textarea
            id="trip-form-notes"
            rows={3}
            value={notes}
            readOnly={thisPerson}
            aria-invalid={errors.notes ? true : undefined}
            aria-describedby="trip-form-notes-hint"
            className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive"
            data-testid="trip-form-notes-input"
            onChange={(event) => setNotes(event.target.value)}
          />
          <p id="trip-form-notes-hint" className="text-sm text-muted-foreground">
            {t('trips.charCount', { count: notes.length, max: NOTES_MAX })}
          </p>
          {errors.notes ? (
            <p className="text-sm text-destructive" data-testid="trip-form-notes-error">
              {errors.notes}
            </p>
          ) : null}
        </div>

        {thisPerson ? (
          <p className="text-sm text-muted-foreground" data-testid="trip-form-shared-read-only">
            {t('trips.sharedReadOnly')}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            data-testid="trip-form-cancel-button"
            onClick={() => onOpenChange(false)}
          >
            {t('common.cancel')}
          </Button>
          <Button type="submit" data-testid="trip-form-save-button">
            {saving ? t('common.saving') : t('trips.save')}
          </Button>
        </div>
      </fieldset>
      {pending ? (
        <TripChangePreviewDialog
          change={pending.change}
          profileAt={(index) => pending.ordered[index]}
          onClose={() => setPending(null)}
          onApplied={() => {
            setPending(null);
            onOpenChange(false);
          }}
        />
      ) : null}
    </form>
  );
}

/** 编辑：先重新读取这次出行再画表单，保证用到的是最新的数据。 */
function EditLoader(props: TripFormProps & { onSavingChange: (saving: boolean) => void }) {
  const { t } = useTranslation();
  const { editing } = props;
  const fresh = useFreshTrip(editing?.tripId ?? '', editing?.profileId ?? '');
  if (fresh.status === 'ready') return <TripFormBody {...props} existing={fresh.item} />;
  return (
    <div className="grid gap-4">
      <p role={fresh.status === 'loading' ? 'status' : 'alert'}>
        {fresh.status === 'loading'
          ? t('trips.previewLoading')
          : fresh.status === 'missing'
            ? t('trips.previewNotFound')
            : t('trips.loadFailed', { code: fresh.code })}
      </p>
      <div className="flex justify-end">
        <Button
          variant="outline"
          data-testid="trip-form-cancel-button"
          onClick={() => props.onOpenChange(false)}
        >
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  );
}

export function TripForm(props: TripFormProps) {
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
        data-testid="trip-form-dialog"
      >
        <DialogTitle>{props.editing ? t('trips.editTitle') : t('trips.addTitle')}</DialogTitle>
        <DialogDescription>{t('trips.localDateHint')}</DialogDescription>
        {/* 每次打开都重新建立表单，保证焦点在"离开加拿大的日期"、内容从头开始。 */}
        {props.open ? (
          props.editing ? (
            <EditLoader {...props} onSavingChange={setSaving} />
          ) : (
            <TripFormBody {...props} onSavingChange={setSaving} />
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
