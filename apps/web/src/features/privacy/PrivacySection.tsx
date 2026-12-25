import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { getPersistenceStatus, type PersistenceStatus } from '@resiva/persistence';
import { Button } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { ResetDataDialog } from './ResetDataDialog';

const RISKS = ['clearData', 'incognito', 'uninstall', 'changeAddress'] as const;

/**
 * 设置里的"隐私和本地数据"（functional-spec 第 5.1 节）：数据只在本设备、四种可能丢数据的情况、
 * 持久存储状态（只显示，不承诺数据一定保留）、重置所有数据的入口。
 */
export function PrivacySection() {
  const { t } = useTranslation();
  const { storageManager } = useApp();
  const [persistence, setPersistence] = React.useState<PersistenceStatus | null>(null);
  const [resetOpen, setResetOpen] = React.useState(false);
  const resetButtonRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    let active = true;
    getPersistenceStatus(storageManager).then((status) => active && setPersistence(status));
    return () => {
      active = false;
    };
  }, [storageManager]);

  return (
    <section
      className="grid min-w-0 gap-3"
      aria-labelledby="privacy-title"
      data-testid="privacy-section"
    >
      <h2 id="privacy-title" className="text-lg font-semibold">
        {t('privacy.title')}
      </h2>
      <p data-testid="privacy-only-device">{t('privacy.onlyDevice')}</p>
      <div className="grid gap-1">
        <p className="font-semibold">{t('privacy.risksTitle')}</p>
        <ul className="grid list-disc gap-1 pl-5" data-testid="privacy-risks">
          {RISKS.map((risk) => (
            <li key={risk}>{t(`privacy.risk.${risk}`)}</li>
          ))}
        </ul>
      </div>
      <p>{t('privacy.notEncrypted')}</p>
      <p>{t('privacy.backupAdvice')}</p>
      <div className="grid gap-1">
        <h3 className="font-semibold">{t('privacy.persistence.title')}</h3>
        <p data-testid="settings-persistence-status">
          {persistence ? t(`privacy.persistence.${persistence}`) : t('app.loading')}
        </p>
      </div>
      <div>
        <Button
          ref={resetButtonRef}
          variant="destructive"
          data-testid="privacy-reset-button"
          onClick={() => setResetOpen(true)}
        >
          {t('privacy.reset.open')}
        </Button>
      </div>
      <ResetDataDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        returnFocusRef={resetButtonRef}
      />
    </section>
  );
}
