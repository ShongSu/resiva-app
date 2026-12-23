import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { THEMES, type LocalSettingsInput, type Theme } from '@resiva/domain';
import { getPersistenceStatus, type PersistenceStatus } from '@resiva/persistence';
import { resources, SUPPORTED_LANGUAGES } from '@resiva/i18n';
import { Button, Input, Label } from '@resiva/ui';
import { useApp } from '../../app/AppContext';

/** 设置区域（functional-spec WF5）：语言、外观、持久存储状态（FR18.1，只显示，不承诺）。 */
const THEME_LABELS: Record<Theme, 'themeSystem' | 'themeLight' | 'themeDark'> = {
  system: 'themeSystem',
  light: 'themeLight',
  dark: 'themeDark',
};

const PERSISTENCE_LABELS: Record<
  PersistenceStatus,
  'persistenceGranted' | 'persistenceDenied' | 'persistenceUnsupported'
> = {
  granted: 'persistenceGranted',
  denied: 'persistenceDenied',
  unsupported: 'persistenceUnsupported',
};

function ChoiceGroup<T extends string>({
  legend,
  options,
  selected,
  label,
  testId,
  onSelect,
}: {
  legend: string;
  options: ReadonlyArray<T>;
  selected: T;
  label: (option: T) => string;
  testId: string;
  onSelect: (option: T) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-lg font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button
            key={option}
            variant={option === selected ? 'default' : 'outline'}
            aria-pressed={option === selected}
            data-testid={`${testId}-${option}-button`}
            onClick={() => onSelect(option)}
          >
            {label(option)}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

const REMINDER_CHOICES = [90, 180, 365] as const;
const DEFAULT_REMINDER_DAYS = 180;

type MarginError = 'REQUIRED' | 'INVALID';

/** 入籍安全余量：0 至 365 的整数；校验和存储层的 zod 结构一致（NFR2.13）。 */
function checkMargin(value: string): { value: number } | { error: MarginError } {
  const text = value.trim();
  if (text === '') return { error: 'REQUIRED' };
  if (!/^\d{1,3}$/.test(text)) return { error: 'INVALID' };
  const number = Number(text);
  return number <= 365 ? { value: number } : { error: 'INVALID' };
}

function CitizenshipMarginField({
  saved,
  onSave,
}: {
  saved: number;
  onSave: (value: number) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = React.useState(String(saved));
  const [error, setError] = React.useState<MarginError | null>(null);

  function change(next: string) {
    setDraft(next);
    const checked = checkMargin(next);
    if ('error' in checked) {
      setError(checked.error);
      return;
    }
    setError(null);
    if (checked.value !== saved) onSave(checked.value);
  }

  return (
    <div className="grid min-w-0 max-w-xs gap-1.5">
      <Label htmlFor="settings-margin">{t('settings.citizenshipMargin')}</Label>
      <Input
        id="settings-margin"
        inputMode="numeric"
        autoComplete="off"
        value={draft}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          error ? 'settings-margin-hint settings-margin-error' : 'settings-margin-hint'
        }
        data-testid="settings-margin-input"
        onChange={(event) => change(event.target.value)}
      />
      <p id="settings-margin-hint" className="text-sm text-muted-foreground">
        {t('settings.citizenshipMarginHint')}
      </p>
      {error ? (
        <p
          id="settings-margin-error"
          className="text-sm text-destructive"
          data-testid="settings-margin-error"
        >
          {t(`settings.citizenshipMarginError.${error}`)}
        </p>
      ) : null}
    </div>
  );
}

function DocumentReminderRange({
  selected,
  onSelect,
}: {
  selected: (typeof REMINDER_CHOICES)[number];
  onSelect: (days: (typeof REMINDER_CHOICES)[number]) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="grid min-w-0 gap-1">
      <legend className="mb-2 text-lg font-semibold">{t('settings.documentReminder')}</legend>
      {REMINDER_CHOICES.map((days) => (
        <label key={days} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3">
          <input
            type="radio"
            name="settings-document-reminder"
            className="h-5 w-5 shrink-0"
            checked={selected === days}
            data-testid={`settings-reminder-${days}-radio`}
            onChange={() => onSelect(days)}
          />
          <span className="min-w-0 break-words">
            {t(`settings.documentReminderOption.${days}`)}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const { settings, updateSettings, storageManager } = useApp();
  const [persistence, setPersistence] = React.useState<PersistenceStatus | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    getPersistenceStatus(storageManager).then((status) => active && setPersistence(status));
    return () => {
      active = false;
    };
  }, [storageManager]);

  async function update(patch: Partial<LocalSettingsInput>) {
    setFailed(false);
    const result = await updateSettings(patch).catch(() => null);
    if (!result?.ok) setFailed(true);
  }

  return (
    <div className="grid gap-6" data-testid="settings-page">
      <h1 className="text-2xl font-bold">{t('settings.title')}</h1>
      {failed ? (
        <p role="alert" className="text-destructive" data-testid="settings-save-failed">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      <ChoiceGroup
        legend={t('settings.language')}
        options={SUPPORTED_LANGUAGES}
        selected={settings.language}
        label={(language) => resources[language].translation.app.languageName}
        testId="settings-language"
        onSelect={(language) => update({ language })}
      />
      <ChoiceGroup
        legend={t('settings.appearance')}
        options={THEMES}
        selected={settings.theme}
        label={(theme) => t(`settings.${THEME_LABELS[theme]}`)}
        testId="settings-theme"
        onSelect={(theme) => update({ theme })}
      />
      <CitizenshipMarginField
        saved={settings.citizenshipSafetyMarginDays}
        onSave={(citizenshipSafetyMarginDays) => update({ citizenshipSafetyMarginDays })}
      />
      <DocumentReminderRange
        selected={settings.documentReminderDays ?? DEFAULT_REMINDER_DAYS}
        onSelect={(documentReminderDays) => update({ documentReminderDays })}
      />
      <section className="grid gap-2" aria-labelledby="settings-storage-title">
        <h2 id="settings-storage-title" className="text-lg font-semibold">
          {t('settings.storage')}
        </h2>
        <p data-testid="settings-persistence-status">
          {persistence ? t(`settings.${PERSISTENCE_LABELS[persistence]}`) : t('app.loading')}
        </p>
      </section>
    </div>
  );
}
