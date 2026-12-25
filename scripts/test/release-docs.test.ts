import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findSensitive } from '../lib/sensitivePatterns.mjs';

const ROOT = join(__dirname, '..', '..');

const find = findSensitive as (text: string) => Array<{ line: number; name: string }>;

/** 递归列出目录下的全部文件；目录不存在时返回空列表。 */
function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) result.push(...listFiles(full));
    else result.push(full);
  }
  return result;
}

describe('敏感模式本身', () => {
  it.each([
    '@axe-core/playwright',
    'playwright@1.66.1',
    'npm install @types/node',
    '运行 node scripts/scan-repo.mjs',
  ])('不命中: %s', (text) => {
    expect(find(text)).toEqual([]);
  });

  it.each([
    ['联系 someone@example.com 即可', '邮箱'],
    ['密钥在 ~/.ssh 下', 'SSH 目录'],
    ['文件 id_ed25519', 'ed25519 密钥文件名'],
    ['文件 id_rsa.pub', 'rsa 密钥文件名'],
    ['路径 /Users/x/project', 'macOS 用户目录'],
    ['路径 /home/x/project', 'Linux 用户目录'],
    ['路径 C:\\Users\\x\\project', 'Windows 用户目录'],
    ['-----BEGIN OPENSSH PRIVATE KEY-----', '私钥头'],
  ])('命中: %s', (text, name) => {
    expect(find(text).map((hit) => hit.name)).toContain(name);
  });

  it('给出行号', () => {
    expect(find('干净\n/Users/x')).toEqual([{ line: 2, name: 'macOS 用户目录' }]);
  });
});

describe('发布文档不写敏感信息（NFR12.10）', () => {
  // docs/release/ 可能还不存在或为空；这时只扫描已有的文件。
  const files = [
    ...listFiles(join(ROOT, 'docs', 'release')),
    ...listFiles(join(ROOT, 'docs', 'rules')),
  ];

  it('扫描 docs/rules/ 下至少一个文件', () => {
    expect(files.some((file) => relative(ROOT, file).startsWith(join('docs', 'rules')))).toBe(true);
  });

  it('docs/release/ 和 docs/rules/ 下的文件没有命中', () => {
    const problems: string[] = [];
    for (const file of files) {
      for (const hit of find(readFileSync(file, 'utf8'))) {
        problems.push(`${relative(ROOT, file)}:${hit.line} ${hit.name}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
