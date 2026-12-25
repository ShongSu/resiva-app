import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, useLocation } from 'react-router';
import { createI18n, type SupportedLanguage } from '@resiva/i18n';
import { RestoreDoneNotice } from './RestoreDoneNotice';

/**
 * 恢复成功后总览顶部的提示（functional-spec 第 3 节，T18）：显示、关闭、刷新后不再出现。
 * 摘要经路由 state 带来；组件读到后立刻把 state 清掉，所以浏览器刷新（state 会跟着历史记录保留）后不会再显示。
 */
function StateProbe() {
  const location = useLocation();
  return (
    <span hidden data-testid="state-probe">
      {JSON.stringify(location.state)}
    </span>
  );
}

function mount(state: unknown, language: SupportedLanguage = 'en-CA') {
  const i18n = createI18n(language);
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[{ pathname: '/', state }]}>
        <RestoreDoneNotice />
        <StateProbe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const summary = (people: number, trips: number) => ({ restoreSummary: { people, trips } });

describe('restore done notice (T18)', () => {
  it('shows what was restored in a status region with a Close button', async () => {
    mount(summary(3, 4));
    const notice = await screen.findByTestId('restore-done-notice');
    expect(notice).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('restore-done-notice-text')).toHaveTextContent(
      'Restored 3 people and 4 trips.',
    );
    expect(screen.getByTestId('restore-done-notice-dismiss-button')).toHaveTextContent('Close');
    expect(screen.getByTestId('restore-done-notice-dismiss-button')).toHaveClass('min-h-11');
  });

  it('uses the singular for one person and one trip', async () => {
    mount(summary(1, 1));
    expect(await screen.findByTestId('restore-done-notice-text')).toHaveTextContent(
      'Restored 1 person and 1 trip.',
    );
  });

  it('shows the notice for a restore of nothing (0 people, 0 trips)', async () => {
    mount(summary(0, 0));
    expect(await screen.findByTestId('restore-done-notice-text')).toHaveTextContent(
      'Restored 0 people and 0 trips.',
    );
  });

  it('closes when the person presses Close', async () => {
    mount(summary(2, 5));
    await screen.findByTestId('restore-done-notice');
    await userEvent.click(screen.getByTestId('restore-done-notice-dismiss-button'));
    expect(screen.queryByTestId('restore-done-notice')).not.toBeInTheDocument();
  });

  it('clears the route state at once, so a page refresh does not show it again', async () => {
    const first = mount(summary(2, 5));
    await screen.findByTestId('restore-done-notice');
    await waitFor(() => expect(screen.getByTestId('state-probe')).toHaveTextContent('null'));
    first.unmount();
    // 刷新页面：新的路由用的是现在的 state（已经是 null），所以没有提示。
    mount(null);
    expect(screen.queryByTestId('restore-done-notice')).not.toBeInTheDocument();
  });

  it('shows nothing and leaves the route alone when there is no summary', () => {
    mount(undefined);
    expect(screen.queryByTestId('restore-done-notice')).not.toBeInTheDocument();
  });

  it.each([
    ['a string', 'hello'],
    ['null summary', { restoreSummary: null }],
    ['a summary that is not an object', { restoreSummary: 'x' }],
    ['people that are not a number', { restoreSummary: { people: 'a', trips: 1 } }],
    ['trips that are missing', { restoreSummary: { people: 1 } }],
    ['unrelated state', { focusTripId: 'abc' }],
  ])('shows nothing for state that is %s', (_name, state) => {
    mount(state);
    expect(screen.queryByTestId('restore-done-notice')).not.toBeInTheDocument();
  });

  it('shows the notice in Chinese with no leftover keys', async () => {
    mount(summary(3, 4), 'zh-Hans');
    const text = await screen.findByTestId('restore-done-notice-text');
    expect(text).toHaveTextContent('已恢复');
    expect(text.textContent).not.toMatch(/\bbackup\./);
    expect(text.textContent).not.toMatch(/合格/);
  });
});
