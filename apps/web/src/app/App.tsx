import * as React from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { i18n as I18n } from 'i18next';
import {
  isStorageFailure,
  type Id,
  type IsoDate,
  type LocalSettings,
  type LocalSettingsInput,
  type PersonProfile,
} from '@resiva/domain';
import { createI18n } from '@resiva/i18n';
import type { StorageManagerLike, StorageServices } from '@resiva/persistence';
import { logErrorCode } from '../lib/logErrorCode';
import {
  applyTheme,
  syncThemeFromSettings,
  watchSystemTheme,
  writeCachedTheme,
} from '../lib/theme';
import { deviceLocalToday } from '../lib/today';
import { OnboardingFlow } from '../features/onboarding/OnboardingFlow';
import { PlannerProvider } from '../features/planner/PlannerProvider';
import { AppContext, usePeopleList, type AppContextValue } from './AppContext';
import { AppShell } from './AppShell';
import { CalculationProvider } from './CalculationProvider';
import { StorageErrorPage } from './StorageErrorPage';

/**
 * 启动流程（代码生成计划 Step 15，frontend-components 2 App）：
 * 打开数据库 → 读设置 → 引导 / 外壳 / 错误页（StorageErrorPage）。
 */
export interface StorageHandlers {
  /** 另一个标签页打开了新版本，旧连接已关闭。 */
  readonly onVersionChange: () => void;
}

export interface AppProps {
  /** 打开本地数据库并组装存储接口；失败时抛出（通常是 StorageFailure）。 */
  readonly openStorage: (handlers: StorageHandlers) => Promise<StorageServices>;
  readonly today?: () => IsoDate;
  readonly storageManager?: StorageManagerLike;
}

type BootState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'error'; readonly versionChange: boolean }
  | {
      readonly phase: 'ready';
      readonly services: StorageServices;
      readonly settings: LocalSettings;
      readonly people: ReadonlyArray<PersonProfile>;
    };

/** `<html lang>` 跟着界面语言变（WF5）。 */
function useHtmlLang(i18n: I18n): void {
  React.useEffect(() => {
    const apply = (language: string) => {
      document.documentElement.lang = language;
    };
    apply(i18n.language);
    i18n.on('languageChanged', apply);
    return () => i18n.off('languageChanged', apply);
  }, [i18n]);
}

function LoadingScreen() {
  const { t } = useTranslation();
  return (
    <main id="main" className="p-6" data-testid="app-loading">
      <p role="status">{t('app.loading')}</p>
    </main>
  );
}

interface ReadyProps {
  readonly services: StorageServices;
  readonly initialSettings: LocalSettings;
  readonly initialPeople: ReadonlyArray<PersonProfile>;
  readonly today: () => IsoDate;
  readonly storageManager?: StorageManagerLike;
  readonly i18n: I18n;
}

function ReadyApp({
  services,
  initialSettings,
  initialPeople,
  today,
  storageManager,
  i18n,
}: ReadyProps) {
  const navigate = useNavigate();
  const [settings, setSettings] = React.useState(initialSettings);
  const { people, allPeople, loaded } = usePeopleList(services, initialPeople);
  const [currentPersonId, setCurrentPersonId] = React.useState<Id | null>(
    initialPeople.find((person) => !person.archived)?.id ?? null,
  );
  const [onboarding, setOnboarding] = React.useState(
    !initialSettings.onboardingCompleted && initialPeople.length === 0,
  );

  React.useEffect(() => watchSystemTheme(settings.theme), [settings.theme]);

  const updateSettings = React.useCallback(
    async (patch: Partial<LocalSettingsInput>) => {
      // 语言和主题立即生效；IndexedDB 中的设置是唯一的权威值，同时改写 localStorage。
      if (patch.language) await i18n.changeLanguage(patch.language);
      if (patch.theme) {
        writeCachedTheme(patch.theme);
        applyTheme(patch.theme);
      }
      const result = await services.settings.update(patch);
      if (result.ok) setSettings(result.value);
      return result;
    },
    [i18n, services],
  );

  const value = React.useMemo<AppContextValue>(
    () => ({
      services,
      today,
      storageManager,
      settings,
      updateSettings,
      people,
      allPeople,
      peopleLoaded: loaded,
      currentPersonId,
      setCurrentPersonId,
    }),
    [
      services,
      today,
      storageManager,
      settings,
      updateSettings,
      people,
      allPeople,
      loaded,
      currentPersonId,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <CalculationProvider facts={services.facts} bus={services.bus}>
        <PlannerProvider planner={services.planner} facts={services.facts} bus={services.bus}>
          {onboarding ? (
            <OnboardingFlow
              onComplete={(personId) => {
                setCurrentPersonId(personId);
                setOnboarding(false);
                navigate('/', { replace: true });
              }}
            />
          ) : (
            <AppShell />
          )}
        </PlannerProvider>
      </CalculationProvider>
    </AppContext.Provider>
  );
}

export function App({ openStorage, today = deviceLocalToday, storageManager }: AppProps) {
  const [i18n] = React.useState(() => createI18n('en-CA'));
  const [attempt, setAttempt] = React.useState(0);
  const [boot, setBoot] = React.useState<BootState>({ phase: 'loading' });
  useHtmlLang(i18n);

  React.useEffect(() => {
    let active = true;
    const onVersionChange = () => {
      logErrorCode('VERSION_CHANGE');
      if (active) setBoot({ phase: 'error', versionChange: true });
    };
    (async () => {
      try {
        const services = await openStorage({ onVersionChange });
        const [settings, people] = await Promise.all([
          services.settings.get(),
          services.facts.listPeople({ includeArchived: true }),
        ]);
        if (!active) return;
        await i18n.changeLanguage(settings.language);
        syncThemeFromSettings(settings.theme);
        setBoot({ phase: 'ready', services, settings, people });
      } catch (error) {
        if (!active) return;
        logErrorCode(isStorageFailure(error) ? error.reason : 'STORAGE_OPEN_FAILED');
        setBoot({ phase: 'error', versionChange: false });
      }
    })();
    return () => {
      active = false;
    };
  }, [attempt, openStorage, i18n]);

  return (
    <I18nextProvider i18n={i18n}>
      {boot.phase === 'loading' ? <LoadingScreen /> : null}
      {boot.phase === 'error' ? (
        <StorageErrorPage
          versionChange={boot.versionChange}
          onRetry={() => {
            setBoot({ phase: 'loading' });
            setAttempt((count) => count + 1);
          }}
        />
      ) : null}
      {boot.phase === 'ready' ? (
        <ReadyApp
          services={boot.services}
          initialSettings={boot.settings}
          initialPeople={boot.people}
          today={today}
          storageManager={storageManager}
          i18n={i18n}
        />
      ) : null}
    </I18nextProvider>
  );
}
