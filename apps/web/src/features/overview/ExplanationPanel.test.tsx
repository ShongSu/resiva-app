import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import {
  CITIZENSHIP_RULE_ID,
  PR_RULE_ID,
  PR_RULE_VERSION,
  evaluatePrResidency,
  type PersonFactsSnapshot,
  type RuleEvaluation,
} from '@resiva/domain';
import { createI18n } from '@resiva/i18n';
import { buildSnapshot, shiftIso } from '@resiva/test-fixtures';
import { createTestServices, renderApp, seedPerson, type SeedPerson } from '../../test/appHarness';
import { addExclusion, openPanel } from '../../test/overviewHelpers';
import { ExplanationPanel, RANGE_PREVIEW_COUNT } from './ExplanationPanel';
import { ruleDefinitionOf } from './ruleParts';

/** "这是怎么算的"面板（functional-spec T14，US4.9）。 */
const EVALUATION_DATE = '2026-12-22';
const KNOWN_THROUGH = '2026-12-21';
const MOM: SeedPerson = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
};

afterEach(() => {
  vi.restoreAllMocks();
});

function evaluate(snapshot: PersonFactsSnapshot): RuleEvaluation {
  const result = evaluatePrResidency({
    snapshot,
    evaluationDate: EVALUATION_DATE,
    knownThrough: KNOWN_THROUGH,
  });
  if (!result.ok) throw new Error('EVALUATION_FAILED');
  return result.value;
}

/** 500 次出行，每次中间隔一整天在外：已计入的日子被切成 500 多段。 */
function manyRangesSnapshot(): PersonFactsSnapshot {
  const trips: Array<readonly [string, string]> = [];
  for (let k = 0; k < 500; k += 1) {
    const departure = shiftIso('2021-12-23', 3 * k);
    trips.push([departure, shiftIso(departure, 2)]);
  }
  return buildSnapshot({
    profile: { nickname: 'Test Mom', trackingStartDate: '2020-01-01' },
    pr: [{ start: '2020-01-01' }],
    coverage: [{ start: '2020-01-01' }],
    trips,
  });
}

function renderPanel(evaluation: RuleEvaluation, snapshot: PersonFactsSnapshot) {
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={createI18n('en-CA')}>
      <ExplanationPanel
        person={snapshot.profile}
        evaluation={evaluation}
        calculationDate={EVALUATION_DATE}
        knownThrough={KNOWN_THROUGH}
        testId="panel"
      />
    </I18nextProvider>,
  );
  return user;
}

describe('ExplanationPanel (component)', () => {
  it('mounts nothing until it is opened, then shows the body', () => {
    const snapshot = manyRangesSnapshot();
    renderPanel(evaluate(snapshot), snapshot);
    expect(screen.getByTestId('panel-summary')).toHaveTextContent('How this is calculated');
    expect(screen.queryByTestId('explanation-body')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('panel-counted-row')).toHaveLength(0);
    openPanel('panel');
    expect(screen.getByTestId('explanation-body')).toBeInTheDocument();
  });

  it('removes the body again when the panel is closed', () => {
    const snapshot = manyRangesSnapshot();
    renderPanel(evaluate(snapshot), snapshot);
    const details = openPanel('panel');
    expect(screen.getByTestId('explanation-body')).toBeInTheDocument();
    details.open = false;
    details.dispatchEvent(new Event('toggle'));
    return vi.waitFor(() =>
      expect(screen.queryByTestId('explanation-body')).not.toBeInTheDocument(),
    );
  });

  it('shows only the first 10 of a 500-range list, then all of them, then 10 again', async () => {
    const snapshot = manyRangesSnapshot();
    const evaluation = evaluate(snapshot);
    const total = evaluation.explanation.countedRanges.length;
    expect(total).toBeGreaterThanOrEqual(500);
    const user = renderPanel(evaluation, snapshot);
    openPanel('panel');
    expect(screen.getAllByTestId('panel-counted-row')).toHaveLength(RANGE_PREVIEW_COUNT);
    const toggle = screen.getByTestId('panel-counted-toggle');
    expect(toggle).toHaveTextContent(`Show all ${total}`);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(screen.getAllByTestId('panel-counted-row')).toHaveLength(total);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle);
    expect(screen.getAllByTestId('panel-counted-row')).toHaveLength(RANGE_PREVIEW_COUNT);
  });

  it('has no show-all button for a short list and says "None." for an empty one', () => {
    const snapshot = buildSnapshot({
      pr: [{ start: '2020-01-01' }],
      coverage: [{ start: '2020-01-01' }],
    });
    renderPanel(evaluate(snapshot), snapshot);
    openPanel('panel');
    expect(screen.getAllByTestId('panel-counted-row')).toHaveLength(1);
    expect(screen.queryByTestId('panel-counted-toggle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('panel-unknown-list')).not.toBeInTheDocument();
  });

  it('marks the days in the panel as incomplete when the result needs confirmation', () => {
    const snapshot = buildSnapshot({ pr: [{ start: '2020-01-01' }] });
    const evaluation = evaluate(snapshot);
    expect(evaluation.status).toBe('needs-review');
    renderPanel(evaluation, snapshot);
    openPanel('panel');
    expect(screen.getByTestId('panel-days')).toHaveAttribute('data-incomplete', 'true');
    expect(screen.getByTestId('panel-days')).toHaveTextContent(/incomplete, not a conclusion/);
    expect(screen.getByTestId('panel-incomplete')).toHaveTextContent('Incomplete');
  });

  it('does not mark the days as incomplete for a complete result', () => {
    const snapshot = buildSnapshot({
      pr: [{ start: '2020-01-01' }],
      coverage: [{ start: '2020-01-01' }],
    });
    renderPanel(evaluate(snapshot), snapshot);
    openPanel('panel');
    expect(screen.getByTestId('panel-days')).toHaveAttribute('data-incomplete', 'false');
    expect(screen.queryByTestId('panel-incomplete')).not.toBeInTheDocument();
  });

  it('shows the rule version, the source review date and the boundary status', () => {
    const snapshot = manyRangesSnapshot();
    renderPanel(evaluate(snapshot), snapshot);
    openPanel('panel');
    const definition = ruleDefinitionOf(PR_RULE_ID);
    expect(definition).toBeDefined();
    expect(screen.getByTestId('panel-rule')).toHaveTextContent(
      `Rule: PR residency obligation, version ${PR_RULE_VERSION}`,
    );
    expect(screen.getByTestId('panel-reviewed-on')).toHaveTextContent(
      /^Sources checked on: [A-Z][a-z]{2} \d{1,2}, \d{4}$/,
    );
    expect(screen.getByTestId('panel-boundary')).toHaveTextContent(
      'Boundary rules pending verification',
    );
  });

  it('renders every official source as a link that opens a new window without referrer', () => {
    const snapshot = manyRangesSnapshot();
    renderPanel(evaluate(snapshot), snapshot);
    openPanel('panel');
    const definition = ruleDefinitionOf(PR_RULE_ID)!;
    const links = screen.getAllByTestId(/^panel-source-/);
    expect(links).toHaveLength(definition.sourceLinks.length);
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
    }
  });

  it('lists exclusion reasons next to the excluded ranges (citizenship)', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await addExclusion(services, id, 'incarceration', '2025-01-01', '2025-02-09');
    renderApp(services);
    const card = await screen.findByTestId(`citizenship-card-${id}`);
    await within(card).findByTestId('card-status');
    openPanel(`citizenship-explanation-${id}`);
    expect(await screen.findByTestId('panel-excluded-row')).toHaveTextContent(
      /\(exclusion period\)/,
    );
    expect(screen.getByText('Removed by exclusion periods: 40 days')).toBeInTheDocument();
  });
});

describe('ExplanationPanel (overview)', () => {
  it('is closed and unmounted on every card until someone opens it', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    renderApp(services);
    const card = await screen.findByTestId(/^pr-card-/);
    await within(card).findByTestId('card-status');
    expect(screen.queryAllByTestId('explanation-body')).toHaveLength(0);
    expect(screen.getAllByText('How this is calculated')).toHaveLength(2);
  });

  it('T14: still shows the rule version, source and review date with the network off', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const fetchSpy = vi.fn(() => Promise.reject(new TypeError('offline')));
    vi.stubGlobal('fetch', fetchSpy);
    try {
      renderApp(services);
      const card = await screen.findByTestId(`citizenship-card-${id}`);
      await within(card).findByTestId('card-status');
      openPanel(`citizenship-explanation-${id}`);
      const definition = ruleDefinitionOf(CITIZENSHIP_RULE_ID)!;
      expect(screen.getByTestId('panel-rule')).toHaveTextContent(definition.version);
      expect(screen.getByTestId('panel-reviewed-on')).toHaveTextContent('Sources checked on:');
      expect(screen.getAllByTestId(/^panel-source-/).length).toBeGreaterThan(0);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the PR and pre-PR parts for the citizenship rule', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    renderApp(services);
    const card = await screen.findByTestId(`citizenship-card-${id}`);
    await within(card).findByTestId('card-status');
    openPanel(`citizenship-explanation-${id}`);
    expect(screen.getByText(/^As a permanent resident: /)).toBeInTheDocument();
    expect(
      screen.getByText(/^Before PR \(half days, after the cap\): 0 days$/),
    ).toBeInTheDocument();
  });

  it('shows the pre-PR cap line when the 730 half-day cap applies', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Worker',
      trackingStartDate: '2015-01-01',
      prStartDate: '2025-01-01',
      coverage: true,
    });
    await services.facts.saveStatusPeriod({
      profileId: id,
      country: 'CA',
      statusType: 'temporary-worker',
      startDate: '2015-01-01',
      endDate: '2024-12-31',
    });
    renderApp(services);
    const card = await screen.findByTestId(`citizenship-card-${id}`);
    await within(card).findByTestId('card-status');
    openPanel(`citizenship-explanation-${id}`);
    const line = await screen.findByTestId('explanation-cap-line');
    expect(line).toHaveTextContent(
      /^Pre-PR time is capped: .+ days before the cap, 365 days after\.$/,
    );
  });

  it('does not show the cap line when the cap does not apply', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    renderApp(services);
    const card = await screen.findByTestId(`citizenship-card-${id}`);
    await within(card).findByTestId('card-status');
    openPanel(`citizenship-explanation-${id}`);
    expect(screen.queryByTestId('explanation-cap-line')).not.toBeInTheDocument();
  });

  it('T23: a future calculation date shows the hint, the assumption and the known-through line', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    const { user } = renderApp(services);
    const card = await screen.findByTestId(`pr-card-${id}`);
    await within(card).findByTestId('card-status');
    const input = screen.getByTestId('calculation-date-input');
    await user.clear(input);
    await user.type(input, '2027-06-01');
    expect(await screen.findByTestId('calculation-date-future')).toHaveTextContent(
      'This date is in the future',
    );
    await within(card).findByTestId('card-status');
    openPanel(`pr-explanation-${id}`);
    expect(await screen.findByTestId('panel-assumptions')).toHaveTextContent(
      'Days after the calculation date have no records and are treated as unknown.',
    );
    expect(screen.getByTestId('panel-through')).toHaveTextContent(
      'Calculated through May 31, 2027; days are on record through Dec 21, 2026.',
    );
  });
});
