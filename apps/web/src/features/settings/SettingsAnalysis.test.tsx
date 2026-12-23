import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/**
 * 设置里的入籍安全余量和证件提醒范围（functional-spec T32、T22，US4.5）。
 * 安全余量只接受 0 至 365 的整数；错误显示在字段下方，被拒绝的值不会保存。
 */
async function openSettings() {
  const services = await createTestServices();
  await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    prStartDate: '2020-01-01',
    coverage: true,
  });
  const view = renderApp(services, { path: '/settings' });
  const input = (await screen.findByTestId('settings-margin-input')) as HTMLInputElement;
  return { services, input, ...view };
}

describe('settings: citizenship safety margin', () => {
  it('starts with the default margin of 30', async () => {
    const { input } = await openSettings();
    expect(input).toHaveValue('30');
    expect(screen.queryByTestId('settings-margin-error')).not.toBeInTheDocument();
  });

  it.each([
    ['-1', 'The safety margin must be a whole number from 0 to 365.'],
    ['366', 'The safety margin must be a whole number from 0 to 365.'],
    ['1.5', 'The safety margin must be a whole number from 0 to 365.'],
    ['abc', 'The safety margin must be a whole number from 0 to 365.'],
  ])('T32: rejects %s with a reason under the field and saves nothing', async (value, message) => {
    const { services, input } = await openSettings();
    // 一次改成整个值：逐字输入时中间的有效前缀（如 36）会被保存，这里只检查最终被拒绝的值。
    fireEvent.change(input, { target: { value } });
    const error = await screen.findByTestId('settings-margin-error');
    expect(error).toHaveTextContent(message);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toContain('settings-margin-error');
    expect((await services.settings.get()).citizenshipSafetyMarginDays).toBe(30);
  });

  it('asks for a value when the field is empty', async () => {
    const { services, input, user } = await openSettings();
    await user.clear(input);
    expect(await screen.findByTestId('settings-margin-error')).toHaveTextContent(
      'Enter a safety margin.',
    );
    expect((await services.settings.get()).citizenshipSafetyMarginDays).toBe(30);
  });

  it.each([
    ['0', 0],
    ['45', 45],
    ['365', 365],
  ])('saves the valid margin %s and clears the error', async (value, expected) => {
    const { services, input, user } = await openSettings();
    await user.clear(input);
    await user.type(input, value);
    await waitFor(async () =>
      expect((await services.settings.get()).citizenshipSafetyMarginDays).toBe(expected),
    );
    expect(screen.queryByTestId('settings-margin-error')).not.toBeInTheDocument();
  });

  it('changes the suggested number on the overview without a restart', async () => {
    const { services, input, user } = await openSettings();
    await user.clear(input);
    await user.type(input, '0');
    await waitFor(async () =>
      expect((await services.settings.get()).citizenshipSafetyMarginDays).toBe(0),
    );
    await user.click(screen.getByTestId('nav-overview-link'));
    const card = await screen.findByTestId(/^citizenship-card-/);
    expect(await within(card).findByTestId('citizenship-margin')).toHaveTextContent(
      'Your safety margin is 0, so the suggested number is also 1,095 days.',
    );
  });
});

describe('settings: document reminder range', () => {
  it('starts on 180 days', async () => {
    await openSettings();
    expect(screen.getByTestId('settings-reminder-180-radio')).toBeChecked();
  });

  it.each([90, 365] as const)('saves a range of %s days', async (days) => {
    const { services, user } = await openSettings();
    await user.click(screen.getByTestId(`settings-reminder-${days}-radio`));
    await waitFor(() =>
      expect(screen.getByTestId(`settings-reminder-${days}-radio`)).toBeChecked(),
    );
    await waitFor(async () =>
      expect((await services.settings.get()).documentReminderDays).toBe(days),
    );
  });

  it('keeps the saved range when the app is opened again', async () => {
    const { services, user, unmount } = await openSettings();
    await user.click(screen.getByTestId('settings-reminder-365-radio'));
    await waitFor(async () =>
      expect((await services.settings.get()).documentReminderDays).toBe(365),
    );
    unmount();
    renderApp(services, { path: '/settings' });
    expect(await screen.findByTestId('settings-reminder-365-radio')).toBeChecked();
  });

  it('shows labels at least 44 px high through the min-h-11 class (touch target)', async () => {
    await openSettings();
    const label = screen.getByTestId('settings-reminder-90-radio').closest('label');
    expect(label).toHaveClass('min-h-11');
  });
});

describe('settings: keyboard only', () => {
  it('sets the margin and the reminder range without a pointer', async () => {
    const { services, input, user } = await openSettings();
    input.focus();
    expect(input).toHaveFocus();
    await user.keyboard('{Control>}a{/Control}60');
    await waitFor(async () =>
      expect((await services.settings.get()).citizenshipSafetyMarginDays).toBe(60),
    );
    await user.tab();
    expect(screen.getByTestId('settings-reminder-180-radio')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    await waitFor(async () =>
      expect((await services.settings.get()).documentReminderDays).toBe(365),
    );
    expect(screen.getByTestId('settings-reminder-365-radio')).toBeChecked();
  });

  it('reaches every control with Tab and shows a visible label for each field', async () => {
    const { user } = await openSettings();
    const reached = new Set<string | null>();
    for (let step = 0; step < 40; step += 1) {
      await user.tab();
      reached.add(document.activeElement?.getAttribute('data-testid') ?? null);
    }
    for (const testId of [
      'settings-language-en-CA-button',
      'settings-theme-dark-button',
      'settings-margin-input',
    ]) {
      expect(reached.has(testId)).toBe(true);
    }
    expect(screen.getByLabelText('Citizenship safety margin (days)')).toBe(
      screen.getByTestId('settings-margin-input'),
    );
  });
});
