import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { StorageFailure } from '@resiva/domain';
import { createI18n } from '@resiva/i18n';
import type { StorageServices } from '@resiva/persistence';
import { buildCsp, insertCspMeta } from '../../csp-plugin';
import { createTestServices, renderApp, seedPerson, TODAY } from '../test/appHarness';
import { App, type StorageHandlers } from './App';
import { ErrorBoundary, isChunkLoadError } from './ErrorBoundary';

/** 启动流程、本地存储失败（WF7）、外壳、错误边界和 CSP。 */
describe('App start-up', () => {
  it('shows the storage error page when the database cannot be opened, and retries', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const services = await createTestServices();
    const openStorage = vi
      .fn<(handlers: StorageHandlers) => Promise<StorageServices>>()
      .mockRejectedValueOnce(new StorageFailure('DATABASE_UNAVAILABLE'))
      .mockResolvedValue(services);
    render(
      <MemoryRouter>
        <App openStorage={openStorage} today={() => TODAY} />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('storage-error-page')).toHaveTextContent(
      'Can’t read local data',
    );
    // 只输出错误代码，不输出个人数据（security-design 7）。
    expect(consoleError).toHaveBeenCalledWith('RESIVA_ERROR DATABASE_UNAVAILABLE');
    await userEvent.click(screen.getByTestId('storage-error-retry-button'));
    expect(await screen.findByTestId('onboarding-language-step')).toBeInTheDocument();
    consoleError.mockRestore();
  });

  it('asks for a refresh when another tab opens a newer version', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const services = await createTestServices();
    await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
    let handlers: StorageHandlers | undefined;
    const openStorage = async (received: StorageHandlers) => {
      handlers = received;
      return services;
    };
    render(
      <MemoryRouter>
        <App openStorage={openStorage} today={() => TODAY} />
      </MemoryRouter>,
    );
    await screen.findByTestId('overview-page');
    handlers?.onVersionChange();
    expect(await screen.findByTestId('storage-error-page')).toHaveTextContent(
      'A newer version of Resiva was opened in another tab.',
    );
    consoleError.mockRestore();
  });

  it('skips onboarding when people already exist even without the completed flag', async () => {
    const services = await createTestServices();
    await services.facts.createPerson({
      nickname: 'Test Mom',
      homeCountry: 'CA',
      trackingStartDate: '2020-01-01',
    });
    renderApp(services);
    expect(await screen.findByTestId('overview-page')).toBeInTheDocument();
  });

  it('renders the shell with a skip link first and lazy-loaded areas', async () => {
    const services = await createTestServices();
    await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
    const { user } = renderApp(services);
    await screen.findByTestId('overview-page');
    await user.tab();
    expect(screen.getByTestId('skip-link')).toHaveFocus();
    expect(screen.getByTestId('skip-link')).toHaveAttribute('href', '#main');
    await user.click(screen.getByTestId('nav-reports-link'));
    expect(await screen.findByTestId('reports-page')).toBeInTheDocument();
    expect(screen.getByTestId('csv-export-panel')).toBeInTheDocument();
    expect(screen.getByTestId('calculation-report-panel')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

describe('ErrorBoundary', () => {
  function Broken(): never {
    throw new Error('render failed');
  }

  it('shows the refresh fallback and logs only an error code', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <I18nextProvider i18n={createI18n('en-CA')}>
        <ErrorBoundary>
          <Broken />
        </ErrorBoundary>
      </I18nextProvider>,
    );
    expect(screen.getByTestId('error-boundary-fallback')).toHaveTextContent(
      'This page couldn’t load. Please refresh the page.',
    );
    expect(consoleError).toHaveBeenCalledWith('RESIVA_ERROR RENDER_ERROR');
    consoleError.mockRestore();
  });

  it('recognises failed lazy-route downloads', () => {
    expect(
      isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /a.js')),
    ).toBe(true);
    expect(isChunkLoadError(new Error('something else'))).toBe(false);
    expect(isChunkLoadError('not an error')).toBe(false);
  });
});

describe('cspPlugin', () => {
  it('builds a production policy without inline scripts or external connections', () => {
    const policy = buildCsp('production');
    expect(policy).toContain("script-src 'self';");
    expect(policy).toContain("connect-src 'self';");
    expect(policy).toContain("object-src 'none'");
    expect(policy).not.toContain('unsafe-eval');
  });

  it('allows inline scripts and the local hot-reload socket only in development', () => {
    expect(buildCsp('development')).toContain("script-src 'self' 'unsafe-inline'");
    expect(buildCsp('development')).toContain('ws://localhost:*');
  });

  it('inserts the meta tag as the first child of <head>', () => {
    const html = '<html><head>\n<meta charset="UTF-8" /></head><body></body></html>';
    const result = insertCspMeta(html, 'production');
    expect(result.indexOf('Content-Security-Policy')).toBeLessThan(result.indexOf('charset'));
    expect(() => insertCspMeta('<html></html>', 'production')).toThrow('CSP_HEAD_MISSING');
  });
});
