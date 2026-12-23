import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';
import { Button } from '@resiva/ui';

/** 本地数据库打不开时的整页提示（functional-spec WF7）。数据不会被删除。 */
export function StorageErrorPage({
  versionChange = false,
  onRetry,
}: {
  versionChange?: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <main
      id="main"
      className="mx-auto grid max-w-lg gap-4 p-6"
      role="alert"
      data-testid="storage-error-page"
    >
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
        {t('storageError.title')}
      </h1>
      <p>{versionChange ? t('storageError.versionChange') : t('storageError.body')}</p>
      <Button
        className="justify-self-start"
        data-testid="storage-error-retry-button"
        onClick={versionChange ? () => window.location.reload() : onRetry}
      >
        {versionChange ? t('errors.refresh') : t('storageError.retry')}
      </Button>
    </main>
  );
}
