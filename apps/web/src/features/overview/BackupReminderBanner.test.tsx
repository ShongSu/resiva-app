import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import { seriousViolations } from '../../test/backupHelpers';

/**
 * 总览上的备份提醒（functional-spec 第 5.2 节，T9，R7，AC7.4.1、AC7.4.2）。
 * "今天"写死为 2026-12-22；存下的时间用正午 UTC，设备时区不影响日期。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

type ReminderSettings = Parameters<
  Awaited<ReturnType<typeof createTestServices>>['settings']['update']
>[0];

async function setup(settings: ReminderSettings = {}) {
  const services = await createTestServices();
  await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
  await services.settings.update(settings);
  return services;
}

const banner = () => screen.queryByTestId('backup-reminder-banner');

describe('backup reminder banner: when it shows (T9)', () => {
  it('T9 never shows when the reminder is off, however long ago the last backup was', async () => {
    const services = await setup({
      backupReminderEnabled: false,
      lastBackupAt: '2020-01-01T12:00:00.000Z',
    });
    renderApp(services);
    await screen.findByTestId('overview-page');
    expect(banner()).not.toBeInTheDocument();
  });

  it('T9 shows 30 days after the reminder was turned on when nothing was ever backed up, and not before', async () => {
    const early = await setup({
      backupReminderEnabled: true,
      backupReminderEnabledAt: '2026-11-23T12:00:00.000Z',
    });
    const view = renderApp(early);
    await screen.findByTestId('overview-page');
    expect(banner()).not.toBeInTheDocument();
    view.unmount();

    const due = await setup({
      backupReminderEnabled: true,
      backupReminderEnabledAt: '2026-11-22T12:00:00.000Z',
    });
    renderApp(due);
    expect(await screen.findByTestId('backup-reminder-message')).toHaveTextContent(
      'You haven’t exported a backup yet.',
    );
  });

  it('T9 shows when the last backup was 30 days ago and says how many days, not at 29 days', async () => {
    const recent = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-11-23T12:00:00.000Z',
    });
    const view = renderApp(recent);
    await screen.findByTestId('overview-page');
    expect(banner()).not.toBeInTheDocument();
    view.unmount();

    const old = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-11-22T12:00:00.000Z',
    });
    renderApp(old);
    expect(await screen.findByTestId('backup-reminder-message')).toHaveTextContent(
      'It has been 30 days since you last exported a backup.',
    );
  });

  it('counts the days from the last backup, not from when the reminder was turned on', async () => {
    const services = await setup({
      backupReminderEnabled: true,
      backupReminderEnabledAt: '2026-01-01T12:00:00.000Z',
      lastBackupAt: '2026-12-15T12:00:00.000Z',
    });
    renderApp(services);
    await screen.findByTestId('overview-page');
    expect(banner()).not.toBeInTheDocument();
  });

  it('uses the 7-day and the 90-day choices', async () => {
    const seven = await setup({
      backupReminderEnabled: true,
      backupReminderFrequencyDays: 7,
      lastBackupAt: '2026-12-15T12:00:00.000Z',
    });
    const first = renderApp(seven);
    expect(await screen.findByTestId('backup-reminder-message')).toHaveTextContent(
      'It has been 7 days since you last exported a backup.',
    );
    first.unmount();

    const ninetyEarly = await setup({
      backupReminderEnabled: true,
      backupReminderFrequencyDays: 90,
      lastBackupAt: '2026-09-24T12:00:00.000Z',
    });
    const second = renderApp(ninetyEarly);
    await screen.findByTestId('overview-page');
    expect(banner()).not.toBeInTheDocument();
    second.unmount();

    const ninetyDue = await setup({
      backupReminderEnabled: true,
      backupReminderFrequencyDays: 90,
      lastBackupAt: '2026-09-22T12:00:00.000Z',
    });
    renderApp(ninetyDue);
    expect(await screen.findByTestId('backup-reminder-message')).toHaveTextContent(
      'It has been 91 days since you last exported a backup.',
    );
  });

  it('T9 stays hidden 10 days after it was dismissed and shows again after 30 days', async () => {
    const dismissedRecently = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-10-01T12:00:00.000Z',
      backupReminderDismissedAt: '2026-12-12T12:00:00.000Z',
    });
    const view = renderApp(dismissedRecently);
    await screen.findByTestId('overview-page');
    expect(banner()).not.toBeInTheDocument();
    view.unmount();

    const dismissedLongAgo = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-10-01T12:00:00.000Z',
      backupReminderDismissedAt: '2026-11-22T12:00:00.000Z',
    });
    renderApp(dismissedLongAgo);
    expect(await screen.findByTestId('backup-reminder-banner')).toBeInTheDocument();
  });

  it('goes away at once when a backup is exported while the overview is open', async () => {
    const services = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-10-01T12:00:00.000Z',
    });
    renderApp(services);
    await screen.findByTestId('backup-reminder-banner');
    await services.settings.update({ lastBackupAt: '2026-12-22T09:00:00.000Z' });
    await waitFor(() => expect(banner()).not.toBeInTheDocument());
  });

  it('shows the message in Chinese with no leftover keys', async () => {
    const services = await setup({
      language: 'zh-Hans',
      backupReminderEnabled: true,
      backupReminderEnabledAt: '2026-10-01T12:00:00.000Z',
    });
    renderApp(services);
    const message = await screen.findByTestId('backup-reminder-message');
    expect(message).toHaveTextContent('还没有导出过备份。');
    expect(screen.getByTestId('backup-reminder-banner').textContent).not.toMatch(/\bbackup\./);
  });
});

describe('backup reminder banner: the buttons', () => {
  it('"Export backup" goes to the backup section in Settings and scrolls to it', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const services = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-10-01T12:00:00.000Z',
    });
    const { user } = renderApp(services);
    await user.click(await screen.findByTestId('backup-reminder-export-button'));
    expect(await screen.findByTestId('backup-section')).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/settings#backup');
    expect(scroll).toHaveBeenCalledWith({ block: 'start' });
  });

  it('T9 dismissing hides it and records the time; it comes back one full period later', async () => {
    const services = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-10-01T12:00:00.000Z',
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T12:00:00.000Z'));
    const first = renderApp(services);
    await first.user.click(await screen.findByTestId('backup-reminder-dismiss-button'));
    await waitFor(() => expect(banner()).not.toBeInTheDocument());
    expect((await services.settings.get()).backupReminderDismissedAt).toBe(
      '2026-12-22T12:00:00.000Z',
    );
    first.unmount();

    // 29 天后还在这一个周期里，30 天后才再次出现。
    const stillQuiet = renderApp(services, { today: '2027-01-20' });
    await screen.findByTestId('overview-page');
    expect(banner()).not.toBeInTheDocument();
    stillQuiet.unmount();
    renderApp(services, { today: '2027-01-21' });
    expect(await screen.findByTestId('backup-reminder-banner')).toBeInTheDocument();
  });

  it('keeps the banner and says so when the dismissal cannot be saved', async () => {
    const services = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-10-01T12:00:00.000Z',
    });
    const { user } = renderApp(services);
    const button = await screen.findByTestId('backup-reminder-dismiss-button');
    vi.spyOn(services.settings, 'update').mockResolvedValueOnce({
      ok: false,
      error: { code: 'UNKNOWN' },
    } as never);
    await user.click(button);
    expect(await screen.findByTestId('backup-reminder-error')).toHaveTextContent(
      'Saving failed. The reminder was not dismissed.',
    );
    expect(banner()).toBeInTheDocument();
    expect(screen.getByTestId('backup-reminder-dismiss-button')).toBeEnabled();
    expect((await services.settings.get()).backupReminderDismissedAt).toBeUndefined();
  });

  it('keeps both buttons at least 44 px in size, with no serious or critical axe violations', async () => {
    const services = await setup({
      backupReminderEnabled: true,
      lastBackupAt: '2026-10-01T12:00:00.000Z',
    });
    renderApp(services);
    const section = await screen.findByTestId('backup-reminder-banner');
    for (const id of ['backup-reminder-export-button', 'backup-reminder-dismiss-button']) {
      const button = screen.getByTestId(id);
      expect(button).toHaveClass('min-h-11');
      expect(button).toHaveClass('min-w-11');
    }
    expect(await seriousViolations(section)).toEqual([]);
  });
});
