import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { loadLanguage } from '@resiva/i18n';

// createI18n('zh-Hans') 是同步的，先加载中文词表。
await loadLanguage('zh-Hans');

afterEach(() => {
  cleanup();
});
