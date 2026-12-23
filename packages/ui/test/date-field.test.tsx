import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DateField } from '../src';
import { renderWithI18n } from './render';

function Harness(props: { initial?: string; max?: string; error?: string; maxMessage?: string }) {
  const [value, setValue] = useState(props.initial ?? '');
  return (
    <>
      <DateField
        id="departure"
        label="Date you left Canada"
        testId="trip-form-departure"
        value={value}
        onChange={setValue}
        max={props.max}
        maxMessage={props.maxMessage}
        error={props.error}
        hint="Use the Canadian local date."
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('DateField', () => {
  it('accepts typed YYYY-MM-DD input and links the hint to the field', async () => {
    const user = userEvent.setup();
    renderWithI18n(<Harness />);
    const input = screen.getByLabelText('Date you left Canada');
    await user.type(input, '2025-07-01');
    expect(screen.getByTestId('value')).toHaveTextContent('2025-07-01');
    expect(input).toHaveAttribute('aria-describedby', 'departure-hint');
    expect(input).toHaveAttribute('placeholder', 'YYYY-MM-DD');
  });

  it('shows an invalid-date message on blur for a date that does not exist', async () => {
    const user = userEvent.setup();
    renderWithI18n(<Harness />);
    await user.type(screen.getByLabelText('Date you left Canada'), '2025-02-29');
    await user.tab();
    expect(screen.getByTestId('trip-form-departure-error')).toHaveTextContent(
      'Enter a real date as YYYY-MM-DD.',
    );
    expect(screen.getByLabelText('Date you left Canada')).toHaveAttribute('aria-invalid', 'true');
  });

  it('rejects a date after the maximum with the given message', async () => {
    const user = userEvent.setup();
    renderWithI18n(<Harness max="2026-12-21" maxMessage="Pick yesterday or earlier." />);
    await user.type(screen.getByLabelText('Date you left Canada'), '2026-12-22');
    await user.tab();
    expect(screen.getByTestId('trip-form-departure-error')).toHaveTextContent(
      'Pick yesterday or earlier.',
    );
  });

  it('lets the user pick a day from the calendar and disables days after the maximum', async () => {
    const user = userEvent.setup();
    renderWithI18n(<Harness max="2026-12-21" />);
    await user.click(screen.getByTestId('trip-form-departure-picker-button'));
    expect(screen.getByRole('dialog', { name: 'December 2026' })).toBeInTheDocument();
    expect(screen.getByTestId('trip-form-departure-day-2026-12-22')).toBeDisabled();
    await user.click(screen.getByTestId('trip-form-departure-day-2026-12-15'));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-12-15');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Date you left Canada')).toHaveFocus();
  });

  it('moves between months and closes with Escape', async () => {
    const user = userEvent.setup();
    renderWithI18n(<Harness initial="2024-03-10" />);
    await user.click(screen.getByTestId('trip-form-departure-picker-button'));
    await user.click(screen.getByTestId('trip-form-departure-previous-month'));
    expect(screen.getByTestId('trip-form-departure-day-2024-02-29')).toBeInTheDocument();
    await user.click(screen.getByTestId('trip-form-departure-next-month'));
    await user.click(screen.getByTestId('trip-form-departure-next-month'));
    expect(screen.getByTestId('trip-form-departure-day-2024-04-30')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows an external error in preference to its own check', () => {
    renderWithI18n(<Harness initial="2025-07-01" error="Can’t be a future date." />, 'en-CA');
    expect(screen.getByTestId('trip-form-departure-error')).toHaveTextContent(
      'Can’t be a future date.',
    );
  });
});
