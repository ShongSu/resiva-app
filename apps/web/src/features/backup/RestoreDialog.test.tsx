import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { BACKUP_MAX_FILE_BYTES, type BackupPayload } from '@resiva/domain';
import {
  BACKUP_FAMILY_IDS,
  buildBackupV2File,
  buildBackupV3File,
  fixtureId,
} from '@resiva/test-fixtures';
import { createTestServices, seedPerson } from '../../test/appHarness';
import {
  backupFile,
  chooseBackupFile,
  deferred,
  familyPayload,
  nicknames,
  releaseAll,
  releaseNext,
  renderWithApp,
  restorePointReasons,
  seriousViolations,
  settle,
  tripCount,
} from '../../test/backupHelpers';
import { RestoreDialog, type RestoreSource } from './RestoreDialog';

/**
 * 恢复对话框（functional-spec 第 3 节，T3 至 T6，R2 至 R4，AC7.2.1 至 AC7.2.4）。
 * 对话框单独渲染（不带 App 的刷新逻辑），所以恢复成功后"结果"一步看得到。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22（appHarness）。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const STAMP = '2026-01-01T00:00:00.000Z';

/** 这台设备上现有的数据：Test Mom 和一次出行。 */
async function setup() {
  const services = await createTestServices();
  await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    trips: [['2026-03-01', '2026-03-10']],
  });
  return services;
}

function Harness({ source = { kind: 'file' } }: { source?: RestoreSource }) {
  const [open, setOpen] = React.useState(true);
  const ref = React.useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} type="button" data-testid="opener" onClick={() => setOpen(true)}>
        open
      </button>
      <RestoreDialog open={open} onOpenChange={setOpen} source={source} returnFocusRef={ref} />
    </>
  );
}

async function openDialog(
  services: Awaited<ReturnType<typeof setup>>,
  options: Parameters<typeof renderWithApp>[2] = {},
) {
  const view = await renderWithApp(services, <Harness />, options);
  await screen.findByTestId('restore-dialog');
  return view;
}

async function previewOf(file: File) {
  chooseBackupFile(file);
  return screen.findByTestId('restore-preview');
}

/** 家庭夹具再加一次与 Test Mom 的 2026-02-01 至 02-10 重叠的出行。 */
function overlappingPayload(extraPairs = 1): BackupPayload {
  const base = familyPayload();
  const trips = [...base.data.trips];
  const participations = [...base.data.tripParticipations];
  for (let i = 0; i < extraPairs; i += 1) {
    const tripId = fixtureId(0xbf000 + 2 * i);
    trips.push({ id: tripId, createdAt: STAMP, updatedAt: STAMP });
    participations.push({
      id: fixtureId(0xbf001 + 2 * i),
      tripId,
      profileId: BACKUP_FAMILY_IDS.mom,
      departureDate: '2026-02-05',
      returnDate: '2026-02-15',
      ongoing: false,
    });
  }
  return {
    ...base,
    data: { ...base.data, trips, tripParticipations: participations },
  };
}

/** 参与记录指向不存在的出行（R2）。 */
function danglingPayload(count = 1): BackupPayload {
  const base = familyPayload();
  const participations = [...base.data.tripParticipations];
  for (let i = 0; i < count; i += 1) {
    participations.push({
      id: fixtureId(0xbe000 + i),
      tripId: fixtureId(0xbe900 + i),
      profileId: BACKUP_FAMILY_IDS.mom,
      departureDate: '2024-01-01',
      returnDate: '2024-01-02',
      ongoing: false,
    });
  }
  return { ...base, data: { ...base.data, tripParticipations: participations } };
}

async function expectUntouched(services: Awaited<ReturnType<typeof setup>>) {
  expect(await nicknames(services)).toEqual(['Test Mom']);
  expect(await tripCount(services)).toBe(1);
  expect(await restorePointReasons(services)).toEqual([]);
}

describe('restore dialog: choosing a file (R2)', () => {
  it('opens on the file step with the title focused, the hint and a file input that takes .json', async () => {
    const services = await setup();
    await openDialog(services);
    expect(screen.getByTestId('restore-title')).toHaveFocus();
    expect(screen.getByTestId('restore-title')).toHaveTextContent('Restore from a backup');
    expect(screen.getByTestId('restore-step')).toHaveTextContent(
      'Only .json backup files made by Resiva, up to 50 MB.',
    );
    const input = screen.getByTestId('restore-file-input');
    expect(input).toHaveAttribute('type', 'file');
    expect(input).toHaveAttribute('accept', '.json,application/json');
    expect(screen.getByLabelText('Choose a backup file')).toBe(input);
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-rejected')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-confirm-button')).not.toBeInTheDocument();
  });

  it('refuses a file that does not end in .json without reading it', async () => {
    const services = await setup();
    await openDialog(services);
    const file = backupFile(familyPayload(), 'backup.txt');
    const read = vi.spyOn(file, 'arrayBuffer');
    chooseBackupFile(file);
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'Choose a file that ends in .json.',
    );
    expect(screen.getByTestId('restore-rejected')).toHaveTextContent(
      'This file can’t be restored. Nothing was changed.',
    );
    expect(read).not.toHaveBeenCalled();
    await expectUntouched(services);
  });

  it('refuses a file over 50 MB without reading its content', async () => {
    const services = await setup();
    await openDialog(services);
    const file = backupFile('{}');
    Object.defineProperty(file, 'size', { value: BACKUP_MAX_FILE_BYTES + 1 });
    const read = vi.spyOn(file, 'arrayBuffer');
    chooseBackupFile(file);
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'The file is larger than 50 MB, so it was not read.',
    );
    expect(read).not.toHaveBeenCalled();
    await expectUntouched(services);
  });

  it('accepts a file of exactly 50 MB as far as the size check goes', async () => {
    const services = await setup();
    await openDialog(services);
    const file = backupFile('{}');
    Object.defineProperty(file, 'size', { value: BACKUP_MAX_FILE_BYTES });
    chooseBackupFile(file);
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'This isn’t a valid Resiva backup file.',
    );
  });

  it('refuses a file that is not UTF-8 text', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(new File([new Uint8Array([0x7b, 0xff, 0xfe])], 'backup.json'));
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'The file isn’t valid UTF-8 text.',
    );
    await expectUntouched(services);
  });

  it('shows a short message and logs only the code when the file cannot be read', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await openDialog(services);
    const file = backupFile(familyPayload());
    vi.spyOn(file, 'arrayBuffer').mockRejectedValue(new Error('secret Test Mom'));
    chooseBackupFile(file);
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'The file couldn’t be read. Choose it again.',
    );
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR RESTORE_FAILED']]);
  });

  it('refuses text that is not JSON and one that is JSON but not an object', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(backupFile('this is not json'));
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'This isn’t a valid Resiva backup file.',
    );
    chooseBackupFile(backupFile('[1, 2, 3]'));
    await waitFor(() =>
      expect(screen.getByTestId('restore-reject-reason')).toHaveTextContent(
        'This isn’t a valid Resiva backup file.',
      ),
    );
    expect(screen.queryByTestId('restore-problems')).not.toBeInTheDocument();
    await expectUntouched(services);
  });

  it('T3 refuses a file whose format is wrong', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(backupFile({ ...familyPayload(), format: 'something-else' }));
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'This isn’t a valid Resiva backup file.',
    );
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    await expectUntouched(services);
  });

  it('T3 refuses a backup from a newer version and says to update the app', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(backupFile({ ...familyPayload(), schemaVersion: 6 }));
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'This backup comes from a newer version of Resiva. Update the app first.',
    );
    await expectUntouched(services);
  });

  it('refuses a version 1 backup as an unsupported version, not as a broken file', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(backupFile({ ...familyPayload(), schemaVersion: 1 }));
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'This backup version isn’t supported.',
    );
    await expectUntouched(services);
  });

  it('T3 refuses a trip record that points at a trip that is not in the file, and names the table and record but no value', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(backupFile(danglingPayload()));
    expect(await screen.findByTestId('restore-reject-reason')).toHaveTextContent(
      'This isn’t a valid Resiva backup file.',
    );
    const problems = screen.getByTestId('restore-problems');
    expect(problems).toHaveTextContent('1 problem found');
    expect(problems).toHaveTextContent(
      /Trip records, record 6, field tripId: it refers to a record that isn’t in the file/,
    );
    // 问题里不含字段值：昵称、日期、出行编号都不出现。
    const text = problems.textContent ?? '';
    expect(text).not.toContain('Test Mom');
    expect(text).not.toContain('2024-01-01');
    expect(text).not.toContain(fixtureId(0xbe900));
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    await expectUntouched(services);
  });

  it('lists at most 20 problems and says how many there are in all', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(backupFile(danglingPayload(25)));
    const problems = await screen.findByTestId('restore-problems');
    expect(problems).toHaveTextContent('25 problems found');
    expect(problems.querySelectorAll('li')).toHaveLength(20);
    expect(problems).toHaveTextContent('Showing the first 20.');
  });

  it('lets the person choose another file after a refusal and then shows its preview', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(backupFile('x', 'backup.txt'));
    await screen.findByTestId('restore-rejected');
    expect(screen.getByLabelText('Choose a backup file')).toBeInTheDocument();
    await previewOf(backupFile(familyPayload()));
    expect(screen.queryByTestId('restore-rejected')).not.toBeInTheDocument();
    expect(screen.getByTestId('restore-in-backup')).toHaveTextContent('3 people');
  });

  it('closes after a refusal with the Close button and starts clean when opened again', async () => {
    const services = await setup();
    const { user } = await openDialog(services);
    chooseBackupFile(backupFile('x', 'backup.txt'));
    await screen.findByTestId('restore-rejected');
    expect(screen.getByTestId('restore-close-button')).toHaveTextContent('Close');
    await user.click(screen.getByTestId('restore-close-button'));
    await waitFor(() => expect(screen.queryByTestId('restore-dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('opener')).toHaveFocus();
    await user.click(screen.getByTestId('opener'));
    await screen.findByTestId('restore-dialog');
    expect(screen.queryByTestId('restore-rejected')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-selected-file')).not.toBeInTheDocument();
  });
});

describe('restore dialog: the preview (R3, AC7.2.1)', () => {
  it('shows what is in the backup and what is on this device now, the replace note and the other-tab note', async () => {
    const services = await setup();
    await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    expect(screen.getByTestId('restore-step')).toHaveTextContent(
      'Restoring replaces all records on this device',
    );
    expect(screen.getByTestId('restore-backup-info')).toHaveTextContent(
      /^Backup created .+ with Resiva 0\.6\.0$/,
    );
    expect(screen.getByTestId('restore-in-backup')).toHaveTextContent(
      'In the backup: 3 people, 4 trips, 2 planned trips',
    );
    await waitFor(() =>
      expect(screen.getByTestId('restore-on-device')).toHaveTextContent(
        'On this device now: 1 person, 1 trip, 0 planned trips',
      ),
    );
    expect(screen.getByTestId('restore-other-tabs-note')).toHaveTextContent(
      'If Resiva is open in another tab, close it or refresh it after restoring.',
    );
    expect(screen.queryByTestId('restore-conflicts')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-corrupt-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('restore-confirm-button')).toHaveTextContent('Replace all records');
    // 预览不写数据。
    await expectUntouched(services);
  });

  it('shows no unreadable-records note when the device has none (NFR8.19)', async () => {
    const services = await setup();
    const count = vi.spyOn(services.dataTransaction, 'countUnreadableRows');
    await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    await waitFor(() => expect(count).toHaveBeenCalled());
    expect(screen.queryByTestId('restore-device-unreadable-note')).not.toBeInTheDocument();
  });

  it('shows how many records on this device cannot be read when there are 2 (NFR8.19)', async () => {
    const services = await setup();
    vi.spyOn(services.dataTransaction, 'countUnreadableRows').mockResolvedValue({
      ok: true,
      value: 2,
    });
    await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    expect(await screen.findByTestId('restore-device-unreadable-note')).toHaveTextContent(
      '2 records on this device can’t be read. They stay exactly as they are in the restore point.',
    );
  });

  it('shows no note but still allows restoring when counting fails', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.dataTransaction, 'countUnreadableRows').mockRejectedValue(new Error('x'));
    await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    await waitFor(() => expect(errors).toHaveBeenCalledWith('RESIVA_ERROR RESTORE_FAILED'));
    expect(screen.queryByTestId('restore-device-unreadable-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('restore-confirm-button')).toBeEnabled();
  });

  it('shows the name of the backup file only as text, so a markup-looking file name does nothing', async () => {
    const services = await setup();
    await openDialog(services);
    chooseBackupFile(backupFile(familyPayload(), '<img src=x onerror=alert(1)>.json'));
    await screen.findByTestId('restore-preview');
    expect(screen.getByTestId('restore-dialog').querySelector('img')).toBeNull();
  });

  it('shows overlapping trips as a count and a line each, and still lets the person restore', async () => {
    const services = await setup();
    await openDialog(services);
    await previewOf(backupFile(overlappingPayload()));
    const conflicts = screen.getByTestId('restore-conflicts');
    expect(conflicts).toHaveTextContent('1 pair of overlapping trips');
    expect(conflicts.querySelectorAll('li')).toHaveLength(1);
    expect(conflicts).toHaveTextContent(/Test Mom: the trip from /);
    expect(conflicts).toHaveTextContent('Feb 1, 2026 to Feb 10, 2026');
    expect(conflicts).toHaveTextContent('Feb 5, 2026 to Feb 15, 2026');
    expect(conflicts).toHaveTextContent('Overlapping trips are restored as they are.');
    expect(screen.getByTestId('restore-confirm-button')).toBeEnabled();
  });

  it('lists at most 10 overlapping pairs but counts all of them', async () => {
    const services = await setup();
    await openDialog(services);
    await previewOf(backupFile(overlappingPayload(12)));
    const conflicts = screen.getByTestId('restore-conflicts');
    expect(conflicts.querySelectorAll('li').length).toBe(10);
    expect(conflicts.textContent).toMatch(/\d+ pairs of overlapping trips/);
    expect(conflicts).toHaveTextContent('Showing the first 10.');
  });

  it.each([
    ['2 (no plans)', buildBackupV2File, 'In the backup: 2 people, 1 trip, 0 planned trips'],
    ['3 (one plan)', buildBackupV3File, 'In the backup: 2 people, 1 trip, 1 planned trip'],
  ])('T4 previews a version %s backup after upgrading it', async (_name, build, expected) => {
    const services = await setup();
    await openDialog(services);
    await previewOf(backupFile(build()));
    expect(screen.getByTestId('restore-in-backup')).toHaveTextContent(expected);
  });

  it('T5 writes nothing when the person cancels the preview, makes no restore point, and starts clean next time', async () => {
    const services = await setup();
    const spy = vi.spyOn(services.dataTransaction, 'replaceAll');
    const { user } = await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    await user.click(screen.getByTestId('restore-cancel-button'));
    await waitFor(() => expect(screen.queryByTestId('restore-dialog')).not.toBeInTheDocument());
    expect(spy).not.toHaveBeenCalled();
    await expectUntouched(services);
    expect(screen.getByTestId('opener')).toHaveFocus();
    await user.click(screen.getByTestId('opener'));
    await screen.findByTestId('restore-dialog');
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-selected-file')).not.toBeInTheDocument();
    expect(screen.getByTestId('restore-step')).toHaveTextContent('Only .json backup files');
  });

  it('writes nothing when the dialog is closed with Escape from the preview', async () => {
    const services = await setup();
    const { user } = await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('restore-dialog')).not.toBeInTheDocument());
    await expectUntouched(services);
  });
});

describe('restore dialog: writing (R4, T6, AC7.2.2, AC7.2.4)', () => {
  it('replaces everything, makes a before-restore point, shows the result and gives the focus back', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    await user.click(screen.getByTestId('restore-confirm-button'));
    expect(await screen.findByTestId('restore-result')).toBeInTheDocument();
    expect(screen.getByTestId('restore-result-summary')).toHaveTextContent(
      'Restored 3 people and 4 trips.',
    );
    expect(screen.getByTestId('restore-result')).toHaveTextContent(
      'You can go back to before the restore from the restore points in Settings.',
    );
    // 文件和预览已经丢弃。
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-selected-file')).not.toBeInTheDocument();
    expect(await nicknames(services)).toEqual(['Test Dad', 'Test Mom', 'Test Old Kid']);
    expect(await tripCount(services)).toBe(4);
    expect(await restorePointReasons(services)).toEqual(['before-restore']);
    await user.click(screen.getByTestId('restore-done-button'));
    await waitFor(() => expect(screen.queryByTestId('restore-dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('opener')).toHaveFocus();
    expect(errors).not.toHaveBeenCalled();
  });

  it('T4 restores a version 3 backup as it is', async () => {
    const services = await setup();
    const { user } = await openDialog(services);
    await previewOf(backupFile(buildBackupV3File()));
    await user.click(screen.getByTestId('restore-confirm-button'));
    expect(await screen.findByTestId('restore-result-summary')).toHaveTextContent(
      'Restored 2 people and 1 trip.',
    );
    expect(await nicknames(services)).toEqual(['Test Dad', 'Test Mom']);
    const planned = await services.planner.listPlannedTrips();
    expect(planned.items).toHaveLength(1);
  });

  it('locks the dialog while writing: no close button, Escape does nothing, one write only', async () => {
    const services = await setup();
    const { user } = await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    const gate = deferred<void>();
    const real = services.dataTransaction.replaceAll.bind(services.dataTransaction);
    const spy = vi
      .spyOn(services.dataTransaction, 'replaceAll')
      .mockImplementation(async (input) => {
        await gate.promise;
        return real(input);
      });
    await user.click(screen.getByTestId('restore-confirm-button'));
    expect(await screen.findByTestId('restore-writing')).toHaveTextContent(
      'Restoring… Don’t close this window.',
    );
    expect(screen.queryByTestId('restore-confirm-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-cancel-button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('restore-dialog'), { key: 'Escape' });
    expect(screen.getByTestId('restore-dialog')).toBeInTheDocument();
    await act(async () => gate.resolve());
    expect(await screen.findByTestId('restore-result')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('does not write twice when Replace is pressed twice in a row', async () => {
    const services = await setup();
    const { user } = await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    const spy = vi.spyOn(services.dataTransaction, 'replaceAll');
    await user.dblClick(screen.getByTestId('restore-confirm-button'));
    await screen.findByTestId('restore-result');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await restorePointReasons(services)).toEqual(['before-restore']);
  });

  it('T6 goes back to the preview with a short message when the store refuses, and a second try works', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    const spy = vi.spyOn(services.dataTransaction, 'replaceAll').mockResolvedValueOnce({
      ok: false,
      error: { code: 'VALIDATION_FAILED', issues: [{ code: 'INVALID' }] },
    } as never);
    await user.click(screen.getByTestId('restore-confirm-button'));
    expect(await screen.findByTestId('restore-failed')).toHaveTextContent(
      'Restoring failed. Nothing was changed.',
    );
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR RESTORE_FAILED']]);
    expect(screen.getByTestId('restore-preview')).toBeInTheDocument();
    expect(screen.getByTestId('restore-confirm-button')).toBeEnabled();
    await expectUntouched(services);
    await user.click(screen.getByTestId('restore-confirm-button'));
    expect(await screen.findByTestId('restore-result')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(await nicknames(services)).toEqual(['Test Dad', 'Test Mom', 'Test Old Kid']);
  });

  it('T6 goes back to the preview and logs only the code when the write throws', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    vi.spyOn(services.dataTransaction, 'replaceAll').mockRejectedValue(
      new Error('secret Test Mom 2026-03-01'),
    );
    await user.click(screen.getByTestId('restore-confirm-button'));
    expect(await screen.findByTestId('restore-failed')).toBeInTheDocument();
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR RESTORE_FAILED']]);
    expect(screen.getByTestId('restore-confirm-button')).toBeEnabled();
    await expectUntouched(services);
  });

  it('leaves the dialog language to the app when the restored settings are in Chinese', async () => {
    const services = await setup();
    const { user } = await openDialog(services);
    await previewOf(backupFile(buildBackupV3File()));
    await user.click(screen.getByTestId('restore-confirm-button'));
    await screen.findByTestId('restore-result');
    // 对话框自己不改语言：改语言是 App 的刷新逻辑做的事。
    expect(screen.getByTestId('restore-title')).toHaveTextContent('Restore from a backup');
    expect((await services.settings.get()).language).toBe('zh-Hans');
  });
});

describe('restore dialog: the check is in steps (performance-design 3)', () => {
  async function openWithFakeTimers(services: Awaited<ReturnType<typeof setup>>) {
    const view = await openDialog(services);
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    return view;
  }

  it('stops at yield points with the cancel button there and no preview yet, then shows the preview', async () => {
    const services = await setup();
    await openWithFakeTimers(services);
    chooseBackupFile(backupFile(familyPayload(), 'family.json'));
    await settle();
    expect(screen.getByTestId('restore-step')).toHaveTextContent('Checking the file…');
    expect(screen.getByTestId('restore-status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByTestId('restore-selected-file')).toHaveTextContent('family.json');
    expect(screen.getByTestId('restore-cancel-check-button')).toBeEnabled();
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    let released = 0;
    while (screen.queryByTestId('restore-preview') === null && released < 20) {
      await releaseNext();
      released += 1;
    }
    expect(released).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('restore-in-backup')).toHaveTextContent('3 people');
  });

  it('stops the check and clears everything when the person stops it, and a late step changes nothing', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await openWithFakeTimers(services);
    chooseBackupFile(backupFile(familyPayload()));
    await settle();
    await releaseNext();
    fireEvent.click(screen.getByTestId('restore-cancel-check-button'));
    await settle();
    expect(screen.getByTestId('restore-step')).toHaveTextContent('Only .json backup files');
    expect(screen.queryByTestId('restore-status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-selected-file')).not.toBeInTheDocument();
    await releaseAll();
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-rejected')).not.toBeInTheDocument();
    await expectUntouched(services);
    expect(errors).not.toHaveBeenCalled();
  });

  it('clears the state when the dialog is closed during the check, and shows no preview when it is opened again', async () => {
    const services = await setup();
    await openWithFakeTimers(services);
    chooseBackupFile(backupFile(familyPayload()));
    await settle();
    await releaseNext();
    fireEvent.keyDown(screen.getByTestId('restore-dialog'), { key: 'Escape' });
    await settle();
    expect(screen.queryByTestId('restore-dialog')).not.toBeInTheDocument();
    await releaseAll();
    fireEvent.click(screen.getByTestId('opener'));
    await settle();
    expect(screen.getByTestId('restore-dialog')).toBeInTheDocument();
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('restore-status')).not.toBeInTheDocument();
    await releaseAll();
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    await expectUntouched(services);
  });

  it('shows only the result of the newer file when the file is changed during the check', async () => {
    const services = await setup();
    await openWithFakeTimers(services);
    chooseBackupFile(backupFile(familyPayload(), 'first.json'));
    await settle();
    await releaseNext();
    chooseBackupFile(backupFile(buildBackupV2File(), 'second.json'));
    await settle();
    expect(screen.getByTestId('restore-selected-file')).toHaveTextContent('second.json');
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    await releaseAll();
    expect(screen.getByTestId('restore-in-backup')).toHaveTextContent(
      'In the backup: 2 people, 1 trip, 0 planned trips',
    );
  });

  it('shows the newer refusal, not the older preview, when a bad file replaces a file that is still being checked', async () => {
    const services = await setup();
    await openWithFakeTimers(services);
    chooseBackupFile(backupFile(familyPayload(), 'first.json'));
    await settle();
    await releaseNext();
    chooseBackupFile(backupFile('x', 'second.txt'));
    await settle();
    expect(screen.getByTestId('restore-reject-reason')).toHaveTextContent(
      'Choose a file that ends in .json.',
    );
    await releaseAll();
    expect(screen.queryByTestId('restore-preview')).not.toBeInTheDocument();
    expect(screen.getByTestId('restore-rejected')).toBeInTheDocument();
  });
});

describe('restore dialog: language, keyboard and accessibility', () => {
  it('shows the steps in Chinese with no leftover keys and no eligible-style wording (T17)', async () => {
    const services = await setup();
    await openDialog(services, { language: 'zh-Hans' });
    expect(screen.getByTestId('restore-title')).toHaveTextContent('从备份恢复');
    chooseBackupFile(backupFile({ ...familyPayload(), schemaVersion: 6 }));
    await screen.findByTestId('restore-rejected');
    chooseBackupFile(backupFile(overlappingPayload()));
    await screen.findByTestId('restore-preview');
    const text = screen.getByTestId('restore-dialog').textContent ?? '';
    expect(text).not.toMatch(/合格/);
    expect(text).not.toMatch(/\bbackup\.[a-zA-Z]/);
    expect(text).toContain('Test Mom');
  });

  it('works with the keyboard alone: choose a file, restore, close', async () => {
    const services = await setup();
    const { user } = await openDialog(services);
    await previewOf(backupFile(familyPayload()));
    act(() => screen.getByTestId('restore-confirm-button').focus());
    await user.keyboard('{Enter}');
    await screen.findByTestId('restore-result');
    act(() => screen.getByTestId('restore-done-button').focus());
    await user.keyboard(' ');
    await waitFor(() => expect(screen.queryByTestId('restore-dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('opener')).toHaveFocus();
  });

  it('has no serious or critical axe violations on the file step, a refusal, the preview and the result', async () => {
    const services = await setup();
    const { user } = await openDialog(services);
    expect(await seriousViolations(screen.getByTestId('restore-dialog'))).toEqual([]);
    chooseBackupFile(backupFile(danglingPayload(2)));
    await screen.findByTestId('restore-problems');
    expect(await seriousViolations(screen.getByTestId('restore-dialog'))).toEqual([]);
    await previewOf(backupFile(overlappingPayload()));
    expect(await seriousViolations(screen.getByTestId('restore-dialog'))).toEqual([]);
    await user.click(screen.getByTestId('restore-confirm-button'));
    await screen.findByTestId('restore-result');
    expect(await seriousViolations(screen.getByTestId('restore-dialog'))).toEqual([]);
  });
});
