import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { BackupPayload } from '@resiva/domain';
import { toLocalDate } from '../../lib/localDate';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import {
  blobText,
  deferred,
  exportedPayload,
  seriousViolations,
  stubDownloads,
} from '../../test/backupHelpers';

/**
 * 导出完整备份（functional-spec 第 2 节，T1、R1，AC7.1.1、AC7.1.2）。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22（appHarness）。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function setup() {
  const services = await createTestServices();
  await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    trips: [['2026-03-01', '2026-03-10']],
  });
  return services;
}

async function openExport(services: Awaited<ReturnType<typeof setup>>) {
  const view = renderApp(services, { path: '/settings' });
  const button = await screen.findByTestId('backup-export-button');
  await view.user.click(button);
  await screen.findByTestId('backup-export-dialog');
  return { ...view, button };
}

describe('backup section: the export entry (R7, AC7.1.2)', () => {
  it('says no backup has been exported yet and offers export and restore', async () => {
    const services = await setup();
    renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('backup-last-export')).toHaveTextContent(
      'No backup has been exported yet.',
    );
    expect(screen.getByTestId('backup-export-button')).toBeEnabled();
    expect(screen.getByTestId('backup-restore-button')).toBeEnabled();
    expect(screen.queryByTestId('backup-nothing-to-back-up')).not.toBeInTheDocument();
  });

  it('shows the time of the last export when there is one', async () => {
    const services = await setup();
    await services.settings.update({ lastBackupAt: '2026-12-01T12:00:00.000Z' });
    renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('backup-last-export')).toHaveTextContent(
      /^Last backup export: Dec [12], 2026 /,
    );
  });

  it('disables export and says why when there is nobody to back up yet', async () => {
    const services = await createTestServices();
    await services.settings.update({ onboardingCompleted: true });
    renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('backup-nothing-to-back-up')).toHaveTextContent(
      'There are no records to back up yet.',
    );
    expect(screen.getByTestId('backup-export-button')).toBeDisabled();
    expect(screen.getByTestId('backup-restore-button')).toBeEnabled();
  });
});

describe('backup export dialog (T1)', () => {
  it('T1 shows the not-encrypted warning first, with the title focused and nothing created yet', async () => {
    const services = await setup();
    const spy = vi.spyOn(services.dataTransaction, 'exportBackup');
    await openExport(services);
    expect(screen.getByTestId('backup-export-title')).toHaveFocus();
    expect(screen.getByTestId('backup-export-warning')).toHaveTextContent(
      'The backup file is not encrypted and contains your whole family’s sensitive records. Keep it somewhere safe.',
    );
    expect(screen.getByTestId('backup-export-confirm-button')).toHaveTextContent(
      'Export and download',
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it('T1 makes no file and changes nothing when the person cancels, and returns the focus to the button', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    const spy = vi.spyOn(services.dataTransaction, 'exportBackup');
    const { user, button } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-cancel-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('backup-export-dialog')).not.toBeInTheDocument(),
    );
    expect(spy).not.toHaveBeenCalled();
    expect(downloads.createObjectURL).not.toHaveBeenCalled();
    expect((await services.settings.get()).lastBackupAt).toBeNull();
    expect(button).toHaveFocus();
  });

  it('T1 downloads one compact file with every table, version 5 and encrypted false, then records the export time', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { user } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    expect(await screen.findByTestId('backup-export-done')).toHaveTextContent(
      'The backup was created and handed to your browser to download.',
    );
    expect(downloads.createObjectURL).toHaveBeenCalledTimes(1);
    expect(downloads.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(downloads.downloads).toHaveLength(1);
    const blob = downloads.blobs[0] as Blob;
    expect(blob.type).toBe('application/json;charset=utf-8');
    const text = await blobText(blob);
    // 紧凑 JSON：没有缩进和换行。
    expect(text).not.toContain('\n');
    const payload = JSON.parse(text) as BackupPayload;
    expect(payload.format).toBe('resiva-backup');
    expect(payload.schemaVersion).toBe(5);
    expect(payload.encrypted).toBe(false);
    expect(Object.keys(payload.data).sort()).toEqual(
      [
        'household',
        'people',
        'statusPeriods',
        'coveragePeriods',
        'ruleExceptions',
        'exclusionPeriods',
        'documents',
        'trips',
        'tripParticipations',
        'scenarios',
        'plannedTrips',
        'plannedParticipations',
        'settings',
        'applications',
      ].sort(),
    );
    expect(payload.data.people.map((person) => person.nickname)).toEqual(['Test Mom']);
    expect(downloads.downloads[0]?.download).toBe(
      `resiva-backup-${toLocalDate(payload.exportedAt)}.json`,
    );
    // 上次导出时间：文件里和本地设置里是同一个值。
    expect(payload.data.settings.lastBackupAt).toBe(payload.exportedAt);
    await waitFor(async () =>
      expect((await services.settings.get()).lastBackupAt).toBe(payload.exportedAt),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(screen.queryByTestId('backup-export-dropped')).not.toBeInTheDocument();
    // 完成后只剩"关闭"。
    expect(screen.queryByTestId('backup-export-confirm-button')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('backup-export-close-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('backup-export-dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('backup-last-export')).toHaveTextContent(/^Last backup export: /);
  });

  it('names how many records could not be read when some were left out of the file', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    const real = await exportedPayload(services);
    vi.spyOn(services.dataTransaction, 'exportBackup').mockResolvedValue({
      ok: true,
      value: { payload: real, droppedCount: 2 },
    });
    const { user } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    expect(await screen.findByTestId('backup-export-dropped')).toHaveTextContent(
      '2 records couldn’t be read, so they were not put in the backup.',
    );
    expect(downloads.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('does not download when the backup is larger than 50 MB, and leaves the export time alone', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    vi.spyOn(services.dataTransaction, 'exportBackup').mockResolvedValue({
      ok: false,
      error: { code: 'FILE_TOO_LARGE' },
    } as never);
    const { user } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    expect(await screen.findByTestId('backup-export-too-large')).toHaveTextContent(
      'The backup is larger than 50 MB, so it was not downloaded.',
    );
    expect(downloads.createObjectURL).not.toHaveBeenCalled();
    expect((await services.settings.get()).lastBackupAt).toBeNull();
    expect(screen.getByTestId('backup-export-cancel-button')).toHaveTextContent('Close');
  });

  it('says there is nothing to back up when the store finds no household', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    vi.spyOn(services.dataTransaction, 'exportBackup').mockResolvedValue({
      ok: false,
      error: { code: 'NOT_FOUND' },
    } as never);
    const { user } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    expect(await screen.findByTestId('backup-export-nothing')).toHaveTextContent(
      'There are no records to back up yet.',
    );
    expect(downloads.createObjectURL).not.toHaveBeenCalled();
  });

  it('shows a short message and logs only the code when the export throws', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.dataTransaction, 'exportBackup').mockRejectedValue(
      new Error('secret Test Mom 2026-03-01'),
    );
    const { user } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    expect(await screen.findByTestId('backup-export-failed')).toHaveTextContent(
      'The backup couldn’t be created. Nothing was changed.',
    );
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR BACKUP_EXPORT_FAILED']]);
    expect(downloads.createObjectURL).not.toHaveBeenCalled();
    expect((await services.settings.get()).lastBackupAt).toBeNull();
    // 失败后可以再试一次。
    expect(screen.getByTestId('backup-export-confirm-button')).toBeEnabled();
  });

  it('shows a short message and logs only the code when the browser cannot hand over the file', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    downloads.createObjectURL.mockImplementation(() => {
      throw new Error('secret Test Mom');
    });
    const { user } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    expect(await screen.findByTestId('backup-export-failed')).toBeInTheDocument();
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR BACKUP_EXPORT_FAILED']]);
    expect((await services.settings.get()).lastBackupAt).toBeNull();
  });

  it('still finishes, and logs the code, when the export time cannot be saved', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.settings, 'update').mockResolvedValue({
      ok: false,
      error: { code: 'UNKNOWN' },
    } as never);
    const { user } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    expect(await screen.findByTestId('backup-export-done')).toBeInTheDocument();
    expect(downloads.createObjectURL).toHaveBeenCalledTimes(1);
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR BACKUP_EXPORT_FAILED']]);
  });

  it('locks the dialog while the file is being made and exports only once', async () => {
    const services = await setup();
    stubDownloads();
    const gate = deferred<void>();
    const real = services.dataTransaction.exportBackup.bind(services.dataTransaction);
    const spy = vi.spyOn(services.dataTransaction, 'exportBackup').mockImplementation(async () => {
      await gate.promise;
      return real();
    });
    const { user } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    expect(await screen.findByText('Creating the backup…')).toBeInTheDocument();
    expect(screen.getByTestId('backup-export-confirm-button')).toBeDisabled();
    expect(screen.getByTestId('backup-export-cancel-button')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('backup-export-dialog'), { key: 'Escape' });
    expect(screen.getByTestId('backup-export-dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('backup-export-confirm-button'));
    await act(async () => gate.resolve());
    expect(await screen.findByTestId('backup-export-done')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('starts clean the next time the dialog is opened after a failure', async () => {
    const services = await setup();
    stubDownloads();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.dataTransaction, 'exportBackup').mockRejectedValueOnce(new Error('x'));
    const { user, button } = await openExport(services);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    await screen.findByTestId('backup-export-failed');
    await user.click(screen.getByTestId('backup-export-cancel-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('backup-export-dialog')).not.toBeInTheDocument(),
    );
    await user.click(button);
    await screen.findByTestId('backup-export-dialog');
    expect(screen.queryByTestId('backup-export-failed')).not.toBeInTheDocument();
    expect(screen.getByTestId('backup-export-cancel-button')).toHaveTextContent('Cancel');
  });

  it('works with the keyboard alone and closes with Escape', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    const { user } = renderApp(services, { path: '/settings' });
    const trigger = await screen.findByTestId('backup-export-button');
    act(() => trigger.focus());
    await user.keyboard('{Enter}');
    await screen.findByTestId('backup-export-dialog');
    expect(screen.getByTestId('backup-export-title')).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByTestId('backup-export-dialog')).not.toBeInTheDocument(),
    );
    expect(trigger).toHaveFocus();
    await user.keyboard('{Enter}');
    await screen.findByTestId('backup-export-dialog');
    act(() => screen.getByTestId('backup-export-confirm-button').focus());
    await user.keyboard('{Enter}');
    await screen.findByTestId('backup-export-done');
    expect(downloads.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('shows the dialog in Chinese with no leftover keys and no eligible-style wording (T17)', async () => {
    const services = await setup();
    stubDownloads();
    await services.settings.update({ language: 'zh-Hans' });
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await screen.findByTestId('backup-export-button'));
    const dialog = await screen.findByTestId('backup-export-dialog');
    expect(screen.getByTestId('backup-export-warning')).toHaveTextContent('没有加密');
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    await screen.findByTestId('backup-export-done');
    const text = dialog.textContent ?? '';
    expect(text).not.toMatch(/合格/);
    expect(text).not.toMatch(/\bbackup\.[a-zA-Z]/);
  });

  it('has no serious or critical axe violations while asking and after finishing', async () => {
    const services = await setup();
    stubDownloads();
    const { user } = await openExport(services);
    expect(await seriousViolations(screen.getByTestId('backup-export-dialog'))).toEqual([]);
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    await screen.findByTestId('backup-export-done');
    expect(await seriousViolations(screen.getByTestId('backup-export-dialog'))).toEqual([]);
  });
});
