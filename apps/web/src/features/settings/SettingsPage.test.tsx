import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { THEME_STORAGE_KEY } from '../../lib/theme';
import {
  createTestServices,
  renderApp,
  seedPerson,
  storageManagerStub,
} from '../../test/appHarness';

/** 设置区域（functional-spec WF5，US8.1）。 */
describe('SettingsPage', () => {
  it('switches the language at once, updates <html lang> and keeps stored dates', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Mom',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
    });
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await screen.findByTestId('settings-language-zh-Hans-button'));
    expect(await screen.findByRole('heading', { level: 1, name: '设置' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-Hans');
    expect((await services.settings.get()).language).toBe('zh-Hans');

    await user.click(screen.getByTestId('nav-family-link'));
    expect(await screen.findByText('PR 获批：2020年1月1日')).toBeInTheDocument();
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.statusPeriods[0]?.startDate).toBe('2020-01-01');
  });

  it('starts in the stored language on the next launch', async () => {
    const services = await createTestServices();
    await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
    await services.settings.update({ language: 'zh-Hans' });
    renderApp(services);
    expect(await screen.findByRole('heading', { level: 1, name: '总览' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-Hans');
  });

  it('applies the dark theme and caches it for the first frame', async () => {
    const services = await createTestServices();
    await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await screen.findByTestId('settings-theme-dark-button'));
    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    await waitFor(async () => expect((await services.settings.get()).theme).toBe('dark'));
    expect(screen.getByTestId('settings-theme-dark-button')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('lets IndexedDB win over a stale cached theme at start-up', async () => {
    const services = await createTestServices();
    await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
    await services.settings.update({ theme: 'light' });
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    renderApp(services);
    await screen.findByTestId('overview-page');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement).toHaveClass('light');
  });

  it.each([
    [true, 'The browser has agreed to keep your data.'],
    [false, 'The browser may clear your data.'],
  ])('shows the persistent storage status (persisted %s)', async (persisted, text) => {
    const services = await createTestServices();
    await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
    renderApp(services, { path: '/settings', storageManager: storageManagerStub(persisted) });
    const status = await screen.findByTestId('settings-persistence-status');
    await waitFor(() => expect(status).toHaveTextContent(text));
  });
});
