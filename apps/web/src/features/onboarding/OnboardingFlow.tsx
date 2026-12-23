import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import { validateCreatePersonWithInitialFactsInput, type Id, type Language } from '@resiva/domain';
import { requestPersistence } from '@resiva/persistence';
import { resources, SUPPORTED_LANGUAGES } from '@resiva/i18n';
import { Button, Checkbox, Label } from '@resiva/ui';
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

/** 首次引导三步（functional-spec WF1）。不放任何示例数据（AC1.3.3）。 */
const TOTAL_STEPS = 3;

function StepHeader({ step, title }: { step: number; title: string }) {
  const { t } = useTranslation();
  return (
    <header className="grid gap-1">
      <p className="text-sm text-muted-foreground" data-testid="onboarding-step-indicator">
        {t('onboarding.stepOf', { current: step, total: TOTAL_STEPS })}
      </p>
      <h1 className="text-2xl font-bold">{title}</h1>
    </header>
  );
}

/** 第 1 步：只有 English 和简体中文两个选项，不按浏览器语言自动选择（AC1.1.1）。 */
function LanguageStep({ onSelect }: { onSelect: (language: Language) => void }) {
  const { t } = useTranslation();
  return (
    <section className="grid gap-4" data-testid="onboarding-language-step">
      <StepHeader step={1} title={t('onboarding.language.title')} />
      <div className="grid gap-3 sm:grid-cols-2">
        {SUPPORTED_LANGUAGES.map((language) => (
          <Button
            key={language}
            variant="outline"
            size="lg"
            lang={language}
            data-testid={`onboarding-language-${language}-button`}
            onClick={() => onSelect(language)}
          >
            {resources[language].translation.app.languageName}
          </Button>
        ))}
      </div>
    </section>
  );
}

/** 第 2 步：隐私说明和免责说明（AC1.2.1、AC1.2.2、FR21.1、security-design 6）。 */
function PrivacyStep({ onBack, onContinue }: { onBack: () => void; onContinue: () => void }) {
  const { t } = useTranslation();
  const points = ['onlyDevice', 'noAccount', 'mayClear', 'notEncrypted'] as const;
  return (
    <section className="grid gap-4" data-testid="onboarding-privacy-step">
      <StepHeader step={2} title={t('onboarding.privacy.title')} />
      <ul className="grid gap-2">
        {points.map((point) => (
          <li key={point} className="flex gap-2">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <span>{t(`onboarding.privacy.${point}`)}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{t('onboarding.privacy.disclaimer')}</p>
      <div className="flex gap-3">
        <Button variant="outline" data-testid="onboarding-privacy-back-button" onClick={onBack}>
          {t('common.back')}
        </Button>
        <Button data-testid="onboarding-privacy-continue-button" onClick={onContinue}>
          {t('common.continue')}
        </Button>
      </div>
    </section>
  );
}

/** 第 3 步：建第一个人（frontend-components 3.1）。 */
function FirstPersonStep({ onCreated }: { onCreated: (id: Id) => void }) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const [values, setValues] = React.useState<PersonFormValues>(EMPTY_PERSON_VALUES);
  const [coverage, setCoverage] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [saveFailed, setSaveFailed] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const fieldIds = personFieldIds('onboarding-person');

  function showErrors(next: FieldErrors) {
    setErrors(next);
    focusFirstError(fieldIds, next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaveFailed(false);
    const input = {
      person: toPersonInput(values),
      ...(values.prStartDate ? { prStartDate: values.prStartDate } : {}),
      coverageFromTrackingStart: coverage,
    };
    const checked = validateCreatePersonWithInitialFactsInput(input, today());
    if (!checked.ok) return showErrors(fieldErrorsFrom(t, checked.error));
    setSaving(true);
    const outcome = await runSave(() => services.facts.createPersonWithInitialFacts(input));
    setSaving(false);
    if (outcome.kind === 'invalid') return showErrors(fieldErrorsFrom(t, outcome.error));
    if (outcome.kind === 'failed') return setSaveFailed(true);
    onCreated(outcome.value.id);
  }

  return (
    <section className="grid gap-4" data-testid="onboarding-person-step">
      <StepHeader step={3} title={t('onboarding.person.title')} />
      <p className="text-muted-foreground">{t('onboarding.person.description')}</p>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={submit}
        data-testid="onboarding-person-form"
      >
        {saveFailed ? (
          <p role="alert" className="text-destructive" data-testid="onboarding-save-failed">
            {t('errors.saveFailed')}
          </p>
        ) : null}
        <PersonFields
          prefix="onboarding-person"
          values={values}
          errors={errors}
          today={today()}
          onChange={setValues}
          autoFocus
        />
        <div className="flex items-start gap-3">
          <Checkbox
            id="onboarding-coverage"
            checked={coverage}
            aria-describedby="onboarding-coverage-hint"
            data-testid="onboarding-coverage-checkbox"
            onCheckedChange={(state) => setCoverage(state === true)}
          />
          <div className="grid gap-1">
            <Label htmlFor="onboarding-coverage">{t('person.coverageFromStart')}</Label>
            <p id="onboarding-coverage-hint" className="text-sm text-muted-foreground">
              {t('person.coverageFromStartHint')}
            </p>
          </div>
        </div>
        <Button type="submit" disabled={saving} data-testid="onboarding-person-submit-button">
          {saving ? t('common.saving') : t('onboarding.person.submit')}
        </Button>
      </form>
    </section>
  );
}

export function OnboardingFlow({ onComplete }: { onComplete: (personId: Id) => void }) {
  const { updateSettings, storageManager } = useApp();
  const [step, setStep] = React.useState<1 | 2 | 3>(1);

  async function selectLanguage(language: Language) {
    // 写入失败时语言仍立即切换，下次打开会再问一次；不阻塞引导。
    await updateSettings({ language }).catch(() => undefined);
    setStep(2);
  }

  async function finish(personId: Id) {
    // 写入成功后再写引导完成标记、申请持久存储（WF1 第 7 步）。标记写入失败时，
    // 启动时"本地已有人员"同样会直接进入总览（WF1 第 1 步）。
    await updateSettings({ onboardingCompleted: true }).catch(() => undefined);
    await requestPersistence(storageManager);
    onComplete(personId);
  }

  return (
    <main
      id="main"
      className="mx-auto grid max-w-lg gap-6 p-4 sm:p-6"
      data-testid="onboarding-flow"
    >
      {step === 1 ? <LanguageStep onSelect={selectLanguage} /> : null}
      {step === 2 ? <PrivacyStep onBack={() => setStep(1)} onContinue={() => setStep(3)} /> : null}
      {step === 3 ? <FirstPersonStep onCreated={finish} /> : null}
    </main>
  );
}
