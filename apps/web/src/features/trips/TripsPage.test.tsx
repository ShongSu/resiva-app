import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/** 出行区域和出行表单（functional-spec WF3，frontend-components 3.2）。 */
const MOM = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
} as const;

async function openTripForm() {
  const services = await createTestServices();
  const profileId = await seedPerson(services, MOM);
  const view = renderApp(services, { path: '/trips' });
  await view.user.click(await screen.findByTestId('trips-add-button'));
  return { services, profileId, ...view };
}

describe('TripForm and TripsPage', () => {
  it('focuses the departure date and shows full days abroad as dates are entered', async () => {
    const { user } = await openTripForm();
    const departure = screen.getByTestId('trip-form-departure-input');
    expect(departure).toHaveFocus();
    await user.type(departure, '2026-07-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-07-15');
    expect(screen.getByTestId('trip-form-full-days')).toHaveTextContent(
      'Full days abroad: 13 (Jul 2, 2026 to Jul 14, 2026)',
    );
    await user.clear(screen.getByTestId('trip-form-return-input'));
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-07-01');
    expect(screen.getByTestId('trip-form-full-days')).toHaveTextContent('Full days abroad: 0');
  });

  it('rejects a return date before the departure date and keeps the input', async () => {
    const { user, services } = await openTripForm();
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-07-15');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-07-01');
    expect(screen.queryByTestId('trip-form-full-days')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(screen.getByTestId('trip-form-return-error')).toHaveTextContent(
      'The return date can’t be before the departure date.',
    );
    expect(screen.getByTestId('trip-form-departure-input')).toHaveValue('2026-07-15');
    expect(await services.facts.listTrips()).toHaveLength(0);
  });

  it('saves a trip, closes the form and lists it newest first', async () => {
    const { user, services, profileId } = await openTripForm();
    await services.facts.saveTrip({
      participants: [{ profileId, departureDate: '2025-02-01', returnDate: '2025-02-10' }],
    });
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-07-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-07-15');
    await user.click(screen.getByTestId('trip-form-save-button'));
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getAllByTestId('trip-list-row')).toHaveLength(2));
    const [first, second] = screen.getAllByTestId('trip-list-row');
    // jsdom 的窗口宽 1024 px，所以这里是桌面表格：人员、离开、返回、目的地、目的、同行、操作；不显示天数。
    expect(
      within(first!)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['Test Mom', 'Jul 1, 2026', 'Jul 15, 2026', 'None', '', 'No one else', '']);
    expect(second).toHaveTextContent('Feb 1, 2025');
    expect(second).toHaveTextContent('Feb 10, 2025');
  });

  it('reports an overlap with the conflicting trip and links to it', async () => {
    const { user, services, profileId } = await openTripForm();
    await services.facts.saveTrip({
      participants: [{ profileId, departureDate: '2026-03-01', returnDate: '2026-03-10' }],
    });
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-03-05');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-03-20');
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await screen.findByTestId('trip-form-overlap')).toHaveTextContent(
      'Test Mom overlaps the trip from Mar 1, 2026 to Mar 10, 2026. Nothing was saved.',
    );
    await user.click(screen.getByTestId('trip-form-view-conflict-button'));
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    expect(await services.facts.listTrips()).toHaveLength(1);
  });

  it('edits a trip without comparing it with itself', async () => {
    const services = await createTestServices();
    await seedPerson(services, { ...MOM, trips: [['2026-03-01', '2026-03-10']] });
    const { user } = renderApp(services, { path: '/trips' });
    await user.click(await screen.findByTestId('trip-list-edit-button'));
    // 编辑先重新读取这次出行，所以表单稍后才出现。
    const returnInput = await screen.findByTestId('trip-form-return-input');
    expect(returnInput).toHaveValue('2026-03-10');
    await user.clear(returnInput);
    await user.type(returnInput, '2026-03-12');
    await user.click(screen.getByTestId('trip-form-save-button'));
    await waitFor(() =>
      expect(screen.getByTestId('trip-list-row')).toHaveTextContent('Mar 12, 2026'),
    );
    expect(screen.getByTestId('trip-list-row')).toHaveTextContent('Mar 1, 2026');
  });

  it('deletes a trip only after confirmation', async () => {
    const services = await createTestServices();
    await seedPerson(services, { ...MOM, trips: [['2026-03-01', '2026-03-10']] });
    const { user } = renderApp(services, { path: '/trips' });
    await user.click(await screen.findByTestId('trip-list-delete-button'));
    const dialog = screen.getByTestId('trip-delete-dialog');
    await waitFor(() =>
      expect(dialog).toHaveTextContent(
        'The trip from Mar 1, 2026 to Mar 10, 2026 will be deleted.',
      ),
    );
    await user.click(within(dialog).getByTestId('trip-delete-cancel-button'));
    expect(await services.facts.listTrips()).toHaveLength(1);
    await user.click(screen.getByTestId('trip-list-delete-button'));
    // 确认键要等预览读完才可用。
    await waitFor(() => expect(screen.getByTestId('trip-delete-confirm-button')).toBeEnabled());
    await user.click(screen.getByTestId('trip-delete-confirm-button'));
    expect(await screen.findByTestId('trip-list-empty')).toBeInTheDocument();
    expect(await services.facts.listTrips()).toHaveLength(0);
  });

  it('shows trips as cards and a bottom navigation below 1024 px', async () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    const services = await createTestServices();
    await seedPerson(services, { ...MOM, trips: [['2026-03-01', '2026-03-10']] });
    renderApp(services, { path: '/trips' });
    const row = await screen.findByTestId('trip-list-row');
    expect(row.tagName).toBe('LI');
    expect(row).toHaveTextContent('Mar 1, 2026 to Mar 10, 2026');
    expect(row).toHaveTextContent('Test Mom');
    expect(row).not.toHaveTextContent('Full days abroad');
    expect(screen.getByTestId('nav-bottom')).toBeInTheDocument();
    expect(screen.queryByTestId('nav-sidebar')).not.toBeInTheDocument();
    matchMedia.mockRestore();
  });

  it('updates the overview result after a quick-added trip', async () => {
    const services = await createTestServices();
    await seedPerson(services, {
      ...MOM,
      nickname: 'Test Kid',
      trackingStartDate: '2025-01-01',
      prStartDate: '2025-01-01',
    });
    const { user } = renderApp(services);
    const prCard = await screen.findByTestId(/^pr-card-/);
    expect(await within(prCard).findByText('Days counted: 720 / 730')).toBeInTheDocument();
    await user.click(screen.getByTestId('overview-quick-add-trip-button'));
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-07-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-07-15');
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await within(prCard).findByText('Days counted: 707 / 730')).toBeInTheDocument();
  });
});
