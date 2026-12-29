import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { ApplicationInput, Id } from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';
import { createTestServices, renderApp, seedPerson, type SeedPerson } from '../../test/appHarness';

/** "申请"分组：添加、步骤、冲突、结束、改回进行中、删除、写入失败和登陆询问。只用虚构人物，日期写死（今天 2026-12-22）。 */
const KID: SeedPerson = { nickname: 'Test Kid', trackingStartDate: '2026-01-01' };

type User = ReturnType<typeof renderApp>['user'];

async function open(seed: SeedPerson = KID) {
  const services = await createTestServices();
  const id = await seedPerson(services, seed);
  const view = renderApp(services, { path: `/family/${id}` });
  await screen.findByTestId('applications-section');
  return { services, id, ...view };
}

async function seedApplication(
  services: StorageServices,
  id: Id,
  input: Partial<ApplicationInput> = {},
) {
  const saved = await services.facts.saveApplication({
    profileId: id,
    kind: 'pr',
    status: 'in-progress',
    endDate: null,
    steps: [],
    ...input,
  });
  if (!saved.ok) throw new Error(`SEED_APPLICATION_FAILED ${saved.error.code}`);
  return saved.value;
}

async function addStep(user: User, preset: string, date: string) {
  await user.selectOptions(screen.getByTestId('application-form-step-select'), preset);
  await user.type(screen.getByTestId('application-form-step-date-input'), date);
  await user.click(screen.getByTestId('application-form-step-add-button'));
}

async function applicationsOf(services: StorageServices, id: Id) {
  return (await services.facts.listApplicationsForProfiles([id])).applications;
}

describe('applications section: add and steps', () => {
  it('adds a PR application with steps and shows the days waited', async () => {
    const { user, services, id } = await open();
    expect(await screen.findByTestId('application-empty')).toHaveTextContent(
      'No applications yet.',
    );
    expect(screen.getByTestId('applications-plain-storage')).toHaveTextContent('plain text');
    expect(screen.getByTestId('applications-no-numbers')).toHaveTextContent('UCI');
    await user.click(screen.getByTestId('application-add-button'));
    await addStep(user, 'submitted', '2026-06-01');
    await addStep(user, 'biometrics', '2026-07-15');
    expect(screen.getAllByTestId('application-form-step-item')).toHaveLength(2);
    await user.click(screen.getByTestId('application-form-save-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('application-form-dialog')).not.toBeInTheDocument(),
    );
    const item = await screen.findByTestId('application-list-item');
    expect(within(item).getByTestId('application-heading')).toHaveTextContent(
      'PR application · In progress',
    );
    expect(within(item).getByTestId('application-days')).toHaveTextContent('Waiting 204 days');
    const steps = within(item).getAllByTestId('application-step-item');
    expect(steps[0]).toHaveTextContent('Jun 1, 2026');
    expect(steps[0]).toHaveTextContent('Submitted (AOR)');
    expect(steps[1]).toHaveTextContent('Biometrics');
    expect(screen.getByTestId('applications-status')).toHaveTextContent('Saved.');
    expect(await applicationsOf(services, id)).toHaveLength(1);
  });

  it('marks a recorded preset in the option text and does not allow choosing it again', async () => {
    const { user } = await open();
    await user.click(screen.getByTestId('application-add-button'));
    await addStep(user, 'submitted', '2026-06-01');
    const option = within(screen.getByTestId('application-form-step-select')).getByRole('option', {
      name: 'Submitted (AOR) (recorded)',
    });
    expect(option).toBeDisabled();
    // 选择自动移到下一个还没有记录的预设。
    expect(screen.getByTestId('application-form-step-select')).toHaveValue('biometrics');
  });

  it('adds the step typed in the "Add a step" bar when saving', async () => {
    const { user, services, id } = await open();
    await user.click(screen.getByTestId('application-add-button'));
    await user.type(screen.getByTestId('application-form-step-date-input'), '2026-06-01');
    await user.click(screen.getByTestId('application-form-save-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('application-form-dialog')).not.toBeInTheDocument(),
    );
    expect(await screen.findByTestId('application-step-item')).toHaveTextContent('Submitted (AOR)');
    const [saved] = await applicationsOf(services, id);
    expect(saved?.steps).toHaveLength(1);
  });

  it('shows an error and saves nothing when the "Add a step" bar is invalid', async () => {
    const { user, services, id } = await open();
    await user.click(screen.getByTestId('application-add-button'));
    await user.selectOptions(screen.getByTestId('application-form-step-select'), 'custom');
    await user.type(screen.getByTestId('application-form-step-date-input'), '2026-06-01');
    await user.click(screen.getByTestId('application-form-save-button'));
    expect(await screen.findByTestId('application-form-step-custom-error')).toBeInTheDocument();
    expect(screen.getByTestId('application-form-step-custom-input')).toHaveFocus();
    expect(screen.getByTestId('application-form-dialog')).toBeInTheDocument();
    expect(await applicationsOf(services, id)).toHaveLength(0);
  });

  it('rejects a future step date', async () => {
    const { user, services, id } = await open();
    await user.click(screen.getByTestId('application-add-button'));
    await addStep(user, 'submitted', '2027-01-05');
    expect(screen.getByTestId('application-form-step-date-error')).toHaveTextContent(
      'Can’t be a future date.',
    );
    expect(screen.queryByTestId('application-form-step-item')).not.toBeInTheDocument();
    expect(await applicationsOf(services, id)).toHaveLength(0);
  });
});

describe('applications section: conflict, end, reopen, delete', () => {
  it('says a second in-progress application of the same type is not allowed and saves nothing', async () => {
    const { user, services, id } = await open();
    await seedApplication(services, id);
    await screen.findByTestId('application-list-item');
    await user.click(screen.getByTestId('application-add-button'));
    await user.click(screen.getByTestId('application-form-save-button'));
    expect(await screen.findByTestId('application-form-kind-error')).toHaveTextContent(
      'PR application is already in progress for this person.',
    );
    expect(screen.getByTestId('application-form-dialog')).toBeInTheDocument();
    expect(await applicationsOf(services, id)).toHaveLength(1);
  });

  it('marks an application as ended, moves it to the ended list and focuses the status line', async () => {
    const { user, services, id } = await open();
    await seedApplication(services, id, {
      steps: [{ presetKey: 'submitted', date: '2026-06-01' }],
    });
    await user.click(await screen.findByTestId('application-end-button'));
    await user.type(screen.getByTestId('application-end-date-input'), '2026-12-01');
    await user.click(screen.getByTestId('application-end-confirm-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('application-end-dialog')).not.toBeInTheDocument(),
    );
    const item = await screen.findByTestId('application-ended-list');
    expect(within(item).getByTestId('application-heading')).toHaveTextContent(
      'PR application · Ended Dec 1, 2026',
    );
    expect(within(item).getByTestId('application-days')).toHaveTextContent('183 days in total');
    expect(screen.getByTestId('applications-status')).toHaveTextContent('Marked as ended.');
    await waitFor(() => expect(screen.getByTestId('applications-status')).toHaveFocus());
    const [saved] = await applicationsOf(services, id);
    expect(saved).toMatchObject({ status: 'ended', endDate: '2026-12-01' });
  });

  it('rejects an end date before the latest step and keeps the application in progress', async () => {
    const { user, services, id } = await open();
    await seedApplication(services, id, {
      steps: [{ presetKey: 'submitted', date: '2026-06-01' }],
    });
    await user.click(await screen.findByTestId('application-end-button'));
    await user.type(screen.getByTestId('application-end-date-input'), '2026-05-01');
    await user.click(screen.getByTestId('application-end-confirm-button'));
    expect(await screen.findByTestId('application-end-date-error')).toHaveTextContent(
      'The end date can’t be before the latest step.',
    );
    expect(screen.getByTestId('application-end-dialog')).toBeInTheDocument();
    const [saved] = await applicationsOf(services, id);
    expect(saved?.status).toBe('in-progress');
  });

  it('puts an ended application back in progress', async () => {
    const { user, services, id } = await open();
    await seedApplication(services, id, { status: 'ended', endDate: '2026-11-01' });
    await user.click(await screen.findByTestId('application-reopen-button'));
    await waitFor(() => expect(screen.getByTestId('applications-status')).toHaveFocus());
    expect(screen.getByTestId('applications-status')).toHaveTextContent('Back in progress.');
    expect(await screen.findByTestId('application-list')).toBeInTheDocument();
    const [saved] = await applicationsOf(services, id);
    expect(saved).toMatchObject({ status: 'in-progress', endDate: null });
  });

  it('shows the conflict and leaves the ended application as it was when reopening clashes', async () => {
    const { user, services, id } = await open();
    await seedApplication(services, id, { status: 'ended', endDate: '2026-05-01' });
    await seedApplication(services, id);
    await user.click(await screen.findByTestId('application-reopen-button'));
    const status = screen.getByTestId('applications-status');
    await waitFor(() =>
      expect(status).toHaveTextContent('PR application is already in progress for this person.'),
    );
    expect(status).toHaveFocus();
    expect(screen.getByTestId('application-ended-list')).toBeInTheDocument();
    const stored = await applicationsOf(services, id);
    expect(stored.filter((app) => app.status === 'in-progress')).toHaveLength(1);
  });

  it('asks before deleting, deletes the application and focuses the status line', async () => {
    const { user, services, id } = await open();
    await seedApplication(services, id);
    await user.click(await screen.findByTestId('application-delete-button'));
    expect(screen.getByTestId('application-delete-dialog')).toHaveTextContent(
      'PR application and all its steps will be deleted.',
    );
    await user.click(screen.getByTestId('application-delete-cancel-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('application-delete-dialog')).not.toBeInTheDocument(),
    );
    expect(await applicationsOf(services, id)).toHaveLength(1);
    await user.click(screen.getByTestId('application-delete-button'));
    await user.click(screen.getByTestId('application-delete-confirm-button'));
    expect(await screen.findByTestId('application-empty')).toBeInTheDocument();
    expect(screen.getByTestId('applications-status')).toHaveTextContent('Application deleted.');
    await waitFor(() => expect(screen.getByTestId('applications-status')).toHaveFocus());
    expect(await applicationsOf(services, id)).toHaveLength(0);
  });
});

describe('applications section: write failure', () => {
  it('shows the save-failed message, keeps the dialog content and logs only the error code', async () => {
    const { user, services, id } = await open();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.facts, 'saveApplication').mockRejectedValue(new Error('disk'));
    await user.click(screen.getByTestId('application-add-button'));
    await addStep(user, 'submitted', '2026-06-01');
    await user.click(screen.getByTestId('application-form-save-button'));
    expect(await screen.findByTestId('application-form-failed')).toHaveTextContent(
      'Save failed. Nothing was changed.',
    );
    expect(screen.getByTestId('application-form-dialog')).toBeInTheDocument();
    expect(screen.getAllByTestId('application-form-step-item')).toHaveLength(1);
    expect(spy.mock.calls).toEqual([['RESIVA_ERROR STORAGE_WRITE_FAILED']]);
    expect(await applicationsOf(services, id)).toHaveLength(0);
  });
});

describe('applications section: landing prompt', () => {
  async function saveLanding(user: User) {
    await user.click(screen.getByTestId('application-add-button'));
    await addStep(user, 'landing', '2026-12-01');
    await user.click(screen.getByTestId('application-form-save-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('application-form-dialog')).not.toBeInTheDocument(),
    );
  }

  it('adds a PR status period from the landing date when the person says yes', async () => {
    const { user, services, id } = await open();
    await saveLanding(user);
    expect(await screen.findByTestId('landing-prompt-dialog')).toHaveTextContent('Dec 1, 2026');
    await user.click(screen.getByTestId('landing-prompt-add-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('landing-prompt-dialog')).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('applications-status')).toHaveTextContent('PR status period added.');
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.statusPeriods).toEqual([
      expect.objectContaining({
        statusType: 'permanent-resident',
        startDate: '2026-12-01',
        endDate: null,
      }),
    ]);
  });

  it('adds nothing when the person says no', async () => {
    const { user, services, id } = await open();
    await saveLanding(user);
    await user.click(await screen.findByTestId('landing-prompt-skip-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('landing-prompt-dialog')).not.toBeInTheDocument(),
    );
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.statusPeriods).toHaveLength(0);
    expect(await applicationsOf(services, id)).toHaveLength(1);
  });

  it('does not ask when a PR status period already starts on the landing date', async () => {
    const { user } = await open({ ...KID, prStartDate: '2026-12-01' });
    await saveLanding(user);
    expect(await screen.findByTestId('application-step-item')).toHaveTextContent('Landing');
    expect(screen.queryByTestId('landing-prompt-dialog')).not.toBeInTheDocument();
  });

  it('says the status period was not added when it overlaps another status period', async () => {
    const { user, services, id } = await open();
    const worker = await services.facts.saveStatusPeriod({
      profileId: id,
      country: 'CA',
      statusType: 'temporary-worker',
      startDate: '2026-11-01',
      endDate: null,
    });
    expect(worker.ok).toBe(true);
    await screen.findByTestId('applications-section');
    await saveLanding(user);
    await user.click(await screen.findByTestId('landing-prompt-add-button'));
    const status = screen.getByTestId('applications-status');
    await waitFor(() =>
      expect(status).toHaveTextContent('The PR status period was not added because it overlaps'),
    );
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.statusPeriods).toHaveLength(1);
  });
});
