import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Trash2 } from 'lucide-react';
import type { Result } from '@resiva/domain';
import { formatPeriod } from '@resiva/i18n';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@resiva/ui';
import { runSave } from '../../lib/save';
import { useLanguage } from '../../lib/useLanguage';

/** 身份、例外、排除期、证件几个分组共用的小零件：区间文字、编辑和删除按钮、两种对话框。 */

/** 生成"{类型}，{起} 起，至今"或"{类型}，{起} 至 {止}"（两种语言各一套模板）。 */
export function usePeriodText() {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    label: string,
    from: string,
    to: string | null,
    openKey: 'openUntilNow' | 'openOngoing' = 'openUntilNow',
  ) => formatPeriod(t, language, label, from, to, openKey);
}

export function RowActions({
  testPrefix,
  editLabel,
  deleteLabel,
  onEdit,
  onDelete,
}: {
  testPrefix: string;
  editLabel: string;
  deleteLabel: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex shrink-0 gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label={editLabel}
        data-testid={`${testPrefix}-edit-button`}
        onClick={onEdit}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={deleteLabel}
        data-testid={`${testPrefix}-delete-button`}
        onClick={onDelete}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  );
}

/** 表单对话框：打开时才建立表单，关闭后焦点回到触发按钮（Radix）。 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  testId,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  testId: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('common.close')} data-testid={testId}>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {open ? children : null}
      </DialogContent>
    </Dialog>
  );
}

/** 保存和取消按钮。 */
export function FormButtons({ testPrefix }: { testPrefix: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-end gap-2">
      <DialogClose asChild>
        <Button variant="outline" data-testid={`${testPrefix}-cancel-button`}>
          {t('common.cancel')}
        </Button>
      </DialogClose>
      <Button type="submit" data-testid={`${testPrefix}-save-button`}>
        {t('common.save')}
      </Button>
    </div>
  );
}

/** 删除一条记录前的确认框（身份、例外、排除期、证件共用）。 */
export function DeleteRecordDialog({
  open,
  title,
  body,
  testPrefix,
  onConfirm,
  onClose,
  onCloseAutoFocus,
}: {
  open: boolean;
  title: string;
  body: string;
  testPrefix: string;
  onConfirm: () => Promise<Result<void>>;
  onClose: () => void;
  /** 可选：关闭后把焦点交给调用方（例如申请分组的状态行），而不是回到触发按钮。 */
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = React.useState(false);
  async function confirm() {
    const outcome = await runSave(onConfirm);
    if (outcome.kind === 'ok') {
      setFailed(false);
      onClose();
    } else {
      setFailed(true);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setFailed(false);
          onClose();
        }
      }}
    >
      <DialogContent
        closeLabel={t('common.close')}
        data-testid={`${testPrefix}-delete-dialog`}
        {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})}
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{body}</DialogDescription>
        {failed ? (
          <p role="alert" className="text-destructive">
            {t('errors.saveFailed')}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline" data-testid={`${testPrefix}-delete-cancel-button`}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            data-testid={`${testPrefix}-delete-confirm-button`}
            onClick={confirm}
          >
            {t('common.delete')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
