import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import {
  createTestServices,
  renderApp,
  seedPerson,
  storageManagerStub,
} from '../../test/appHarness';
import { deferred, seriousViolations } from '../../test/backupHelpers';

/**
 * 隐私和本地数据（functional-spec 第 5.1 节，T16，R8，AC7.3.1、AC7.3.2，T17）。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22（appHarness）。
 */
afterEach(() => {
  vi.restoreAllMocks();
});

async function setup(language?: 'zh-Hans') {
  const services = await createTestServices();
  await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
  if (language) await services.settings.update({ language });
  return services;
}

describe('privacy and local data (T16)', () => {
  it('T16 says the data stays on this device and lists the four ways it can be lost', async () => {
    const services = await setup();
    renderApp(services, { path: '/settings' });
    const section = await screen.findByTestId('privacy-section');
    expect(screen.getByRole('heading', { level: 2, name: 'Privacy and local data' })).toBe(
      section.querySelector('h2'),
    );
    expect(screen.getByTestId('privacy-only-device')).toHaveTextContent(
      'Your records are stored only in this browser on this device. They are not sent to any server.',
    );
    const risks = screen.getByTestId('privacy-risks').querySelectorAll('li');
    expect([...risks].map((item) => item.textContent)).toEqual([
      'clear this site’s data in your browser',
      'use private or incognito mode',
      'uninstall the browser or the app',
      'open Resiva at a different web address',
    ]);
    expect(section).toHaveTextContent('Your data can be lost if you:');
    expect(section).toHaveTextContent('Browser storage is not encrypted.');
    expect(section).toHaveTextContent('Export a backup regularly and keep it somewhere safe.');
  });

  it.each([
    [true, 'The browser has agreed to keep your data. It can still be lost in the cases above.'],
    [false, 'The browser may clear your data.'],
  ])('T16 shows the storage status when persisted is %s', async (persisted, text) => {
    const services = await setup();
    renderApp(services, { path: '/settings', storageManager: storageManagerStub(persisted) });
    const status = await screen.findByTestId('settings-persistence-status');
    await waitFor(() => expect(status).toHaveTextContent(text));
  });

  it('T16 says the browser cannot tell when it has no storage manager', async () => {
    const services = await setup();
    renderApp(services, { path: '/settings', storageManager: {} as never });
    const status = await screen.findByTestId('settings-persistence-status');
    await waitFor(() =>
      expect(status).toHaveTextContent('This browser can’t say whether it will keep your data.'),
    );
  });

  it('shows Loading… until the status is known, and never promises the data will be kept', async () => {
    const services = await setup();
    const gate = deferred<boolean>();
    const manager = { persist: vi.fn(async () => true), persisted: vi.fn(() => gate.promise) };
    renderApp(services, { path: '/settings', storageManager: manager });
    expect(await screen.findByTestId('settings-persistence-status')).toHaveTextContent('Loading…');
    await act(async () => gate.resolve(true));
    await waitFor(() =>
      expect(screen.getByTestId('settings-persistence-status')).toHaveTextContent(
        'The browser has agreed to keep your data.',
      ),
    );
    const text = screen.getByTestId('privacy-section').textContent ?? '';
    expect(text).not.toMatch(/guaranteed|always kept|will always/i);
  });

  it('T16 shows the same content in Chinese and never says the data is certainly kept', async () => {
    const services = await setup('zh-Hans');
    renderApp(services, { path: '/settings', storageManager: storageManagerStub(true) });
    const section = await screen.findByTestId('privacy-section');
    await waitFor(() =>
      expect(screen.getByTestId('settings-persistence-status').textContent).not.toMatch(
        /加载|Loading/,
      ),
    );
    expect(screen.getByTestId('privacy-risks').querySelectorAll('li')).toHaveLength(4);
    const text = section.textContent ?? '';
    expect(text).not.toMatch(/一定保留|永久保存|合格/);
    expect(text).not.toMatch(/\bprivacy\.[a-zA-Z]/);
  });

  it('T17 has no eligible-style wording anywhere on the settings page, in either language', async () => {
    for (const language of [undefined, 'zh-Hans' as const]) {
      const services = await setup(language);
      const view = renderApp(services, { path: '/settings' });
      const page = await screen.findByTestId('settings-page');
      expect(page.textContent).not.toMatch(/合格|eligible|qualified|guaranteed/i);
      view.unmount();
    }
  });

  it('has a Reset all data button that opens the reset dialog, and no serious or critical axe violations', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    const button = await screen.findByTestId('privacy-reset-button');
    expect(button).toHaveTextContent('Reset all data');
    expect(await seriousViolations(screen.getByTestId('privacy-section'))).toEqual([]);
    await user.click(button);
    expect(await screen.findByTestId('reset-dialog')).toBeInTheDocument();
  });
});
