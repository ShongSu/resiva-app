import { useTranslation } from 'react-i18next';
import { Button } from '@resiva/ui';
import { useInstallPrompt } from './useInstallPrompt';

/** 设置里的"安装"（AC8.2.1、AC8.2.2）：能装就显示按钮，装好显示"已安装"，否则按浏览器给文字说明。 */
export function InstallSection() {
  const { t } = useTranslation();
  const { canPrompt, installed, help, install } = useInstallPrompt();
  return (
    <section
      className="grid min-w-0 gap-3"
      aria-labelledby="install-title"
      data-testid="install-section"
    >
      <h2 id="install-title" className="text-lg font-semibold">
        {t('settings.install.title')}
      </h2>
      <p>{t('settings.install.description')}</p>
      {installed ? (
        <p data-testid="install-installed">{t('settings.install.installed')}</p>
      ) : canPrompt ? (
        <div>
          <Button data-testid="install-button" onClick={() => void install()}>
            {t('settings.install.button')}
          </Button>
        </div>
      ) : (
        <p className="break-words" data-testid="install-help" data-help={help}>
          {t(`settings.install.${help}`)}
        </p>
      )}
      <p className="text-sm text-muted-foreground" data-testid="install-works-without">
        {t('settings.install.worksWithoutInstall')}
      </p>
    </section>
  );
}
