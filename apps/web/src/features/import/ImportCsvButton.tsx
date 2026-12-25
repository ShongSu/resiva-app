import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import { Button } from '@resiva/ui';

// 导入对话框第一次点击按钮时才加载（U8 Step 6，首屏体积）。
const ImportCsvDialog = React.lazy(() =>
  import('./ImportCsvDialog').then((module) => ({ default: module.ImportCsvDialog })),
);

/** "实际"标签上的"导入 CSV"按钮：打开导入对话框，关闭后焦点回到这个按钮。 */
export function ImportCsvButton() {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(false);
  // 打开过一次之后保持挂载，关闭动画和焦点回到按钮都由对话框自己处理。
  const [requested, setRequested] = React.useState(false);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={buttonRef}
        variant="outline"
        data-testid="trips-import-button"
        onClick={() => {
          setRequested(true);
          setOpen(true);
        }}
      >
        <Upload aria-hidden="true" />
        {t('import.button')}
      </Button>
      {requested ? (
        <React.Suspense fallback={null}>
          <ImportCsvDialog open={open} onOpenChange={setOpen} returnFocusRef={buttonRef} />
        </React.Suspense>
      ) : null}
    </>
  );
}
