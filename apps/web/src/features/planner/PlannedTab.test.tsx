import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { MemoryRouter } from 'react-router';
import {
  computeTripBasis,
  CITIZENSHIP_RULE_ID,
  err,
  PR_RULE_ID,
  StorageFailure,
  type Id,
} from '@resiva/domain';
import {
  createDataChangeBus,
  createStorageServices,
  openDatabase,
  type StorageServices,
} from '@resiva/persistence';
import { App } from '../../app/App';
import {
  LocationProbe,
  seedPerson,
  storageManagerStub,
  type SeedPerson,
} from '../../test/appHarness';

/**
 * 计划标签的组件流程（functional-spec 第 4 至 7 节，T1 至 T20 的界面部分）。
 * 只用虚构人物，日期写死：今天 2026-06-01，knownThrough 2026-05-31，都经注入的 today() 给出。
 * jsdom 没有 Worker，规划计算走主线程退回路径。
 */
const TODAY = '2026-06-01';

const MOM: SeedPerson = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
};
const DAD: SeedPerson = { ...MOM, nickname: 'Test Dad' };
/** 有永久居民日期但没有记录覆盖区间：结果需要确认。 */
const AUNT: SeedPerson = {
  nickname: 'Test Aunt',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
};
/** 永久居民日期较晚：还没达标，最早达标日期在将来。 */
const KID: SeedPerson = {
  nickname: 'Test Kid',
  trackingStartDate: '2025-01-01',
  prStartDate: '2025-01-01',
  coverage: true,
};

afterEach(() => {
  vi.restoreAllMocks();
});

let databaseCounter = 0;

async function createServices(): Promise<StorageServices> {
  databaseCounter += 1;
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 4, 1, 10, 0, tick++)).toISOString();
  const db = await openDatabase({ name: `resiva-planned-test-${databaseCounter}`, now });
  return createStorageServices({ db, bus: createDataChangeBus(), today: () => TODAY, now });
}

async function renderPlanned(services: StorageServices, path = '/trips?tab=planned') {
  const user = userEvent.setup();
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <App
        openStorage={() => Promise.resolve(services)}
        today={() => TODAY}
        storageManager={storageManagerStub()}
      />
      <LocationProbe />
    </MemoryRouter>,
  );
  return { user, ...view };
}

/** 打开计划标签，等第一次读取完成。 */
async function openPlanned(services: StorageServices, path?: string) {
  const view = await renderPlanned(services, path);
  await screen.findByTestId('trips-planned-tab');
  await waitFor(() => expect(screen.queryByTestId('planned-loading')).not.toBeInTheDocument());
  return view;
}

type User = Awaited<ReturnType<typeof renderPlanned>>['user'];
type Participant = readonly [profileId: Id, departure: string, returned: string];

async function addPlan(
  services: StorageServices,
  participants: ReadonlyArray<Participant>,
  extra: { purpose?: string; destinations?: string[] } = {},
): Promise<Id> {
  const saved = await services.planner.savePlannedTrip({
    ...extra,
    participants: participants.map(([profileId, plannedDepartureDate, plannedReturnDate]) => ({
      profileId,
      plannedDepartureDate,
      plannedReturnDate,
    })),
  });
  if (!saved.ok) throw new Error(`PLAN_FAILED ${saved.error.code}`);
  return saved.value.plannedTrip.id;
}

async function addActualTrip(
  services: StorageServices,
  profileId: Id,
  departureDate: string,
  returnDate: string,
): Promise<Id> {
  const saved = await services.facts.saveTrip({
    participants: [{ profileId, departureDate, returnDate }],
  });
  if (!saved.ok) throw new Error(`TRIP_FAILED ${saved.error.code}`);
  return saved.value.trip.id;
}

const rows = () => screen.queryAllByTestId('planned-row');
const rowOf = (planId: Id): HTMLElement => {
  const found = rows().find((row) => row.getAttribute('data-planned-id') === planId);
  if (!found) throw new Error(`no row for ${planId}`);
  return found;
};

async function typeInto(user: User, testId: string, value: string) {
  const input = screen.getByTestId(testId);
  await user.clear(input);
  await user.type(input, value);
}

async function selectPlans(user: User, ...planIds: Id[]) {
  for (const id of planIds) {
    await user.click(within(rowOf(id)).getByTestId('planned-select-checkbox'));
  }
}

async function compare(user: User, ...planIds: Id[]) {
  await selectPlans(user, ...planIds);
  await user.click(screen.getByTestId('planned-compare-button'));
  await screen.findByTestId('plan-compare-panel');
}

/** 等所有人的结果都到了。 */
async function resultsDone() {
  await waitFor(() => expect(screen.queryByTestId('plan-computing')).not.toBeInTheDocument());
  await waitFor(() => expect(screen.queryAllByText(/^Calculating for /)).toHaveLength(0));
}

const prRow = (person: HTMLElement, index = 0) =>
  within(person).getAllByTestId('plan-compare-row')[index * 2] as HTMLElement;

async function seriousViolations(root: HTMLElement) {
  const results = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(' | ')}`,
    );
}

describe('planned tab: list', () => {
  it('shows the empty message and an Add button when there are no plans', async () => {
    const services = await createServices();
    await seedPerson(services, MOM);
    await openPlanned(services);
    expect(screen.getByTestId('planned-empty')).toHaveTextContent('No planned trips yet.');
    expect(screen.getByTestId('planned-add-button')).toBeEnabled();
    expect(screen.queryByTestId('planned-compare-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('planned-list')).not.toBeInTheDocument();
  });

  it('shows a person-specific message when plans exist but not for this person', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    expect(rows()).toHaveLength(1);
    await user.selectOptions(screen.getByTestId('person-switcher-select'), dad);
    expect(await screen.findByTestId('planned-empty-person')).toHaveTextContent(
      'This person has no planned trips.',
    );
    expect(rows()).toHaveLength(0);
  });

  it('lists the latest departure first with the Planned mark, dates, people and places', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    const july = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const december = await addPlan(
      services,
      [
        [mom, '2026-12-01', '2026-12-10'],
        [dad, '2026-12-01', '2026-12-10'],
      ],
      { purpose: 'Family visit', destinations: ['FR'] },
    );
    const september = await addPlan(services, [[mom, '2026-09-01', '2026-09-10']]);
    await openPlanned(services);
    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(rows().map((row) => row.getAttribute('data-planned-id'))).toEqual([
      december,
      september,
      july,
    ]);
    const first = rows()[0] as HTMLElement;
    expect(within(first).getByTestId('planned-row-range')).toHaveTextContent(
      'Dec 1, 2026 to Dec 10, 2026',
    );
    const names = within(first).getByTestId('planned-row-names').textContent ?? '';
    expect(names).toMatch(/^Test (Mom|Dad) and Test (Mom|Dad)$/);
    expect(names).toContain('Test Mom');
    expect(names).toContain('Test Dad');
    expect(first).toHaveTextContent('Family visit');
    expect(within(first).getByTestId('planned-row-status')).toHaveTextContent('Planned');
    // 计划里没有日期以外的"天数"，也不出现在实际出行里。
    expect(await services.facts.listTrips()).toHaveLength(0);
  });

  it('shows the plans that include the current person only', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    await addPlan(services, [[dad, '2026-08-01', '2026-08-10']]);
    const { user } = await openPlanned(services);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Jul 1, 2026');
    await user.selectOptions(screen.getByTestId('person-switcher-select'), dad);
    await waitFor(() => expect(rows()[0]).toHaveTextContent('Aug 1, 2026'));
    expect(rows()).toHaveLength(1);
  });

  it('stops at 10 selected plans, says so, and frees a box when one is unchecked', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const ids: Id[] = [];
    for (let day = 0; day < 11; day += 1) {
      const from = `2026-07-${String(1 + day * 2).padStart(2, '0')}`;
      ids.push(await addPlan(services, [[mom, from, from]]));
    }
    const { user } = await openPlanned(services);
    await waitFor(() => expect(rows()).toHaveLength(11));
    expect(screen.getByTestId('planned-compare-button')).toBeDisabled();
    expect(screen.getByTestId('planned-compare-hint')).toHaveTextContent(
      'Select at least one planned trip first.',
    );
    const boxes = () => screen.getAllByTestId('planned-select-checkbox');
    for (const box of boxes().slice(0, 10)) await user.click(box);
    expect(screen.getByTestId('planned-compare-hint')).toHaveTextContent('10 plans selected');
    expect(screen.getByTestId('planned-compare-hint')).toHaveTextContent(
      'You can compare up to 10 plans at a time.',
    );
    expect(boxes()[10]).toBeDisabled();
    expect(boxes().filter((box) => box.hasAttribute('disabled'))).toHaveLength(1);
    await user.click(boxes()[0] as HTMLElement);
    expect(screen.getByTestId('planned-compare-hint')).toHaveTextContent('9 plans selected');
    expect(boxes()[10]).toBeEnabled();
    expect(ids).toHaveLength(11);
  });

  it('warns about overlap with another plan and with an actual trip, for the same person only', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    const one = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const two = await addPlan(services, [[mom, '2026-07-05', '2026-07-15']]);
    const apart = await addPlan(services, [[mom, '2026-04-01', '2026-04-10']]);
    await addPlan(services, [[dad, '2026-07-01', '2026-07-10']]);
    // 计划保存之后才出现的实际出行（不能在将来）：只与第三条计划重叠。
    await addActualTrip(services, mom, '2026-04-03', '2026-04-05');
    await openPlanned(services);
    await waitFor(() => expect(rows()).toHaveLength(3));
    for (const id of [one, two]) {
      expect(within(rowOf(id)).getByTestId('planned-row-overlap-plan')).toHaveTextContent(
        'Overlaps another planned trip',
      );
      expect(within(rowOf(id)).queryByTestId('planned-row-overlap-actual')).toBeNull();
    }
    expect(within(rowOf(apart)).queryByTestId('planned-row-overlap-plan')).toBeNull();
    // 实际出行是另外读取的，等它到达。
    await waitFor(() =>
      expect(within(rowOf(apart)).getByTestId('planned-row-overlap-actual')).toHaveTextContent(
        'Overlaps an actual trip',
      ),
    );
  });

  it('shows an error message and logs only the code when the plans cannot be read', async () => {
    const services = await createServices();
    await seedPerson(services, MOM);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.planner, 'listPlannedTrips').mockRejectedValue(new StorageFailure('UNKNOWN'));
    await openPlanned(services);
    expect(await screen.findByTestId('planned-list-error')).toHaveTextContent(
      'Can’t read planned trips right now (error code PLANNER_FAILED).',
    );
    expect(screen.getByTestId('planned-add-button')).toBeInTheDocument();
    expect(spy.mock.calls).toEqual([['RESIVA_ERROR PLANNER_FAILED']]);
  });

  it('says how many unreadable plan records were skipped', async () => {
    const services = await createServices();
    await seedPerson(services, MOM);
    vi.spyOn(services.planner, 'listPlannedTrips').mockResolvedValue({ items: [], skipped: 2 });
    await openPlanned(services);
    expect(await screen.findByTestId('planned-skipped')).toHaveTextContent(
      '2 planned trip records couldn’t be read and were skipped.',
    );
  });
});
async function convertNow(
  services: StorageServices,
  planId: Id,
  profileId: Id,
  from: string,
  to: string,
) {
  const converted = await services.planner.convertToActual(planId, [
    { profileId, departureDate: from, returnDate: to },
  ]);
  if (!converted.ok) throw new Error(`CONVERT_FAILED ${converted.error.code}`);
  return converted.value.trip.id;
}

describe('planned tab: converted plans', () => {
  it('keeps converted plans in a collapsed group that opens on demand', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const open = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const done = await addPlan(services, [[mom, '2026-04-01', '2026-04-10']]);
    await convertNow(services, done, mom, '2026-04-01', '2026-04-10');
    const { user } = await openPlanned(services);
    await waitFor(() => expect(screen.getByTestId('planned-converted-group')).toBeInTheDocument());
    // 未转换的计划留在列表里，已转换的只在分组里。
    expect(rows().map((row) => row.getAttribute('data-planned-id'))).toEqual([open]);
    const toggle = screen.getByTestId('planned-converted-toggle');
    expect(toggle).toHaveTextContent('Converted to actual (1)');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('planned-converted-row')).not.toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const row = screen.getByTestId('planned-converted-row');
    expect(row).toHaveTextContent('Apr 1, 2026 to Apr 10, 2026');
    expect(row).toHaveTextContent('Converted to actual');
    await user.click(toggle);
    expect(screen.queryByTestId('planned-converted-row')).not.toBeInTheDocument();
  });

  it('jumps to the actual trips tab from “View the actual trip”', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const done = await addPlan(services, [[mom, '2026-04-01', '2026-04-10']]);
    const tripId = await convertNow(services, done, mom, '2026-04-01', '2026-04-10');
    const { user } = await openPlanned(services);
    await user.click(await screen.findByTestId('planned-converted-toggle'));
    expect(screen.queryByTestId('planned-actual-deleted')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('planned-view-actual-button'));
    expect(await screen.findByTestId('trips-actual-tab')).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/trips');
    expect(screen.getByTestId('trips-tab-actual')).toHaveAttribute('aria-selected', 'true');
    // 列表出来后，焦点移到对应的那次实际出行。
    await waitFor(() => {
      const target = document.querySelector<HTMLElement>(`[data-trip-id="${tripId}"]`);
      expect(target).not.toBeNull();
      expect(target).toHaveFocus();
    });
  });

  it('shows plain text instead of the jump when the actual trip was deleted', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const done = await addPlan(services, [[mom, '2026-04-01', '2026-04-10']]);
    const tripId = await convertNow(services, done, mom, '2026-04-01', '2026-04-10');
    const [item] = await services.facts.listTrips({ profileId: 'all' });
    const deleted = await services.facts.applyTripChange({
      kind: 'delete',
      scope: 'all-participants',
      tripId,
      profileId: mom,
      basis: computeTripBasis(item!),
    });
    expect(deleted.ok).toBe(true);
    const { user } = await openPlanned(services);
    await user.click(await screen.findByTestId('planned-converted-toggle'));
    expect(screen.getByTestId('planned-actual-deleted')).toHaveTextContent(
      'The actual trip was deleted',
    );
    expect(screen.queryByTestId('planned-view-actual-button')).not.toBeInTheDocument();
  });

  it('removes only the plan record from the group and keeps the actual trip', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const done = await addPlan(services, [[mom, '2026-04-01', '2026-04-10']]);
    await convertNow(services, done, mom, '2026-04-01', '2026-04-10');
    const { user } = await openPlanned(services);
    await user.click(await screen.findByTestId('planned-converted-toggle'));
    await user.click(screen.getByTestId('planned-remove-button'));
    const dialog = await screen.findByTestId('planned-delete-dialog');
    expect(dialog).toHaveTextContent('Only the plan record is removed. The actual trip stays.');
    await user.click(within(dialog).getByTestId('planned-delete-confirm-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('planned-delete-dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.queryByTestId('planned-converted-group')).not.toBeInTheDocument(),
    );
    expect((await services.planner.listPlannedTrips()).items).toHaveLength(0);
    expect(await services.facts.listTrips()).toHaveLength(1);
  });
});

describe('planned tab: form', () => {
  async function openForm() {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    const view = await openPlanned(services);
    await view.user.click(screen.getByTestId('planned-add-button'));
    await screen.findByTestId('planned-form');
    return { services, mom, dad, ...view };
  }

  it('starts with the current person selected and the first date focused', async () => {
    const { mom, dad } = await openForm();
    expect(screen.getByRole('heading', { name: 'Add planned trip' })).toBeInTheDocument();
    expect(screen.getByTestId(`planned-form-participant-${mom}`)).toHaveAttribute(
      'data-state',
      'checked',
    );
    expect(screen.getByTestId(`planned-form-participant-${dad}`)).toHaveAttribute(
      'data-state',
      'unchecked',
    );
    expect(screen.getByTestId('planned-form-departure-input')).toHaveFocus();
    // 计划表单没有"还没回来"。
    expect(screen.queryByText(/still abroad/i)).not.toBeInTheDocument();
  });

  it('names the fields that are missing or out of order and does not save', async () => {
    const { user, services } = await openForm();
    await user.click(screen.getByTestId('planned-form-save-button'));
    expect(await screen.findByTestId('planned-form-departure-error')).toHaveTextContent(
      'Please enter the date you left Canada.',
    );
    expect(screen.getByTestId('planned-form-return-error')).toHaveTextContent(
      'Please enter the date you returned to Canada.',
    );
    expect(screen.getByTestId('planned-form-departure-input')).toHaveFocus();
    await typeInto(user, 'planned-form-departure-input', '2026-07-10');
    await typeInto(user, 'planned-form-return-input', '2026-07-05');
    await user.click(screen.getByTestId('planned-form-save-button'));
    expect(await screen.findByTestId('planned-form-return-error')).toHaveTextContent(
      'The return date can’t be before the departure date.',
    );
    expect((await services.planner.listPlannedTrips()).items).toHaveLength(0);
  });

  it('rejects dates outside five years before and after today', async () => {
    const { user, services } = await openForm();
    await typeInto(user, 'planned-form-departure-input', '2040-01-01');
    await typeInto(user, 'planned-form-return-input', '2040-01-05');
    await user.click(screen.getByTestId('planned-form-save-button'));
    expect(await screen.findByTestId('planned-form-departure-error')).toHaveTextContent(
      /Choose a date between .* and .*\./,
    );
    expect(screen.getByTestId('planned-form-return-error')).toHaveTextContent(
      /Choose a date between/,
    );
    expect((await services.planner.listPlannedTrips()).items).toHaveLength(0);
  });

  it('requires at least one person', async () => {
    const { user, mom } = await openForm();
    await user.click(screen.getByTestId(`planned-form-participant-${mom}`));
    await user.click(screen.getByTestId('planned-form-save-button'));
    expect(await screen.findByTestId('planned-form-participants-error')).toBeInTheDocument();
  });

  it('saves a plan for two people, closes the dialog and shows the new row', async () => {
    const { user, services, mom, dad } = await openForm();
    await user.click(screen.getByTestId(`planned-form-participant-${dad}`));
    await typeInto(user, 'planned-form-departure-input', '2026-07-01');
    await typeInto(user, 'planned-form-return-input', '2026-07-10');
    await typeInto(user, 'planned-form-purpose-input', 'Visit');
    await user.click(screen.getByTestId('planned-form-save-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('planned-form-dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(rows()[0]).toHaveTextContent('Jul 1, 2026 to Jul 10, 2026');
    expect(rows()[0]).toHaveTextContent('Test Mom');
    expect(rows()[0]).toHaveTextContent('Test Dad');
    const [saved] = (await services.planner.listPlannedTrips()).items;
    expect(saved?.participations.map((row) => row.profileId).sort()).toEqual([mom, dad].sort());
    expect(saved?.plannedTrip.purpose).toBe('Visit');
    // 计划不会变成实际出行。
    expect(await services.facts.listTrips()).toHaveLength(0);
  });

  it('names the actual trip a plan overlaps (TRIP_OVERLAP) and saves nothing', async () => {
    const { user, services, mom } = await openForm();
    await addActualTrip(services, mom, '2026-03-01', '2026-03-10');
    await typeInto(user, 'planned-form-departure-input', '2026-03-05');
    await typeInto(user, 'planned-form-return-input', '2026-03-08');
    await user.click(screen.getByTestId('planned-form-save-button'));
    expect(await screen.findByTestId('planned-form-overlap')).toHaveTextContent(
      'Test Mom overlaps the trip from Mar 1, 2026 to Mar 10, 2026. Nothing was saved.',
    );
    expect(screen.getByTestId('planned-form-dialog')).toBeInTheDocument();
    expect((await services.planner.listPlannedTrips()).items).toHaveLength(0);
  });

  it('explains the 200-plan limit and keeps what was typed', async () => {
    const { user, services } = await openForm();
    vi.spyOn(services.planner, 'savePlannedTrip').mockResolvedValue(err('LIMIT_REACHED'));
    await typeInto(user, 'planned-form-departure-input', '2026-07-01');
    await typeInto(user, 'planned-form-return-input', '2026-07-10');
    await user.click(screen.getByTestId('planned-form-save-button'));
    expect(await screen.findByTestId('planned-form-notice')).toHaveTextContent(
      'You already have 200 planned trips. Delete one before adding another.',
    );
    expect(screen.getByTestId('planned-form-departure-input')).toHaveValue('2026-07-01');
  });

  it('keeps the input and says nothing was saved when storing fails', async () => {
    const { user, services } = await openForm();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.planner, 'savePlannedTrip').mockRejectedValue(
      new StorageFailure('QUOTA_EXCEEDED'),
    );
    await typeInto(user, 'planned-form-departure-input', '2026-07-01');
    await typeInto(user, 'planned-form-return-input', '2026-07-10');
    await typeInto(user, 'planned-form-purpose-input', 'Visit');
    await user.click(screen.getByTestId('planned-form-save-button'));
    expect(await screen.findByTestId('planned-form-notice')).toHaveTextContent(
      'Saving failed. Your input is still here, so you can try again.',
    );
    expect(screen.getByTestId('planned-form-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('planned-form-departure-input')).toHaveValue('2026-07-01');
    expect(screen.getByTestId('planned-form-return-input')).toHaveValue('2026-07-10');
    expect(screen.getByTestId('planned-form-purpose-input')).toHaveValue('Visit');
    expect(screen.getByTestId('planned-form-save-button')).toBeEnabled();
    // 日志里只有错误代码，没有日期和目的。
    expect(spy.mock.calls.map((call) => String(call[0])).join('\n')).not.toMatch(/2026|Visit/);
  });

  it('edits an existing plan with its values filled in', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']], {
      purpose: 'Visit',
    });
    const { user } = await openPlanned(services);
    await user.click(within(rowOf(planId)).getByTestId('planned-edit-button'));
    expect(await screen.findByRole('heading', { name: 'Edit planned trip' })).toBeInTheDocument();
    expect(screen.getByTestId('planned-form-departure-input')).toHaveValue('2026-07-01');
    expect(screen.getByTestId('planned-form-return-input')).toHaveValue('2026-07-10');
    expect(screen.getByTestId('planned-form-purpose-input')).toHaveValue('Visit');
    await typeInto(user, 'planned-form-return-input', '2026-07-12');
    await user.click(screen.getByTestId('planned-form-save-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('planned-form-dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(rows()[0]).toHaveTextContent('Jul 1, 2026 to Jul 12, 2026'));
    const stored = (await services.planner.listPlannedTrips()).items;
    expect(stored).toHaveLength(1);
    expect(stored[0]?.plannedTrip.id).toBe(planId);
  });

  it('says the plan is already converted when it was converted somewhere else', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-04-01', '2026-04-10']]);
    const { user } = await openPlanned(services);
    await user.click(within(rowOf(planId)).getByTestId('planned-edit-button'));
    await screen.findByTestId('planned-form');
    await convertNow(services, planId, mom, '2026-04-01', '2026-04-10');
    await typeInto(user, 'planned-form-return-input', '2026-04-11');
    await user.click(screen.getByTestId('planned-form-save-button'));
    expect(await screen.findByTestId('planned-form-notice')).toHaveTextContent(
      'This plan was already converted to an actual trip.',
    );
  });
});

describe('planned tab: delete', () => {
  async function openDelete() {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    const planId = await addPlan(services, [
      [mom, '2026-07-01', '2026-07-10'],
      [dad, '2026-07-01', '2026-07-10'],
    ]);
    const view = await openPlanned(services);
    await view.user.click(within(rowOf(planId)).getByTestId('planned-delete-button'));
    const dialog = await screen.findByTestId('planned-delete-dialog');
    return { services, planId, dialog, ...view };
  }

  it('names the plan and people, and puts the focus on Cancel', async () => {
    const { dialog } = await openDelete();
    const text = screen.getByTestId('planned-delete-description').textContent ?? '';
    expect(text).toMatch(/^The plan from Jul 1, 2026 to Jul 10, 2026 for .* will be deleted\.$/);
    expect(text).toContain('Test Mom');
    expect(text).toContain('Test Dad');
    expect(dialog).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('planned-delete-cancel-button')).toHaveFocus());
  });

  it('changes nothing when cancelled', async () => {
    const { user, services } = await openDelete();
    await user.click(screen.getByTestId('planned-delete-cancel-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('planned-delete-dialog')).not.toBeInTheDocument(),
    );
    expect(rows()).toHaveLength(1);
    expect((await services.planner.listPlannedTrips()).items).toHaveLength(1);
  });

  it('deletes the plan and all its participations when confirmed', async () => {
    const { user, services } = await openDelete();
    await user.click(screen.getByTestId('planned-delete-confirm-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('planned-delete-dialog')).not.toBeInTheDocument(),
    );
    expect(await screen.findByTestId('planned-empty')).toBeInTheDocument();
    expect((await services.planner.listPlannedTrips()).items).toHaveLength(0);
  });

  it('keeps the dialog open with a message when deleting fails', async () => {
    const { user, services } = await openDelete();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.planner, 'deletePlannedTrip').mockRejectedValue(
      new StorageFailure('TRANSACTION_ABORTED'),
    );
    await user.click(screen.getByTestId('planned-delete-confirm-button'));
    expect(await screen.findByTestId('planned-delete-failed')).toHaveTextContent(
      'Delete failed. Nothing was changed.',
    );
    expect(screen.getByTestId('planned-delete-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('planned-delete-confirm-button')).toBeEnabled();
    expect((await services.planner.listPlannedTrips()).items).toHaveLength(1);
  });

  it('counts a plan that is already gone as deleted', async () => {
    const { user, services, planId } = await openDelete();
    await services.planner.deletePlannedTrip(planId);
    await user.click(screen.getByTestId('planned-delete-confirm-button'));
    await waitFor(() =>
      expect(screen.queryByTestId('planned-delete-dialog')).not.toBeInTheDocument(),
    );
  });
});

describe('planned tab: comparison', () => {
  it('opens the panel for the selection with the default date, the assumptions and one block per person', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    const planId = await addPlan(services, [
      [mom, '2026-07-01', '2026-07-10'],
      [dad, '2026-07-01', '2026-07-10'],
    ]);
    const { user } = await openPlanned(services);
    expect(screen.queryByTestId('plan-compare-panel')).not.toBeInTheDocument();
    await compare(user, planId);
    // 默认评估日期：计划返回日期的后一天。
    expect(screen.getByTestId('evaluation-date-0-input')).toHaveValue('2026-07-11');
    expect(screen.queryByTestId('evaluation-past-note')).not.toBeInTheDocument();
    // 计算假设和"不保证"的说明不可关闭，出现在结果之前。
    const notice = screen.getByTestId('plan-assumptions');
    expect(notice).toHaveTextContent('Days after today that are not in a plan');
    expect(screen.getByTestId('plan-not-guaranteed')).toHaveTextContent(
      'These results are for planning only. They do not mean a trip is safe, and they are not an official decision.',
    );
    const results = screen.getByTestId('plan-compare-results');
    expect(notice.compareDocumentPosition(results) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(results).toHaveAttribute('aria-live', 'polite');
    // 两个人各一块；先显示"正在计算"，之后各自出表格。
    expect(screen.getByTestId(`plan-person-${mom}`)).toBeInTheDocument();
    expect(screen.getByTestId(`plan-person-${dad}`)).toBeInTheDocument();
    await resultsDone();
    expect(
      within(screen.getByTestId(`plan-person-${mom}`)).getByTestId('plan-compare-table'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId(`plan-person-${dad}`)).getByTestId('plan-compare-table'),
    ).toBeInTheDocument();
    // 每个评估日期、PR 和入籍各一行。
    expect(
      within(screen.getByTestId(`plan-person-${mom}`)).getAllByTestId('plan-compare-row'),
    ).toHaveLength(2);
  });

  it('shows “Calculating” first, then each person’s results', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    const planId = await addPlan(services, [
      [mom, '2026-07-01', '2026-07-10'],
      [dad, '2026-07-01', '2026-07-10'],
    ]);
    const { user } = await openPlanned(services);
    // 读快照被拦住，直到测试放行：这段时间里每个人都显示"正在计算"。
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = services.facts.getPersonSnapshot.bind(services.facts);
    vi.spyOn(services.facts, 'getPersonSnapshot').mockImplementation(async (id) => {
      await gate;
      return original(id);
    });
    await compare(user, planId);
    expect(screen.getByTestId('plan-computing')).toHaveTextContent('Calculating…');
    expect(screen.getByTestId(`plan-person-${mom}-computing`)).toHaveTextContent(
      'Calculating for Test Mom…',
    );
    expect(screen.getByTestId(`plan-person-${dad}-computing`)).toHaveTextContent(
      'Calculating for Test Dad…',
    );
    expect(screen.getByTestId(`plan-person-${dad}`)).toHaveAttribute('aria-busy', 'true');
    release();
    await resultsDone();
    expect(screen.queryByTestId(`plan-person-${mom}-computing`)).not.toBeInTheDocument();
    expect(screen.getByTestId(`plan-person-${mom}`)).toHaveAttribute('aria-busy', 'false');
  });

  it('compares a plan that has already ended using today and says so (T16)', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-04-01', '2026-04-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    expect(screen.getByTestId('evaluation-date-0-input')).toHaveValue(TODAY);
    expect(screen.getByTestId('evaluation-past-note')).toHaveTextContent(
      'The plan has already ended, so the comparison uses today.',
    );
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${mom}`);
    const cells = within(prRow(person));
    expect(cells.getByTestId('plan-cell-baseline')).toHaveAttribute('data-status', 'met');
    expect(cells.getByTestId('plan-cell-plan')).toHaveAttribute('data-status', 'met');
    expect(cells.getByTestId('plan-cell-delta')).toBeInTheDocument();
  });

  it('shows less in the travelling column than in the not-travelling column for a long trip, and the difference', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2030-06-30']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${mom}`);
    const row = within(prRow(person));
    expect(row.getByTestId('plan-cell-baseline')).toHaveAttribute('data-status', 'met');
    expect(row.getByTestId('plan-cell-plan')).toHaveAttribute('data-status', 'below-target');
    expect(row.getByTestId('plan-cell-delta').textContent).toMatch(/^-\d+ days?$/);
    // 默认日期在计划结束后的一天。
    expect(screen.getByTestId('evaluation-date-0-input')).toHaveValue('2030-07-01');
  });

  it('adds up to three dates, then stops, and removes one again', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    await user.click(screen.getByTestId('evaluation-date-add'));
    await user.click(screen.getByTestId('evaluation-date-add'));
    expect(screen.getByTestId('evaluation-date-0-input')).toHaveValue('2026-07-11');
    expect(screen.getByTestId('evaluation-date-1-input')).toHaveValue('2026-07-12');
    expect(screen.getByTestId('evaluation-date-2-input')).toHaveValue('2026-07-13');
    expect(screen.getByTestId('evaluation-date-add')).toBeDisabled();
    expect(screen.getByTestId('evaluation-date-limit')).toHaveTextContent(
      'You can check up to 3 dates.',
    );
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${mom}`);
    await waitFor(() => expect(within(person).getAllByTestId('plan-compare-row')).toHaveLength(6));
    await user.click(screen.getByTestId('evaluation-date-1-remove'));
    expect(screen.queryByTestId('evaluation-date-2-input')).not.toBeInTheDocument();
    expect(screen.getByTestId('evaluation-date-add')).toBeEnabled();
    await waitFor(() => expect(within(person).getAllByTestId('plan-compare-row')).toHaveLength(4));
  });

  it('rejects a date outside today to five years ahead and a repeated date, and drops them from the calculation', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    await typeInto(user, 'evaluation-date-0-input', '2040-01-01');
    expect(await screen.findByTestId('evaluation-date-0-error')).toHaveTextContent(
      'Choose a date from today to ',
    );
    // 没有可用的日期时不显示任何人的结果。
    await waitFor(() => expect(screen.queryByTestId(`plan-person-${mom}`)).not.toBeInTheDocument());
    await typeInto(user, 'evaluation-date-0-input', '2026-05-31');
    expect(await screen.findByTestId('evaluation-date-0-error')).toBeInTheDocument();
    await typeInto(user, 'evaluation-date-0-input', '2026-08-01');
    await waitFor(() =>
      expect(screen.queryByTestId('evaluation-date-0-error')).not.toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('evaluation-date-add'));
    await typeInto(user, 'evaluation-date-1-input', '2026-08-01');
    expect(await screen.findByTestId('evaluation-date-1-error')).toHaveTextContent(
      'This date is already in the list.',
    );
    await resultsDone();
    await waitFor(() =>
      expect(
        within(screen.getByTestId(`plan-person-${mom}`)).getAllByTestId('plan-compare-row'),
      ).toHaveLength(2),
    );
  });

  it('warns when the selected plans overlap and counts the overlap once (T5)', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const one = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const two = await addPlan(services, [[mom, '2026-07-05', '2026-07-15']]);
    const { user } = await openPlanned(services);
    await compare(user, one);
    await resultsDone();
    expect(screen.queryByTestId('plan-overlap-warning')).not.toBeInTheDocument();
    await selectPlans(user, two);
    expect(await screen.findByTestId('plan-overlap-warning')).toHaveTextContent(
      'The selected plans overlap. Overlapping days are counted once.',
    );
    await resultsDone();
  });

  it('does not change the not-travelling column when more plans are selected', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const one = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const two = await addPlan(services, [[mom, '2026-09-01', '2026-12-10']]);
    const { user } = await openPlanned(services);
    await compare(user, one);
    await resultsDone();
    // 固定评估日期，只改勾选。
    await typeInto(user, 'evaluation-date-0-input', '2027-01-01');
    await waitFor(() =>
      expect(screen.getByTestId('evaluation-date-0-input')).toHaveValue('2027-01-01'),
    );
    await resultsDone();
    const person = () => screen.getByTestId(`plan-person-${mom}`);
    await waitFor(() =>
      expect(within(prRow(person())).getByTestId('plan-cell-baseline')).toBeInTheDocument(),
    );
    const baselineBefore = within(prRow(person())).getByTestId('plan-cell-baseline').textContent;
    const planBefore = within(prRow(person())).getByTestId('plan-cell-plan').textContent;
    await selectPlans(user, two);
    await resultsDone();
    await waitFor(() =>
      expect(within(prRow(person())).getByTestId('plan-cell-baseline')).toBeInTheDocument(),
    );
    expect(within(prRow(person())).getByTestId('plan-cell-baseline').textContent).toBe(
      baselineBefore,
    );
    expect(baselineBefore).toBeTruthy();
    expect(planBefore).toBeTruthy();
  });

  it('collapses the panel when every plan is unchecked and brings it back with Compare', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    await selectPlans(user, planId);
    await waitFor(() => expect(screen.queryByTestId('plan-compare-panel')).not.toBeInTheDocument());
    await selectPlans(user, planId);
    expect(screen.queryByTestId('plan-compare-panel')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('planned-compare-button'));
    expect(await screen.findByTestId('plan-compare-panel')).toBeInTheDocument();
  });

  it('shows no number for a cell that needs confirmation, and loads the missing information only when opened (T7)', async () => {
    const services = await createServices();
    const aunt = await seedPerson(services, AUNT);
    const planId = await addPlan(services, [[aunt, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${aunt}`);
    const row = within(prRow(person));
    expect(row.getByTestId('plan-cell-baseline')).toHaveAttribute('data-status', 'needs-review');
    expect(row.getByTestId('plan-cell-plan')).toHaveAttribute('data-status', 'needs-review');
    expect(row.queryByTestId('plan-cell-days')).not.toBeInTheDocument();
    expect(row.getAllByTestId('plan-cell-unsure')[0]).toHaveTextContent(
      'No number is shown until this is confirmed.',
    );
    // 差值也不显示数字。
    expect(row.getByTestId('plan-cell-delta').textContent).toContain('—');
    expect(row.getByTestId('plan-cell-delta').textContent).not.toMatch(/\d+ days?/);
    // 展开前，这一格里没有取缺失信息。
    expect(
      within(row.getAllByTestId('plan-missing-panel')[0] as HTMLElement).queryByTestId(
        'missing-info',
      ),
    ).not.toBeInTheDocument();
    const toggle = row.getAllByTestId('plan-missing-toggle')[0] as HTMLElement;
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Show what is missing');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Hide what is missing');
    const panel = row.getAllByTestId('plan-missing-panel')[0] as HTMLElement;
    expect(await within(panel).findByTestId('missing-info')).toBeInTheDocument();
    expect(panel).not.toHaveAttribute('hidden');
    // 再点一次收起，内容保留但隐藏。
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('hidden');
  });

  it('shows an error line instead of numbers when the calculation fails', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openPlanned(services);
    vi.spyOn(services.facts, 'getPersonSnapshot').mockRejectedValue(new Error('boom 2026-07-01'));
    await compare(user, planId);
    expect(await screen.findByTestId('plan-error')).toHaveTextContent(
      'Can’t calculate right now (error code PLANNER_FAILED).',
    );
    expect(spy.mock.calls.map((call) => String(call[0]))).toEqual(['RESIVA_ERROR PLANNER_FAILED']);
  });
});

describe('planned tab: the two dates', () => {
  it('says “already met” for the earliest date when the requirement is met from tomorrow', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${mom}`);
    const earliest = within(person).getByTestId(`plan-earliest-${PR_RULE_ID}`);
    expect(earliest).toHaveAttribute('data-found', 'true');
    expect(earliest).toHaveTextContent('PR residency obligation: already met');
    expect(within(person).getByTestId(`plan-latest-${PR_RULE_ID}`)).toBeInTheDocument();
    expect(within(person).getByTestId(`plan-earliest-${CITIZENSHIP_RULE_ID}`)).toBeInTheDocument();
    expect(within(person).getByTestId(`plan-latest-${CITIZENSHIP_RULE_ID}`)).toBeInTheDocument();
  });

  it('shows the earliest date with its assumption, and the first-five-years wording (T18)', async () => {
    const services = await createServices();
    const kid = await seedPerson(services, KID);
    const planId = await addPlan(services, [[kid, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${kid}`);
    const earliest = within(person).getByTestId(`plan-earliest-${PR_RULE_ID}`);
    expect(earliest).toHaveAttribute('data-found', 'true');
    expect(earliest.textContent).toMatch(/PR residency obligation: [A-Z][a-z]{2} \d{1,2}, \d{4}/);
    expect(earliest).toHaveTextContent('Assumes you stay in Canada from tomorrow.');
    const latest = within(person).getByTestId(`plan-latest-${PR_RULE_ID}`);
    expect(latest).toHaveTextContent('Based on the first date checked.');
    expect(person).toHaveTextContent('Still achievable within the first five years');
  });

  it('gives a reason and the missing information when a date is unknown', async () => {
    const services = await createServices();
    const aunt = await seedPerson(services, AUNT);
    const planId = await addPlan(services, [[aunt, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${aunt}`);
    const earliest = within(person).getByTestId(`plan-earliest-${PR_RULE_ID}`);
    expect(earliest).toHaveAttribute('data-found', 'false');
    expect(earliest).toHaveTextContent('PR residency obligation: unknown');
    expect(within(person).getByTestId(`plan-earliest-${PR_RULE_ID}-reason`)).toHaveTextContent(
      /Some information is missing/,
    );
    expect(within(earliest).getByTestId('missing-info')).toBeInTheDocument();
  });

  it('only gives the latest return date for one selected plan (T9)', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const one = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const two = await addPlan(services, [[mom, '2026-09-01', '2026-09-10']]);
    const { user } = await openPlanned(services);
    await compare(user, one, two);
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${mom}`);
    const latest = within(person).getByTestId(`plan-latest-${PR_RULE_ID}`);
    expect(latest).toHaveAttribute('data-found', 'false');
    expect(within(person).getByTestId(`plan-latest-${PR_RULE_ID}-reason`)).toHaveTextContent(
      'The latest return date is only calculated when one planned trip is selected.',
    );
    // 最早达标日期不受影响。
    expect(within(person).getByTestId(`plan-earliest-${PR_RULE_ID}`)).toHaveAttribute(
      'data-found',
      'true',
    );
  });
});

describe('planned tab: convert to actual', () => {
  async function openConvert(options: { archiveDad?: boolean } = {}) {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    const planId = await addPlan(services, [
      [mom, '2026-04-01', '2026-04-10'],
      [dad, '2026-04-01', '2026-04-10'],
    ]);
    if (options.archiveDad) await services.facts.setArchived(dad, true);
    const view = await openPlanned(services);
    await view.user.click(within(rowOf(planId)).getByTestId('planned-convert-button'));
    const dialog = await screen.findByTestId('convert-dialog');
    return { services, mom, dad, planId, dialog, ...view };
  }

  it('pre-fills the planned dates for everyone and tells the person what converting does', async () => {
    const { mom, dad } = await openConvert();
    expect(screen.getByTestId('convert-notice')).toHaveTextContent(
      'After you confirm, these dates count toward actual days.',
    );
    for (const id of [mom, dad]) {
      expect(screen.getByTestId(`convert-person-${id}-checkbox`)).toHaveAttribute(
        'data-state',
        'checked',
      );
      expect(screen.getByTestId(`convert-p-${id}-departure-input`)).toHaveValue('2026-04-01');
      expect(screen.getByTestId(`convert-p-${id}-return-input`)).toHaveValue('2026-04-10');
    }
  });

  it('creates one actual trip for the people who went, with the edited dates', async () => {
    const { user, services, mom, dad } = await openConvert();
    await user.click(screen.getByTestId(`convert-person-${dad}-checkbox`));
    await typeInto(user, `convert-p-${mom}-return-input`, '2026-04-12');
    await user.click(screen.getByTestId('convert-confirm-button'));
    await waitFor(() => expect(screen.queryByTestId('convert-dialog')).not.toBeInTheDocument());
    const trips = await services.facts.listTrips({ profileId: 'all' });
    expect(trips).toHaveLength(1);
    expect(trips[0]?.participations).toHaveLength(1);
    expect(trips[0]?.participations[0]).toMatchObject({
      profileId: mom,
      departureDate: '2026-04-01',
      returnDate: '2026-04-12',
    });
    // 计划移到"已转换"分组，列表里不再有这条计划。
    await waitFor(() => expect(rows()).toHaveLength(0));
    expect(await screen.findByTestId('planned-converted-toggle')).toHaveTextContent(
      'Converted to actual (1)',
    );
  });

  it('does not let an archived person be ticked, and converts the others (T20)', async () => {
    const { user, services, mom, dad } = await openConvert({ archiveDad: true });
    const box = screen.getByTestId(`convert-person-${dad}-checkbox`);
    expect(box).toBeDisabled();
    expect(box).toHaveAttribute('data-state', 'unchecked');
    expect(screen.getByTestId(`convert-person-${dad}-archived`)).toHaveTextContent(
      'Archived. Can’t be added to an actual trip.',
    );
    expect(screen.queryByTestId(`convert-p-${dad}-departure-input`)).not.toBeInTheDocument();
    await user.click(screen.getByTestId('convert-confirm-button'));
    await waitFor(() => expect(screen.queryByTestId('convert-dialog')).not.toBeInTheDocument());
    const [trip] = await services.facts.listTrips({ profileId: 'all' });
    expect(trip?.participations.map((row) => row.profileId)).toEqual([mom]);
  });

  it('cannot be confirmed when nobody is ticked', async () => {
    const { user, mom, dad } = await openConvert();
    await user.click(screen.getByTestId(`convert-person-${mom}-checkbox`));
    await user.click(screen.getByTestId(`convert-person-${dad}-checkbox`));
    expect(screen.getByTestId('convert-confirm-button')).toBeDisabled();
  });

  it('makes a second click on Convert harmless: one trip only', async () => {
    const { user, services } = await openConvert();
    await user.dblClick(screen.getByTestId('convert-confirm-button'));
    await waitFor(() => expect(screen.queryByTestId('convert-dialog')).not.toBeInTheDocument());
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(1);
  });

  it('disables the buttons and shows “Converting…” while the conversion is running', async () => {
    const { user, services } = await openConvert();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = services.planner.convertToActual.bind(services.planner);
    vi.spyOn(services.planner, 'convertToActual').mockImplementation(async (id, participants) => {
      await gate;
      return original(id, participants);
    });
    await user.click(screen.getByTestId('convert-confirm-button'));
    expect(screen.getByTestId('convert-confirm-button')).toBeDisabled();
    expect(screen.getByTestId('convert-confirm-button')).toHaveTextContent('Converting…');
    release();
    await waitFor(() => expect(screen.queryByTestId('convert-dialog')).not.toBeInTheDocument());
  });

  it('stays open with the input kept and the plan unchanged when converting fails', async () => {
    const { user, services, mom } = await openConvert();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.planner, 'convertToActual').mockRejectedValue(
      new StorageFailure('TRANSACTION_ABORTED'),
    );
    await typeInto(user, `convert-p-${mom}-return-input`, '2026-04-12');
    await user.click(screen.getByTestId('convert-confirm-button'));
    expect(await screen.findByTestId('convert-message')).toHaveTextContent(
      'Converting failed. The plan was not changed.',
    );
    expect(screen.getByTestId('convert-dialog')).toBeInTheDocument();
    expect(screen.getByTestId(`convert-p-${mom}-return-input`)).toHaveValue('2026-04-12');
    expect(screen.getByTestId('convert-confirm-button')).toBeEnabled();
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(0);
    expect(rows()).toHaveLength(1);
  });

  it('names the actual trip when the dates overlap one and changes nothing', async () => {
    const { user, services, mom } = await openConvert();
    await addActualTrip(services, mom, '2026-04-05', '2026-04-08');
    await user.click(screen.getByTestId('convert-confirm-button'));
    expect(await screen.findByTestId('convert-overlap')).toHaveTextContent(
      'Test Mom overlaps the trip from Apr 5, 2026 to Apr 8, 2026. Nothing was saved.',
    );
    expect(screen.getByTestId('convert-dialog')).toBeInTheDocument();
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(1);
    expect(rows()).toHaveLength(1);
  });

  it('says the plan was already converted and refreshes the list (CONVERSION_ALREADY_DONE)', async () => {
    const { user, services, mom, planId } = await openConvert();
    await convertNow(services, planId, mom, '2026-04-01', '2026-04-10');
    await user.click(screen.getByTestId('convert-confirm-button'));
    expect(await screen.findByTestId('convert-message')).toHaveTextContent(
      'This plan was already converted to an actual trip.',
    );
    expect(screen.getByTestId('convert-confirm-button')).toBeDisabled();
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(1);
    await user.click(screen.getByTestId('convert-cancel-button'));
    await waitFor(() => expect(screen.queryByTestId('convert-dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(rows()).toHaveLength(0));
    expect(screen.getByTestId('planned-converted-toggle')).toHaveTextContent(
      'Converted to actual (1)',
    );
  });

  it('says the plan no longer exists when it was deleted somewhere else', async () => {
    const { user, services, planId } = await openConvert();
    await services.planner.deletePlannedTrip(planId);
    await user.click(screen.getByTestId('convert-confirm-button'));
    expect(await screen.findByTestId('convert-message')).toHaveTextContent(
      'This planned trip no longer exists.',
    );
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(0);
  });
});

describe('plans and the rest of the app', () => {
  it('leaves the overview unchanged by a plan (T6)', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const first = await renderPlanned(services, '/');
    const cardBefore = await screen.findByTestId(/^pr-card-/);
    await within(cardBefore).findByTestId('card-status');
    const before = cardBefore.textContent;
    first.unmount();
    await addPlan(services, [[mom, '2026-07-01', '2030-06-30']]);
    await renderPlanned(services, '/');
    const cardAfter = await screen.findByTestId(/^pr-card-/);
    await within(cardAfter).findByTestId('card-status');
    expect(cardAfter.textContent).toBe(before);
    expect(within(cardAfter).getByTestId('card-status')).toHaveAttribute('data-status', 'met');
    // 计划也没有出现在实际出行里。
    expect(await services.facts.listTrips({ profileId: 'all' })).toHaveLength(0);
  });

  it('shows the planned-trip counts in the delete-person confirmation', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const dad = await seedPerson(services, DAD);
    await addPlan(services, [
      [mom, '2026-07-01', '2026-07-10'],
      [dad, '2026-07-01', '2026-07-10'],
    ]);
    await addPlan(services, [[dad, '2026-09-01', '2026-09-10']]);
    const { user } = await renderPlanned(services, `/family/${dad}`);
    await user.click(await screen.findByTestId('manage-delete-button'));
    expect(await screen.findByTestId('delete-summary-plannedParticipations')).toHaveTextContent(
      '2 planned trip records',
    );
    expect(screen.getByTestId('delete-summary-plannedTrips')).toHaveTextContent(
      '1 planned trip has only this person and will be deleted entirely',
    );
    await user.click(screen.getByTestId('delete-confirm-button'));
    await screen.findByTestId('family-deleted');
    const left = (await services.planner.listPlannedTrips()).items;
    expect(left).toHaveLength(1);
    expect(left[0]?.participations.map((row) => row.profileId)).toEqual([mom]);
  });

  it('can be used with the keyboard alone: open the form, select, compare, escape', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    const add = screen.getByTestId('planned-add-button');
    add.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('planned-form-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('planned-form-departure-input')).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByTestId('planned-form-dialog')).not.toBeInTheDocument(),
    );
    const box = within(rowOf(planId)).getByTestId('planned-select-checkbox');
    box.focus();
    await user.keyboard(' ');
    expect(screen.getByTestId('planned-compare-hint')).toHaveTextContent('1 plan selected');
    screen.getByTestId('planned-compare-button').focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('plan-compare-panel')).toBeInTheDocument();
    await resultsDone();
    // 加评估日期的按钮也能用键盘。
    screen.getByTestId('evaluation-date-add').focus();
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('evaluation-date-1-input')).toBeInTheDocument();
  });

  it('uses 44 px touch targets for the row buttons and the group toggle', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    const planId = await addPlan(services, [[mom, '2026-07-01', '2026-07-10']]);
    const done = await addPlan(services, [[mom, '2026-04-01', '2026-04-10']]);
    await convertNow(services, done, mom, '2026-04-01', '2026-04-10');
    await openPlanned(services);
    const row = within(rowOf(planId));
    // jsdom 没有版面，只检查最小尺寸的类名；真实尺寸由端到端测试量。
    for (const id of ['planned-edit-button', 'planned-delete-button', 'planned-convert-button']) {
      expect(row.getByTestId(id).className).toContain('min-h-11');
    }
    expect(row.getByTestId('planned-edit-button').className).toContain('min-w-11');
    expect(row.getByTestId('planned-delete-button').className).toContain('min-w-11');
    expect(screen.getByTestId('planned-converted-toggle').className).toContain('min-h-11');
  });
});

describe('planned tab: 200 plans and accessibility', () => {
  it('renders 200 plans and has no serious axe issues', async () => {
    const services = await createServices();
    const mom = await seedPerson(services, MOM);
    for (let index = 0; index < 200; index += 1) {
      const day = new Date(Date.UTC(2026, 5, 10 + index * 2)).toISOString().slice(0, 10);
      await addPlan(services, [[mom, day, day]]);
    }
    await openPlanned(services);
    await waitFor(() => expect(rows()).toHaveLength(200), { timeout: 20000 });
    expect(await seriousViolations(screen.getByTestId('trips-planned-tab'))).toEqual([]);
  }, 90_000);

  it('has no serious axe issues with an open comparison, a missing-information panel and a dialog', async () => {
    const services = await createServices();
    const aunt = await seedPerson(services, AUNT);
    const planId = await addPlan(services, [[aunt, '2026-07-01', '2026-07-10']]);
    const { user } = await openPlanned(services);
    await compare(user, planId);
    await resultsDone();
    const person = screen.getByTestId(`plan-person-${aunt}`);
    await user.click(within(person).getAllByTestId('plan-missing-toggle')[0] as HTMLElement);
    await within(person).findAllByTestId('missing-info');
    expect(await seriousViolations(screen.getByTestId('trips-planned-tab'))).toEqual([]);
    await user.click(screen.getByTestId('planned-add-button'));
    const dialog = await screen.findByTestId('planned-form-dialog');
    expect(await seriousViolations(dialog)).toEqual([]);
  }, 60_000);
});
