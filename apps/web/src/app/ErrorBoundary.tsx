import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@resiva/ui';
import { logErrorCode } from '../lib/logErrorCode';

/** 按路由懒加载的文件下载失败（例如新版本已替换旧文件），兜底提示刷新（代码生成计划"审阅留下的做法"）。 */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === 'ChunkLoadError' ||
    /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(
      error.message,
    )
  );
}

function PageErrorFallback() {
  const { t } = useTranslation();
  return (
    <div role="alert" className="grid gap-3 p-4" data-testid="error-boundary-fallback">
      <p>{t('errors.pageLoadFailed')}</p>
      <Button
        className="justify-self-start"
        data-testid="error-boundary-refresh-button"
        onClick={() => window.location.reload()}
      >
        {t('errors.refresh')}
      </Button>
    </div>
  );
}

interface ErrorBoundaryProps {
  readonly children: React.ReactNode;
  /** 缺省显示"页面加载失败，请刷新页面"。 */
  readonly fallback?: React.ReactNode;
}

/** 包住结果卡片和每个路由；只输出错误代码，不输出个人数据（security-design 7）。 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    logErrorCode(isChunkLoadError(error) ? 'CHUNK_LOAD_FAILED' : 'RENDER_ERROR');
  }

  override render(): React.ReactNode {
    if (this.state.failed) return this.props.fallback ?? <PageErrorFallback />;
    return this.props.children;
  }
}
