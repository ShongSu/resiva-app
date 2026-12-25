import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';

/**
 * 每页都要有的免责声明和"未完成"标记（AC6.2.2、AC6.3.1）。固定文案键 `reports.disclaimer`、
 * `reports.incomplete`。"未完成"用醒目边框、图标和文字，不只靠颜色。
 */
export function ReportDisclaimer({
  incomplete,
  testId,
  withCommon = false,
}: {
  incomplete: boolean;
  testId: string;
  /** 打印每页的页眉页脚在 `reports.disclaimer` 前多一句 `common.disclaimer`（FR21.1）。 */
  withCommon?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid min-w-0 gap-2 py-2" data-testid={testId}>
      {withCommon ? (
        <p className="break-words text-sm" data-testid={`${testId}-common`}>
          {t('common.disclaimer')}
        </p>
      ) : null}
      <p className="break-words text-sm" data-testid={`${testId}-text`}>
        {t('reports.disclaimer')}
      </p>
      {incomplete ? (
        <p
          className="flex min-w-0 items-center gap-2 break-words rounded-md border-2 border-foreground px-3 py-2 text-base font-bold"
          data-testid={`${testId}-incomplete`}
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          {t('reports.incomplete')}
        </p>
      ) : null}
    </div>
  );
}
