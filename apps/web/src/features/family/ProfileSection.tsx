import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import {
  validateCreatePersonWithInitialFactsInput,
  validatePersonInput,
  type DomainError,
  type PersonInput,
  type PersonProfile,
} from '@resiva/domain';
import { Button, Checkbox, DateField, Input, Label } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { fieldErrorsFrom, focusFirstError, type FieldErrors } from '../../lib/issues';
import { runSave } from '../../lib/save';
import {
  EMPTY_PERSON_VALUES,
  PersonFields,
  personFieldIds,
  toPersonInput,
  type PersonFormValues,
} from '../people/PersonFields';

/**
 * "档案"分组（functional-spec WF6）。新建人员时一并填写 PR 获批日期（引导的快捷方式，
 * 用 U1 的单事务方法）；编辑已有人员时只调用 updatePerson，PR 区间在"身份时间线"里维护，
 * 所以不再有一次保存写两个对象的半途状态（U1 审阅 R-01）。
 */
const FIELD_IDS: Array<[string, string]> = [
  ...personFieldIds('person-form'),
  ['birthDate', 'person-form-birth'],
  ['nationality', 'person-form-nationality'],
  ['notes', 'person-form-notes'],
];

interface Extra {
  readonly birthDate: string;
  readonly nationality: string;
  readonly notes: string;
}

function toInput(
  values: PersonFormValues,
  extra: Extra,
  existing: PersonProfile | null,
): PersonInput {
  return {
    ...toPersonInput(values),
    ...(extra.birthDate ? { birthDate: extra.birthDate } : {}),
    ...(extra.nationality ? { nationality: extra.nationality } : {}),
    ...(extra.notes ? { notes: extra.notes } : {}),
    ...(existing?.displayColor ? { displayColor: existing.displayColor } : {}),
  };
}

export function ProfileSection({ profile }: { profile: PersonProfile | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { services, today, setCurrentPersonId } = useApp();
  const [values, setValues] = React.useState<PersonFormValues>(
    profile
      ? {
          nickname: profile.nickname,
          homeCountry: profile.homeCountry,
          trackingStartDate: profile.trackingStartDate,
          prStartDate: '',
        }
      : EMPTY_PERSON_VALUES,
  );
  const [extra, setExtra] = React.useState<Extra>({
    birthDate: profile?.birthDate ?? '',
    nationality: profile?.nationality ?? '',
    notes: profile?.notes ?? '',
  });
  const [coverage, setCoverage] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<'saved' | 'failed' | null>(
    (location.state as { saved?: boolean } | null)?.saved ? 'saved' : null,
  );

  function showErrors(error: DomainError) {
    const next = fieldErrorsFrom(t, error);
    setErrors(next);
    focusFirstError(FIELD_IDS, next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    const person = toInput(values, extra, profile);
    const checked = profile
      ? validatePersonInput(person, today())
      : validateCreatePersonWithInitialFactsInput(
          {
            person,
            ...(values.prStartDate ? { prStartDate: values.prStartDate } : {}),
            coverageFromTrackingStart: false,
          },
          today(),
        );
    if (!checked.ok) return showErrors(checked.error);
    setErrors({});
    setSaving(true);
    if (profile) {
      const outcome = await runSave(() => services.facts.updatePerson(profile.id, person));
      setSaving(false);
      if (outcome.kind === 'invalid') return showErrors(outcome.error);
      return setMessage(outcome.kind === 'ok' ? 'saved' : 'failed');
    }
    const outcome = await runSave(() =>
      services.facts.createPersonWithInitialFacts({
        person,
        ...(values.prStartDate ? { prStartDate: values.prStartDate } : {}),
        coverageFromTrackingStart: coverage,
      }),
    );
    setSaving(false);
    if (outcome.kind === 'invalid') return showErrors(outcome.error);
    if (outcome.kind === 'failed') return setMessage('failed');
    setCurrentPersonId(outcome.value.id);
    navigate(`/family/${outcome.value.id}`, { replace: true, state: { saved: true } });
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid="person-form">
      {message === 'failed' ? (
        <p role="alert" className="text-destructive" data-testid="person-form-save-failed">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      <PersonFields
        prefix="person-form"
        values={values}
        errors={errors}
        today={today()}
        showPrStart={profile === null}
        onChange={(next) => {
          setValues(next);
          setMessage(null);
        }}
      />
      {/* 出生日期新建和编辑都显示（BR1.1、BR1.3）；引导页用 PersonFields，不含这一栏。 */}
      <DateField
        id="person-form-birth"
        label={t('family.birthDate')}
        value={extra.birthDate}
        onChange={(birthDate) => setExtra({ ...extra, birthDate })}
        testId="person-form-birth"
        max={today()}
        error={errors.birthDate}
      />
      {profile ? (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="person-form-nationality">{t('family.nationality')}</Label>
            <Input
              id="person-form-nationality"
              value={extra.nationality}
              autoComplete="off"
              data-testid="person-form-nationality-input"
              onChange={(event) => setExtra({ ...extra, nationality: event.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="person-form-notes">{t('family.notes')}</Label>
            <Input
              id="person-form-notes"
              value={extra.notes}
              data-testid="person-form-notes-input"
              onChange={(event) => setExtra({ ...extra, notes: event.target.value })}
            />
          </div>
        </>
      ) : (
        <div className="flex items-center gap-3">
          <Checkbox
            id="person-form-coverage"
            checked={coverage}
            data-testid="person-form-coverage-checkbox"
            onCheckedChange={(state) => setCoverage(state === true)}
          />
          <Label
            htmlFor="person-form-coverage"
            className="flex min-h-11 flex-1 items-center leading-snug"
          >
            {t('person.coverageFromStart')}
          </Label>
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving} data-testid="person-form-save-button">
          {saving ? t('common.saving') : t('common.save')}
        </Button>
        <p role="status" data-testid="person-form-status">
          {message === 'saved' ? t('family.saved') : ''}
        </p>
      </div>
    </form>
  );
}
