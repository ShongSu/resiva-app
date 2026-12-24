import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import { Button } from '@resiva/ui';
import { ImportCsvDialog } from './ImportCsvDialog';

/** "实际"标签上的"导入 CSV"按钮：打开导入对话框，关闭后焦点回到这个按钮。 */
export function ImportCsvButton() {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(false);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={buttonRef}
        variant="outline"
        data-testid="trips-import-button"
        onClick={() => setOpen(true)}
      >
        <Upload aria-hidden="true" />
        {t('import.button')}
      </Button>
      <ImportCsvDialog open={open} onOpenChange={setOpen} returnFocusRef={buttonRef} />
    </>
  );
}
