import * as React from 'react';
import type { IsoDate } from '@resiva/domain';
import { AppContext } from '../app/AppContext';

/** 页面可见时的轮询间隔（performance-design 7）：60 秒。 */
export const TODAY_POLL_INTERVAL_MS = 60_000;

function pageVisible(): boolean {
  return document.visibilityState !== 'hidden';
}

/**
 * 设备当地的"今天"，建立在注入的 `today()` 上（NFR13.4）。
 * 重新读取的时机：页面重新可见、窗口获得焦点、`pageshow`，以及页面可见期间每 60 秒一次，
 * 所以应用开着过了午夜、睡眠唤醒或夏令时变化之后，日期都会更新。
 * 不依赖"到下一个午夜"的定时器。卸载时清除全部监听和计时器。
 *
 * `source` 缺省时取 `useApp().today`（经 `AppContext`）；没有 AppContext 时必须传入。
 */
export function useToday(source?: () => IsoDate): IsoDate {
  const app = React.useContext(AppContext);
  const read = source ?? app?.today;
  if (!read) throw new Error('APP_CONTEXT_MISSING');

  const readRef = React.useRef(read);
  React.useEffect(() => {
    readRef.current = read;
  }, [read]);

  const [today, setToday] = React.useState<IsoDate>(() => read());

  React.useEffect(() => {
    const check = () => {
      const next = readRef.current();
      setToday((current) => (current === next ? current : next));
    };

    let timer: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (timer === null) timer = setInterval(check, TODAY_POLL_INTERVAL_MS);
    };
    const stopPolling = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    const onVisibilityChange = () => {
      if (pageVisible()) {
        check();
        startPolling();
      } else {
        stopPolling();
      }
    };

    if (pageVisible()) startPolling();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    // 挂载和订阅之间的日期变化也要赶上。
    check();

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', check);
      window.removeEventListener('pageshow', check);
    };
  }, []);

  return today;
}
