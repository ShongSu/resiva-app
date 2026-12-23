import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../src';
import { renderWithI18n } from './render';

/** 外部按钮切换"提交中"：提交中对话框不能被 Esc、点外面或关闭键关掉。 */
function Harness({ initialSubmitting }: { initialSubmitting: boolean }) {
  const [open, setOpen] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(initialSubmitting);
  return (
    <>
      <button type="button" onClick={() => setSubmitting((value) => !value)}>
        toggle
      </button>
      <span data-testid="state">{open ? 'open' : 'closed'}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent closeLabel="Close" dismissible={!submitting} data-testid="dialog">
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Body</DialogDescription>
          <button type="button" onClick={() => setOpen(false)}>
            finish
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DefaultHarness() {
  const [open, setOpen] = React.useState(true);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent closeLabel="Close">
        <DialogTitle>Title</DialogTitle>
        <DialogDescription>Body</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

describe('DialogContent dismissible', () => {
  it('keeps the default behaviour: Esc closes and the close button is shown', async () => {
    renderWithI18n(<DefaultHarness />);
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignores Esc and outside pointer presses and hides the close button while not dismissible', async () => {
    renderWithI18n(<Harness initialSubmitting />);
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByTestId('state').textContent).toBe('open');
  });

  it('can be closed again once dismissible returns, by Esc and by the close button', async () => {
    const { unmount } = renderWithI18n(<Harness initialSubmitting />);
    fireEvent.click(screen.getByRole('button', { name: 'toggle', hidden: true }));
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();

    renderWithI18n(<Harness initialSubmitting={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('still lets the caller close the dialog from inside while not dismissible', async () => {
    renderWithI18n(<Harness initialSubmitting />);
    await userEvent.click(screen.getByRole('button', { name: 'finish' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
