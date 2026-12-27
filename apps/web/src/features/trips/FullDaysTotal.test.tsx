import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import type { Id } from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/** 出行列表底部的"整天在外合计"：随人员和时间筛选变化。"今天"固定为 2026-12-22（appHarness）。 */
async function saveTrip(
  services: StorageServices,
  entries: ReadonlyArray<readonly [Id, string, string | null]>,
) {
  const result = await services.facts.saveTrip({
    participants: entries.map(([profileId, departureDate, returnDate]) => ({
      profileId,
      departureDate,
      returnDate,
    })),
  });
  if (!result.ok) throw new Error(`SEED_TRIP_FAILED ${result.error.code}`);
}

async function setup() {
  const services = await createTestServices();
  const mom = await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    prStartDate: '2020-01-01',
  });
  const dad = await seedPerson(services, { nickname: 'Test Dad', trackingStartDate: '2020-01-01' });
  // Mom：2024-12-25 至 2025-01-05（整天在外 10 天，其中 2025 年 4 天）；2025-03-01 至 2025-03-11（9 天）。
  await saveTrip(services, [[mom, '2024-12-25', '2025-01-05']]);
  await saveTrip(services, [[mom, '2025-03-01', '2025-03-11']]);
  // Dad：2025-06-01 至 2025-06-04（2 天）。
  await saveTrip(services, [[dad, '2025-06-01', '2025-06-04']]);
  const view = renderApp(services, { path: '/trips' });
  await screen.findByTestId('trips-page');
  await waitFor(() => expect(screen.getByTestId('trip-list')).toBeInTheDocument());
  return view;
}

const total = () => screen.getByTestId('trip-full-days-total-value').textContent;

describe('trips list: full days abroad total', () => {
  it('shows the current person’s total under the list', async () => {
    await setup();
    expect(total()).toBe('19 full days abroad in total');
  });

  it('counts only the days inside the selected year and says so', async () => {
    const { user } = await setup();
    await user.selectOptions(screen.getByTestId('trip-filter-period-select'), '2025');
    await waitFor(() => expect(total()).toBe('13 full days abroad in total'));
    expect(screen.getByTestId('trip-full-days-total')).toHaveTextContent(
      'Only days inside the selected period are counted.',
    );
  });

  it('adds up everyone’s days when the whole family is shown', async () => {
    const { user } = await setup();
    await user.selectOptions(screen.getByTestId('trip-filter-person-select'), 'all');
    await waitFor(() =>
      expect(total()).toBe(
        '21 full days abroad in total (counted for each of 2 people, then added up)',
      ),
    );
  });
});
