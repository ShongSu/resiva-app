import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson, type SeedPerson } from '../../test/appHarness';
import { addCoverage, addException, addExclusion, addStatus } from '../../test/overviewHelpers';

/**
 * 结果卡片的各种状态（functional-spec T1、T2、T9 至 T11、T13、T20 至 T22 的卡片部分、T24、T25）。
 * 今天写死为 2026-12-22：评估日 2026-12-22，PR 窗口 2021-12-22 至 2026-12-21。
 */
const MOM: SeedPerson = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
};

const prCard = () => screen.findByTestId(/^pr-card-/);
const citizenshipCard = () => screen.findByTestId(/^citizenship-card-/);

async function statusOf(card: HTMLElement): Promise<string | null> {
  const line = await within(card).findByTestId('card-status');
  return line.getAttribute('data-status');
}

describe('citizenship card', () => {
  it('T1: shows met with the counted days, the PR/pre-PR split and no unconfirmed line', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    renderApp(services);
    const card = await citizenshipCard();
    expect(await statusOf(card)).toBe('met');
    expect(within(card).getByTestId('card-status')).toHaveTextContent('Met');
    expect(within(card).getByTestId('days-count')).toHaveTextContent(
      /Days counted: [\d,.]+ \/ 1,095/,
    );
    expect(within(card).getByTestId('citizenship-split')).toHaveTextContent(
      /days as a permanent resident; 0 days before PR/,
    );
    expect(within(card).queryByText(/Unconfirmed days/)).not.toBeInTheDocument();
  });

  it('T2: below target when the counted days fall short of 1,095', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2021-01-01',
      prStartDate: '2025-01-01',
      coverage: true,
    });
    await addStatus(services, id, {
      statusType: 'temporary-worker',
      startDate: '2021-01-01',
      endDate: '2024-12-31',
    });
    renderApp(services);
    const card = await citizenshipCard();
    expect(await statusOf(card)).toBe('below-target');
    // PR 之后 720 天，加上 PR 之前按半天计、封顶 365 天，共 1,085 天。
    expect(within(card).getByTestId('days-count')).toHaveTextContent('Days counted: 1,085 / 1,095');
    expect(within(card).getByTestId('citizenship-split')).toHaveTextContent(
      '720 days as a permanent resident; 365 days before PR',
    );
  });

  it('T25: a protected-person period counts like any other temporary status', async () => {
    const services = await createTestServices();
    const seed = (nickname: string) => ({
      nickname,
      trackingStartDate: '2021-01-01',
      prStartDate: '2025-01-01',
      coverage: true,
    });
    const dad = await seedPerson(services, seed('Test Dad'));
    const mom = await seedPerson(services, seed('Test Mom'));
    const period = { startDate: '2021-01-01', endDate: '2024-12-31' };
    await addStatus(services, dad, { statusType: 'temporary-worker', ...period });
    await addStatus(services, mom, { statusType: 'protected-person', ...period });
    renderApp(services);
    const dadCard = await screen.findByTestId(`citizenship-card-${dad}`);
    const momCard = await screen.findByTestId(`citizenship-card-${mom}`);
    await statusOf(dadCard);
    await statusOf(momCard);
    expect(within(momCard).getByTestId('days-count').textContent).toBe(
      within(dadCard).getByTestId('days-count').textContent,
    );
  });

  it('T9: needs confirmation, with no day count anywhere on the card', async () => {
    const services = await createTestServices();
    await seedPerson(services, { ...MOM, coverage: false });
    renderApp(services);
    const card = await citizenshipCard();
    expect(await statusOf(card)).toBe('needs-review');
    expect(within(card).getByTestId('card-status')).toHaveTextContent('Needs confirmation');
    expect(within(card).queryByTestId('days-count')).not.toBeInTheDocument();
    expect(within(card).queryByText(/Days counted/)).not.toBeInTheDocument();
    expect(within(card).getByTestId('missing-item-COVERAGE_GAP')).toBeInTheDocument();
  });

  it('T10: met with unconfirmed days is shown as met and names the unconfirmed days', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, { ...MOM, coverage: false });
    await addCoverage(services, id, '2020-01-01', '2024-12-31');
    await addCoverage(services, id, '2025-03-01', null);
    renderApp(services);
    for (const card of [await prCard(), await citizenshipCard()]) {
      expect(await statusOf(card)).toBe('met-with-unconfirmed');
      expect(within(card).getByTestId('card-status')).toHaveTextContent(
        'Met (includes unconfirmed days)',
      );
      // 2025-01-01 至 2025-02-28 共 59 天没有记录。
      expect(within(card).getByText('Unconfirmed days: 59')).toBeInTheDocument();
    }
  });

  it('T11: below target (citizenship) stays below target when the best case is still short', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Kid',
      trackingStartDate: '2025-01-01',
      prStartDate: '2025-01-01',
      coverage: false,
    });
    await addCoverage(services, id, '2025-01-01', '2025-02-28');
    await addCoverage(services, id, '2025-04-30', null);
    renderApp(services);
    const card = await citizenshipCard();
    expect(await statusOf(card)).toBe('below-target');
    expect(within(card).getByText('Unconfirmed days: 60')).toBeInTheDocument();
  });

  it('shows the complex case as manual review: no day count, an official link and no go button', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, MOM);
    await addExclusion(services, id, 'other', '2025-01-01', '2025-01-10');
    renderApp(services);
    const card = await citizenshipCard();
    expect(await statusOf(card)).toBe('needs-manual-review');
    expect(within(card).getByTestId('card-status')).toHaveTextContent('Needs manual review');
    expect(within(card).queryByTestId('days-count')).not.toBeInTheDocument();
    expect(within(card).getByTestId('card-manual-review')).toHaveTextContent(
      'No conclusion is given',
    );
    const link = within(card).getByTestId('card-official-link');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(card).getByTestId('missing-item-COMPLEX_CASE')).toBeInTheDocument();
    expect(within(card).queryByTestId('missing-go-COMPLEX_CASE')).not.toBeInTheDocument();
    // 排除期只属于入籍计算，PR 卡片不受影响。
    expect(await statusOf(await prCard())).toBe('met');
  });

  it('T24: shows the estimated-dates note only when an estimated status date is used', async () => {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      nickname: 'Test Mom',
      trackingStartDate: '2020-01-01',
      coverage: true,
    });
    await addStatus(services, id, {
      statusType: 'permanent-resident',
      startDate: '2020-01-01',
      endDate: null,
      certainty: 'estimated',
    });
    renderApp(services);
    for (const card of [await prCard(), await citizenshipCard()]) {
      await statusOf(card);
      expect(within(card).getByTestId('card-badge-estimated')).toHaveTextContent(
        'Includes estimated dates',
      );
    }
  });

  it('does not show the estimated-dates note when every date is exact', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    renderApp(services);
    const card = await citizenshipCard();
    await statusOf(card);
    expect(within(card).queryByTestId('card-badge-estimated')).not.toBeInTheDocument();
  });

  it.each([
    ['met', MOM],
    ['needs-review', { ...MOM, coverage: false }],
    ['below-target', { ...MOM, trackingStartDate: '2026-01-01', prStartDate: '2026-01-01' }],
  ] as const)(
    'the %s citizenship card carries the boundary-pending badge and the not-official note',
    async (status, seed) => {
      const services = await createTestServices();
      await seedPerson(services, seed);
      renderApp(services);
      const card = await citizenshipCard();
      expect(await statusOf(card)).toBe(status);
      expect(within(card).getByTestId('card-badge-boundary')).toHaveTextContent(
        'Boundary rules pending verification',
      );
      expect(within(card).getByTestId('card-not-official')).toHaveTextContent(
        'This is a calculation result, not an official decision.',
      );
    },
  );

  it('gives each card a readable accessible name with person, rule and state', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    renderApp(services);
    const card = await citizenshipCard();
    await statusOf(card);
    expect(
      within(card).getByRole('region', {
        name: 'Test Mom, Citizenship days in Canada: Met',
      }),
    ).toBeInTheDocument();
  });
});

describe('PR card', () => {
  it('T19: shows below target with the "not lost" sentence and a guidance link', async () => {
    const services = await createTestServices();
    await seedPerson(services, { ...MOM, trips: [['2022-01-01', '2025-06-01']] });
    renderApp(services);
    const card = await prCard();
    expect(await statusOf(card)).toBe('below-target');
    expect(within(card).getByTestId('pr-low-target-note')).toHaveTextContent(
      'This does not mean PR status has been lost.',
    );
    const link = within(card).getByTestId('pr-guidance-link');
    expect(link).toHaveAttribute('href', expect.stringMatching(/^https:\/\//));
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it.each([
    [
      'first-five-years-achievable',
      { nickname: 'Test Kid', trackingStartDate: '2025-01-01', prStartDate: '2025-01-01' },
    ],
    [
      'first-five-years-at-risk',
      {
        nickname: 'Test Gran',
        trackingStartDate: '2022-01-01',
        prStartDate: '2022-01-01',
        trips: [['2022-02-01', '2026-10-01']],
      },
    ],
  ] as const)(
    'shows the %s note with the end date and the in-Canada assumption',
    async (status, seed) => {
      const services = await createTestServices();
      await seedPerson(services, { ...seed, coverage: true });
      renderApp(services);
      const card = await prCard();
      expect(await statusOf(card)).toBe(status);
      const note = within(card).getByTestId('pr-first-five-years-note');
      expect(note).toHaveTextContent(/First five years end: /);
      expect(note).toHaveTextContent('Assumes you stay in Canada from now on.');
    },
  );

  it('shows not applicable with the reason and no day count', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Uncle',
      trackingStartDate: '2026-12-01',
      prStartDate: '2026-12-22',
      coverage: true,
    });
    renderApp(services);
    const card = await prCard();
    expect(await statusOf(card)).toBe('not-applicable');
    expect(
      within(card).getByText('The calculation date is before the PR approval date.'),
    ).toBeVisible();
    expect(within(card).queryByTestId('days-count')).not.toBeInTheDocument();
  });

  it('T13: shows can’t calculate when the PR approval date is missing', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      nickname: 'Test Cousin',
      trackingStartDate: '2026-01-01',
      coverage: true,
    });
    renderApp(services);
    const card = await prCard();
    expect(await statusOf(card)).toBe('cannot-calculate');
    expect(within(card).getByTestId('card-status')).toHaveTextContent(/Can.t calculate yet/);
    expect(within(card).queryByTestId('days-count')).not.toBeInTheDocument();
    expect(within(card).getByTestId('missing-item-PR_START_DATE_MISSING')).toBeInTheDocument();
  });

  async function seedExceptionCase(withCoverage: boolean) {
    const services = await createTestServices();
    const id = await seedPerson(services, {
      ...MOM,
      coverage: withCoverage,
      trips: withCoverage ? [['2022-01-01', '2025-05-12']] : [],
    });
    await addException(services, id, '2022-02-01', '2022-08-19');
    return services;
  }

  it('adds the exception days to the confirmed days in one extra line (600 + 200 = 800)', async () => {
    const services = await seedExceptionCase(true);
    renderApp(services);
    const card = await prCard();
    expect(await statusOf(card)).toBe('below-target');
    expect(within(card).getByTestId('days-count')).toHaveTextContent('Days counted: 600 / 730');
    expect(within(card).getByTestId('conditional-line')).toHaveTextContent(
      'If the exception applies: 800 days.',
    );
  });

  it('hides the exception line when the card needs confirmation', async () => {
    const services = await seedExceptionCase(false);
    renderApp(services);
    const card = await prCard();
    expect(await statusOf(card)).toBe('needs-review');
    expect(within(card).queryByTestId('conditional-line')).not.toBeInTheDocument();
  });

  it('shows no exception line when there is no exception', async () => {
    const services = await createTestServices();
    await seedPerson(services, { ...MOM, trips: [['2022-01-01', '2025-05-12']] });
    renderApp(services);
    const card = await prCard();
    await statusOf(card);
    expect(within(card).queryByTestId('conditional-line')).not.toBeInTheDocument();
  });
});

describe('citizenship safety margin line (T6)', () => {
  it('suggests 1,125 days with the default margin of 30', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    renderApp(services);
    const card = await citizenshipCard();
    await statusOf(card);
    expect(within(card).getByTestId('citizenship-margin')).toHaveTextContent(
      'The legal threshold is 1,095 days. With your safety margin (30 days), we suggest reaching 1,125 days',
    );
  });

  it('shows 1,095 days with a margin of 0', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    await services.settings.update({ citizenshipSafetyMarginDays: 0 });
    renderApp(services);
    const card = await citizenshipCard();
    await statusOf(card);
    expect(within(card).getByTestId('citizenship-margin')).toHaveTextContent(
      'Your safety margin is 0, so the suggested number is also 1,095 days.',
    );
  });

  it('keeps the status and the counted days the same whatever the margin is', async () => {
    const services = await createTestServices();
    await seedPerson(services, MOM);
    await services.settings.update({ citizenshipSafetyMarginDays: 365 });
    renderApp(services);
    const card = await citizenshipCard();
    expect(await statusOf(card)).toBe('met');
    expect(within(card).getByTestId('citizenship-margin')).toHaveTextContent(
      'we suggest reaching 1,460 days',
    );
    await waitFor(() =>
      expect(within(card).getByTestId('days-count')).toHaveTextContent(/\/ 1,095/),
    );
  });
});

describe('OAS card placement (BR4.7)', () => {
  it('puts the PR, citizenship and OAS cards in that order in each person’s result section', async () => {
    const services = await createTestServices();
    const momId = await seedPerson(services, MOM);
    const kidId = await seedPerson(services, {
      nickname: 'Test Kid',
      trackingStartDate: '2024-01-01',
    });
    renderApp(services);
    for (const id of [momId, kidId]) {
      const section = await screen.findByTestId(`person-results-${id}`);
      const cards = within(section).getAllByTestId(/^(pr|citizenship|oas)-card-/);
      expect(cards.map((card) => card.getAttribute('data-testid'))).toEqual([
        `pr-card-${id}`,
        `citizenship-card-${id}`,
        `oas-card-${id}`,
      ]);
    }
  });

  it('shows only the selected person’s OAS card when one person is chosen', async () => {
    const services = await createTestServices();
    const momId = await seedPerson(services, MOM);
    const kidId = await seedPerson(services, {
      nickname: 'Test Kid',
      trackingStartDate: '2024-01-01',
    });
    const { user } = renderApp(services);
    expect(await screen.findAllByTestId(/^oas-card-/)).toHaveLength(2);
    await user.selectOptions(screen.getByTestId('person-switcher-select'), kidId);
    await waitFor(() => expect(screen.getAllByTestId(/^oas-card-/)).toHaveLength(1));
    expect(screen.getByTestId(`oas-card-${kidId}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`oas-card-${momId}`)).not.toBeInTheDocument();
  });
});
