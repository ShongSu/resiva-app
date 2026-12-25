import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../test/appHarness';
import { settle } from '../test/backupHelpers';

/**
 * 文案完整性（NFR11.10、FR21.2）：两种语言下渲染各主要页面，
 * 不能出现文案键原样（如 `settings.title`），中文界面没有英文导航词，英文界面没有中文字符。
 * 测试数据只用英文虚构名。
 */
const KEY_SHAPE = /^[a-z]+(\.[a-zA-Z0-9]+)+$/;
const PAGES = ['/', '/family', '/family/new', '/trips', '/reports', '/settings'] as const;
const CJK = /[\u3400-\u9fff]/;
const LATIN = /[A-Za-z]/;

async function seeded(language?: 'zh-Hans') {
  const services = await createTestServices();
  await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    prStartDate: '2020-01-01',
    coverage: true,
    trips: [['2026-03-01', '2026-03-10']],
  });
  if (language) await services.settings.update({ language });
  return services;
}

/** 渲染一个页面，等它稳定，返回页面里所有末级元素的文字（链接和语言按钮不算）。 */
async function leafTexts(language: 'zh-Hans' | undefined, path: string) {
  const services = await seeded(language);
  const view = renderApp(services, { path });
  await screen.findByRole('heading', { level: 1 });
  await settle(10);
  const texts: string[] = [];
  for (const element of view.container.querySelectorAll('*')) {
    if (element.children.length > 0) continue;
    if (element.closest('a, [data-testid^="settings-language-"]')) continue;
    const text = (element.textContent ?? '').trim();
    if (text) texts.push(text);
  }
  const nav = [...document.querySelectorAll('nav a')].map((a) => a.textContent ?? '');
  const headings = [...document.querySelectorAll('h1, h2')].map((h) => h.textContent ?? '');
  view.unmount();
  return { texts, nav, headings };
}

describe('i18n completeness', () => {
  it('shows no raw message keys in the English interface', async () => {
    for (const path of PAGES) {
      const { texts } = await leafTexts(undefined, path);
      expect(texts.length, path).toBeGreaterThan(0);
      expect(
        texts.filter((text) => KEY_SHAPE.test(text)),
        path,
      ).toEqual([]);
    }
  }, 60_000);

  it('shows no raw message keys in the Chinese interface', async () => {
    for (const path of PAGES) {
      const { texts } = await leafTexts('zh-Hans', path);
      expect(texts.length, path).toBeGreaterThan(0);
      expect(
        texts.filter((text) => KEY_SHAPE.test(text)),
        path,
      ).toEqual([]);
    }
  }, 60_000);

  it('has no English navigation words or headings in the Chinese interface', async () => {
    for (const path of PAGES) {
      const { nav, headings } = await leafTexts('zh-Hans', path);
      expect(nav.length, path).toBeGreaterThan(0);
      for (const text of [...nav, ...headings]) {
        // 人员昵称是用户输入，缩写 PR、文件格式名 CSV 和产品名 Resiva 是中文界面里本来就用的词。
        const words = text.replace('Test Mom', '').replace(/\b(PR|CSV|Resiva)\b/g, '');
        expect(LATIN.test(words), `${path}: ${text}`).toBe(false);
      }
    }
  }, 60_000);

  it('has no Chinese characters in the English interface', async () => {
    for (const path of PAGES) {
      const { texts } = await leafTexts(undefined, path);
      expect(
        texts.filter((text) => CJK.test(text)),
        path,
      ).toEqual([]);
    }
  }, 60_000);
});
