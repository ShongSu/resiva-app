import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 发布前的文案检查（U8，NFR13.8、NFR11.10；security-design 第 2 节）。
 * 覆盖全部文案键，不按单元分范围。
 * zh-Hans 是按需加载的，所以两份 JSON 都直接用 node:fs 读取，不经过 i18n 运行时。
 */

function readResource(file: string): unknown {
  return JSON.parse(readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'));
}

function flatten(value: unknown, prefix = ''): Map<string, string> {
  const entries = new Map<string, string>();
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (child !== null && typeof child === 'object') {
        flatten(child, path).forEach((leaf, leafPath) => entries.set(leafPath, leaf));
      } else {
        entries.set(path, String(child));
      }
    }
  }
  return entries;
}

const en = flatten(readResource('en-CA.json'));
const zh = flatten(readResource('zh-Hans.json'));

/** 官方资料名称只允许出现在这些键里；其他键里出现仍然报错。 */
const OFFICIAL_NAME_SCOPE = /^(settings\.ruleSources|reports)\./;

/**
 * 白名单：从文字里去掉这些片段之后再检查禁用词。每一项写明来源和理由。
 * 只有两类，没有别的例外。
 */
const ALLOWED_PHRASES: ReadonlyArray<{
  phrase: string;
  /** 允许出现的键；省略表示 OFFICIAL_NAME_SCOPE。 */
  scope?: RegExp;
  reason: string;
}> = [
  // 类别一：reports.disclaimer 全文（U6 报告的免责句，含 IRCC）。
  {
    phrase: 'This is not an IRCC official form and is not legal advice.',
    scope: /^reports\.disclaimer$/,
    reason: 'U6 report disclaimer (en-CA), whole sentence',
  },
  {
    phrase: '本报告不是 IRCC 官方表格，也不是法律意见。',
    scope: /^reports\.disclaimer$/,
    reason: 'U6 report disclaimer (zh-Hans), whole sentence',
  },
  // 类别二：官方资料名称，只在 settings.ruleSources.* 和 reports.* 里。
  { phrase: 'Immigration, Refugees and Citizenship Canada', reason: 'official body name (en)' },
  { phrase: '移民、难民和公民部', reason: 'official body name (zh)' },
  { phrase: 'IRCC', reason: 'official body abbreviation' },
  { phrase: 'IMM 5444', reason: 'official form number' },
  { phrase: 'CIT 0407', reason: 'official form number' },
  { phrase: '5445', reason: 'official guide number' },
];

function stripAllowed(key: string, text: string): string {
  let result = text;
  for (const { phrase, scope, reason } of ALLOWED_PHRASES) {
    expect(reason.length, phrase).toBeGreaterThan(0);
    if ((scope ?? OFFICIAL_NAME_SCOPE).test(key)) result = result.split(phrase).join('');
  }
  return result;
}

const EN_FORBIDDEN: ReadonlyArray<[string, RegExp]> = [
  ['eligible', /\beligible\b/i],
  ['qualified', /\bqualified\b/i],
  ['guaranteed', /\bguaranteed\b/i],
  ['guarantee', /\bguarantee\b/i],
  ['officially', /\bofficially\b/i],
  ['official app', /\bofficial app\b/i],
  ['government app', /\bgovernment app\b/i],
  ['IRCC', /\bIRCC\b/],
];
const ZH_FORBIDDEN = ['合格', '官方认证', '官方应用', '保证', 'IRCC'];

describe('release wording: every key in both languages (NFR13.8)', () => {
  it('reads both resource files in full and they have the same keys apart from plural suffixes', () => {
    expect(en.size).toBeGreaterThan(900);
    expect(zh.size).toBeGreaterThan(900);
    const base = (keys: Iterable<string>) =>
      [
        ...new Set([...keys].map((key) => key.replace(/_(zero|one|two|few|many|other)$/, ''))),
      ].sort();
    expect(base(zh.keys())).toEqual(base(en.keys()));
  });

  it('keeps the Chinese text free of 合格, 官方认证, 官方应用, 保证 and IRCC outside the whitelist', () => {
    const problems: string[] = [];
    for (const [key, text] of zh) {
      const rest = stripAllowed(key, text);
      for (const word of ZH_FORBIDDEN) {
        if (rest.includes(word)) problems.push(`${key}: ${word}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('keeps the English text free of eligible, qualified, guarantee(d), officially, official app, government app and IRCC outside the whitelist', () => {
    const problems: string[] = [];
    for (const [key, text] of en) {
      const rest = stripAllowed(key, text);
      for (const [name, pattern] of EN_FORBIDDEN) {
        if (pattern.test(rest)) problems.push(`${key}: ${name}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('allows official names only in settings.ruleSources.* and reports.* keys', () => {
    const names = ALLOWED_PHRASES.filter((entry) => entry.scope === undefined).map(
      (entry) => entry.phrase,
    );
    const outside: string[] = [];
    for (const resource of [en, zh]) {
      for (const [key, text] of resource) {
        if (OFFICIAL_NAME_SCOPE.test(key)) continue;
        for (const name of names) {
          if (text.includes(name)) outside.push(`${key}: ${name}`);
        }
      }
    }
    expect(outside).toEqual([]);
  });

  it('has the disclaimer whole sentence in one key, with the required Chinese text and no forbidden words', () => {
    expect(zh.get('common.disclaimer')).toBe(
      'Resiva 是独立的规划工具，不是政府服务，也不提供法律意见；结果仅供参考。',
    );
    expect(en.get('common.disclaimer')).toBe(
      'Resiva is an independent planning tool. It is not a government service and does not give legal advice. Results are for reference only.',
    );
    // 引导页不再有自己的免责键。
    expect(zh.has('onboarding.privacy.disclaimer')).toBe(false);
    expect(en.has('onboarding.privacy.disclaimer')).toBe(false);
    // 免责整句本身不需要白名单。
    for (const word of ZH_FORBIDDEN) expect(zh.get('common.disclaimer')).not.toContain(word);
    for (const [, pattern] of EN_FORBIDDEN)
      expect(en.get('common.disclaimer')).not.toMatch(pattern);
  });

  it('has the rewritten planner.notGuaranteed without 保证 or guarantee', () => {
    expect(zh.get('planner.notGuaranteed')).toBe(
      '这些结果只用于规划，不能说明出行一定安全，也不是官方结论。',
    );
    expect(en.get('planner.notGuaranteed')).toBe(
      'These results are for planning only. They do not mean a trip is safe, and they are not an official decision.',
    );
  });

  it('has the new settings sections in both languages, including the backup privacy sentence', () => {
    for (const section of ['ruleSources', 'install', 'about']) {
      const prefix = `settings.${section}.`;
      expect(
        [...zh.keys()].filter((key) => key.startsWith(prefix)).length,
        section,
      ).toBeGreaterThan(3);
      expect([...en.keys()].filter((key) => key.startsWith(prefix)).length, section).toBe(
        [...zh.keys()].filter((key) => key.startsWith(prefix)).length,
      );
    }
    expect(zh.get('settings.about.privacyBackup')).toBe(
      '备份文件包含全部记录，请当作敏感文件保管。',
    );
    expect(zh.get('settings.install.worksWithoutInstall')).toBe('不安装也能正常使用。');
  });
});
