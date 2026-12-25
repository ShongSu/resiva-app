import * as React from 'react';

/** Chromium 系浏览器的安装提示事件（不在 lib.dom 里）。 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export type InstallHelp = 'iosSafari' | 'firefoxDesktop' | 'otherBrowser';

/** 只读 `navigator.userAgent`，不发请求；用来选哪一段文字说明。 */
export function installHelpFor(userAgent: string): InstallHelp {
  const ios = /iPad|iPhone|iPod/.test(userAgent);
  if (ios) {
    const otherEngine = /CriOS|FxiOS|EdgiOS|OPiOS/.test(userAgent);
    return otherEngine ? 'otherBrowser' : 'iosSafari';
  }
  if (/Firefox\//.test(userAgent) && !/Android|Mobile|Tablet/.test(userAgent)) {
    return 'firefoxDesktop';
  }
  return 'otherBrowser';
}

function isStandalone(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(display-mode: standalone)').matches;
}

export interface InstallPromptState {
  /** 浏览器给出了安装提示事件，可以显示安装按钮。 */
  readonly canPrompt: boolean;
  readonly installed: boolean;
  readonly help: InstallHelp;
  readonly install: () => Promise<void>;
}

/**
 * 安装状态（US8.2）：监听 `beforeinstallprompt`（`preventDefault` 后保存事件）和 `appinstalled`；
 * `display-mode: standalone` 时视为已安装。不发任何网络请求。
 */
export function useInstallPrompt(): InstallPromptState {
  const [event, setEvent] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = React.useState<boolean>(() => isStandalone());

  React.useEffect(() => {
    const onPrompt = (raw: Event) => {
      raw.preventDefault();
      setEvent(raw as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setEvent(null);
      setInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = React.useCallback(async () => {
    if (!event) return;
    try {
      await event.prompt();
    } finally {
      // 提示事件只能用一次。
      setEvent(null);
    }
  }, [event]);

  const help = React.useMemo(
    () => installHelpFor(typeof navigator === 'undefined' ? '' : navigator.userAgent),
    [],
  );

  return { canPrompt: event !== null && !installed, installed, help, install };
}
