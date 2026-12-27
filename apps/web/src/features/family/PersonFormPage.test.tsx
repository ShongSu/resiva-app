import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/** 家庭区域、档案分组和"记录覆盖"分组（functional-spec WF2、WF6）。 */
const MOM = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
} as const;

async function prPeriods(services: Awaited<ReturnType<typeof createTestServices>>, id: string) {
  const snapshot = await services.facts.getPersonSnapshot(id);
  return snapshot.ok ? snapshot.value.statusPeriods : [];
}

describe('FamilyPage and PersonForm', () => {
  it('lists people with their PR approval date', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    await seedPerson(services, { nickname: 'Test Kid', trackingStartDate: '2024-01-01' });
    renderApp(services, { path: '/family' });
    await waitFor(() =>
      expect(screen.getAllByTestId('person-list-link')[0]).toHaveTextContent(
        'PR approval: Jan 1, 2020',
      ),
    );
    expect(screen.getAllByTestId('person-list-link')[1]).toHaveTextContent(
      'PR approval date not entered',
    );
  });

  it('has no PR approval date field when editing; the profile save leaves the PR period alone', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    const [before] = await prPeriods(services, id);
    const { user } = renderApp(services, { path: `/family/${id}` });
    const nickname = await screen.findByTestId('person-form-nickname-input');
    expect(screen.queryByTestId('person-form-pr-start-input')).not.toBeInTheDocument();
    await user.clear(nickname);
    await user.type(nickname, 'Test Mama');
    await user.click(screen.getByTestId('person-form-save-button'));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect((await services.facts.listPeople())[0]?.nickname).toBe('Test Mama');
    expect(await prPeriods(services, id)).toEqual([before]);
  });

  it('creates a person with only the required fields and opens their page', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    const { user } = renderApp(services, { path: '/family' });
    await user.click(await screen.findByTestId('family-add-person-button'));
    await user.type(await screen.findByTestId('person-form-nickname-input'), 'Test Kid');
    await user.type(screen.getByTestId('person-form-tracking-start-input'), '2025-01-01');
    await user.click(screen.getByTestId('person-form-save-button'));
    expect(await screen.findByTestId('coverage-section')).toBeInTheDocument();
    expect(screen.getByText('Saved.')).toBeInTheDocument();
    const people = await services.facts.listPeople();
    expect(people.map((person) => person.nickname)).toEqual(['Test Mom', 'Test Kid']);
  });

  it('creates a person together with the PR period in one save', async () => {
    const services = await createTestServices();
    await services.settings.update({ onboardingCompleted: true });
    const { user } = renderApp(services, { path: '/family/new' });
    await user.type(await screen.findByTestId('person-form-nickname-input'), 'Test Kid');
    await user.type(screen.getByTestId('person-form-tracking-start-input'), '2025-01-01');
    await user.type(screen.getByTestId('person-form-pr-start-input'), '2025-02-01');
    await user.click(screen.getByTestId('person-form-save-button'));
    expect(await screen.findByTestId('coverage-section')).toBeInTheDocument();
    const [kid] = await services.facts.listPeople();
    expect(await prPeriods(services, kid!.id)).toEqual([
      expect.objectContaining({ statusType: 'permanent-resident', startDate: '2025-02-01' }),
    ]);
  });

  it('shows the birth date field on the new-person page, saves it and shows it on the detail page', async () => {
    const services = await createTestServices();
    await services.settings.update({ onboardingCompleted: true });
    const { user } = renderApp(services, { path: '/family/new' });
    await user.type(await screen.findByTestId('person-form-nickname-input'), 'Test Kid');
    await user.type(screen.getByTestId('person-form-tracking-start-input'), '2025-01-01');
    await user.type(screen.getByTestId('person-form-birth-input'), '2000-06-15');
    await user.click(screen.getByTestId('person-form-save-button'));
    expect(await screen.findByTestId('coverage-section')).toBeInTheDocument();
    expect(await screen.findByTestId('person-form-birth-input')).toHaveValue('2000-06-15');
    const [kid] = await services.facts.listPeople();
    expect(kid?.birthDate).toBe('2000-06-15');
  });

  it('shows an error for a future birth date on the new-person page and saves nothing', async () => {
    const services = await createTestServices();
    await services.settings.update({ onboardingCompleted: true });
    const { user } = renderApp(services, { path: '/family/new' });
    await user.type(await screen.findByTestId('person-form-nickname-input'), 'Test Kid');
    await user.type(screen.getByTestId('person-form-tracking-start-input'), '2025-01-01');
    await user.type(screen.getByTestId('person-form-birth-input'), '2027-01-01');
    await user.click(screen.getByTestId('person-form-save-button'));
    expect(await screen.findByTestId('person-form-birth-error')).toBeInTheDocument();
    expect(await services.facts.listPeople()).toHaveLength(0);
  });

  it('shows a field error for a too-long nickname and saves nothing', async () => {
    const services = await createTestServices();
    await services.settings.update({ onboardingCompleted: true });
    const { user } = renderApp(services, { path: '/family/new' });
    await user.type(await screen.findByTestId('person-form-nickname-input'), 'x'.repeat(41));
    await user.type(screen.getByTestId('person-form-tracking-start-input'), '2025-01-01');
    await user.click(screen.getByTestId('person-form-save-button'));
    expect(screen.getByTestId('person-form-nickname-error')).toHaveTextContent(
      'Nicknames can be at most 40 characters.',
    );
    expect(await services.facts.listPeople()).toHaveLength(0);
  });

  it('adds an open-ended coverage period and recalculates when it is withdrawn', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
    });
    const { user } = renderApp(services, { path: `/family/${id}` });
    expect(await screen.findByTestId('coverage-empty')).toBeInTheDocument();
    await user.click(screen.getByTestId('coverage-add-button'));
    await user.type(screen.getByTestId('coverage-form-start-input'), '2020-01-01');
    await user.click(screen.getByTestId('coverage-form-save-button'));
    expect(await screen.findByTestId('coverage-list-item')).toHaveTextContent(
      'Jan 1, 2020 until now',
    );
    expect(screen.getByTestId('coverage-list-item')).toHaveTextContent('Complete');

    await user.click(screen.getByTestId('coverage-edit-button'));
    await user.click(screen.getByTestId('coverage-form-attested-checkbox'));
    await user.click(screen.getByTestId('coverage-form-save-button'));
    await waitFor(() =>
      expect(screen.getByTestId('coverage-list-item')).toHaveTextContent('Not confirmed complete'),
    );
    await user.click(screen.getByTestId('nav-overview-link'));
    const prCard = await screen.findByTestId(`pr-card-${id}`);
    expect(await within(prCard).findByTestId('card-status')).toHaveAttribute(
      'data-status',
      'needs-review',
    );
  });

  it('rejects a coverage end date before its start date', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    const { user } = renderApp(services, { path: `/family/${id}` });
    await user.click(await screen.findByTestId('coverage-add-button'));
    await user.type(screen.getByTestId('coverage-form-start-input'), '2024-05-01');
    await user.type(screen.getByTestId('coverage-form-end-input'), '2024-04-01');
    await user.click(screen.getByTestId('coverage-form-save-button'));
    expect(screen.getByTestId('coverage-form-end-error')).toHaveTextContent(
      'The end date can’t be before the start date.',
    );
  });
});
