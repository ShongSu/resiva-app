import { describe, expect, it } from 'vitest';
import { LANGUAGE_NAMES, createI18n, loadLanguage, switchLanguage } from '../src';
import zhHans from '../src/zh-Hans.json';

/** 中文词表按需加载（U8 Step 6，首屏体积）。 */
describe('i18n: lazy second language', () => {
  it('loads a language once and is safe to call again', async () => {
    await loadLanguage('zh-Hans');
    await loadLanguage('zh-Hans');
    await loadLanguage('en-CA');
    expect(createI18n('zh-Hans').t('nav.overview')).toBe(zhHans.nav.overview);
  });

  it('switches an English instance to Chinese and back', async () => {
    const instance = createI18n('en-CA');
    await switchLanguage(instance, 'zh-Hans');
    expect(instance.language).toBe('zh-Hans');
    expect(instance.t('nav.overview')).toBe(zhHans.nav.overview);
    await switchLanguage(instance, 'en-CA');
    expect(instance.t('nav.overview')).toBe('Overview');
  });

  it('adds the bundle to an instance that was created before it was loaded', async () => {
    const instance = createI18n('en-CA');
    instance.removeResourceBundle('zh-Hans', 'translation');
    expect(instance.hasResourceBundle('zh-Hans', 'translation')).toBe(false);
    await switchLanguage(instance, 'zh-Hans');
    expect(instance.hasResourceBundle('zh-Hans', 'translation')).toBe(true);
    expect(instance.t('nav.overview')).toBe(zhHans.nav.overview);
  });

  it('keeps the language names in step with the bundles', () => {
    expect(LANGUAGE_NAMES['en-CA']).toBe('English');
    expect(LANGUAGE_NAMES['zh-Hans']).toBe(zhHans.app.languageName);
  });
});
