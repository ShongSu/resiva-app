/**
 * 敏感信息模式（NFR12.10、NFR2.23）。
 * 全仓扫描（`scripts/scan-repo.mjs`）和发布文档测试（`scripts/test/release-docs.test.ts`）共用这一份。
 * 模式的字面量只写在这里；发布文档里不写它们。
 */

/** @type {ReadonlyArray<{ name: string, pattern: RegExp }>} */
export const SENSITIVE_PATTERNS = [
  { name: '邮箱', pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/ },
  { name: 'SSH 目录', pattern: /~\/\.ssh/ },
  { name: 'ed25519 密钥文件名', pattern: /id_ed25519/ },
  { name: 'rsa 密钥文件名', pattern: /id_rsa/ },
  { name: 'macOS 用户目录', pattern: /\/Users\// },
  { name: 'Linux 用户目录', pattern: /\/home\// },
  { name: 'Windows 用户目录', pattern: /C:\\Users\\/ },
  { name: '私钥头', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

/**
 * 逐行查找命中。
 * @param {string} text
 * @returns {Array<{ line: number, name: string }>}
 */
export function findSensitive(text) {
  /** @type {Array<{ line: number, name: string }>} */
  const hits = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((content, index) => {
    for (const { name, pattern } of SENSITIVE_PATTERNS) {
      if (pattern.test(content)) hits.push({ line: index + 1, name });
    }
  });
  return hits;
}
