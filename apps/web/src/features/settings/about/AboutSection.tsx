import { useTranslation } from 'react-i18next';
import { appVersion } from '../../../lib/appVersion';
import licenses from './licenses.generated.json';

interface LicenseEntry {
  readonly name: string;
  readonly version: string;
  readonly license: string;
}

const LICENSES: ReadonlyArray<LicenseEntry> = licenses;

/**
 * 设置里的"关于"（US8.4、NFR3.11）：版本号、免责整句、隐私声明三句、开源许可列表。
 * 许可列表来自构建前生成的 JSON，用 React 文本节点渲染。
 */
export function AboutSection() {
  const { t } = useTranslation();
  return (
    <section
      className="grid min-w-0 gap-3"
      aria-labelledby="about-title"
      data-testid="about-section"
    >
      <h2 id="about-title" className="text-lg font-semibold">
        {t('settings.about.title')}
      </h2>
      <p data-testid="about-version">{t('settings.about.version', { version: appVersion })}</p>
      <p className="break-words" data-testid="about-disclaimer">
        {t('common.disclaimer')}
      </p>
      <div className="grid gap-1" data-testid="about-privacy">
        <p>{t('privacy.onlyDevice')}</p>
        <p>{t('privacy.notEncrypted')}</p>
        <p>{t('settings.about.privacyBackup')}</p>
      </div>
      <div className="grid min-w-0 gap-2">
        <h3 className="font-semibold">{t('settings.about.licensesTitle')}</h3>
        <p className="text-sm">{t('settings.about.licensesDescription')}</p>
        <ul className="grid gap-1 text-sm" data-testid="about-licenses">
          {LICENSES.map((entry) => (
            <li key={`${entry.name}@${entry.version}`} className="break-words">
              {entry.name} {entry.version}: {entry.license}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
