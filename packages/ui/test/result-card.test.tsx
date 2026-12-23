import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EvaluationStatus, RuleEvaluation } from '@resiva/domain';
import { ResultCard } from '../src';
import { renderWithI18n } from './render';

function evaluation(
  status: EvaluationStatus,
  overrides: Partial<RuleEvaluation> = {},
): RuleEvaluation {
  return {
    ruleId: 'CA_PR_RESIDENCY',
    ruleVersion: '0.1.0',
    evaluationDate: '2026-01-01',
    status,
    counts: { confirmedDays: 730, unknownDays: 0, targetDays: 730 },
    window: { from: '2021-01-01', to: '2025-12-31' },
    missingInfo: [],
    conditionalWithExceptions: null,
    explanation: {
      countedRanges: [],
      excludedRanges: [],
      unknownRanges: [],
      assumptions: ['BOUNDARY_RULE_PENDING'],
      sourceRefs: [],
    },
    ...overrides,
  };
}

const firstFiveYears = (status: EvaluationStatus) =>
  evaluation(status, {
    counts: { confirmedDays: 182, unknownDays: 0, targetDays: 730, remainingDays: 184 },
    window: { from: '2022-01-01', to: '2026-06-30' },
    explanation: {
      countedRanges: [],
      excludedRanges: [],
      unknownRanges: [],
      assumptions: ['BOUNDARY_RULE_PENDING', 'FUTURE_IN_CANADA'],
      sourceRefs: [],
      firstFiveYearsEnd: '2026-12-31',
    },
  });

describe('ResultCard', () => {
  it('met: shows days out of 730, the window and the boundary note', () => {
    renderWithI18n(<ResultCard evaluation={evaluation('met')} />);
    expect(
      screen.getByRole('heading', { level: 2, name: 'PR residency obligation' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('result-card-status')).toHaveTextContent('Status: Met');
    expect(screen.getByText('730 / 730 days')).toBeInTheDocument();
    expect(screen.getByText('Window: Jan 1, 2021 to Dec 31, 2025')).toBeInTheDocument();
    expect(screen.getByTestId('result-card-boundary')).toHaveTextContent(
      'Boundary rules pending verification',
    );
  });

  it('below-target: adds that PR status has not been lost', () => {
    renderWithI18n(
      <ResultCard
        evaluation={evaluation('below-target', {
          counts: { confirmedDays: 729, unknownDays: 0, targetDays: 730 },
        })}
      />,
    );
    expect(screen.getByText('729 / 730 days')).toBeInTheDocument();
    expect(screen.getByText('This does not mean PR status has been lost.')).toBeInTheDocument();
  });

  it('first five years achievable and at risk: accumulated days, end date and assumption', () => {
    const { unmount } = renderWithI18n(
      <ResultCard evaluation={firstFiveYears('first-five-years-achievable')} />,
    );
    expect(screen.getByTestId('result-card-status')).toHaveTextContent(
      'Still achievable in the first five years',
    );
    expect(screen.getByText('Accumulated so far: 182 days')).toBeInTheDocument();
    expect(screen.getByText('First five years end: Dec 31, 2026')).toBeInTheDocument();
    expect(screen.getByText('Assumes you stay in Canada from now on.')).toBeInTheDocument();
    unmount();
    renderWithI18n(
      <ResultCard evaluation={firstFiveYears('first-five-years-at-risk')} />,
      'zh-Hans',
    );
    expect(screen.getByTestId('result-card-status')).toHaveTextContent('状态：首五年内有风险');
    expect(screen.getByText('首五年截止日：2026年12月31日')).toBeInTheDocument();
  });

  it('needs-review: hides day counts and lists unknown ranges with an edit action', async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    renderWithI18n(
      <ResultCard
        onEdit={onEdit}
        evaluation={evaluation('needs-review', {
          counts: { confirmedDays: 0, unknownDays: 730, targetDays: 730 },
          explanation: {
            countedRanges: [],
            excludedRanges: [],
            unknownRanges: [{ from: '2024-01-03', to: '2025-12-31' }],
            assumptions: ['BOUNDARY_RULE_PENDING'],
            sourceRefs: [],
          },
        })}
      />,
    );
    expect(screen.getByTestId('result-card-status')).toHaveTextContent('Information incomplete');
    expect(screen.queryByTestId('result-card-counts')).not.toBeInTheDocument();
    expect(screen.queryByText(/730/)).not.toBeInTheDocument();
    expect(screen.getByTestId('result-card-unknown-ranges')).toHaveTextContent(
      'Jan 3, 2024 to Dec 31, 2025',
    );
    await user.click(screen.getByTestId('result-card-edit-button'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('cannot-calculate and not-applicable: no numbers, explain what is missing', () => {
    const { unmount } = renderWithI18n(
      <ResultCard
        evaluation={evaluation('cannot-calculate', { counts: null })}
        onEdit={() => {}}
      />,
    );
    expect(screen.getByTestId('result-card-missing')).toHaveTextContent(
      'Missing: PR approval date',
    );
    expect(screen.queryByTestId('result-card-counts')).not.toBeInTheDocument();
    unmount();
    renderWithI18n(<ResultCard evaluation={evaluation('not-applicable')} />);
    expect(
      screen.getByText('The calculation date is before the PR approval date.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('result-card-counts')).not.toBeInTheDocument();
  });

  it('shows a skeleton while computing inside a polite live region', () => {
    renderWithI18n(<ResultCard evaluation={null} computing />);
    expect(screen.getByTestId('result-card-skeleton')).toBeInTheDocument();
    expect(screen.getByText('Calculating…').closest('[aria-live="polite"]')).not.toBeNull();
  });

  it('shows the error code when the calculation failed unexpectedly', () => {
    renderWithI18n(<ResultCard evaluation={null} errorCode="ENGINE_ERROR" />);
    expect(screen.getByTestId('result-card-error')).toHaveTextContent('ENGINE_ERROR');
    expect(screen.getByTestId('result-card-status')).toHaveTextContent('Can’t calculate yet');
  });
});
