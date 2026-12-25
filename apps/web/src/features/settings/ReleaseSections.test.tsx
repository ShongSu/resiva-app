/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { isOfficialUrl, listRuleDefinitions } from '@resiva/domain';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import { seriousViolations } from '../../test/backupHelpers';
import licenses from './about/licenses.generated.json';
import { installHelpFor } from './useInstallPrompt';

/**
 * 设置里的"规则来源""安装""关于"三节（US8.2、US8.4，AC8.2.1、AC8.2.2、AC8.4.1、AC8.4.2）。
 * 只用虚构人物；浏览器判断用替换 `navigator.userAgent` 和 `matchMedia` 来模拟。
 */
const DISCLAIMER =
  'Resiva is an independent planning tool. It is not a government service and does not give legal advice. Results are for reference only.';
const DISCLAIMER_ZH = 'Resiva 是独立的规划工具，不是政府服务，也不提供法律意见；结果仅供参考。';
const KEY_SHAPE = /^[a-z]+(\.[a-zA-Z0-9]+)+$/;

const IOS_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const IOS_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1';
const FIREFOX_DESKTOP =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0';
const FIREFOX_ANDROID = 'Mozilla/5.0 (Android 14; Mobile; rv:121.0) Gecko/121.0 Firefox/121.0';
const CHROME_DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubUserAgent(userAgent: string) {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
}

function stubStandalone(standalone: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: standalone && query === '(display-mode: standalone)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  );
}

/** 构造一个带 `prompt` 和 `userChoice` 的 `beforeinstallprompt` 事件。 */
function promptEvent() {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  const prompt = vi.fn(async () => undefined);
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  return { event, prompt };
}

async function openSettings(language?: 'zh-Hans') {
  const services = await createTestServices();
  await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
  if (language) await services.settings.update({ language });
  const view = renderApp(services, { path: '/settings' });
  await screen.findByTestId('settings-page');
  return view;
}

describe('RuleSourcesSection', () => {
  it('lists both rules with version, checked date and the pending edge-rule status', async () => {
    await openSettings();
    const section = await screen.findByTestId('rule-sources-section');
    const definitions = listRuleDefinitions();
    expect(definitions).toHaveLength(2);
    for (const definition of definitions) {
      const item = within(section).getByTestId(`rule-source-${definition.ruleId}`);
      expect(within(item).getByTestId('rule-source-version')).toHaveTextContent(
        `Version ${definition.version}`,
      );
      expect(within(item).getByTestId('rule-source-reviewed-on')).toHaveTextContent(/^Checked on /);
      expect(within(item).getByTestId('rule-source-boundary')).toHaveTextContent(
        'Edge rules not yet checked',
      );
    }
  });

  it('shows every source link with rel, on the whitelist, with the checked date beside it', async () => {
    await openSettings();
    const section = await screen.findByTestId('rule-sources-section');
    for (const definition of listRuleDefinitions()) {
      const item = within(section).getByTestId(`rule-source-${definition.ruleId}`);
      definition.sourceLinks.forEach((url, index) => {
        expect(isOfficialUrl(url), url).toBe(true);
        const link = within(item).getByTestId(`rule-source-${definition.ruleId}-link-${index}`);
        expect(link).toHaveAttribute('href', url);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        expect(link.parentElement).toHaveTextContent(/Checked on [A-Z][a-z]{2} \d{1,2}, \d{4}/);
      });
    }
  });
});

describe('InstallSection', () => {
  it('shows the install button after beforeinstallprompt and calls prompt on click', async () => {
    stubStandalone(false);
    stubUserAgent(CHROME_DESKTOP);
    const { user } = await openSettings();
    expect(screen.queryByTestId('install-button')).not.toBeInTheDocument();
    const { event, prompt } = promptEvent();
    act(() => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    await user.click(await screen.findByTestId('install-button'));
    expect(prompt).toHaveBeenCalledTimes(1);
    // 提示事件只能用一次：用过之后回到文字说明。
    await waitFor(() => expect(screen.queryByTestId('install-button')).not.toBeInTheDocument());
    expect(screen.getByTestId('install-help')).toBeInTheDocument();
  });

  it('shows Installed after appinstalled and hides the button', async () => {
    stubStandalone(false);
    stubUserAgent(CHROME_DESKTOP);
    await openSettings();
    act(() => {
      window.dispatchEvent(promptEvent().event);
    });
    expect(await screen.findByTestId('install-button')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(await screen.findByTestId('install-installed')).toHaveTextContent(
      'Resiva is installed on this device.',
    );
    expect(screen.queryByTestId('install-button')).not.toBeInTheDocument();
  });

  it('treats display-mode standalone as installed', async () => {
    stubStandalone(true);
    await openSettings();
    expect(await screen.findByTestId('install-installed')).toBeInTheDocument();
  });

  it.each([
    [IOS_SAFARI, 'iosSafari', 'Safari, tap the Share button'],
    [FIREFOX_DESKTOP, 'firefoxDesktop', 'Firefox on a computer can’t install web apps'],
    [CHROME_DESKTOP, 'otherBrowser', 'Install app or Add to Home Screen'],
  ])('shows the matching text help for %#', async (userAgent, help, text) => {
    stubStandalone(false);
    stubUserAgent(userAgent);
    await openSettings();
    const element = await screen.findByTestId('install-help');
    expect(element).toHaveAttribute('data-help', help);
    expect(element).toHaveTextContent(text);
    expect(screen.queryByTestId('install-button')).not.toBeInTheDocument();
    expect(screen.getByTestId('install-works-without')).toHaveTextContent(
      'Resiva works normally without installing.',
    );
  });

  it('picks the help from the user agent', () => {
    expect(installHelpFor(IOS_SAFARI)).toBe('iosSafari');
    expect(installHelpFor(IOS_CHROME)).toBe('otherBrowser');
    expect(installHelpFor(FIREFOX_DESKTOP)).toBe('firefoxDesktop');
    expect(installHelpFor(FIREFOX_ANDROID)).toBe('otherBrowser');
    expect(installHelpFor(CHROME_DESKTOP)).toBe('otherBrowser');
    expect(installHelpFor('')).toBe('otherBrowser');
  });
});

describe('AboutSection', () => {
  it('shows the version from the root package.json, the full disclaimer and the three privacy sentences', async () => {
    await openSettings();
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
      version: string;
    };
    const section = await screen.findByTestId('about-section');
    expect(within(section).getByTestId('about-version')).toHaveTextContent(
      `Version ${pkg.version}`,
    );
    expect(within(section).getByTestId('about-disclaimer').textContent).toBe(DISCLAIMER);
    const privacy = within(section).getByTestId('about-privacy');
    expect(privacy.querySelectorAll('p')).toHaveLength(3);
    expect(privacy).toHaveTextContent('stored only in this browser');
    expect(privacy).toHaveTextContent('Browser storage is not encrypted');
    expect(privacy).toHaveTextContent(
      'A backup file contains all your records. Keep it as a sensitive file.',
    );
  });

  it('lists the licenses from the generated JSON as plain text', async () => {
    await openSettings();
    const list = await screen.findByTestId('about-licenses');
    expect(licenses.length).toBeGreaterThan(0);
    expect(list.querySelectorAll('li')).toHaveLength(licenses.length);
    const first = licenses[0]!;
    expect(list).toHaveTextContent(`${first.name} ${first.version}: ${first.license}`);
    expect(list.querySelector('a')).toBeNull();
  });
});

describe('the three sections in both languages', () => {
  it.each([
    [undefined, 'Rule sources', 'Install', 'About', DISCLAIMER],
    ['zh-Hans' as const, '规则来源', '安装', '关于', DISCLAIMER_ZH],
  ])('render without raw keys and without axe problems (%s)', async (language, a, b, c, text) => {
    stubStandalone(false);
    stubUserAgent(CHROME_DESKTOP);
    await openSettings(language);
    const sections = [
      await screen.findByTestId('rule-sources-section'),
      screen.getByTestId('install-section'),
      screen.getByTestId('about-section'),
    ];
    const headings = sections.map((section) => within(section).getByRole('heading', { level: 2 }));
    expect(headings.map((heading) => heading.textContent)).toEqual([a, b, c]);
    expect(screen.getByTestId('about-disclaimer').textContent).toBe(text);
    for (const section of sections) {
      for (const element of section.querySelectorAll('*')) {
        if (element.children.length > 0) continue;
        expect(KEY_SHAPE.test((element.textContent ?? '').trim()), element.textContent ?? '').toBe(
          false,
        );
      }
      expect(await seriousViolations(section)).toEqual([]);
    }
  });
});
