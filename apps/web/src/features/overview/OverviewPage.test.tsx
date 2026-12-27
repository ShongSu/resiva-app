import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { EvaluationStatus } from '@resiva/domain';
import { createTestServices, renderApp, seedPerson, type SeedPerson } from '../../test/appHarness';

/**
 * 总览（functional-spec 第 2 至 8 节）。今天写死为 2026-12-22：计算日期默认今天，评估日 2026-12-22，
 * PR 窗口 2021-12-22 至 2026-12-21。Step 11 会补充各状态、说明面板和证件区域的完整组件测试。
 */
const SCENARIOS: ReadonlyArray<[EvaluationStatus, SeedPerson]> = [
  [
    'met',
    {
      nickname: 'Test Mom',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
      coverage: true,
    },
  ],
  [
    'below-target',
    {
      nickname: 'Test Dad',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
      coverage: true,
      trips: [['2022-01-01', '2025-06-01']],
    },
  ],
  [
    'first-five-years-achievable',
    {
      nickname: 'Test Kid',
      trackingStartDate: '2025-01-01',
      prStartDate: '2025-01-01',
      coverage: true,
    },
  ],
  [
    'first-five-years-at-risk',
    {
      nickname: 'Test Gran',
      trackingStartDate: '2022-01-01',
      prStartDate: '2022-01-01',
      coverage: true,
      trips: [['2022-02-01', '2026-10-01']],
    },
  ],
  [
    'needs-review',
    { nickname: 'Test Aunt', trackingStartDate: '2020-01-01', prStartDate: '2020-01-01' },
  ],
  [
    'not-applicable',
    {
      nickname: 'Test Uncle',
      trackingStartDate: '2026-12-01',
      prStartDate: '2026-12-22',
      coverage: true,
    },
  ],
  [
    'cannot-calculate',
    { nickname: 'Test Cousin', trackingStartDate: '2026-01-01', coverage: true },
  ],
];

const WITHOUT_DAYS: ReadonlyArray<EvaluationStatus> = [
  'needs-review',
  'cannot-calculate',
  'not-applicable',
];

describe('OverviewPage', () => {
  it.each(SCENARIOS)('shows the %s status from the real calculation', async (status, seed) => {
    const services = await createTestServices();
    await seedPerson(services, seed);
    renderApp(services);
    const card = await screen.findByTestId(/^pr-card-/);
    const line = await within(card).findByTestId('card-status');
    expect(line).toHaveAttribute('data-status', status);
    expect(within(card).getByTestId('card-badge-boundary')).toHaveTextContent(
      'Boundary rules pending verification',
    );
    expect(within(card).getByTestId('card-not-official')).toBeInTheDocument();
    if (WITHOUT_DAYS.includes(status)) {
      expect(within(card).queryByTestId('days-count')).not.toBeInTheDocument();
    } else {
      expect(within(card).getByTestId('days-count')).toBeInTheDocument();
    }
  });

  it('shows a PR card and a citizenship card for every active person', async () => {
    const services = await createTestServices();
    await seedPerson(services, SCENARIOS[0]![1]);
    await seedPerson(services, SCENARIOS[2]![1]);
    renderApp(services);
    expect(await screen.findAllByTestId(/^pr-card-/)).toHaveLength(2);
    expect(screen.getAllByTestId(/^citizenship-card-/)).toHaveLength(2);
  });

  it('the person dropdown shows the whole family by default and filters to one person', async () => {
    const services = await createTestServices();
    const momId = await seedPerson(services, SCENARIOS[0]![1]);
    const kidId = await seedPerson(services, SCENARIOS[2]![1]);
    const { user } = renderApp(services);
    expect(await screen.findAllByTestId(/^pr-card-/)).toHaveLength(2);
    const select = screen.getByTestId('person-switcher-select');
    expect(within(select).getAllByRole('option')[0]).toHaveTextContent('Whole family');

    await user.selectOptions(select, kidId);
    await waitFor(() => expect(screen.getAllByTestId(/^pr-card-/)).toHaveLength(1));
    expect(screen.getByTestId(`pr-card-${kidId}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`pr-card-${momId}`)).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^citizenship-card-/)).toHaveLength(1);
    expect(screen.getByTestId('person-switcher-announcement')).toHaveTextContent(
      'Viewing Test Kid',
    );

    await user.selectOptions(select, momId);
    await waitFor(() => expect(screen.getByTestId(`pr-card-${momId}`)).toBeInTheDocument());
    expect(screen.queryByTestId(`pr-card-${kidId}`)).not.toBeInTheDocument();

    await user.selectOptions(select, 'Whole family');
    await waitFor(() => expect(screen.getAllByTestId(/^pr-card-/)).toHaveLength(2));
    expect(screen.getByTestId('person-switcher-announcement')).toHaveTextContent(
      'Viewing the whole family',
    );
  });

  it('shows the add-person entry when nobody has been added', async () => {
    const services = await createTestServices();
    await services.settings.update({ onboardingCompleted: true });
    const { user } = renderApp(services);
    await user.click(await screen.findByTestId('overview-add-person-button'));
    expect(await screen.findByTestId('person-form')).toBeInTheDocument();
  });

  it('follows today by default and keeps the last valid date when the input is invalid', async () => {
    const services = await createTestServices();
    await seedPerson(services, SCENARIOS[0]![1]);
    const { user } = renderApp(services);
    expect(await screen.findByTestId('calculation-date-summary')).toHaveTextContent(
      'Calculated to Dec 21, 2026',
    );
    expect(screen.queryByTestId('calculation-date-today-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('calculation-date-future')).not.toBeInTheDocument();

    const input = screen.getByTestId('calculation-date-input');
    await user.clear(input);
    await user.type(input, '2027-01-10');
    expect(await screen.findByTestId('calculation-date-future')).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, '2026-13-45');
    expect(screen.getByTestId('calculation-date-error')).toHaveTextContent(
      'Enter a real date as YYYY-MM-DD.',
    );
    expect(screen.getByTestId('calculation-date-summary')).toHaveTextContent(
      'Calculated to Jan 9, 2027',
    );

    await user.click(screen.getByTestId('calculation-date-today-button'));
    expect(screen.getByTestId('calculation-date-summary')).toHaveTextContent(
      'Calculated to Dec 21, 2026',
    );
    expect(screen.queryByTestId('calculation-date-future')).not.toBeInTheDocument();
  });

  it('recalculates for an earlier calculation date and goes back to today', async () => {
    const services = await createTestServices();
    await seedPerson(services, SCENARIOS[2]![1]);
    const { user } = renderApp(services);
    const card = await screen.findByTestId(/^pr-card-/);
    await within(card).findByTestId('days-count');
    const input = screen.getByTestId('calculation-date-input');
    await user.clear(input);
    await user.type(input, '2025-01-11');
    // 2025-01-01 至 2025-01-10，共 10 天。
    expect(await within(card).findByText('Days counted: 10 / 730')).toBeInTheDocument();
    await user.click(screen.getByTestId('calculation-date-today-button'));
    expect(await within(card).findByText('Days counted: 720 / 730')).toBeInTheDocument();
  });

  it('reads each snapshot once for both cards and recalculates only the changed person', async () => {
    const services = await createTestServices();
    const momId = await seedPerson(services, SCENARIOS[0]![1]);
    const dadId = await seedPerson(services, { ...SCENARIOS[2]![1], nickname: 'Test Dad' });
    const snapshotSpy = vi.spyOn(services.facts, 'getPersonSnapshot');
    renderApp(services);
    const momPr = await screen.findByTestId(`pr-card-${momId}`);
    const dadPr = await screen.findByTestId(`pr-card-${dadId}`);
    expect(await within(momPr).findByTestId('card-status')).toHaveAttribute('data-status', 'met');
    expect(await within(dadPr).findByTestId('card-status')).toHaveAttribute(
      'data-status',
      'first-five-years-achievable',
    );
    const callsFor = (id: string) =>
      snapshotSpy.mock.calls.filter(([profileId]) => profileId === id).length;
    expect(callsFor(momId)).toBe(1);
    expect(callsFor(dadId)).toBe(1);

    // 改动 Test Dad 的数据，只让他的结果失效。
    await services.facts.saveTrip({
      participants: [{ profileId: dadId, departureDate: '2026-03-01', returnDate: '2026-03-10' }],
    });
    await waitFor(() => expect(callsFor(dadId)).toBe(2));
    expect(callsFor(momId)).toBe(1);
  });
});
