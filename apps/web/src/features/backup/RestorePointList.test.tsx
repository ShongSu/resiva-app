import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import type { BackupPayload } from '@resiva/domain';
import { buildBackupV2File, buildBackupV3File, buildCorruptRow } from '@resiva/test-fixtures';
import { toLocalDate } from '../../lib/localDate';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import {
  blobText,
  familyPayload,
  loadFamily,
  nicknames,
  renderWithApp,
  restorePointReasons,
  seriousViolations,
  stubDownloads,
  tripCount,
} from '../../test/backupHelpers';
import { RestorePointList } from './RestorePointList';

/**
 * 恢复点列表（functional-spec 第 4 节，R6，T7）：只读元数据、恢复到某个点、下载为备份文件。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22（appHarness）。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type Services = Awaited<ReturnType<typeof createTestServices>>;

/** Test Mom 和一次出行。 */
async function setup() {
  const services = await createTestServices();
  await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    trips: [['2026-03-01', '2026-03-10']],
  });
  return services;
}

/** 用真实的写入留下一个恢复点：先有 Test Mom，再换成家庭夹具，恢复点里是 Test Mom。 */
async function withOnePoint() {
  const services = await setup();
  await loadFamily(services);
  return services;
}

async function restoreFile(services: Services, payload: unknown) {
  const outcome = await services.dataTransaction.replaceAll({
    source: 'file',
    payload: payload as BackupPayload,
  });
  if (!outcome.ok) throw new Error('RESTORE_SEED_FAILED');
}

const items = () => screen.findAllByTestId('restore-point-item');

describe('restore point list (R6)', () => {
  it('says there are no restore points yet, and that the latest 3 are kept and are not in backup files', async () => {
    const services = await setup();
    renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('restore-points-empty')).toHaveTextContent(
      'There are no restore points yet.',
    );
    expect(screen.queryByTestId('restore-points-list')).not.toBeInTheDocument();
    expect(
      screen.getByText(/The latest 3 are kept on this device and are not part of backup files/),
    ).toBeInTheDocument();
  });

  it('lists the newest point first with its time, reason and counts', async () => {
    const services = await withOnePoint();
    await services.dataTransaction.resetAll({ keepRestorePoint: true, language: 'en-CA' });
    await services.settings.update({ onboardingCompleted: true });
    renderApp(services, { path: '/settings' });
    const rows = await items();
    expect(rows).toHaveLength(2);
    const newest = within(rows[0] as HTMLElement);
    expect(newest.getByTestId('restore-point-summary')).toHaveTextContent(
      /^Dec 2[0-3], 2026 .+, before a reset$/,
    );
    expect(rows[0]).toHaveTextContent('3 people, 4 trips, 2 planned trips');
    expect(rows[1]).toHaveTextContent(/before a restore/);
    expect(rows[1]).toHaveTextContent('1 person, 1 trip, 0 planned trips');
  });

  it('names the reason of an import point', async () => {
    const services = await setup();
    const mom = (await services.facts.listPeople({}))[0];
    const saved = await services.dataTransaction.importTrips([
      {
        departureDate: '2026-05-01',
        returnDate: '2026-05-05',
        destinations: ['US'],
        participants: [{ profileId: mom?.id as string, rowNumber: 2 }],
      },
    ]);
    expect(saved.ok).toBe(true);
    renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('restore-point-summary')).toHaveTextContent(
      /before a trip import$/,
    );
  });

  it('gives each button a name that says which point it is for', async () => {
    const services = await withOnePoint();
    renderApp(services, { path: '/settings' });
    await items();
    expect(
      screen.getByRole('button', { name: /^Restore to the restore point from Dec 2[0-3], 2026/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /^Download the restore point from Dec 2[0-3], 2026 .+ as a backup file$/,
      }),
    ).toBeInTheDocument();
  });

  it('shows a short message when the list cannot be read, and logs only the code', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.dataTransaction, 'listRestorePoints').mockRejectedValue(
      new Error('secret Test Mom'),
    );
    renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('restore-points-error')).toHaveTextContent(
      'Can’t read restore points right now (error code UNKNOWN).',
    );
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR UNKNOWN']]);
  });

  it('shows the same message when the store answers with a failure', async () => {
    const services = await setup();
    vi.spyOn(services.dataTransaction, 'listRestorePoints').mockResolvedValue({
      ok: false,
      error: { code: 'UNKNOWN' },
    } as never);
    renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('restore-points-error')).toBeInTheDocument();
  });

  it('reads the list again after a restore, so a new point appears without reloading', async () => {
    const services = await setup();
    await renderWithApp(services, <RestorePointList />);
    expect(await screen.findByTestId('restore-points-empty')).toBeInTheDocument();
    await act(async () => {
      await restoreFile(services, familyPayload());
    });
    expect(await screen.findAllByTestId('restore-point-item')).toHaveLength(1);
  });

  it('has no serious or critical axe violations', async () => {
    const services = await withOnePoint();
    renderApp(services, { path: '/settings' });
    await items();
    expect(await seriousViolations(screen.getByTestId('restore-points-list'))).toEqual([]);
  });
});

describe('restore to a restore point (T7)', () => {
  it('opens the restore dialog without the file step, previews the point and cancels without writing', async () => {
    const services = await withOnePoint();
    const spy = vi.spyOn(services.dataTransaction, 'replaceAll');
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    const button = screen.getByTestId('restore-point-restore-button');
    await user.click(button);
    await screen.findByTestId('restore-dialog');
    expect(screen.getByTestId('restore-title')).toHaveTextContent('Restore to a restore point');
    expect(screen.queryByTestId('restore-file-input')).not.toBeInTheDocument();
    expect(await screen.findByTestId('restore-preview')).toBeInTheDocument();
    expect(screen.getByTestId('restore-backup-info')).toHaveTextContent(
      /^Restore point from Dec 2[0-3], 2026 /,
    );
    expect(screen.getByTestId('restore-in-backup')).toHaveTextContent(
      'In the backup: 1 person, 1 trip, 0 planned trips',
    );
    await waitFor(() =>
      expect(screen.getByTestId('restore-on-device')).toHaveTextContent(
        'On this device now: 3 people, 4 trips, 2 planned trips',
      ),
    );
    expect(screen.queryByTestId('restore-corrupt-note')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('restore-cancel-button'));
    await waitFor(() => expect(screen.queryByTestId('restore-dialog')).not.toBeInTheDocument());
    expect(spy).not.toHaveBeenCalled();
    expect(await nicknames(services)).toEqual(['Test Dad', 'Test Mom', 'Test Old Kid']);
    expect(await restorePointReasons(services)).toEqual(['before-restore']);
    expect(button).toHaveFocus();
  });

  it('restores to the point, makes a new before-restore point and shows the result on the overview', async () => {
    const services = await withOnePoint();
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    await user.click(screen.getByTestId('restore-point-restore-button'));
    await user.click(await screen.findByTestId('restore-confirm-button'));
    expect(await screen.findByTestId('restore-done-notice-text')).toHaveTextContent(
      'Restored 1 person and 1 trip.',
    );
    expect(await nicknames(services)).toEqual(['Test Mom']);
    expect(await tripCount(services)).toBe(1);
    expect(await restorePointReasons(services)).toEqual(['before-restore', 'before-restore']);
  });

  it('T7 restores to the oldest of three points and still keeps three', async () => {
    const services = await setup();
    // 三次整体替换留下三个恢复点：Test Mom、版本 3 的两个人、家庭夹具；设备上现在是版本 2 的两个人。
    await restoreFile(services, buildBackupV3File());
    await restoreFile(services, familyPayload());
    await restoreFile(services, buildBackupV2File());
    // 版本 2 和 3 的备份里语言是中文；这个测试看英文界面。
    await services.settings.update({ language: 'en-CA' });
    expect(await restorePointReasons(services)).toHaveLength(3);
    const { user } = renderApp(services, { path: '/settings' });
    const rows = await items();
    expect(rows).toHaveLength(3);
    const oldest = within(rows[2] as HTMLElement);
    expect(oldest.getByTestId('restore-point-summary')).toHaveTextContent('before a restore');
    expect(rows[2]).toHaveTextContent('1 person, 1 trip, 0 planned trips');
    await user.click(oldest.getByTestId('restore-point-restore-button'));
    await user.click(await screen.findByTestId('restore-confirm-button'));
    expect(await screen.findByTestId('restore-done-notice-text')).toHaveTextContent(
      'Restored 1 person and 1 trip.',
    );
    expect(await nicknames(services)).toEqual(['Test Mom']);
    expect(await restorePointReasons(services)).toHaveLength(3);
  });

  it('shows a short message and a Close button when the point cannot be found', async () => {
    const services = await withOnePoint();
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    vi.spyOn(services.dataTransaction, 'getRestorePoint').mockResolvedValue({
      ok: false,
      error: { code: 'NOT_FOUND' },
    } as never);
    await user.click(screen.getByTestId('restore-point-restore-button'));
    expect(await screen.findByTestId('restore-rejected')).toHaveTextContent(
      'Restoring failed. Nothing was changed.',
    );
    expect(screen.queryByTestId('restore-confirm-button')).not.toBeInTheDocument();
    expect(screen.getByTestId('restore-close-button')).toHaveTextContent('Close');
    await user.click(screen.getByTestId('restore-close-button'));
    await waitFor(() => expect(screen.queryByTestId('restore-dialog')).not.toBeInTheDocument());
  });

  it('logs only the code when reading the point throws', async () => {
    const services = await withOnePoint();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    vi.spyOn(services.dataTransaction, 'getRestorePoint').mockRejectedValue(
      new Error('secret Test Mom'),
    );
    await user.click(screen.getByTestId('restore-point-restore-button'));
    expect(await screen.findByTestId('restore-rejected')).toBeInTheDocument();
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR RESTORE_FAILED']]);
  });

  it('tells the person that unreadable records in the point are restored exactly as they are', async () => {
    const services = await withOnePoint();
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    const real = await services.dataTransaction.listRestorePoints();
    const summary = real.ok ? real.value[0] : undefined;
    if (!summary) throw new Error('NO_POINT');
    const content = await services.dataTransaction.getRestorePoint(summary.id);
    if (!content.ok) throw new Error('NO_CONTENT');
    const tables = structuredClone(content.value.tables) as unknown as Record<string, unknown[]>;
    tables['trips']?.push(buildCorruptRow('trips'));
    vi.spyOn(services.dataTransaction, 'getRestorePoint').mockResolvedValue({
      ok: true,
      value: { summary: content.value.summary, tables },
    } as never);
    await user.click(screen.getByTestId('restore-point-restore-button'));
    expect(await screen.findByTestId('restore-corrupt-note')).toHaveTextContent(
      '1 record in this restore point can’t be read by the app. It is restored exactly as it is',
    );
  });
});

describe('download a restore point', () => {
  it('downloads the point as a backup file, revokes the address once and leaves the export time alone', async () => {
    const services = await withOnePoint();
    const downloads = stubDownloads();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const exportTimeBefore = (await services.settings.get()).lastBackupAt;
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    await user.click(screen.getByTestId('restore-point-download-button'));
    expect(
      await screen.findByText('The restore point was handed to your browser to download.'),
    ).toBeInTheDocument();
    expect(downloads.createObjectURL).toHaveBeenCalledTimes(1);
    expect(downloads.revokeObjectURL).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(await blobText(downloads.blobs[0] as Blob)) as BackupPayload;
    expect(payload.format).toBe('resiva-backup');
    expect(payload.schemaVersion).toBe(4);
    expect(payload.data.people.map((person) => person.nickname)).toEqual(['Test Mom']);
    expect(downloads.downloads[0]?.download).toBe(
      `resiva-backup-${toLocalDate(payload.exportedAt)}.json`,
    );
    // 这不是当前数据的备份。
    expect((await services.settings.get()).lastBackupAt).toBe(exportTimeBefore);
    expect(screen.queryByTestId('restore-point-dropped')).not.toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
  });

  it('upgrades an older point before downloading it, so the file passes the restore check', async () => {
    const services = await withOnePoint();
    const downloads = stubDownloads();
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    const listed = await services.dataTransaction.listRestorePoints();
    const summary = listed.ok ? listed.value[0] : undefined;
    const content = await services.dataTransaction.getRestorePoint(summary?.id as string);
    if (!content.ok || !summary) throw new Error('NO_CONTENT');
    // 一个版本 3 的恢复点：没有任何 U6 新字段，也没有 backupReminderFrequencyDays。
    const tables = structuredClone(content.value.tables) as unknown as Record<string, unknown[]>;
    vi.spyOn(services.dataTransaction, 'getRestorePoint').mockResolvedValue({
      ok: true,
      value: { summary: { ...summary, schemaVersion: 3 }, tables },
    } as never);
    await user.click(screen.getByTestId('restore-point-download-button'));
    await screen.findByText('The restore point was handed to your browser to download.');
    const payload = JSON.parse(await blobText(downloads.blobs[0] as Blob)) as BackupPayload;
    expect(payload.schemaVersion).toBe(4);
    expect(payload.data.household.schemaVersion).toBe(4);
    expect(payload.data.settings.schemaVersion).toBe(4);
  });

  it('says how many unreadable records were left out of the file', async () => {
    const services = await withOnePoint();
    const downloads = stubDownloads();
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    const listed = await services.dataTransaction.listRestorePoints();
    const summary = listed.ok ? listed.value[0] : undefined;
    const content = await services.dataTransaction.getRestorePoint(summary?.id as string);
    if (!content.ok) throw new Error('NO_CONTENT');
    const tables = structuredClone(content.value.tables) as unknown as Record<string, unknown[]>;
    tables['trips']?.push(buildCorruptRow('trips'));
    vi.spyOn(services.dataTransaction, 'getRestorePoint').mockResolvedValue({
      ok: true,
      value: { summary: content.value.summary, tables },
    } as never);
    await user.click(screen.getByTestId('restore-point-download-button'));
    expect(await screen.findByTestId('restore-point-dropped')).toHaveTextContent(
      '1 record couldn’t be read, so it was not put in the backup.',
    );
    const payload = JSON.parse(await blobText(downloads.blobs[0] as Blob)) as BackupPayload;
    expect(payload.data.trips).toHaveLength(1);
  });

  it('shows a short message and downloads nothing when the point cannot be found', async () => {
    const services = await withOnePoint();
    const downloads = stubDownloads();
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    vi.spyOn(services.dataTransaction, 'getRestorePoint').mockResolvedValue({
      ok: false,
      error: { code: 'NOT_FOUND' },
    } as never);
    await user.click(screen.getByTestId('restore-point-download-button'));
    expect(await screen.findByTestId('restore-point-download-failed')).toHaveTextContent(
      'The restore point couldn’t be downloaded. Nothing was changed.',
    );
    expect(downloads.createObjectURL).not.toHaveBeenCalled();
  });

  it('logs only the code when the download throws', async () => {
    const services = await withOnePoint();
    const downloads = stubDownloads();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    downloads.createObjectURL.mockImplementation(() => {
      throw new Error('secret Test Mom');
    });
    await user.click(screen.getByTestId('restore-point-download-button'));
    expect(await screen.findByTestId('restore-point-download-failed')).toBeInTheDocument();
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR BACKUP_EXPORT_FAILED']]);
  });

  it('refuses to download a point whose file would pass 50 MB', async () => {
    const services = await withOnePoint();
    const downloads = stubDownloads();
    const { user } = renderApp(services, { path: '/settings' });
    await items();
    const RealBlob = Blob;
    vi.stubGlobal(
      'Blob',
      class extends RealBlob {
        override get size(): number {
          return 52_428_801;
        }
      },
    );
    await user.click(screen.getByTestId('restore-point-download-button'));
    expect(await screen.findByTestId('restore-point-too-large')).toHaveTextContent(
      'The backup is larger than 50 MB, so it was not downloaded.',
    );
    expect(downloads.createObjectURL).not.toHaveBeenCalled();
  });

  it('shows the list in Chinese with no leftover keys and no eligible-style wording (T17)', async () => {
    const services = await withOnePoint();
    await services.settings.update({ language: 'zh-Hans' });
    renderApp(services, { path: '/settings' });
    const rows = await items();
    const text = rows.map((row) => row.textContent).join(' ');
    expect(text).toMatch(/恢复之前/);
    expect(text).not.toMatch(/合格/);
    expect(text).not.toMatch(/\bbackup\.[a-zA-Z]/);
  });
});
