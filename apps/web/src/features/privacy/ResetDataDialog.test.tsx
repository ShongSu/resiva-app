import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import {
  deferred,
  nicknames,
  renderWithApp,
  restorePointReasons,
  seriousViolations,
  stubDownloads,
  tripCount,
} from '../../test/backupHelpers';
import { ResetDataDialog } from './ResetDataDialog';

/**
 * 重置所有数据（functional-spec 第 6 节，T10，R9，AC7.5.1、AC7.5.2，T18 的重置部分）。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22（appHarness）。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function setup(language?: 'zh-Hans') {
  const services = await createTestServices();
  await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    trips: [['2026-03-01', '2026-03-10']],
  });
  if (language) await services.settings.update({ language });
  return services;
}

type Services = Awaited<ReturnType<typeof setup>>;

async function openReset(services: Services) {
  const view = renderApp(services, { path: '/settings' });
  const button = await screen.findByTestId('privacy-reset-button');
  await view.user.click(button);
  await screen.findByTestId('reset-dialog');
  return { ...view, button };
}

const confirmButton = () => screen.getByTestId('reset-confirm-button');
const input = () => screen.getByTestId('reset-confirm-input');

async function expectDataKept(services: Services) {
  expect(await nicknames(services)).toEqual(['Test Mom']);
  expect(await tripCount(services)).toBe(1);
  expect(await restorePointReasons(services)).toEqual([]);
}

function Harness() {
  const [open, setOpen] = React.useState(true);
  const ref = React.useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} type="button" data-testid="opener" onClick={() => setOpen(true)}>
        open
      </button>
      <ResetDataDialog open={open} onOpenChange={setOpen} returnFocusRef={ref} />
    </>
  );
}

describe('reset dialog: unreadable records note (NFR8.19)', () => {
  it('shows no note when the device has no unreadable records', async () => {
    const services = await setup();
    const count = vi.spyOn(services.dataTransaction, 'countUnreadableRows');
    await openReset(services);
    await waitFor(() => expect(count).toHaveBeenCalled());
    expect(screen.queryByTestId('reset-unreadable-note')).not.toBeInTheDocument();
  });

  it('shows how many records cannot be read when there are 2', async () => {
    const services = await setup();
    vi.spyOn(services.dataTransaction, 'countUnreadableRows').mockResolvedValue({
      ok: true,
      value: 2,
    });
    await openReset(services);
    expect(await screen.findByTestId('reset-unreadable-note')).toHaveTextContent(
      '2 records on this device can’t be read. They stay exactly as they are in the restore point.',
    );
  });

  it('shows the Chinese note with the count', async () => {
    const services = await setup('zh-Hans');
    vi.spyOn(services.dataTransaction, 'countUnreadableRows').mockResolvedValue({
      ok: true,
      value: 2,
    });
    await openReset(services);
    expect(await screen.findByTestId('reset-unreadable-note')).toHaveTextContent(
      '本设备有 2 条记录无法读取，它们会原样留在恢复点里。',
    );
  });

  it('shows no note and still allows resetting when counting fails', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.dataTransaction, 'countUnreadableRows').mockResolvedValue({
      ok: false,
      error: { code: 'UNKNOWN' },
    } as never);
    await openReset(services);
    await waitFor(() => expect(errors).toHaveBeenCalledWith('RESIVA_ERROR RESET_FAILED'));
    expect(screen.queryByTestId('reset-unreadable-note')).not.toBeInTheDocument();
    fireEvent.change(input(), { target: { value: 'RESET' } });
    expect(confirmButton()).toBeEnabled();
  });
});

describe('reset dialog: what it asks (R9, AC7.5.1)', () => {
  it('says what will be deleted, recommends a backup, and starts with Reset disabled and the options off', async () => {
    const services = await setup();
    await openReset(services);
    expect(screen.getByTestId('reset-title')).toHaveFocus();
    expect(screen.getByTestId('reset-title')).toHaveTextContent('Reset all data?');
    expect(screen.getByTestId('reset-will-delete')).toHaveTextContent(
      'This deletes every person, status period, trip, plan and setting stored on this device.',
    );
    expect(screen.getByTestId('reset-dialog')).toHaveTextContent(
      'We recommend exporting a backup first.',
    );
    expect(screen.getByTestId('reset-export-button')).toHaveTextContent('Export a backup first');
    expect(screen.getByLabelText('Type “RESET” to confirm')).toBe(input());
    expect(input()).toHaveValue('');
    expect(confirmButton()).toBeDisabled();
    expect(screen.getByTestId('reset-disabled-reason')).toHaveTextContent(
      'The Reset button becomes available when the confirmation word matches.',
    );
    expect(screen.getByTestId('reset-delete-restore-points-checkbox')).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByTestId('reset-other-tabs-note')).toBeInTheDocument();
    expect(screen.getByTestId('reset-cancel-button')).toBeEnabled();
  });

  it('T10 keeps Reset disabled until the word matches exactly, and ignores spaces around it', async () => {
    const services = await setup();
    const { user } = await openReset(services);
    for (const wrong of ['reset', 'RESE', 'RESETS', 'R E S E T', '重置']) {
      await user.clear(input());
      await user.type(input(), wrong);
      expect(confirmButton(), wrong).toBeDisabled();
    }
    await user.clear(input());
    await user.type(input(), '  RESET  ');
    expect(confirmButton()).toBeEnabled();
    expect(screen.queryByTestId('reset-disabled-reason')).not.toBeInTheDocument();
    await user.type(input(), 'X');
    expect(confirmButton()).toBeDisabled();
    await expectDataKept(services);
  });

  it('does nothing when Enter is pressed while the word does not match', async () => {
    const services = await setup();
    const spy = vi.spyOn(services.dataTransaction, 'resetAll');
    const { user } = await openReset(services);
    await user.type(input(), 'nope{Enter}');
    expect(spy).not.toHaveBeenCalled();
    await expectDataKept(services);
  });

  it('T10 uses the Chinese word in the Chinese interface, and not the English one', async () => {
    const services = await setup('zh-Hans');
    const { user } = await openReset(services);
    expect(screen.getByLabelText('请输入“重置”以确认')).toBe(input());
    await user.type(input(), 'RESET');
    expect(confirmButton()).toBeDisabled();
    await user.clear(input());
    await user.type(input(), '重置');
    expect(confirmButton()).toBeEnabled();
    expect(screen.getByTestId('reset-dialog').textContent).not.toMatch(/合格|\bprivacy\./);
  });

  it('clears what was typed when the interface language changes while the dialog is open', async () => {
    const services = await setup();
    const { user, i18n } = await renderWithApp(services, <Harness />);
    await screen.findByTestId('reset-dialog');
    await user.type(input(), 'RESET');
    expect(confirmButton()).toBeEnabled();
    await act(async () => {
      await i18n.changeLanguage('zh-Hans');
    });
    expect(input()).toHaveValue('');
    expect(confirmButton()).toBeDisabled();
    expect(screen.getByLabelText('请输入“重置”以确认')).toBe(input());
  });
});

describe('reset dialog: cancelling (T10, PRD T-24)', () => {
  it('T10 changes nothing when the person cancels after typing the word, and starts clean next time', async () => {
    const services = await setup();
    const spy = vi.spyOn(services.dataTransaction, 'resetAll');
    const { user, button } = await openReset(services);
    await user.type(input(), 'RESET');
    await user.click(screen.getByTestId('reset-delete-restore-points-checkbox'));
    await user.click(screen.getByTestId('reset-cancel-button'));
    await waitFor(() => expect(screen.queryByTestId('reset-dialog')).not.toBeInTheDocument());
    expect(spy).not.toHaveBeenCalled();
    await expectDataKept(services);
    expect(button).toHaveFocus();
    await user.click(button);
    await screen.findByTestId('reset-dialog');
    expect(input()).toHaveValue('');
    expect(confirmButton()).toBeDisabled();
    expect(screen.getByTestId('reset-delete-restore-points-checkbox')).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('changes nothing when the dialog is closed with Escape', async () => {
    const services = await setup();
    const { user, button } = await openReset(services);
    await user.type(input(), 'RESET');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('reset-dialog')).not.toBeInTheDocument());
    await expectDataKept(services);
    expect(button).toHaveFocus();
  });
});

describe('reset dialog: exporting first', () => {
  it('opens the backup export on top without losing what was typed, and returns to the reset dialog', async () => {
    const services = await setup();
    const downloads = stubDownloads();
    const { user } = await openReset(services);
    await user.type(input(), 'RESET');
    await user.click(screen.getByTestId('reset-export-button'));
    await screen.findByTestId('backup-export-dialog');
    await user.click(screen.getByTestId('backup-export-confirm-button'));
    await screen.findByTestId('backup-export-done');
    expect(downloads.createObjectURL).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('backup-export-close-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('backup-export-dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('reset-dialog')).toBeInTheDocument();
    expect(input()).toHaveValue('RESET');
    expect(screen.getByTestId('reset-export-button')).toHaveFocus();
    await expectDataKept(services);
  });
});

describe('reset dialog: resetting (T10, T18)', () => {
  it('T10 resets after the English word: data gone, a before-reset point kept, and the first-use guide shows', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const spy = vi.spyOn(services.dataTransaction, 'resetAll');
    const { user } = await openReset(services);
    await user.type(input(), 'RESET');
    await user.click(confirmButton());
    expect(await screen.findByTestId('onboarding-language-step')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith({ keepRestorePoint: true, language: 'en-CA' });
    expect(await nicknames(services)).toEqual([]);
    expect(await tripCount(services)).toBe(0);
    expect(await restorePointReasons(services)).toEqual(['before-reset']);
    const settings = await services.settings.get();
    expect(settings.onboardingCompleted).toBe(false);
    expect(settings.language).toBe('en-CA');
    expect(errors).not.toHaveBeenCalled();
  });

  it('T10 also deletes the restore points when that box is ticked', async () => {
    const services = await setup();
    // 先留下一个恢复点，再重置。
    await services.dataTransaction.resetAll({ keepRestorePoint: true, language: 'en-CA' });
    await seedPerson(services, { nickname: 'Test Dad', trackingStartDate: '2020-01-01' });
    expect(await restorePointReasons(services)).toEqual(['before-reset']);
    const spy = vi.spyOn(services.dataTransaction, 'resetAll');
    const { user } = await openReset(services);
    await user.click(screen.getByTestId('reset-delete-restore-points-checkbox'));
    expect(screen.getByTestId('reset-delete-restore-points-checkbox')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.type(input(), 'RESET');
    await user.click(confirmButton());
    expect(await screen.findByTestId('onboarding-language-step')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith({ keepRestorePoint: false, language: 'en-CA' });
    expect(await nicknames(services)).toEqual([]);
    expect(await restorePointReasons(services)).toEqual([]);
  });

  it('T18 resets with the Chinese word, keeps the Chinese language and shows the guide in Chinese', async () => {
    const services = await setup('zh-Hans');
    const spy = vi.spyOn(services.dataTransaction, 'resetAll');
    const { user } = await openReset(services);
    await user.type(input(), '重置');
    await user.click(confirmButton());
    expect(await screen.findByTestId('onboarding-language-step')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith({ keepRestorePoint: true, language: 'zh-Hans' });
    expect((await services.settings.get()).language).toBe('zh-Hans');
    expect(document.documentElement.lang).toBe('zh-Hans');
  });

  it('T18 lets the person create the first person again straight after a reset, from the guide', async () => {
    const services = await setup();
    const { user } = await openReset(services);
    await user.type(input(), 'RESET');
    await user.click(confirmButton());
    await user.click(await screen.findByTestId('onboarding-language-en-CA-button'));
    await user.click(await screen.findByTestId('onboarding-privacy-continue-button'));
    await user.type(screen.getByTestId('onboarding-person-nickname-input'), 'Test Dad');
    await user.type(screen.getByTestId('onboarding-person-tracking-start-input'), '2025-01-01');
    await user.click(screen.getByTestId('onboarding-person-submit-button'));
    await screen.findByTestId(/^pr-card-/);
    expect(await nicknames(services)).toEqual(['Test Dad']);
    expect((await services.settings.get()).onboardingCompleted).toBe(true);
  });

  it('does not reset twice when Reset is pressed twice in a row', async () => {
    const services = await setup();
    const { user } = await openReset(services);
    await user.type(input(), 'RESET');
    const spy = vi.spyOn(services.dataTransaction, 'resetAll');
    await user.dblClick(confirmButton());
    await screen.findByTestId('onboarding-language-step');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await restorePointReasons(services)).toEqual(['before-reset']);
  });

  it('locks the dialog while resetting: everything disabled, Escape does nothing', async () => {
    const services = await setup();
    const { user } = await renderWithApp(services, <Harness />);
    await screen.findByTestId('reset-dialog');
    const gate = deferred<void>();
    const real = services.dataTransaction.resetAll.bind(services.dataTransaction);
    vi.spyOn(services.dataTransaction, 'resetAll').mockImplementation(async (options) => {
      await gate.promise;
      return real(options);
    });
    await user.type(input(), 'RESET');
    await user.click(confirmButton());
    expect(await screen.findByTestId('reset-writing')).toHaveTextContent(
      'Resetting… Don’t close this window.',
    );
    for (const id of [
      'reset-confirm-button',
      'reset-cancel-button',
      'reset-export-button',
      'reset-confirm-input',
    ]) {
      expect(screen.getByTestId(id), id).toBeDisabled();
    }
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('reset-dialog'), { key: 'Escape' });
    expect(screen.getByTestId('reset-dialog')).toBeInTheDocument();
    await act(async () => gate.resolve());
    await waitFor(() => expect(screen.queryByTestId('reset-dialog')).not.toBeInTheDocument());
    expect(await nicknames(services)).toEqual([]);
  });

  it('goes back to the dialog with a short message when the store refuses, and a second try works', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openReset(services);
    await user.type(input(), 'RESET');
    vi.spyOn(services.dataTransaction, 'resetAll').mockResolvedValueOnce({
      ok: false,
      error: { code: 'UNKNOWN' },
    } as never);
    await user.click(confirmButton());
    expect(await screen.findByTestId('reset-failed')).toHaveTextContent(
      'Reset failed. Nothing was changed.',
    );
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR RESET_FAILED']]);
    expect(confirmButton()).toBeEnabled();
    await expectDataKept(services);
    await user.click(confirmButton());
    expect(await screen.findByTestId('onboarding-language-step')).toBeInTheDocument();
  });

  it('logs only the code when the reset throws', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openReset(services);
    await user.type(input(), 'RESET');
    vi.spyOn(services.dataTransaction, 'resetAll').mockRejectedValue(
      new Error('secret Test Mom 2026-03-01'),
    );
    await user.click(confirmButton());
    expect(await screen.findByTestId('reset-failed')).toBeInTheDocument();
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR RESET_FAILED']]);
    await expectDataKept(services);
  });

  it('on its own (without the app refresh) closes after a successful reset', async () => {
    const services = await setup();
    const { user } = await renderWithApp(services, <Harness />);
    await screen.findByTestId('reset-dialog');
    await user.type(input(), 'RESET');
    await user.click(confirmButton());
    await waitFor(() => expect(screen.queryByTestId('reset-dialog')).not.toBeInTheDocument());
    expect(await nicknames(services)).toEqual([]);
  });
});

describe('reset dialog: keyboard and accessibility', () => {
  it('works with the keyboard alone', async () => {
    const services = await setup();
    const { user } = await openReset(services);
    act(() => input().focus());
    await user.keyboard('RESET');
    act(() => confirmButton().focus());
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('onboarding-language-step')).toBeInTheDocument();
  });

  it('has no serious or critical axe violations in either language', async () => {
    for (const language of [undefined, 'zh-Hans' as const]) {
      const services = await setup(language);
      const view = await openReset(services);
      expect(await seriousViolations(screen.getByTestId('reset-dialog'))).toEqual([]);
      view.unmount();
    }
  });
});
