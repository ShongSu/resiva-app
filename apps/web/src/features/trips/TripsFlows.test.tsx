import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { computeTripBasis, StorageFailure, type Id } from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/**
 * 出行页的组件流程（functional-spec WF1 至 WF4，T1 至 T24、T27 至 T33 的界面部分）。
 * 只用虚构人物，日期写死；"今天"固定为 2026-12-22（appHarness）。
 */
type User = ReturnType<typeof renderApp>['user'];

const PEOPLE = {
  mom: { nickname: 'Test Mom', trackingStartDate: '2020-01-01', prStartDate: '2020-01-01' },
  dad: { nickname: 'Test Dad', trackingStartDate: '2020-01-01' },
  kid: { nickname: 'Test Kid', trackingStartDate: '2020-01-01' },
} as const;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 一家三口，Test Mom 先建立，所以打开出行页时当前人员是她。 */
async function household(count: 1 | 2 | 3 = 3) {
  const services = await createTestServices();
  const mom = await seedPerson(services, PEOPLE.mom);
  const dad = count >= 2 ? await seedPerson(services, PEOPLE.dad) : '';
  const kid = count >= 3 ? await seedPerson(services, PEOPLE.kid) : '';
  return { services, mom, dad, kid };
}

type Entry = readonly [profileId: Id, departure: string, returned: string | null];

async function saveTrip(
  services: StorageServices,
  entries: ReadonlyArray<Entry>,
  extra: { purpose?: string; destinations?: string[]; notes?: string } = {},
): Promise<Id> {
  const result = await services.facts.saveTrip({
    ...extra,
    participants: entries.map(([profileId, departureDate, returnDate]) => ({
      profileId,
      departureDate,
      returnDate,
    })),
  });
  if (!result.ok) throw new Error(`SEED_TRIP_FAILED ${result.error.code}`);
  return result.value.trip.id;
}

async function openTrips(services: StorageServices, path = '/trips') {
  const view = renderApp(services, { path });
  await screen.findByTestId('trips-page');
  // 等第一次读取完成：出现列表或"没有出行"的提示（直接打开其他标签时没有这两项，不等）。
  if (!path.includes('tab=')) {
    await waitFor(() =>
      expect(
        screen.queryByTestId('trip-list') ?? screen.queryByTestId('trip-list-empty'),
      ).toBeInTheDocument(),
    );
  }
  return view;
}

const rows = () => screen.queryAllByTestId('trip-list-row');
const firstCell = (row: HTMLElement) => within(row).getAllByRole('cell')[0]?.textContent;
const rowFor = (name: string, index = 0): HTMLElement => {
  const found = rows().filter((row) => firstCell(row) === name)[index];
  if (!found) throw new Error(`no row for ${name}`);
  return found;
};

async function showAllFamily(user: User) {
  await user.selectOptions(screen.getByTestId('trip-filter-person-select'), 'all');
}

async function startEdit(user: User, name: string, scope?: 'this-person' | 'all-participants') {
  await user.click(within(rowFor(name)).getByTestId('trip-list-edit-button'));
  if (scope) {
    const dialog = await screen.findByTestId('trip-scope-dialog');
    await user.click(within(dialog).getByTestId(`trip-scope-${scope}-radio`));
    await user.click(within(dialog).getByTestId('trip-scope-continue-button'));
  }
  await screen.findByTestId('trip-form');
}

async function typeInto(user: User, testId: string, value: string) {
  const input = screen.getByTestId(testId);
  await user.clear(input);
  await user.type(input, value);
}

async function openAddForm(user: User) {
  await user.click(await screen.findByTestId('trips-add-button'));
  await screen.findByTestId('trip-form');
}

async function confirmPreview(user: User) {
  const dialog = await screen.findByTestId('trip-preview-dialog');
  const confirm = within(dialog).getByTestId('trip-preview-confirm-button');
  await waitFor(() => expect(confirm).toBeEnabled());
  await user.click(confirm);
}

/** 用 vi.stubGlobal 模拟窗口宽度：只认 min-width 条件。 */
function stubViewport(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    return {
      matches: width >= min,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });
}

const participationsOf = async (services: StorageServices) =>
  (await services.facts.listTrips({ profileId: 'all' })).flatMap((item) => item.participations);

describe('trips page: tabs and layout (T19)', () => {
  it('has three tabs with text, shows “Coming soon” for Planned and Calendar and keeps Actual selected by default', async () => {
    const { services } = await household(1);
    const { user } = await openTrips(services);
    expect(screen.getByTestId('trips-tab-actual')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('trips-tab-actual')).toHaveTextContent('Actual');
    expect(screen.getByTestId('trips-tab-planned')).toHaveTextContent('Planned');
    expect(screen.getByTestId('trips-tab-calendar')).toHaveTextContent('Calendar');
    await user.click(screen.getByTestId('trips-tab-planned'));
    expect(screen.getByTestId('trips-tab-planned')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.getByText(/Planned trips are coming in a later version/)).toBeInTheDocument();
    await user.click(screen.getByTestId('trips-tab-calendar'));
    expect(screen.getByText(/The trip calendar is coming in a later version/)).toBeInTheDocument();
    await user.click(screen.getByTestId('trips-tab-actual'));
    expect(screen.getByTestId('trips-actual-tab')).toBeInTheDocument();
  });

  it('opens on the tab named in the address and falls back to Actual for an unknown one', async () => {
    const { services } = await household(1);
    const first = await openTrips(services, '/trips?tab=calendar');
    expect(screen.getByTestId('trips-tab-calendar')).toHaveAttribute('aria-selected', 'true');
    first.unmount();
    await openTrips(services, '/trips?tab=nonsense');
    expect(screen.getByTestId('trips-tab-actual')).toHaveAttribute('aria-selected', 'true');
  });

  it.each([
    [360, 'LI', 'nav-bottom'],
    [800, 'TR', 'nav-bottom'],
    [1280, 'TR', 'nav-sidebar'],
  ] as const)('at %i px shows %s rows and the %s navigation', async (width, tag, nav) => {
    stubViewport(width);
    const { services, mom } = await household(1);
    await saveTrip(services, [[mom, '2026-03-01', '2026-03-10']]);
    await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]?.tagName).toBe(tag);
    expect(screen.getByTestId(nav)).toBeInTheDocument();
    // 两种版式显示同样的人名和日期，都不显示天数。
    expect(rows()[0]).toHaveTextContent('Test Mom');
    expect(rows()[0]).toHaveTextContent('Mar 1, 2026');
    expect(rows()[0]).not.toHaveTextContent('Full days abroad');
  });
});

describe('trips page: filters and search (T20 to T23, T33)', () => {
  async function filterWorld() {
    const world = await household(2);
    await saveTrip(world.services, [[world.mom, '2024-03-01', '2024-03-10']], {
      purpose: 'Visiting family',
      destinations: ['JP'],
      notes: 'Cherry blossoms',
    });
    await saveTrip(world.services, [[world.mom, '2025-05-01', '2025-05-10']], {
      destinations: ['FR'],
    });
    await saveTrip(world.services, [[world.dad, '2024-06-01', '2024-06-05']], {
      destinations: ['IT'],
    });
    return world;
  }

  it('filters by person and year and lists the newest first (T20)', async () => {
    const { services } = await filterWorld();
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows().map((row) => firstCell(row))).toEqual(['Test Mom', 'Test Mom']);
    expect(rows()[0]).toHaveTextContent('May 1, 2025');
    await user.selectOptions(screen.getByTestId('trip-filter-period-select'), '2024');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent('Mar 1, 2024');
    await showAllFamily(user);
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows().map((row) => firstCell(row))).toEqual(['Test Dad', 'Test Mom']);
  });

  it('filters by a custom period using overlap with the trip (T20)', async () => {
    const { services } = await filterWorld();
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(2));
    await user.selectOptions(screen.getByTestId('trip-filter-period-select'), 'custom');
    await user.type(screen.getByTestId('trip-filter-from-input'), '2025-05-05');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent('May 1, 2025');
  });

  it('filters by destination country (T21)', async () => {
    const { services } = await filterWorld();
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(2));
    await user.selectOptions(screen.getByTestId('trip-filter-country-select'), 'JP');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent('Japan');
    expect(rows()[0]).toHaveTextContent('Visiting family');
  });

  it('filters by status and keeps one row per person on a shared trip (T21, T33)', async () => {
    const { services, mom, dad } = await household(2);
    await saveTrip(services, [
      [mom, '2026-11-01', '2026-11-10'],
      [dad, '2026-11-01', null],
    ]);
    const { user } = await openTrips(services);
    await showAllFamily(user);
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rowFor('Test Dad')).toHaveTextContent('Ongoing');
    expect(rowFor('Test Mom')).toHaveTextContent('Nov 10, 2026');
    // 进行中的排在最前。
    expect(firstCell(rows()[0]!)).toBe('Test Dad');
    await user.selectOptions(screen.getByTestId('trip-filter-status-select'), 'ongoing');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(firstCell(rows()[0]!)).toBe('Test Dad');
    await user.selectOptions(screen.getByTestId('trip-filter-status-select'), 'completed');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(firstCell(rows()[0]!)).toBe('Test Mom');
  });

  it('searches purpose, notes and the shown country name without regard to case, in memory only (T21)', async () => {
    const { services } = await filterWorld();
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(2));
    const listTrips = vi.spyOn(services.facts, 'listTrips');
    const search = screen.getByTestId('trip-search-input');
    await user.type(search, 'VISITING');
    expect(rows()).toHaveLength(1);
    await user.clear(search);
    await user.type(search, 'blossom');
    expect(rows()).toHaveLength(1);
    await user.clear(search);
    await user.type(search, 'franCE');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('France');
    // 搜索不调用存储，也不把文字留在浏览器存储里。
    expect(listTrips).not.toHaveBeenCalled();
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('franCE');
    await user.clear(search);
    await user.type(search, 'nothing matches this');
    expect(await screen.findByTestId('trip-list-empty')).toHaveTextContent(
      'No trips match these filters.',
    );
    await user.click(screen.getByTestId('trip-empty-clear-button'));
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(search).toHaveValue('');
  });

  it('goes back to the default filters after a reload (T22)', async () => {
    const { services } = await filterWorld();
    const first = await openTrips(services);
    await first.user.selectOptions(screen.getByTestId('trip-filter-period-select'), '2024');
    await first.user.type(screen.getByTestId('trip-search-input'), 'abc');
    first.unmount();
    await openTrips(services);
    expect(screen.getByTestId('trip-filter-period-select')).toHaveValue('all');
    expect(screen.getByTestId('trip-search-input')).toHaveValue('');
    expect(screen.queryByTestId('trip-filters-clear-button')).not.toBeInTheDocument();
  });

  it('marks an archived companion and leaves archived people out of a new trip (T23)', async () => {
    const { services, mom, dad } = await household(2);
    await saveTrip(services, [
      [mom, '2026-03-01', '2026-03-10'],
      [dad, '2026-03-01', '2026-03-10'],
    ]);
    await services.facts.setArchived(dad, true);
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent('Test Dad (archived)');
    await openAddForm(user);
    expect(screen.queryByTestId(`trip-form-participant-${dad}`)).not.toBeInTheDocument();
    expect(screen.getByTestId(`trip-form-participant-${mom}`)).toBeChecked();
  });
});

describe('trip form: adding (T1 to T9)', () => {
  it('starts with the current person selected and focuses the departure date (T1)', async () => {
    const { services, mom, dad, kid } = await household();
    const { user } = await openTrips(services);
    await openAddForm(user);
    expect(screen.getByTestId(`trip-form-participant-${mom}`)).toBeChecked();
    expect(screen.getByTestId(`trip-form-participant-${dad}`)).not.toBeChecked();
    expect(screen.getByTestId(`trip-form-participant-${kid}`)).not.toBeChecked();
    expect(screen.getByTestId('trip-form-departure-input')).toHaveFocus();
    // 只有一个人时不显示"单独设置日期"。
    expect(screen.queryByTestId(`trip-form-person-${mom}-details`)).not.toBeInTheDocument();
  });

  it('follows the person chosen in the switcher (T1)', async () => {
    const { services, mom, dad } = await household(2);
    const { user } = await openTrips(services);
    await user.selectOptions(screen.getByTestId('person-switcher-select'), dad);
    await openAddForm(user);
    expect(screen.getByTestId(`trip-form-participant-${dad}`)).toBeChecked();
    expect(screen.getByTestId(`trip-form-participant-${mom}`)).not.toBeChecked();
  });

  it('saves one shared trip for two people with the same dates (T2)', async () => {
    const { services, mom, dad } = await household(2);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.click(screen.getByTestId(`trip-form-participant-${dad}`));
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-07-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-07-15');
    await user.click(screen.getByTestId('trip-form-save-button'));
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    const trips = await services.facts.listTrips({ profileId: 'all' });
    expect(trips).toHaveLength(1);
    expect(trips[0]?.participations.map((item) => item.profileId).sort()).toEqual(
      [mom, dad].sort(),
    );
    await showAllFamily(user);
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rowFor('Test Mom')).toHaveTextContent('Test Dad');
    expect(rowFor('Test Dad')).toHaveTextContent('Test Mom');
  });

  it('keeps separate dates folded by default and saves one person’s own dates (T4)', async () => {
    const { services, mom, dad } = await household(2);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.click(screen.getByTestId(`trip-form-participant-${dad}`));
    const details = screen.getByTestId(`trip-form-person-${dad}-details`);
    expect(details).not.toHaveAttribute('open');
    expect(screen.getByTestId(`trip-form-person-${dad}-summary`)).toHaveTextContent(
      'Set separate dates for Test Dad',
    );
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-07-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-07-15');
    await user.click(screen.getByTestId(`trip-form-person-${dad}-summary`));
    // 第一次展开时从共用日期复制。
    const dadReturn = await screen.findByTestId(`trip-form-p-${dad}-return-input`);
    await waitFor(() => expect(details).toHaveAttribute('open'));
    expect(dadReturn).toHaveValue('2026-07-15');
    await typeInto(user, `trip-form-p-${dad}-return-input`, '2026-07-20');
    await user.click(screen.getByTestId('trip-form-save-button'));
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    const saved = await participationsOf(services);
    expect(saved.find((item) => item.profileId === mom)?.returnDate).toBe('2026-07-15');
    expect(saved.find((item) => item.profileId === dad)?.returnDate).toBe('2026-07-20');
  });

  it('saves one person as still abroad while the other has returned (T5)', async () => {
    const { services, mom, dad } = await household(2);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.click(screen.getByTestId(`trip-form-participant-${dad}`));
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-11-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-11-10');
    await user.click(screen.getByTestId(`trip-form-person-${dad}-summary`));
    await screen.findByTestId(`trip-form-p-${dad}-ongoing-checkbox`);
    await user.click(screen.getByTestId(`trip-form-p-${dad}-ongoing-checkbox`));
    expect(screen.getByTestId(`trip-form-p-${dad}-return-input`)).toBeDisabled();
    await user.click(screen.getByTestId('trip-form-save-button'));
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    const saved = await participationsOf(services);
    expect(saved.find((item) => item.profileId === dad)?.returnDate).toBeNull();
    expect(saved.find((item) => item.profileId === mom)?.returnDate).toBe('2026-11-10');
  });

  it('saves a trip that is still ongoing and shows “Ongoing” in the list (T6)', async () => {
    const { services } = await household(1);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-12-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-12-10');
    expect(screen.getByTestId('trip-form-full-days')).toBeInTheDocument();
    await user.click(screen.getByTestId('trip-form-ongoing-checkbox'));
    expect(screen.getByTestId('trip-form-return-input')).toBeDisabled();
    expect(screen.queryByTestId('trip-form-full-days')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('trip-form-save-button'));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent('Ongoing');
    expect(rows()[0]).toHaveTextContent('Dec 1, 2026');
  });

  it('picks destinations with the keyboard, removes one, and saves purpose and notes', async () => {
    const { services } = await household(1);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-05-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-05-09');
    const search = screen.getByTestId('trip-form-destination-input');
    await user.click(search);
    await user.type(search, 'japan{Enter}');
    await user.type(search, 'france{Enter}');
    expect(screen.getAllByTestId('trip-form-destination-tag')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Remove France' }));
    expect(screen.getAllByTestId('trip-form-destination-tag')).toHaveLength(1);
    // 列表打开时回车只选国家，不提交表单。
    expect(screen.getByTestId('trip-form')).toBeInTheDocument();
    await user.type(screen.getByTestId('trip-form-purpose-input'), 'Visiting family');
    await user.type(screen.getByTestId('trip-form-notes-input'), 'Booked by phone');
    await user.click(screen.getByTestId('trip-form-save-button'));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent('Japan');
    expect(rows()[0]).toHaveTextContent('Visiting family');
    const [saved] = await services.facts.listTrips({ profileId: 'all' });
    expect(saved?.trip).toMatchObject({ destinations: ['JP'], notes: 'Booked by phone' });
  });

  it('names the other person’s trip and saves nobody when one traveller overlaps (T8)', async () => {
    const { services, mom, dad } = await household(2);
    await saveTrip(services, [[dad, '2026-03-01', '2026-03-10']]);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.click(screen.getByTestId(`trip-form-participant-${dad}`));
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-03-05');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-03-20');
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await screen.findByTestId('trip-form-overlap')).toHaveTextContent(
      'Test Dad overlaps the trip from Mar 1, 2026 to Mar 10, 2026. Nothing was saved.',
    );
    expect(await services.facts.listTrips({ profileId: mom })).toHaveLength(0);
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(1);
    // 表单还开着，已填的内容保留。
    expect(screen.getByTestId('trip-form-departure-input')).toHaveValue('2026-03-05');
  });

  it('rejects a second ongoing trip and names the ongoing one (T9, T25)', async () => {
    const { services, mom } = await household(1);
    await saveTrip(services, [[mom, '2026-11-01', null]]);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-12-01');
    await user.click(screen.getByTestId('trip-form-ongoing-checkbox'));
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await screen.findByTestId('trip-form-overlap')).toHaveTextContent(
      'Test Mom overlaps the ongoing trip that started on Nov 1, 2026. Nothing was saved.',
    );
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(1);
  });

  it('asks for the departure date and moves focus to it', async () => {
    const { services } = await household(1);
    const { user } = await openTrips(services);
    await openAddForm(user);
    screen.getByTestId('trip-form-purpose-input').focus();
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await screen.findByTestId('trip-form-departure-error')).toBeInTheDocument();
    expect(screen.getByTestId('trip-form-departure-input')).toHaveFocus();
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(0);
  });

  it('requires at least one traveller and limits the purpose to 200 characters', async () => {
    const { services, mom } = await household(1);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-05-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-05-09');
    await user.click(screen.getByTestId(`trip-form-participant-${mom}`));
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await screen.findByTestId('trip-form-participants-error')).toHaveTextContent(
      'Please choose at least one traveller.',
    );
    await user.click(screen.getByTestId(`trip-form-participant-${mom}`));
    await user.click(screen.getByTestId('trip-form-purpose-input'));
    await user.paste('x'.repeat(201));
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await screen.findByTestId('trip-form-purpose-error')).toHaveTextContent(
      'The purpose can be at most 200 characters.',
    );
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(0);
  });

  it('shows a message and keeps the form when saving fails', async () => {
    const { services } = await household(1);
    vi.spyOn(services.facts, 'saveTrip').mockRejectedValue(new StorageFailure('QUOTA_EXCEEDED'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openTrips(services);
    await openAddForm(user);
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-05-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-05-09');
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await screen.findByTestId('trip-form-save-failed')).toHaveTextContent(
      'Save failed. Nothing was changed.',
    );
    expect(screen.getByTestId('trip-form-departure-input')).toHaveValue('2026-05-01');
  });

  it('adds a shared trip and cancels a delete using only the keyboard', async () => {
    const { services, mom, dad } = await household(2);
    const { user } = await openTrips(services);
    screen.getByTestId('trips-add-button').focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByTestId('trip-form-departure-input')).toHaveFocus());
    // 往回一格是最后一位同行人的复选框。
    await user.tab({ shift: true });
    expect(screen.getByTestId(`trip-form-participant-${dad}`)).toHaveFocus();
    await user.keyboard(' ');
    expect(screen.getByTestId(`trip-form-participant-${dad}`)).toBeChecked();
    await user.tab();
    expect(screen.getByTestId('trip-form-departure-input')).toHaveFocus();
    await user.keyboard('2026-07-01');
    await user.tab();
    await user.tab();
    expect(screen.getByTestId('trip-form-return-input')).toHaveFocus();
    await user.keyboard('2026-07-10{Enter}');
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    const saved = await services.facts.listTrips({ profileId: mom });
    expect(saved[0]?.participations).toHaveLength(2);

    // 取消删除：焦点先在"只删这一个人"上，再用 Tab 走到"继续"，删除确认里默认焦点在"取消"。
    await waitFor(() => expect(rows()).toHaveLength(1));
    within(rows()[0]!).getByTestId('trip-list-delete-button').focus();
    await user.keyboard('{Enter}');
    const scope = await screen.findByTestId('trip-scope-dialog');
    await waitFor(() =>
      expect(within(scope).getByTestId('trip-scope-this-person-radio')).toHaveFocus(),
    );
    await user.tab();
    expect(within(scope).getByTestId('trip-scope-cancel-button')).toHaveFocus();
    await user.tab();
    expect(within(scope).getByTestId('trip-scope-continue-button')).toHaveFocus();
    await user.keyboard('{Enter}');
    await screen.findByTestId('trip-delete-dialog');
    await waitFor(() => expect(screen.getByTestId('trip-delete-cancel-button')).toHaveFocus());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByTestId('trip-delete-dialog')).not.toBeInTheDocument());
    expect(await participationsOf(services)).toHaveLength(2);
  });
});

describe('editing a shared trip (T10 to T14, T27 to T31)', () => {
  const SHARED = { purpose: 'Family visit', destinations: ['JP'], notes: 'initial' };

  it('asks who to change, defaults to the one person and makes the shared parts read-only (T13, T31)', async () => {
    const { services, mom, dad, kid } = await household();
    await saveTrip(
      services,
      [
        [mom, '2026-03-01', '2026-03-10'],
        [dad, '2026-03-01', '2026-03-10'],
        [kid, '2026-03-01', '2026-03-10'],
      ],
      SHARED,
    );
    const { user } = await openTrips(services);
    await user.click(within(rowFor('Test Mom')).getByTestId('trip-list-edit-button'));
    const dialog = await screen.findByTestId('trip-scope-dialog');
    await waitFor(() =>
      expect(within(dialog).getByTestId('trip-scope-this-person-radio')).toHaveFocus(),
    );
    expect(within(dialog).getByTestId('trip-scope-this-person-radio')).toBeChecked();
    expect(dialog).toHaveTextContent('Only Test Mom');
    await user.click(within(dialog).getByTestId('trip-scope-continue-button'));
    await screen.findByTestId('trip-form');
    for (const id of [mom, dad, kid]) {
      expect(screen.getByTestId(`trip-form-participant-${id}`)).toBeDisabled();
    }
    expect(screen.getByTestId('trip-form-purpose-input')).toHaveAttribute('readonly');
    expect(screen.getByTestId('trip-form-notes-input')).toHaveAttribute('readonly');
    expect(screen.queryByTestId('trip-form-destination-input')).not.toBeInTheDocument();
    expect(screen.getByTestId('trip-form-shared-read-only')).toBeInTheDocument();
    expect(screen.getByTestId('trip-form-destination-tag')).toHaveTextContent('Japan');
  });

  it('changes only one person after a preview that lists only that person (T10)', async () => {
    const { services, mom, dad, kid } = await household();
    await saveTrip(
      services,
      [
        [mom, '2026-03-01', '2026-03-10'],
        [dad, '2026-03-01', '2026-03-10'],
        [kid, '2026-03-01', '2026-03-10'],
      ],
      SHARED,
    );
    const { user } = await openTrips(services);
    await showAllFamily(user);
    await waitFor(() => expect(rows()).toHaveLength(3));
    await startEdit(user, 'Test Dad', 'this-person');
    await typeInto(user, 'trip-form-return-input', '2026-03-12');
    await user.click(screen.getByTestId('trip-form-save-button'));
    const preview = await screen.findByTestId('trip-preview-dialog');
    const changed = await within(preview).findByTestId('trip-preview-changed');
    expect(changed).toHaveTextContent(
      'Test Dad: Mar 1, 2026 to Mar 10, 2026 changes to Mar 1, 2026 to Mar 12, 2026',
    );
    expect(within(preview).queryByText(/Test Kid/)).not.toBeInTheDocument();
    expect(within(preview).queryByTestId('trip-preview-added')).not.toBeInTheDocument();
    expect(within(preview).queryByTestId('trip-preview-removed')).not.toBeInTheDocument();
    await confirmPreview(user);
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    await waitFor(() => expect(rowFor('Test Dad')).toHaveTextContent('Mar 12, 2026'));
    expect(rowFor('Test Mom')).toHaveTextContent('Mar 10, 2026');
    expect(rowFor('Test Kid')).toHaveTextContent('Mar 10, 2026');
    const trips = await services.facts.listTrips({ profileId: 'all' });
    expect(trips[0]?.trip).toMatchObject(SHARED);
  });

  it('leaves a person with their own dates unchanged and says so in the preview (T11, T29)', async () => {
    const { services, mom, dad, kid } = await household();
    await saveTrip(
      services,
      [
        [mom, '2026-03-01', '2026-03-10'],
        [dad, '2026-03-02', '2026-03-08'],
        [kid, '2026-03-01', '2026-03-10'],
      ],
      SHARED,
    );
    const { user } = await openTrips(services);
    await startEdit(user, 'Test Mom', 'all-participants');
    // 共用日期取多数的那一组；Dad 的单独日期自动展开。
    expect(screen.getByTestId('trip-form-departure-input')).toHaveValue('2026-03-01');
    expect(screen.getByTestId('trip-form-return-input')).toHaveValue('2026-03-10');
    expect(screen.getByTestId(`trip-form-p-${dad}-return-input`)).toHaveValue('2026-03-08');
    await typeInto(user, 'trip-form-return-input', '2026-03-12');
    await user.click(screen.getByTestId('trip-form-save-button'));
    const preview = await screen.findByTestId('trip-preview-dialog');
    const changed = await within(preview).findByTestId('trip-preview-changed');
    expect(changed).toHaveTextContent('Test Mom');
    expect(changed).toHaveTextContent('Test Kid');
    expect(changed).not.toHaveTextContent('Test Dad');
    expect(within(preview).getByTestId('trip-preview-unchanged')).toHaveTextContent(
      'Test Dad: dates were set separately',
    );
    await confirmPreview(user);
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    const saved = await participationsOf(services);
    expect(saved.find((item) => item.profileId === mom)?.returnDate).toBe('2026-03-12');
    expect(saved.find((item) => item.profileId === kid)?.returnDate).toBe('2026-03-12');
    expect(saved.find((item) => item.profileId === dad)?.returnDate).toBe('2026-03-08');
  });

  it('adds one companion and removes another when everyone is edited (T12)', async () => {
    const { services, mom, dad, kid } = await household();
    await saveTrip(services, [
      [mom, '2026-03-01', '2026-03-10'],
      [dad, '2026-03-01', '2026-03-10'],
    ]);
    const { user } = await openTrips(services);
    await startEdit(user, 'Test Mom', 'all-participants');
    await user.click(screen.getByTestId(`trip-form-participant-${dad}`));
    await user.click(screen.getByTestId(`trip-form-participant-${kid}`));
    await user.click(screen.getByTestId('trip-form-save-button'));
    const preview = await screen.findByTestId('trip-preview-dialog');
    expect(await within(preview).findByTestId('trip-preview-added')).toHaveTextContent('Test Kid');
    expect(within(preview).getByTestId('trip-preview-removed')).toHaveTextContent('Test Dad');
    await confirmPreview(user);
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    const ids = (await participationsOf(services)).map((item) => item.profileId).sort();
    expect(ids).toEqual([mom, kid].sort());
  });

  it('goes straight to the form for a one-person trip and previews an added companion (T30)', async () => {
    const { services, mom, dad } = await household(2);
    await saveTrip(services, [[mom, '2026-03-01', '2026-03-10']]);
    const { user } = await openTrips(services);
    await user.click(within(rowFor('Test Mom')).getByTestId('trip-list-edit-button'));
    await screen.findByTestId('trip-form');
    expect(screen.queryByTestId('trip-scope-dialog')).not.toBeInTheDocument();
    await user.click(screen.getByTestId(`trip-form-participant-${dad}`));
    await user.click(screen.getByTestId('trip-form-save-button'));
    const preview = await screen.findByTestId('trip-preview-dialog');
    expect(await within(preview).findByTestId('trip-preview-added')).toHaveTextContent(
      'Test Dad: Mar 1, 2026 to Mar 10, 2026',
    );
    await confirmPreview(user);
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    const saved = await participationsOf(services);
    expect(saved.find((item) => item.profileId === dad)?.departureDate).toBe('2026-03-01');
  });

  it('keeps an archived traveller on the trip, read-only, when everyone is edited (T27)', async () => {
    const { services, mom, dad } = await household(2);
    await saveTrip(services, [
      [mom, '2026-03-01', '2026-03-10'],
      [dad, '2026-03-01', '2026-03-10'],
    ]);
    await services.facts.setArchived(dad, true);
    const { user } = await openTrips(services);
    await startEdit(user, 'Test Mom', 'all-participants');
    const archived = screen.getByTestId(`trip-form-participant-${dad}`);
    expect(archived).toBeDisabled();
    expect(archived).toBeChecked();
    expect(within(screen.getByTestId('trip-form')).getByText('Test Dad (archived)')).toBeVisible();
    await user.type(screen.getByTestId('trip-form-purpose-input'), 'Reunion');
    await user.click(screen.getByTestId('trip-form-save-button'));
    const preview = await screen.findByTestId('trip-preview-dialog');
    expect(await within(preview).findByTestId('trip-preview-common-changed')).toBeInTheDocument();
    await confirmPreview(user);
    await waitFor(() => expect(screen.queryByTestId('trip-form')).not.toBeInTheDocument());
    const saved = await participationsOf(services);
    expect(saved).toHaveLength(2);
    expect((await services.facts.listTrips({ profileId: 'all' }))[0]?.trip.purpose).toBe('Reunion');
  });

  it('shows a conflict in the preview and disables Confirm (T14)', async () => {
    const { services, mom, dad } = await household(2);
    await saveTrip(services, [
      [mom, '2026-03-01', '2026-03-10'],
      [dad, '2026-03-01', '2026-03-10'],
    ]);
    await saveTrip(services, [[dad, '2026-03-15', '2026-03-20']]);
    const { user } = await openTrips(services);
    await startEdit(user, 'Test Mom', 'all-participants');
    await typeInto(user, 'trip-form-return-input', '2026-03-18');
    await user.click(screen.getByTestId('trip-form-save-button'));
    const conflicts = await screen.findByTestId('trip-preview-conflicts');
    expect(conflicts).toHaveTextContent(
      'Test Dad overlaps the trip from Mar 15, 2026 to Mar 20, 2026, so this can’t be saved.',
    );
    expect(screen.getByTestId('trip-preview-confirm-button')).toBeDisabled();
    await user.click(screen.getByTestId('trip-preview-cancel-button'));
    const trips = await participationsOf(services);
    expect(trips.filter((item) => item.returnDate === '2026-03-10')).toHaveLength(2);
  });

  it('says the trip changed elsewhere when the data moved on after the preview (STALE)', async () => {
    const { services, mom, dad, kid } = await household();
    await saveTrip(services, [
      [mom, '2026-03-01', '2026-03-10'],
      [dad, '2026-03-01', '2026-03-10'],
      [kid, '2026-03-01', '2026-03-10'],
    ]);
    const { user } = await openTrips(services);
    await startEdit(user, 'Test Mom', 'all-participants');
    await typeInto(user, 'trip-form-return-input', '2026-03-12');
    await user.click(screen.getByTestId('trip-form-save-button'));
    const dialog = await screen.findByTestId('trip-preview-dialog');
    const confirm = within(dialog).getByTestId('trip-preview-confirm-button');
    await waitFor(() => expect(confirm).toBeEnabled());
    // 预览之后，另一处改了 Kid 的日期。
    const [item] = await services.facts.listTrips({ profileId: kid });
    const other = await services.facts.applyTripChange({
      kind: 'update',
      scope: 'this-person',
      tripId: item!.trip.id,
      profileId: kid,
      basis: computeTripBasis(item!),
      dates: { departureDate: '2026-03-02', returnDate: '2026-03-09' },
    });
    expect(other.ok).toBe(true);
    await user.click(confirm);
    expect(await within(dialog).findByTestId('trip-preview-error')).toHaveTextContent(
      'This trip was changed somewhere else after you opened it.',
    );
    const saved = await participationsOf(services);
    expect(saved.find((entry) => entry.profileId === mom)?.returnDate).toBe('2026-03-10');
  });

  it('disables Confirm when the preview cannot be read and logs only the code', async () => {
    const { services, mom, dad } = await household(2);
    await saveTrip(services, [
      [mom, '2026-03-01', '2026-03-10'],
      [dad, '2026-03-01', '2026-03-10'],
    ]);
    vi.spyOn(services.facts, 'previewTripChange').mockRejectedValue(new StorageFailure('UNKNOWN'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openTrips(services);
    await startEdit(user, 'Test Mom', 'all-participants');
    await user.click(screen.getByTestId('trip-form-save-button'));
    expect(await screen.findByTestId('trip-preview-error')).toHaveTextContent(
      'Can’t check this change right now (error code UNKNOWN).',
    );
    expect(screen.getByTestId('trip-preview-confirm-button')).toBeDisabled();
    expect(spy.mock.calls.map((call) => String(call[0]))).toContain('RESIVA_ERROR UNKNOWN');
  });

  it('keeps the preview open with a message when applying fails', async () => {
    const { services, mom, dad } = await household(2);
    await saveTrip(services, [
      [mom, '2026-03-01', '2026-03-10'],
      [dad, '2026-03-01', '2026-03-10'],
    ]);
    vi.spyOn(services.facts, 'applyTripChange').mockRejectedValue(
      new StorageFailure('TRANSACTION_ABORTED'),
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openTrips(services);
    await startEdit(user, 'Test Mom', 'all-participants');
    await typeInto(user, 'trip-form-return-input', '2026-03-12');
    await user.click(screen.getByTestId('trip-form-save-button'));
    await confirmPreview(user);
    expect(await screen.findByTestId('trip-preview-error')).toHaveTextContent(
      'Saving failed. Nothing was changed.',
    );
    expect(screen.getByTestId('trip-preview-confirm-button')).toBeEnabled();
  });
});

describe('deleting a trip (T15 to T18)', () => {
  async function threeTravellers() {
    const world = await household();
    const tripId = await saveTrip(world.services, [
      [world.mom, '2026-03-01', '2026-03-10'],
      [world.dad, '2026-03-01', '2026-03-10'],
      [world.kid, '2026-03-01', '2026-03-10'],
    ]);
    return { ...world, tripId };
  }

  async function startDelete(user: User, name: string, scope?: 'this-person' | 'all-participants') {
    await user.click(within(rowFor(name)).getByTestId('trip-list-delete-button'));
    const dialog = await screen.findByTestId('trip-scope-dialog');
    if (scope) await user.click(within(dialog).getByTestId(`trip-scope-${scope}-radio`));
    await user.click(within(dialog).getByTestId('trip-scope-continue-button'));
    await screen.findByTestId('trip-delete-dialog');
  }

  it('deletes only one person: the preview lists who stays and the others keep their records (T15)', async () => {
    const { services, mom, dad, kid } = await threeTravellers();
    const { user } = await openTrips(services);
    await showAllFamily(user);
    await waitFor(() => expect(rows()).toHaveLength(3));
    await startDelete(user, 'Test Dad');
    const removed = await screen.findByTestId('trip-preview-removed');
    expect(removed).toHaveTextContent('Test Dad');
    const kept = screen.getByTestId('trip-preview-kept');
    expect(kept).toHaveTextContent('Test Mom');
    expect(kept).toHaveTextContent('Test Kid');
    expect(screen.queryByTestId('trip-preview-trip-deleted')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('trip-delete-confirm-button')).toBeEnabled());
    await user.click(screen.getByTestId('trip-delete-confirm-button'));
    await waitFor(() => expect(screen.queryByTestId('trip-delete-dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(rows()).toHaveLength(2));
    const ids = (await participationsOf(services)).map((item) => item.profileId).sort();
    expect(ids).toEqual([mom, kid].sort());
    expect(ids).not.toContain(dad);
  });

  it('deletes the whole trip for everyone (T16)', async () => {
    const { services } = await threeTravellers();
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(1));
    await startDelete(user, 'Test Mom', 'all-participants');
    expect(await screen.findByTestId('trip-preview-removed')).toHaveTextContent('Test Kid');
    await waitFor(() => expect(screen.getByTestId('trip-delete-confirm-button')).toBeEnabled());
    await user.click(screen.getByTestId('trip-delete-confirm-button'));
    expect(await screen.findByTestId('trip-list-empty')).toBeInTheDocument();
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(0);
  });

  it('deletes the trip with its last traveller and says so (T17)', async () => {
    const { services, mom } = await household(1);
    await saveTrip(services, [[mom, '2026-03-01', '2026-03-10']]);
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(1));
    await user.click(within(rows()[0]!).getByTestId('trip-list-delete-button'));
    // 单人出行不弹"删谁"。
    expect(screen.queryByTestId('trip-scope-dialog')).not.toBeInTheDocument();
    expect(await screen.findByTestId('trip-preview-trip-deleted')).toHaveTextContent(
      'No one is left on the trip, so the trip is deleted too.',
    );
    await user.click(screen.getByTestId('trip-delete-confirm-button'));
    expect(await screen.findByTestId('trip-list-empty')).toBeInTheDocument();
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(0);
  });

  it('changes nothing when the delete fails and keeps the dialog open (T18)', async () => {
    const { services } = await threeTravellers();
    vi.spyOn(services.facts, 'applyTripChange').mockRejectedValue(
      new StorageFailure('TRANSACTION_ABORTED'),
    );
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(1));
    await startDelete(user, 'Test Mom', 'all-participants');
    await waitFor(() => expect(screen.getByTestId('trip-delete-confirm-button')).toBeEnabled());
    await user.click(screen.getByTestId('trip-delete-confirm-button'));
    expect(await screen.findByTestId('trip-preview-error')).toHaveTextContent(
      'Delete failed. Nothing was changed.',
    );
    expect(screen.getByTestId('trip-delete-dialog')).toBeInTheDocument();
    expect(await participationsOf(services)).toHaveLength(3);
    expect(spy.mock.calls.map((call) => String(call[0]))).toContain(
      'RESIVA_ERROR TRANSACTION_ABORTED',
    );
  });

  it('disables Delete when the preview cannot be read', async () => {
    const { services, mom } = await household(1);
    await saveTrip(services, [[mom, '2026-03-01', '2026-03-10']]);
    vi.spyOn(services.facts, 'previewTripChange').mockRejectedValue(new StorageFailure('UNKNOWN'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(1));
    await user.click(within(rows()[0]!).getByTestId('trip-list-delete-button'));
    expect(await screen.findByTestId('trip-preview-error')).toBeInTheDocument();
    expect(screen.getByTestId('trip-delete-confirm-button')).toBeDisabled();
  });

  it('says the trip changed elsewhere when it was edited after the dialog opened (STALE)', async () => {
    const { services, mom, dad, tripId } = await threeTravellers();
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(1));
    await startDelete(user, 'Test Mom', 'all-participants');
    await waitFor(() => expect(screen.getByTestId('trip-delete-confirm-button')).toBeEnabled());
    const [item] = await services.facts.listTrips({ profileId: dad });
    await services.facts.applyTripChange({
      kind: 'update',
      scope: 'this-person',
      tripId,
      profileId: dad,
      basis: computeTripBasis(item!),
      dates: { departureDate: '2026-03-02', returnDate: '2026-03-09' },
    });
    await user.click(screen.getByTestId('trip-delete-confirm-button'));
    expect(await screen.findByTestId('trip-preview-error')).toHaveTextContent(
      'This trip was changed somewhere else after you opened it.',
    );
    expect(await participationsOf(services)).toHaveLength(3);
    expect(mom).toBeTruthy();
  });
});

describe('console output (T24)', () => {
  it('logs only error codes, never names, dates, purpose, notes, destinations or search text', async () => {
    const { services, mom } = await household(1);
    await saveTrip(services, [[mom, '2026-03-01', '2026-03-10']], {
      purpose: 'Secret purpose',
      notes: 'Secret notes',
      destinations: ['JP'],
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(services.facts, 'saveTrip').mockRejectedValue(new StorageFailure('QUOTA_EXCEEDED'));
    vi.spyOn(services.facts, 'applyTripChange').mockRejectedValue(
      new StorageFailure('TRANSACTION_ABORTED'),
    );
    const { user } = await openTrips(services);
    await waitFor(() => expect(rows()).toHaveLength(1));
    await user.type(screen.getByTestId('trip-search-input'), 'zzsearch');
    await user.clear(screen.getByTestId('trip-search-input'));
    // 保存失败。
    await openAddForm(user);
    await user.type(screen.getByTestId('trip-form-departure-input'), '2026-05-01');
    await user.type(screen.getByTestId('trip-form-return-input'), '2026-05-09');
    await user.click(screen.getByTestId('trip-form-save-button'));
    await screen.findByTestId('trip-form-save-failed');
    await user.click(screen.getByTestId('trip-form-cancel-button'));
    // 编辑失败（单人，直接应用）。
    await startEdit(user, 'Test Mom');
    await typeInto(user, 'trip-form-return-input', '2026-03-12');
    await user.click(screen.getByTestId('trip-form-save-button'));
    await screen.findByTestId('trip-form-save-failed');
    await user.click(screen.getByTestId('trip-form-cancel-button'));
    // 删除失败。
    await user.click(within(rows()[0]!).getByTestId('trip-list-delete-button'));
    await waitFor(() => expect(screen.getByTestId('trip-delete-confirm-button')).toBeEnabled());
    await user.click(screen.getByTestId('trip-delete-confirm-button'));
    await screen.findByTestId('trip-preview-error');
    const logged = errorSpy.mock.calls.map((call) => String(call[0]));
    expect(logged).toEqual(
      expect.arrayContaining(['RESIVA_ERROR QUOTA_EXCEEDED', 'RESIVA_ERROR TRANSACTION_ABORTED']),
    );
    const everything = JSON.stringify([
      ...errorSpy.mock.calls,
      ...warnSpy.mock.calls,
      ...logSpy.mock.calls,
    ]);
    for (const secret of ['Test Mom', '2026', 'Secret', 'Japan', 'zzsearch', mom]) {
      expect(everything).not.toContain(secret);
    }
  });
});
