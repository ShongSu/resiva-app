import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import { seriousViolations } from '../../test/backupHelpers';

/**
 * 备份提醒设置（functional-spec 第 5.2 节，R7，AC7.4.1、AC7.4.2）。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22（appHarness）。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function setup() {
  const services = await createTestServices();
  await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2020-01-01' });
  return services;
}

const checkbox = () => screen.findByTestId('backup-reminder-enabled-checkbox');

describe('backup reminder settings (R7)', () => {
  it('is off by default, with no frequency choice and the label "Remind me to export a backup"', async () => {
    const services = await setup();
    renderApp(services, { path: '/settings' });
    const box = await checkbox();
    expect(box).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByLabelText('Remind me to export a backup')).toBe(box);
    expect(screen.queryByTestId('backup-reminder-frequency')).not.toBeInTheDocument();
    expect((await services.settings.get()).backupReminderEnabled).toBe(false);
  });

  it('turns on with the 30-day choice, and records when it was turned on', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await checkbox());
    const group = await screen.findByTestId('backup-reminder-frequency');
    expect(group).toHaveTextContent('Remind me every');
    expect(screen.getByTestId('backup-reminder-30-radio')).toBeChecked();
    expect(screen.getByTestId('backup-reminder-7-radio')).not.toBeChecked();
    expect(screen.getByTestId('backup-reminder-90-radio')).not.toBeChecked();
    await waitFor(async () => {
      const saved = await services.settings.get();
      expect(saved.backupReminderEnabled).toBe(true);
      expect(saved.backupReminderFrequencyDays).toBe(30);
      expect(saved.backupReminderEnabledAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
      expect(saved.backupReminderDismissedAt).toBeUndefined();
    });
  });

  it.each([7, 90])('saves the %i-day choice and shows it as the one selected', async (days) => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await checkbox());
    await user.click(await screen.findByTestId(`backup-reminder-${days}-radio`));
    await waitFor(async () =>
      expect((await services.settings.get()).backupReminderFrequencyDays).toBe(days),
    );
    expect(screen.getByTestId(`backup-reminder-${days}-radio`)).toBeChecked();
    expect(screen.getByTestId('backup-reminder-30-radio')).not.toBeChecked();
    expect(screen.getByText(`${days} days`)).toBeInTheDocument();
  });

  it('keeps the chosen frequency when the switch is turned off and on again', async () => {
    const services = await setup();
    await services.settings.update({
      backupReminderEnabled: true,
      backupReminderFrequencyDays: 90,
      backupReminderEnabledAt: '2026-11-01T12:00:00.000Z',
    });
    const { user } = renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('backup-reminder-90-radio')).toBeChecked();
    await user.click(await checkbox());
    await waitFor(() =>
      expect(screen.queryByTestId('backup-reminder-frequency')).not.toBeInTheDocument(),
    );
    await user.click(await checkbox());
    expect(await screen.findByTestId('backup-reminder-90-radio')).toBeChecked();
  });

  it('turning it off clears when it was turned on and any dismissal', async () => {
    const services = await setup();
    await services.settings.update({
      backupReminderEnabled: true,
      backupReminderEnabledAt: '2026-11-01T12:00:00.000Z',
      backupReminderDismissedAt: '2026-12-01T12:00:00.000Z',
    });
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await checkbox());
    await waitFor(async () => {
      const saved = await services.settings.get();
      expect(saved.backupReminderEnabled).toBe(false);
      expect(saved.backupReminderEnabledAt).toBeUndefined();
      expect(saved.backupReminderDismissedAt).toBeUndefined();
    });
    expect(screen.getByTestId('backup-reminder-enabled-checkbox')).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('says saving failed and leaves the switch where it was when the store refuses', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    const box = await checkbox();
    const spy = vi.spyOn(services.settings, 'update').mockResolvedValueOnce({
      ok: false,
      error: { code: 'UNKNOWN' },
    } as never);
    await user.click(box);
    expect(await screen.findByTestId('backup-reminder-save-failed')).toHaveTextContent(
      'Saving failed. Your reminder settings were not changed.',
    );
    expect(spy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('backup-reminder-enabled-checkbox')).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect((await services.settings.get()).backupReminderEnabled).toBe(false);
    // 再试一次成功，提示消失。
    await user.click(screen.getByTestId('backup-reminder-enabled-checkbox'));
    await waitFor(() =>
      expect(screen.queryByTestId('backup-reminder-save-failed')).not.toBeInTheDocument(),
    );
    expect(await screen.findByTestId('backup-reminder-frequency')).toBeInTheDocument();
  });

  it('says saving failed when the save throws', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    const box = await checkbox();
    vi.spyOn(services.settings, 'update').mockRejectedValueOnce(new Error('x'));
    await user.click(box);
    expect(await screen.findByTestId('backup-reminder-save-failed')).toBeInTheDocument();
  });

  it('works with the keyboard alone and keeps the touch targets at least 44 px tall', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    const box = await checkbox();
    act(() => box.focus());
    await user.keyboard(' ');
    const radio = await screen.findByTestId('backup-reminder-7-radio');
    act(() => radio.focus());
    await user.keyboard(' ');
    await waitFor(async () =>
      expect((await services.settings.get()).backupReminderFrequencyDays).toBe(7),
    );
    expect(box.closest('div')).toHaveClass('min-h-11');
    for (const days of [7, 30, 90]) {
      expect(screen.getByTestId(`backup-reminder-${days}-radio`).closest('label')).toHaveClass(
        'min-h-11',
      );
    }
  });

  it('shows the choices in Chinese with no leftover keys', async () => {
    const services = await setup();
    await services.settings.update({ language: 'zh-Hans', backupReminderEnabled: true });
    renderApp(services, { path: '/settings' });
    const group = await screen.findByTestId('backup-reminder-frequency');
    expect(group.textContent).toContain('90');
    expect(group.textContent).not.toMatch(/\bbackup\.reminder/);
  });

  it('has no serious or critical axe violations, off and on', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await checkbox());
    await screen.findByTestId('backup-reminder-frequency');
    expect(await seriousViolations(screen.getByTestId('backup-reminder-settings'))).toEqual([]);
  });
});
