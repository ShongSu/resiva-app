import type { Plugin } from 'vite';

/**
 * 内容安全策略（security-design 1）：按构建模式生成 meta 标签，插到 `<head>` 的第一个位置。
 * 源码 index.html 里不手写这个标签。
 */
export type CspMode = 'production' | 'development';

const DIRECTIVES: ReadonlyArray<[name: string, production: string, development: string]> = [
  ['default-src', "'self'", "'self'"],
  ['script-src', "'self'", "'self' 'unsafe-inline'"],
  ['style-src', "'self' 'unsafe-inline'", "'self' 'unsafe-inline'"],
  ['connect-src', "'self'", "'self' ws://localhost:* ws://127.0.0.1:*"],
  ['img-src', "'self' data:", "'self' data:"],
  ['font-src', "'self'", "'self'"],
  ['worker-src', "'self'", "'self'"],
  ['manifest-src', "'self'", "'self'"],
  ['object-src', "'none'", "'none'"],
  ['base-uri', "'self'", "'self'"],
  ['form-action', "'self'", "'self'"],
];

export function buildCsp(mode: CspMode): string {
  return DIRECTIVES.map(
    ([name, production, development]) =>
      `${name} ${mode === 'production' ? production : development}`,
  ).join('; ');
}

export function cspMetaTag(mode: CspMode): string {
  return `<meta http-equiv="Content-Security-Policy" content="${buildCsp(mode)}" />`;
}

/** 把 CSP 标签插到 `<head>` 之后的第一个位置；放在最后执行，其他插件的注入都排在它后面。 */
export function insertCspMeta(html: string, mode: CspMode): string {
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (!head) {
    throw new Error('CSP_HEAD_MISSING');
  }
  const insertAt = head.index + head[0].length;
  return `${html.slice(0, insertAt)}\n    ${cspMetaTag(mode)}${html.slice(insertAt)}`;
}

export function cspPlugin(): Plugin {
  let mode: CspMode = 'production';
  return {
    name: 'resiva-csp',
    configResolved(config) {
      mode = config.command === 'serve' ? 'development' : 'production';
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html) => insertCspMeta(html, mode),
    },
  };
}
