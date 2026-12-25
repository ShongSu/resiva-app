import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { createTestServices, renderApp } from '../../test/appHarness';

/** 引导三步（functional-spec WF1，US1.1 至 US1.3）。 */
describe('OnboardingFlow', () => {
  it('offers exactly two languages and does not pick one automatically', async () => {
    const services = await createTestServices();
    renderApp(services);
    const step = await screen.findByTestId('onboarding-language-step');
    const buttons = within(step).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['English', '简体中文']);
    expect(await services.settings.get()).toMatchObject({ onboardingCompleted: false });
    expect(await services.facts.listPeople()).toHaveLength(0);
  });

  it('switches the interface to Chinese at once and stores the choice', async () => {
    const services = await createTestServices();
    const { user } = renderApp(services);
    await user.click(await screen.findByTestId('onboarding-language-zh-Hans-button'));
    expect(await screen.findByText('数据只保存在这台设备上')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('zh-Hans');
    expect((await services.settings.get()).language).toBe('zh-Hans');
  });

  it('shows the privacy points and disclaimer, and can go back to step 1', async () => {
    const services = await createTestServices();
    const { user } = renderApp(services);
    await user.click(await screen.findByTestId('onboarding-language-en-CA-button'));
    const privacy = await screen.findByTestId('onboarding-privacy-step');
    expect(privacy).toHaveTextContent('stored only in this browser');
    expect(privacy).toHaveTextContent('No account is needed');
    expect(privacy).toHaveTextContent('may clear stored data');
    expect(privacy).toHaveTextContent('not encrypted');
    expect(privacy).toHaveTextContent(
      'Resiva is an independent planning tool. It is not a government service and does not give legal advice. Results are for reference only.',
    );
    await user.click(screen.getByTestId('onboarding-privacy-back-button'));
    expect(screen.getByTestId('onboarding-language-step')).toBeInTheDocument();
  });

  it('keeps entered content and focuses the nickname when it is empty', async () => {
    const services = await createTestServices();
    const { user } = renderApp(services);
    await user.click(await screen.findByTestId('onboarding-language-en-CA-button'));
    await user.click(await screen.findByTestId('onboarding-privacy-continue-button'));
    const tracking = screen.getByTestId('onboarding-person-tracking-start-input');
    await user.type(tracking, '2026-01-01');
    await user.click(screen.getByTestId('onboarding-person-submit-button'));
    expect(screen.getByTestId('onboarding-person-nickname-error')).toHaveTextContent(
      'Please enter a nickname.',
    );
    expect(screen.getByTestId('onboarding-person-nickname-input')).toHaveFocus();
    expect(tracking).toHaveValue('2026-01-01');
    expect(await services.facts.listPeople()).toHaveLength(0);
  });

  it('rejects a future tracking start date and stays on step 3', async () => {
    const services = await createTestServices();
    const { user } = renderApp(services);
    await user.click(await screen.findByTestId('onboarding-language-en-CA-button'));
    await user.click(await screen.findByTestId('onboarding-privacy-continue-button'));
    await user.type(screen.getByTestId('onboarding-person-nickname-input'), 'Test Mom');
    await user.type(screen.getByTestId('onboarding-person-tracking-start-input'), '2027-01-01');
    await user.click(screen.getByTestId('onboarding-person-submit-button'));
    expect(screen.getByTestId('onboarding-person-tracking-start-error')).toHaveTextContent(
      'Can’t be a future date.',
    );
    expect(screen.getByTestId('onboarding-person-step')).toBeInTheDocument();
  });

  it('creates the person with PR and coverage periods, then shows the overview', async () => {
    const services = await createTestServices();
    const { user, storageManager } = renderApp(services);
    await user.click(await screen.findByTestId('onboarding-language-en-CA-button'));
    await user.click(await screen.findByTestId('onboarding-privacy-continue-button'));
    await user.type(screen.getByTestId('onboarding-person-nickname-input'), 'Test Mom');
    await user.type(screen.getByTestId('onboarding-person-tracking-start-input'), '2025-01-01');
    await user.type(screen.getByTestId('onboarding-person-pr-start-input'), '2025-01-01');
    await user.click(screen.getByTestId('onboarding-coverage-checkbox'));
    await user.click(screen.getByTestId('onboarding-person-submit-button'));

    const prCard = await screen.findByTestId(/^pr-card-/);
    const status = await within(prCard).findByTestId('card-status');
    expect(status).toHaveAttribute('data-status', 'first-five-years-achievable');
    const [person] = await services.facts.listPeople();
    const snapshot = await services.facts.getPersonSnapshot(person!.id);
    expect(snapshot.ok && snapshot.value.coveragePeriods).toEqual([
      expect.objectContaining({
        startDate: '2025-01-01',
        endDate: null,
        completenessAttested: true,
      }),
    ]);
    // 不放任何示例数据（AC1.3.3）。
    expect(await services.facts.listPeople()).toHaveLength(1);
    expect(await services.facts.listTrips()).toHaveLength(0);
    expect((await services.settings.get()).onboardingCompleted).toBe(true);
    expect(storageManager.persist).toHaveBeenCalledTimes(1);
  });
});
