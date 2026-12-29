import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { StorageFailure } from '@resiva/domain';
import { createTestServices, renderApp, seedPerson, type SeedPerson } from '../../test/appHarness';

/** 人员详情的六个分组、归档、永久删除和切换器（functional-spec WF1 至 WF6）。只用虚构人物，日期写死。 */
const MOM: SeedPerson = {
  nickname: 'Test Mom',
  trackingStartDate: '2018-01-01',
  prStartDate: '2021-03-01',
};
const DAD: SeedPerson = {
  nickname: 'Test Dad',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
  trips: [['2026-07-01', '2026-07-10']],
};
const KID: SeedPerson = { nickname: 'Test Kid', trackingStartDate: '2024-01-01' };

async function open(seed: SeedPerson, hash = '') {
  const services = await createTestServices();
  const id = await seedPerson(services, seed);
  const view = renderApp(services, { path: `/family/${id}${hash}` });
  await screen.findByTestId('person-detail');
  return { services, id, ...view };
}

async function typeInto(user: ReturnType<typeof renderApp>['user'], testId: string, value: string) {
  await user.clear(screen.getByTestId(testId));
  await user.type(screen.getByTestId(testId), value);
}

describe('person detail: sections and anchors', () => {
  it('shows seven collapsible sections with fixed ids', async () => {
    await open(MOM);
    for (const id of [
      'profile',
      'status',
      'coverage',
      'special',
      'documents',
      'applications',
      'manage',
    ]) {
      const section = document.getElementById(`section-${id}`);
      expect(section?.tagName, id).toBe('DETAILS');
      expect(section).toHaveProperty('open', true);
    }
  });

  it('shows only the profile section for a new person', async () => {
    const services = await createTestServices();
    await services.settings.update({ onboardingCompleted: true });
    renderApp(services, { path: '/family/new' });
    await screen.findByTestId('person-new');
    expect(document.getElementById('section-profile')).not.toBeNull();
    expect(document.getElementById('section-status')).toBeNull();
    expect(document.getElementById('section-manage')).toBeNull();
  });

  it('opens and focuses the section named in the address', async () => {
    await open(MOM, '#section-documents');
    await waitFor(() => expect(screen.getByTestId('section-documents-summary')).toHaveFocus());
    expect(screen.getByTestId('section-documents')).toHaveProperty('open', true);
  });
});

describe('person detail: status timeline', () => {
  it('adds an open-ended PR period and lists it as "from … until now" (T4)', async () => {
    const { user } = await open(KID);
    expect(screen.getByTestId('status-empty')).toBeInTheDocument();
    await user.click(screen.getByTestId('status-add-button'));
    await user.type(screen.getByTestId('status-form-start-input'), '2024-03-01');
    await user.click(screen.getByTestId('status-form-save-button'));
    await waitFor(() =>
      expect(screen.getByTestId('status-list-item')).toHaveTextContent(
        'PR, from Mar 1, 2024 until now',
      ),
    );
    expect(screen.getByTestId('status-announcement')).toHaveTextContent('Saved.');
  });

  it('rejects an overlap, names the other period and keeps the input (T1)', async () => {
    const { user, services, id } = await open(MOM);
    await user.click(screen.getByTestId('status-add-button'));
    await user.selectOptions(screen.getByTestId('status-form-type-select'), 'temporary-worker');
    await user.type(screen.getByTestId('status-form-start-input'), '2020-01-01');
    await user.type(screen.getByTestId('status-form-end-input'), '2021-03-01');
    await user.click(screen.getByTestId('status-form-save-button'));
    expect(await screen.findByTestId('status-form-overlap')).toHaveTextContent(
      'Overlaps PR, from Mar 1, 2021 until now.',
    );
    expect(screen.getByTestId('status-form-start-input')).toHaveValue('2020-01-01');
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.statusPeriods).toHaveLength(1);
  });

  it('accepts a period that ends the day before the next one starts (T2)', async () => {
    const { user } = await open(MOM);
    await user.click(screen.getByTestId('status-add-button'));
    await user.selectOptions(screen.getByTestId('status-form-type-select'), 'temporary-worker');
    await user.type(screen.getByTestId('status-form-start-input'), '2020-01-01');
    await user.type(screen.getByTestId('status-form-end-input'), '2021-02-28');
    await user.click(screen.getByTestId('status-form-save-button'));
    await waitFor(() => expect(screen.getAllByTestId('status-list-item')).toHaveLength(2));
    expect(screen.getAllByTestId('status-list-item')[0]).toHaveTextContent(
      'Worker, Jan 1, 2020 to Feb 28, 2021',
    );
  });

  it('shows a dashed row for a gap between periods and an estimated mark (T5)', async () => {
    const { services, id } = await open(KID);
    const base = { profileId: id, country: 'CA' as const };
    await services.facts.saveStatusPeriod({
      ...base,
      statusType: 'temporary-worker',
      startDate: '2018-01-01',
      endDate: '2019-12-31',
      certainty: 'estimated',
    });
    await services.facts.saveStatusPeriod({
      ...base,
      statusType: 'permanent-resident',
      startDate: '2020-01-31',
      endDate: null,
    });
    expect(await screen.findByTestId('status-gap-row')).toHaveTextContent(
      'Jan 1, 2020 to Jan 30, 2020: no status recorded',
    );
    expect(screen.getByTestId('status-estimated-badge')).toHaveTextContent('Estimated');
  });

  it('rejects an end before the start and a future start (T3, T18)', async () => {
    const { user, services, id } = await open(KID);
    await user.click(screen.getByTestId('status-add-button'));
    await user.type(screen.getByTestId('status-form-start-input'), '2024-05-01');
    await user.type(screen.getByTestId('status-form-end-input'), '2024-04-01');
    await user.click(screen.getByTestId('status-form-save-button'));
    expect(screen.getByTestId('status-form-end-error')).toHaveTextContent(
      'The end date can’t be before the start date.',
    );
    await typeInto(user, 'status-form-start-input', '2027-01-05');
    await user.clear(screen.getByTestId('status-form-end-input'));
    await user.click(screen.getByTestId('status-form-save-button'));
    expect(screen.getByTestId('status-form-start-error')).toHaveTextContent(
      'Can’t be a future date.',
    );
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.statusPeriods).toHaveLength(0);
  });

  it('deletes a status period after confirmation', async () => {
    const { user, services, id } = await open(MOM);
    await user.click(screen.getByTestId('status-delete-button'));
    expect(screen.getByTestId('status-delete-dialog')).toHaveTextContent('PR, from Mar 1, 2021');
    await user.click(screen.getByTestId('status-delete-confirm-button'));
    await waitFor(() => expect(screen.getByTestId('status-empty')).toBeInTheDocument());
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.statusPeriods).toHaveLength(0);
  });
});

describe('person detail: special cases', () => {
  it('rejects overlapping PR exceptions and shows the other one (T7)', async () => {
    const { user, services, id } = await open(MOM);
    await services.facts.saveRuleException({
      profileId: id,
      category: 'accompanying-citizen',
      startDate: '2022-01-01',
      endDate: '2022-06-30',
    });
    await screen.findByTestId('exception-list-item');
    await user.click(screen.getByTestId('exception-add-button'));
    expect(screen.getByTestId('exception-form-notice')).toHaveTextContent(
      'doesn’t decide whether an exception applies',
    );
    await user.type(screen.getByTestId('exception-form-start-input'), '2022-06-30');
    await user.type(screen.getByTestId('exception-form-end-input'), '2022-12-31');
    await user.click(screen.getByTestId('exception-form-save-button'));
    expect(await screen.findByTestId('exception-form-overlap')).toHaveTextContent(
      'Overlaps Accompanying a Canadian citizen spouse or parent, Jan 1, 2022 to Jun 30, 2022.',
    );
  });

  it('rejects an exception whose end is before its start or whose start is in the future (T15)', async () => {
    const { user } = await open(MOM);
    await user.click(screen.getByTestId('exception-add-button'));
    await user.type(screen.getByTestId('exception-form-start-input'), '2022-05-01');
    await user.type(screen.getByTestId('exception-form-end-input'), '2022-04-01');
    await user.click(screen.getByTestId('exception-form-save-button'));
    expect(screen.getByTestId('exception-form-end-error')).toHaveTextContent(
      'The end date can’t be before the start date.',
    );
    await typeInto(user, 'exception-form-start-input', '2027-01-01');
    await user.clear(screen.getByTestId('exception-form-end-input'));
    await user.click(screen.getByTestId('exception-form-save-button'));
    expect(screen.getByTestId('exception-form-start-error')).toHaveTextContent(
      'Can’t be a future date.',
    );
  });

  it('saves an exclusion period with a future end date and marks it unverified (T17)', async () => {
    const { user, services, id } = await open(MOM);
    await user.click(screen.getByTestId('exclusion-add-button'));
    expect(screen.getByTestId('exclusion-form-notice')).toHaveTextContent(
      'don’t affect the PR residency obligation',
    );
    await user.type(screen.getByTestId('exclusion-form-start-input'), '2026-06-01');
    await user.type(screen.getByTestId('exclusion-form-end-input'), '2027-06-30');
    await user.click(screen.getByTestId('exclusion-form-save-button'));
    const item = await screen.findByTestId('exclusion-list-item');
    expect(item).toHaveTextContent('Incarceration, Jun 1, 2026 to Jun 30, 2027');
    expect(item).toHaveTextContent('Unverified');
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.exclusionPeriods[0]?.endDate).toBe('2027-06-30');
  });

  it('rejects an exclusion period that overlaps an ongoing one (T16)', async () => {
    const { user, services, id } = await open(MOM);
    await services.facts.saveExclusionPeriod({
      profileId: id,
      exclusionType: 'probation',
      startDate: '2025-01-01',
      endDate: null,
    });
    await screen.findByTestId('exclusion-list-item');
    await user.click(screen.getByTestId('exclusion-add-button'));
    await user.type(screen.getByTestId('exclusion-form-start-input'), '2026-01-01');
    await user.type(screen.getByTestId('exclusion-form-end-input'), '2026-02-01');
    await user.click(screen.getByTestId('exclusion-form-save-button'));
    expect(await screen.findByTestId('exclusion-form-overlap')).toHaveTextContent(
      'Overlaps Probation, from Jan 1, 2025, ongoing.',
    );
  });

  it('deletes an exception after confirmation', async () => {
    const { user, services, id } = await open(MOM);
    await services.facts.saveRuleException({
      profileId: id,
      category: 'full-time-canadian-business',
      startDate: '2022-01-01',
      endDate: null,
    });
    await user.click(await screen.findByTestId('exception-delete-button'));
    await user.click(screen.getByTestId('exception-delete-confirm-button'));
    await waitFor(() => expect(screen.getByTestId('exception-empty')).toBeInTheDocument());
  });
});

describe('person detail: documents', () => {
  it('saves a document with only the type and the expiry date (T8)', async () => {
    const { user } = await open(MOM);
    await user.click(screen.getByTestId('document-add-button'));
    await user.type(screen.getByTestId('document-form-expiry-input'), '2030-05-05');
    await user.click(screen.getByTestId('document-form-save-button'));
    const item = await screen.findByTestId('document-list-item');
    expect(item).toHaveTextContent('PR card');
    expect(item).toHaveTextContent('Expires May 5, 2030');
    expect(screen.queryByTestId('document-expired-badge')).not.toBeInTheDocument();
  });

  it('requires the expiry date and limits the nickname to 40 characters (T19)', async () => {
    const { user, services, id } = await open(MOM);
    await user.click(screen.getByTestId('document-add-button'));
    await user.click(screen.getByTestId('document-form-save-button'));
    expect(screen.getByTestId('document-form-expiry-error')).toHaveTextContent(
      'Please enter the expiry date.',
    );
    await user.type(screen.getByTestId('document-form-expiry-input'), '2030-05-05');
    await user.type(screen.getByTestId('document-form-nickname-input'), 'x'.repeat(41));
    await user.click(screen.getByTestId('document-form-save-button'));
    expect(screen.getByTestId('document-form-nickname-error')).toHaveTextContent(
      'Nicknames can be at most 40 characters.',
    );
    const snapshot = await services.facts.getPersonSnapshot(id);
    expect(snapshot.ok && snapshot.value.documents).toHaveLength(0);
  });

  it('marks an expired document with text and shows its nickname', async () => {
    const { services, id } = await open(MOM);
    await services.facts.saveDocument({
      profileId: id,
      documentType: 'passport',
      expiryDate: '2026-01-01',
      nickname: 'Test passport',
    });
    const item = await screen.findByTestId('document-list-item');
    expect(item).toHaveTextContent('Passport (Test passport)');
    expect(screen.getByTestId('document-expired-badge')).toHaveTextContent('Expired');
  });

  it('shows the plain-storage notices and the no-numbers reminder in both languages', async () => {
    const english = await open(MOM);
    expect(screen.getByTestId('special-plain-storage')).toHaveTextContent('plain text');
    expect(screen.getByTestId('documents-plain-storage')).toHaveTextContent('plain text');
    expect(screen.getByTestId('documents-no-numbers')).toHaveTextContent(
      'Don’t enter document numbers',
    );
    english.unmount();

    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await services.settings.update({ language: 'zh-Hans' });
    renderApp(services, { path: `/family/${id}` });
    await screen.findByTestId('person-detail');
    expect(screen.getByTestId('special-plain-storage')).toHaveTextContent('明文');
    expect(screen.getByTestId('documents-plain-storage')).toHaveTextContent('明文');
    expect(screen.getByTestId('documents-no-numbers')).toHaveTextContent('不要填写证件号');
  });
});

describe('person list, archive and restore', () => {
  it('archives a person, hides them and shows them again with the toggle (T9)', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    const dadId = await seedPerson(services, DAD);
    const { user } = renderApp(services, { path: `/family/${dadId}` });
    await user.click(await screen.findByTestId('manage-archive-button'));
    expect(screen.getByTestId('archive-dialog')).toHaveTextContent('All their records are kept');
    await user.click(screen.getByTestId('archive-confirm-button'));
    await screen.findByTestId('family-page');
    await waitFor(() => expect(screen.getAllByTestId('person-list-link')).toHaveLength(1));
    expect(screen.getByTestId('person-list-link')).toHaveTextContent('Test Mom');
    expect(screen.getByText('Show archived (1)')).toBeInTheDocument();
    await user.click(screen.getByTestId('family-show-archived-toggle'));
    expect(screen.getAllByTestId('person-list-link')).toHaveLength(2);
    expect(screen.getByTestId('person-archived-badge')).toHaveTextContent('Archived');
    expect((await services.facts.listPeople({ includeArchived: true })).length).toBe(2);
  });

  it('restores an archived person from the manage section', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await services.facts.setArchived(id, true);
    const { user } = renderApp(services, { path: `/family/${id}` });
    expect(await screen.findByTestId('manage-archived-note')).toBeInTheDocument();
    await user.click(screen.getByTestId('manage-restore-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('manage-archived-note')).not.toBeInTheDocument(),
    );
    expect((await services.facts.listPeople()).map((person) => person.nickname)).toEqual([
      'Test Mom',
    ]);
  });

  it('hides the toggle when nobody is archived and shows each person’s coverage state', async () => {
    const services = await createTestServices();
    await seedPerson(services, { ...MOM, trackingStartDate: '2026-01-01', coverage: true });
    await seedPerson(services, KID);
    renderApp(services, { path: '/family' });
    await waitFor(() => expect(screen.getAllByTestId('person-coverage-state')).toHaveLength(2));
    const [first, second] = screen.getAllByTestId('person-coverage-state');
    expect(first).toHaveTextContent('Record coverage: complete');
    expect(second).toHaveTextContent('Record coverage: has gaps');
    expect(screen.queryByTestId('family-show-archived-toggle')).not.toBeInTheDocument();
  });
});

describe('person switcher and overview when people are archived', () => {
  it('moves to the first active person when the current one is archived, then shows the empty state', async () => {
    const services = await createTestServices();
    const momId = await seedPerson(services, MOM);
    const dadId = await seedPerson(services, DAD);
    const { user } = renderApp(services, { path: '/' });
    const select = await screen.findByTestId('person-switcher-select');
    // 总览默认显示全部家人；选 Test Mom 只看她。
    await user.selectOptions(select, momId);
    expect(select).toHaveValue(momId);
    await services.facts.setArchived(momId, true);
    await waitFor(() => expect(screen.getByTestId('person-switcher-select')).toHaveValue(dadId));
    // 选项是"全部家人"加 Test Dad。
    expect(
      within(screen.getByTestId('person-switcher-select')).getAllByRole('option'),
    ).toHaveLength(2);
    await services.facts.setArchived(dadId, true);
    expect(await screen.findByTestId('overview-all-archived')).toHaveTextContent(
      'Everyone is archived.',
    );
    await user.click(screen.getByTestId('overview-go-family-button'));
    expect(await screen.findByTestId('family-all-archived')).toBeInTheDocument();
  });
});

describe('permanent delete', () => {
  async function openDelete() {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    const dadId = await seedPerson(services, DAD);
    const view = renderApp(services, { path: `/family/${dadId}` });
    await view.user.click(await screen.findByTestId('manage-delete-button'));
    return { services, dadId, ...view };
  }

  it('lists the counts and the backup advice, with focus on Cancel (T13)', async () => {
    await openDelete();
    expect(await screen.findByTestId('delete-summary')).toBeInTheDocument();
    expect(screen.getByTestId('delete-summary-statusPeriods')).toHaveTextContent('1 status period');
    expect(screen.getByTestId('delete-summary-coveragePeriods')).toHaveTextContent(
      '1 coverage period',
    );
    expect(screen.getByTestId('delete-summary-documents')).toHaveTextContent('0 documents');
    expect(screen.getByTestId('delete-summary-participations')).toHaveTextContent('1 trip record');
    expect(screen.getByTestId('delete-summary-trips')).toHaveTextContent(
      '1 trip has only this person',
    );
    expect(screen.getByTestId('delete-dialog')).toHaveTextContent('We recommend backing up first.');
    expect(screen.getByTestId('delete-cancel-button')).toHaveFocus();
  });

  it('changes nothing when cancelled (T12)', async () => {
    const { user, services } = await openDelete();
    await screen.findByTestId('delete-summary');
    await user.click(screen.getByTestId('delete-cancel-button'));
    await waitFor(() => expect(screen.queryByTestId('delete-dialog')).not.toBeInTheDocument());
    expect(await services.facts.listPeople()).toHaveLength(2);
    expect(await services.facts.listTrips()).toHaveLength(1);
  });

  it('deletes the person, goes to the family list and shows the real counts', async () => {
    const { user, services, dadId } = await openDelete();
    await screen.findByTestId('delete-summary');
    await user.click(screen.getByTestId('delete-confirm-button'));
    const notice = await screen.findByTestId('family-deleted');
    expect(notice).toHaveTextContent('Deleted Test Dad.');
    expect(notice).toHaveTextContent('Removed 3 records.');
    expect(notice).toHaveTextContent('1 trip with only this person was also deleted.');
    expect(await services.facts.getPersonSnapshot(dadId)).toMatchObject({ ok: false });
    expect(await services.facts.listTrips()).toHaveLength(0);
  });

  it('disables Delete when the preview fails', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, DAD);
    vi.spyOn(services.facts, 'previewDeletePerson').mockRejectedValue(
      new StorageFailure('UNKNOWN'),
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = renderApp(services, { path: `/family/${id}` });
    await user.click(await screen.findByTestId('manage-delete-button'));
    expect(await screen.findByTestId('delete-preview-failed')).toHaveTextContent(
      'Can’t count the data to delete.',
    );
    expect(screen.getByTestId('delete-confirm-button')).toBeDisabled();
  });

  it('keeps the dialog open with a message when the delete fails', async () => {
    const { user, services } = await openDelete();
    vi.spyOn(services.facts, 'deletePerson').mockRejectedValue(
      new StorageFailure('TRANSACTION_ABORTED'),
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await screen.findByTestId('delete-summary');
    await user.click(screen.getByTestId('delete-confirm-button'));
    expect(await screen.findByTestId('delete-failed')).toHaveTextContent(
      'Delete failed. Nothing was changed.',
    );
    expect(screen.getByTestId('delete-confirm-button')).toBeEnabled();
    expect(await services.facts.listPeople()).toHaveLength(2);
  });
});

describe('console output and keyboard use', () => {
  it('logs only error codes, never nicknames or dates, on failure paths', async () => {
    const { user, services, id } = await open(DAD);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.facts, 'saveStatusPeriod').mockRejectedValue(
      new StorageFailure('QUOTA_EXCEEDED'),
    );
    vi.spyOn(services.facts, 'deletePerson').mockRejectedValue(
      new StorageFailure('TRANSACTION_ABORTED'),
    );
    await user.click(screen.getByTestId('status-add-button'));
    await user.type(screen.getByTestId('status-form-start-input'), '2019-01-01');
    await user.type(screen.getByTestId('status-form-end-input'), '2019-12-31');
    await user.click(screen.getByTestId('status-form-save-button'));
    await screen.findByText('Save failed. Nothing was changed.');
    await user.click(screen.getByTestId('status-form-cancel-button'));
    await user.click(screen.getByTestId('manage-delete-button'));
    await screen.findByTestId('delete-summary');
    await user.click(screen.getByTestId('delete-confirm-button'));
    await screen.findByTestId('delete-failed');
    // 校验失败路径也不输出内容。
    await user.click(screen.getByTestId('delete-cancel-button'));
    await user.click(screen.getByTestId('status-add-button'));
    await user.type(screen.getByTestId('status-form-start-input'), '2024-05-01');
    await user.type(screen.getByTestId('status-form-end-input'), '2024-04-01');
    await user.click(screen.getByTestId('status-form-save-button'));
    const logged = spy.mock.calls.map((call) => String(call[0]));
    expect(logged).toEqual(
      expect.arrayContaining(['RESIVA_ERROR QUOTA_EXCEEDED', 'RESIVA_ERROR TRANSACTION_ABORTED']),
    );
    const serialized = JSON.stringify(spy.mock.calls);
    for (const secret of ['Test Dad', '2019', '2024', id]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it('adds a status period with the keyboard only', async () => {
    const { user, services, id } = await open(KID);
    screen.getByTestId('status-add-button').focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByTestId('status-form-type-select')).toHaveFocus());
    await user.tab();
    expect(screen.getByTestId('status-form-start-input')).toHaveFocus();
    await user.keyboard('2024-03-01{Enter}');
    await waitFor(async () => {
      const snapshot = await services.facts.getPersonSnapshot(id);
      expect(snapshot.ok && snapshot.value.statusPeriods).toHaveLength(1);
    });
  });

  it('cancels a permanent delete with the keyboard only', async () => {
    const { services, user } = await open(DAD);
    screen.getByTestId('manage-delete-button').focus();
    await user.keyboard('{Enter}');
    await screen.findByTestId('delete-summary');
    expect(screen.getByTestId('delete-cancel-button')).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByTestId('delete-dialog')).not.toBeInTheDocument());
    expect(await services.facts.listPeople()).toHaveLength(1);
  });
});
