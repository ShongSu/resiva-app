import { useSyncExternalStore } from 'react';

/** 没有 matchMedia 的环境（例如部分测试环境）按桌面布局处理。 */
const hasMatchMedia = () => typeof window.matchMedia === 'function';

/** 订阅媒体查询；首次渲染就同步读取当前结果，避免先画手机再换成桌面。 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (!hasMatchMedia()) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => (hasMatchMedia() ? window.matchMedia(query).matches : true),
    () => true,
  );
}

/** 应用外壳：达到或超过 1024 px 用侧栏导航。 */
export const DESKTOP_QUERY = '(min-width: 1024px)';

/** 出行列表：达到或超过 768 px 用表格，否则用卡片（WF4 第 2 步）。 */
export const TABLE_QUERY = '(min-width: 768px)';
