import { ExternalLink } from 'lucide-react';
import { isOfficialUrl } from '@resiva/domain';

/**
 * 官方链接：只渲染白名单里的地址（security-design 6），新窗口打开且不带来源信息。
 * 全项目唯一允许直接写 `target="_blank"` 的文件（eslint.config.js 里有例外）。
 */
export function OfficialLink({
  url,
  label,
  testId,
}: {
  url: string | undefined;
  label: string;
  testId: string;
}) {
  if (!url || !isOfficialUrl(url)) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      className="inline-flex min-h-11 min-w-0 items-center gap-1 break-words py-2 text-sm underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
    </a>
  );
}
