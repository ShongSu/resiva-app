import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { loadLanguage } from '@resiva/i18n';

// 应用启动时只带英文词表；测试里的 createI18n('zh-Hans') 是同步的，所以先把中文词表加载好。
await loadLanguage('zh-Hans');

// jsdom 没有 ResizeObserver，Radix Checkbox 要用它量尺寸；测试里不需要真实尺寸。
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

afterEach(() => {
  cleanup();
  // 主题和语言写在 <html> 和 localStorage 上，每个测试后复原。
  document.documentElement.className = '';
  document.documentElement.lang = '';
  window.localStorage.clear();
});
