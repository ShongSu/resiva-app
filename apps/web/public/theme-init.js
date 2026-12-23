// 在样式表之前同步执行，避免深色主题第一帧闪白（代码生成计划"审阅留下的做法"）。
// localStorage 只存主题值（security-design 6）；IndexedDB 中的设置是唯一的权威值。
(function () {
  function readStoredTheme() {
    try {
      return window.localStorage.getItem('resiva-theme');
    } catch {
      return null;
    }
  }
  var theme = readStoredTheme();
  var isDark =
    theme === 'dark' ||
    (theme !== 'light' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.add(isDark ? 'dark' : 'light');
})();
