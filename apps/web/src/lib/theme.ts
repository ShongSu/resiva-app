import type { Theme } from '@resiva/domain';

/**
 * 主题同步（代码生成计划"审阅留下的做法"）：IndexedDB 中的设置是唯一的权威值；
 * localStorage 只缓存主题值，供 public/theme-init.js 在第一帧之前读取。
 */
export const THEME_STORAGE_KEY = 'resiva-theme';

function prefersDark(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark());
  root.classList.toggle('dark', isDark);
  root.classList.toggle('light', !isDark);
}

export function readCachedTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeCachedTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // localStorage 不可用时只影响第一帧，主题仍以 IndexedDB 为准。
  }
}

/** 启动时读到设置后调用：两者不同时以 IndexedDB 为准并改写 localStorage。 */
export function syncThemeFromSettings(theme: Theme): void {
  if (readCachedTheme() !== theme) {
    writeCachedTheme(theme);
  }
  applyTheme(theme);
}

/** 跟随系统时，系统切换深浅色后立即更新。返回取消监听的函数。 */
export function watchSystemTheme(theme: Theme): () => void {
  if (theme !== 'system' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = () => applyTheme('system');
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}
