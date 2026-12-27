import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { BACKUP_FAMILY_IDS } from '@resiva/test-fixtures';
import { THEME_STORAGE_KEY } from '../lib/theme';
import { createTestServices, renderApp, seedPerson } from '../test/appHarness';
import {
  backupFile,
  chooseBackupFile,
  familyPayload,
  nicknames,
  restorePointReasons,
} from '../test/backupHelpers';

/**
 * 恢复和重置后应用刷新（security-design 第 9 节，T18，R5）：
 * 设置重读、语言和主题重新应用、引导和当前人员重设、回到总览。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22（appHarness）。
 */
afterEach(() => {
  vi.restoreAllMocks();
});

async function setup(language: 'en-CA' | 'zh-Hans' = 'en-CA') {
  const services = await createTestServices();
  await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    trips: [['2026-03-01', '2026-03-10']],
  });
  await services.settings.update({ language });
  return services;
}

type Services = Awaited<ReturnType<typeof setup>>;

/** 在设置页走一遍"从备份恢复"：选文件、确认。 */
async function restoreFromSettings(
  services: Services,
  file: File,
  user: ReturnType<typeof renderApp>['user'],
) {
  await user.click(await screen.findByTestId('backup-restore-button'));
  await screen.findByTestId('restore-dialog');
  chooseBackupFile(file);
  await user.click(await screen.findByTestId('restore-confirm-button'));
  await screen.findByTestId('overview-page');
  expect(services).toBeDefined();
}

describe('app refresh after a restore (T18)', () => {
  it('T18 restoring an English, onboarded backup into a Chinese interface turns it English and shows the overview', async () => {
    const services = await setup('zh-Hans');
    const { user } = renderApp(services, { path: '/settings' });
    expect(await screen.findByRole('heading', { level: 1, name: '设置' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-Hans');
    const payload = familyPayload();
    await restoreFromSettings(services, backupFile(payload), user);
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en-CA');
    expect(screen.getByTestId('location-probe')).toHaveTextContent(/^\/$/);
    expect((await services.settings.get()).language).toBe('en-CA');
    // 恢复结果提示和数据。
    expect(await screen.findByTestId('restore-done-notice-text')).toHaveTextContent(
      'Restored 3 people and 4 trips.',
    );
    expect(await nicknames(services)).toEqual(['Test Dad', 'Test Mom', 'Test Old Kid']);
    expect(await restorePointReasons(services)).toEqual(['before-restore']);
    // 恢复进来的人的结果卡片，不是恢复前那个人的。
    expect(await screen.findByTestId(`pr-card-${BACKUP_FAMILY_IDS.mom}`)).toBeInTheDocument();
    expect(screen.getByTestId(`pr-card-${BACKUP_FAMILY_IDS.dad}`)).toBeInTheDocument();
    // 已归档的人不在总览里。
    expect(screen.queryByTestId(`pr-card-${BACKUP_FAMILY_IDS.oldKid}`)).not.toBeInTheDocument();
  });

  it('T18 restoring a Chinese backup into an English interface turns it Chinese', async () => {
    const services = await setup('en-CA');
    const { user } = renderApp(services, { path: '/settings' });
    await screen.findByRole('heading', { level: 1, name: 'Settings' });
    const payload = familyPayload();
    const zh = {
      ...payload,
      data: { ...payload.data, settings: { ...payload.data.settings, language: 'zh-Hans' } },
    };
    await restoreFromSettings(services, backupFile(zh), user);
    expect(await screen.findByRole('heading', { level: 1, name: '总览' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-Hans');
    expect(await screen.findByTestId('restore-done-notice-text')).toHaveTextContent('已恢复');
  });

  it('applies the restored theme and caches it for the first frame', async () => {
    const services = await setup();
    await services.settings.update({ theme: 'dark' });
    const { user } = renderApp(services, { path: '/settings' });
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'));
    const payload = familyPayload();
    const light = {
      ...payload,
      data: { ...payload.data, settings: { ...payload.data.settings, theme: 'light' } },
    };
    await restoreFromSettings(services, backupFile(light), user);
    await waitFor(() => expect(document.documentElement).toHaveClass('light'));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('goes back to the overview from any page when data is restored somewhere else, and picks a person who exists', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/trips' });
    await screen.findByTestId('trips-page');
    await act(async () => {
      const outcome = await services.dataTransaction.replaceAll({
        source: 'file',
        payload: familyPayload(),
      });
      expect(outcome.ok).toBe(true);
    });
    await screen.findByTestId('overview-page');
    expect(screen.getByTestId('location-probe')).toHaveTextContent(/^\/$/);
    expect(await screen.findByTestId('restore-done-notice')).toBeInTheDocument();
    // 当前人员是恢复进来的第一个未归档的人，不是恢复前那个人。
    expect(await screen.findByTestId(`pr-card-${BACKUP_FAMILY_IDS.mom}`)).toBeInTheDocument();
    // 总览默认显示全部家人；当前人员在只看一个人的页面（出行页）的切换器里核对。
    await user.click(screen.getByTestId('nav-trips-link'));
    await screen.findByTestId('trips-page');
    expect(screen.getByTestId('person-switcher-select')).toHaveValue(BACKUP_FAMILY_IDS.mom);
  });

  it('keeps the current person when that person is still there after the restore', async () => {
    const services = await setup();
    const payload = familyPayload();
    // 先恢复一次家庭夹具，选 Test Dad 作为当前人员，再恢复同一份备份。
    await services.dataTransaction.replaceAll({ source: 'file', payload });
    const { user } = renderApp(services, { path: '/trips' });
    const switcher = await screen.findByTestId('person-switcher-select');
    expect(switcher).toHaveValue(BACKUP_FAMILY_IDS.mom);
    await user.selectOptions(switcher, BACKUP_FAMILY_IDS.dad);
    expect(screen.getByTestId('person-switcher-select')).toHaveValue(BACKUP_FAMILY_IDS.dad);
    await act(async () => {
      await services.dataTransaction.replaceAll({ source: 'file', payload });
    });
    await screen.findByTestId('restore-done-notice');
    // 恢复后回到总览（默认显示全部家人）；回到出行页核对当前人员仍是 Test Dad。
    await user.click(screen.getByTestId('nav-trips-link'));
    await screen.findByTestId('trips-page');
    expect(screen.getByTestId('person-switcher-select')).toHaveValue(BACKUP_FAMILY_IDS.dad);
  });

  it('shows the first-use guide after a restore of a backup that was never set up', async () => {
    const services = await setup();
    renderApp(services, { path: '/settings' });
    await screen.findByTestId('settings-page');
    const payload = familyPayload();
    const empty = {
      ...payload,
      data: {
        ...payload.data,
        people: [],
        statusPeriods: [],
        coveragePeriods: [],
        ruleExceptions: [],
        exclusionPeriods: [],
        documents: [],
        trips: [],
        tripParticipations: [],
        scenarios: [],
        plannedTrips: [],
        plannedParticipations: [],
        settings: { ...payload.data.settings, onboardingCompleted: false },
      },
    };
    await act(async () => {
      const outcome = await services.dataTransaction.replaceAll({
        source: 'file',
        payload: empty,
      });
      expect(outcome.ok).toBe(true);
    });
    expect(await screen.findByTestId('onboarding-language-step')).toBeInTheDocument();
  });

  it('logs only the code and stays where it is when the settings cannot be read after a restore', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderApp(services, { path: '/trips' });
    await screen.findByTestId('trips-page');
    vi.spyOn(services.settings, 'get').mockRejectedValue(new Error('secret Test Mom'));
    await act(async () => {
      await services.dataTransaction.replaceAll({ source: 'file', payload: familyPayload() });
    });
    await waitFor(() =>
      expect(errors.mock.calls).toContainEqual(['RESIVA_ERROR STORAGE_OPEN_FAILED']),
    );
    expect(screen.getByTestId('trips-page')).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/trips');
    for (const call of errors.mock.calls) expect(String(call[0])).not.toContain('secret');
  });
});

describe('app refresh after a reset (T18)', () => {
  it('T18 shows the first-use guide after a reset, and the person can be created again', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await screen.findByTestId('privacy-reset-button'));
    await user.type(await screen.findByTestId('reset-confirm-input'), 'RESET');
    await user.click(screen.getByTestId('reset-confirm-button'));
    expect(await screen.findByTestId('onboarding-language-step')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location-probe')).toHaveTextContent(/^\/$/));
    expect(screen.queryByTestId('restore-done-notice')).not.toBeInTheDocument();
    // 重置后不重开数据库，直接新建第一个人。
    const created = await services.facts.createPersonWithInitialFacts({
      person: { nickname: 'Test Dad', homeCountry: 'CA', trackingStartDate: '2026-01-01' },
      coverageFromTrackingStart: false,
    });
    expect(created.ok).toBe(true);
  });

  it('T18 the people list is empty after a reset: nobody stays selected', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await screen.findByTestId('privacy-reset-button'));
    await user.type(await screen.findByTestId('reset-confirm-input'), 'RESET');
    await user.click(screen.getByTestId('reset-confirm-button'));
    await screen.findByTestId('onboarding-language-step');
    expect(await nicknames(services)).toEqual([]);
    expect(screen.queryByTestId('nav-sidebar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('nav-bottom')).not.toBeInTheDocument();
  });
});

describe('app refresh after an ordinary settings change', () => {
  it('re-reads the settings but does not move the person to the overview', async () => {
    const services = await setup();
    const { user } = renderApp(services, { path: '/settings' });
    await user.click(await screen.findByTestId('backup-reminder-enabled-checkbox'));
    await screen.findByTestId('backup-reminder-frequency');
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/settings');
    expect(screen.getByTestId('settings-page')).toBeInTheDocument();
    // 别处写的设置也会被重读。
    await act(async () => {
      await services.settings.update({ backupReminderEnabled: false });
    });
    await waitFor(() =>
      expect(screen.getByTestId('backup-reminder-enabled-checkbox')).toHaveAttribute(
        'aria-checked',
        'false',
      ),
    );
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/settings');
  });
});
