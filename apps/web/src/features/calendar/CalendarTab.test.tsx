import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import type { Id } from '@resiva/domain';
import { createI18n } from '@resiva/i18n';
import type { StorageServices } from '@resiva/persistence';
import { AppContext, type AppContextValue } from '../../app/AppContext';
import { createTestServices, renderApp, seedPerson, type SeedPerson } from '../../test/appHarness';
import { CalendarTab } from './CalendarTab';

/**
 * 日历标签的组件测试（US4.10，functional-spec 第 6 节，T9、T11、T16）。
 * 只用虚构人物，日期写死：除特别说明外，"今天"是 2026-06-01，所以"记录到哪天"是 2026-05-31。
 */
const JUNE_1 = '2026-06-01';

const MOM: SeedPerson = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
  trips: [['2026-05-10', '2026-05-20']],
};

afterEach(() => {
  vi.restoreAllMocks();
});

async function addPlan(
  services: StorageServices,
  profileId: Id,
  departure: string,
  returned: string,
): Promise<Id> {
  const saved = await services.planner.savePlannedTrip({
    participants: [{ profileId, plannedDepartureDate: departure, plannedReturnDate: returned }],
  });
  if (!saved.ok) throw new Error(`PLAN_FAILED ${saved.error.code}`);
  return saved.value.plannedTrip.id;
}

async function openCalendar(services: StorageServices, today = JUNE_1) {
  const view = renderApp(services, { path: '/trips?tab=calendar', today });
  await screen.findByTestId('calendar-grid');
  return view;
}

const dayCell = (date: string) => screen.getByTestId(`calendar-day-${date}`);
const stateOf = (date: string) => dayCell(date).getAttribute('data-state');

async function monthsBack(user: ReturnType<typeof renderApp>['user'], count: number) {
  for (let i = 0; i < count; i += 1) await user.click(screen.getByTestId('calendar-prev-month'));
}

async function seriousViolations(root: HTMLElement) {
  const results = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(' | ')}`,
    );
}

async function momCalendar(extra: Partial<SeedPerson> = {}) {
  const services = await createTestServices(JUNE_1);
  const mom = await seedPerson(services, { ...MOM, ...extra });
  return { services, mom };
}

describe('calendar tab: months and states (T9)', () => {
  it('T9 shows May with the trip as Out on the 11th to the 19th and the summary 22 in, 9 out, 0 unknown', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services);
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('June 2026');
    await user.click(screen.getByTestId('calendar-prev-month'));
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('May 2026');
    for (let day = 1; day <= 31; day += 1) {
      const date = `2026-05-${String(day).padStart(2, '0')}`;
      expect(stateOf(date), date).toBe(day >= 11 && day <= 19 ? 'full-day-abroad' : 'in-canada');
    }
    // 缩写由 CSS 显示，值放在 data-short 上（按钮的文字节点只有日期数字）。
    expect(within(dayCell('2026-05-15')).getByTestId('calendar-state-short')).toHaveAttribute(
      'data-short',
      'Out',
    );
    expect(within(dayCell('2026-05-02')).getByTestId('calendar-state-short')).toHaveAttribute(
      'data-short',
      'In',
    );
    expect(screen.getByTestId('calendar-summary-counts')).toHaveTextContent(
      'Days this month: in Canada 22, away all day 9, unknown 0; days with no status record: 0.',
    );
    // 5 月已经过完，不写"统计到"。
    expect(screen.queryByTestId('calendar-summary-through')).not.toBeInTheDocument();
  });

  it('T9 shows June with the plan as Plan on the 11th to the 19th, the rest unknown and no recorded days yet', async () => {
    const { services, mom } = await momCalendar();
    await addPlan(services, mom, '2026-06-10', '2026-06-20');
    await openCalendar(services);
    for (let day = 1; day <= 30; day += 1) {
      const date = `2026-06-${String(day).padStart(2, '0')}`;
      expect(stateOf(date), date).toBe(day >= 11 && day <= 19 ? 'planned' : 'unknown');
    }
    expect(within(dayCell('2026-06-15')).getByTestId('calendar-state-short')).toHaveAttribute(
      'data-short',
      'Plan',
    );
    expect(within(dayCell('2026-06-05')).getByTestId('calendar-state-short')).toHaveAttribute(
      'data-short',
      '?',
    );
    expect(screen.getByTestId('calendar-summary-empty')).toHaveTextContent(
      'No recorded days yet this month.',
    );
    expect(screen.queryByTestId('calendar-summary-counts')).not.toBeInTheDocument();
  });

  it('counts only up to the day before today in the current month and says so', async () => {
    const { services } = await momCalendar();
    await openCalendar(services, '2026-06-15');
    expect(screen.getByTestId('calendar-summary-counts')).toHaveTextContent(
      'Days this month: in Canada 14, away all day 0, unknown 0; days with no status record: 0.',
    );
    expect(screen.getByTestId('calendar-summary-through')).toHaveTextContent(
      'Counted up to Jun 14, 2026.',
    );
    expect(screen.getByTestId('calendar-summary-range-note')).toBeInTheDocument();
  });

  it('shows the month title in Chinese as 2026年六月, the Intl month: long name that the date picker also uses', async () => {
    const { services } = await momCalendar();
    await services.settings.update({ language: 'zh-Hans' });
    const { user } = await openCalendar(services);
    expect(screen.getByTestId('calendar-month-title').textContent).toBe('2026年六月');
    await user.click(screen.getByTestId('calendar-prev-month'));
    expect(screen.getByTestId('calendar-month-title').textContent).toBe('2026年五月');
    await monthsBack(user, 5);
    expect(screen.getByTestId('calendar-month-title').textContent).toBe('2025年十二月');
    // 表格说明、单元格名称和月汇总也是中文整句。
    expect(screen.getByRole('table')).toHaveAccessibleName(/Test Mom/);
    expect(screen.getByRole('table')).toHaveAccessibleName(/2025年十二月/);
    expect(dayCell('2025-12-25').getAttribute('aria-label')).toBe('2025年12月25日，在加拿大');
    expect(screen.getByTestId('calendar-summary-counts')).toHaveTextContent('在加拿大 31 天');
    expect(screen.getByTestId('calendar-summary-counts')).not.toHaveTextContent('合格');
  });

  it('opens on the month of today, marks today, and returns to it from another month', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services);
    expect(dayCell(JUNE_1)).toHaveAttribute('data-today', 'true');
    expect(dayCell(JUNE_1).getAttribute('aria-label')).toMatch(/\(today\)/);
    expect(
      screen.getAllByTestId(/^calendar-day-/).filter((cell) => cell.dataset.today),
    ).toHaveLength(1);
    await monthsBack(user, 3);
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('March 2026');
    await user.click(screen.getByTestId('calendar-this-month'));
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('June 2026');
  });

  it('gives every day of the month a sentence as its name, with the state spelled out', async () => {
    const { services, mom } = await momCalendar();
    await addPlan(services, mom, '2026-06-10', '2026-06-20');
    await openCalendar(services);
    const cells = screen.getAllByTestId(/^calendar-day-/);
    expect(cells).toHaveLength(30);
    for (const cell of cells) {
      expect(cell.getAttribute('aria-label') ?? '').toMatch(/^[A-Z][a-z]{2} \d{1,2}, 2026/);
    }
    expect(dayCell('2026-06-15').getAttribute('aria-label')).toBe('Jun 15, 2026, Planned');
    expect(dayCell('2026-06-02').getAttribute('aria-label')).toBe('Jun 2, 2026, Unknown');
    expect(dayCell(JUNE_1).getAttribute('aria-label')).toBe('Jun 1, 2026 (today), Unknown');
  });
});

describe('calendar tab: no status record and past plans (T11, T16)', () => {
  it('T11 marks the days with no status record, names it in the cell and lists the count in the summary', async () => {
    const services = await createTestServices(JUNE_1);
    await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2026-05-01',
      prStartDate: '2026-05-16',
      coverage: true,
    });
    const { user } = await openCalendar(services);
    await user.click(screen.getByTestId('calendar-prev-month'));
    expect(dayCell('2026-05-10').getAttribute('aria-label')).toBe(
      'May 10, 2026, In Canada, no status record',
    );
    expect(
      within(dayCell('2026-05-10')).getByTestId('calendar-no-status-mark'),
    ).toBeInTheDocument();
    expect(stateOf('2026-05-10')).toBe('in-canada');
    expect(within(dayCell('2026-05-20')).queryByTestId('calendar-no-status-mark')).toBeNull();
    expect(screen.getAllByTestId('calendar-no-status-mark')).toHaveLength(15);
    expect(screen.getByTestId('calendar-summary-counts')).toHaveTextContent(
      'Days this month: in Canada 31, away all day 0, unknown 0; days with no status record: 15.',
    );
    expect(screen.getByTestId('calendar-legend')).toHaveTextContent('No status record');
  });

  it('T16 shows March as recorded, not planned, when a plan from the past was never converted', async () => {
    const { services, mom } = await momCalendar();
    await addPlan(services, mom, '2026-03-01', '2026-03-10');
    const { user } = await openCalendar(services);
    await monthsBack(user, 3);
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('March 2026');
    for (let day = 1; day <= 31; day += 1) {
      const date = `2026-03-${String(day).padStart(2, '0')}`;
      expect(stateOf(date), date).toBe('in-canada');
    }
    expect(screen.getByTestId('calendar-summary-counts')).toHaveTextContent(
      'Days this month: in Canada 31, away all day 0, unknown 0; days with no status record: 0.',
    );
  });

  it('ignores a plan that was already converted to a real trip', async () => {
    const { services, mom } = await momCalendar();
    const planId = await addPlan(services, mom, '2026-03-05', '2026-03-12');
    const converted = await services.planner.convertToActual(planId, [
      { profileId: mom, departureDate: '2026-03-05', returnDate: '2026-03-12' },
    ]);
    expect(converted.ok).toBe(true);
    const { user } = await openCalendar(services);
    await monthsBack(user, 3);
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('March 2026');
    expect(stateOf('2026-03-08')).toBe('full-day-abroad');
    expect(stateOf('2026-03-20')).toBe('in-canada');
  });

  it('shows days before the person started tracking as grey with only the date, and says so in the detail', async () => {
    const services = await createTestServices(JUNE_1);
    await seedPerson(services, {
      nickname: 'Test Kid',
      trackingStartDate: '2026-04-15',
      prStartDate: '2026-04-15',
      coverage: true,
    });
    const { user } = await openCalendar(services);
    await monthsBack(user, 2);
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('April 2026');
    expect(stateOf('2026-04-10')).toBe('before-tracking');
    expect(dayCell('2026-04-10').getAttribute('aria-label')).toBe(
      'Apr 10, 2026, before tracking started',
    );
    expect(dayCell('2026-04-10')).not.toHaveTextContent('In');
    expect(stateOf('2026-04-15')).toBe('in-canada');
    // 月汇总只算 4 月 15 日到 30 日。
    expect(screen.getByTestId('calendar-summary-counts')).toHaveTextContent('in Canada 16');
    await user.click(dayCell('2026-04-10'));
    const detail = await screen.findByTestId('calendar-detail');
    expect(within(detail).getByTestId('calendar-detail-before-tracking')).toHaveTextContent(
      'This day is before tracking started, so it has no status.',
    );
    expect(within(detail).getByTestId('calendar-detail-none')).toBeInTheDocument();
  });
});

describe('calendar tab: reading and navigation (US4.10)', () => {
  it('reads the snapshot and the plans once for the month and not again when changing month', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services);
    await waitFor(() => expect(screen.getByTestId('calendar-grid')).toBeInTheDocument());
    const snapshots = vi.spyOn(services.facts, 'getPersonSnapshot');
    const plans = vi.spyOn(services.planner, 'listPlannedTrips');
    await user.click(screen.getByTestId('calendar-prev-month'));
    await user.click(screen.getByTestId('calendar-prev-month'));
    await user.click(screen.getByTestId('calendar-next-month'));
    await user.click(screen.getByTestId('calendar-this-month'));
    expect(snapshots).not.toHaveBeenCalled();
    expect(plans).not.toHaveBeenCalled();
  });

  it('computes only the days of the month on the page', async () => {
    const { services } = await momCalendar();
    await openCalendar(services);
    expect(screen.getAllByTestId(/^calendar-day-/)).toHaveLength(30);
    expect(screen.queryByTestId('calendar-day-2026-05-31')).not.toBeInTheDocument();
    expect(screen.queryByTestId('calendar-day-2026-07-01')).not.toBeInTheDocument();
  });

  it('stops at the month tracking began with Previous disabled, and at five years after today with Next disabled', async () => {
    const services = await createTestServices(JUNE_1);
    await seedPerson(services, {
      nickname: 'Test Kid',
      trackingStartDate: '2026-04-15',
      coverage: true,
    });
    const { user } = await openCalendar(services);
    await monthsBack(user, 2);
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('April 2026');
    expect(screen.getByTestId('calendar-prev-month')).toBeDisabled();
    expect(screen.getByTestId('calendar-next-month')).toBeEnabled();
    for (let i = 0; i < 62; i += 1) {
      const next = screen.getByTestId('calendar-next-month');
      if ((next as HTMLButtonElement).disabled) break;
      fireEvent.click(next);
    }
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('June 2031');
    expect(screen.getByTestId('calendar-next-month')).toBeDisabled();
    expect(screen.getByTestId('calendar-prev-month')).toBeEnabled();
    // 末月全部在将来：没有已记录的日子。
    expect(screen.getByTestId('calendar-summary-empty')).toBeInTheDocument();
    expect(stateOf('2031-06-15')).toBe('unknown');
  });

  it('switches to the other person with the person switcher', async () => {
    const { services } = await momCalendar();
    await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
      coverage: true,
      trips: [['2026-05-01', '2026-05-31']],
    });
    const { user } = await openCalendar(services);
    await user.click(screen.getByTestId('calendar-prev-month'));
    expect(stateOf('2026-05-15')).toBe('full-day-abroad');
    expect(screen.getByRole('table')).toHaveAccessibleName(/Test Mom/);
    await user.selectOptions(screen.getByTestId('person-switcher-select'), 'Test Dad');
    await waitFor(() => expect(screen.getByRole('table')).toHaveAccessibleName(/Test Dad/));
    await waitFor(() => expect(stateOf('2026-05-05')).toBe('full-day-abroad'));
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('May 2026');
  });

  it('shows a trip saved elsewhere without a reload', async () => {
    const { services, mom } = await momCalendar();
    const { user } = await openCalendar(services);
    await user.click(screen.getByTestId('calendar-prev-month'));
    expect(stateOf('2026-05-01')).toBe('in-canada');
    const saved = await services.facts.saveTrip({
      participants: [{ profileId: mom, departureDate: '2026-04-28', returnDate: '2026-05-03' }],
    });
    expect(saved.ok).toBe(true);
    await waitFor(() => expect(stateOf('2026-05-01')).toBe('full-day-abroad'));
  });
});

describe('calendar tab: keyboard (US4.10)', () => {
  it('puts only today in the Tab order and moves by day, week, week edge and month with the keys', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services);
    const tabbable = () =>
      screen.getAllByTestId(/^calendar-day-/).filter((cell) => cell.tabIndex === 0);
    expect(tabbable()).toEqual([dayCell(JUNE_1)]);
    act(() => dayCell(JUNE_1).focus());
    await user.keyboard('{ArrowRight}');
    expect(dayCell('2026-06-02')).toHaveFocus();
    expect(tabbable()).toEqual([dayCell('2026-06-02')]);
    await user.keyboard('{ArrowDown}');
    expect(dayCell('2026-06-09')).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowUp}');
    expect(dayCell('2026-06-01')).toHaveFocus();
    await user.keyboard('{ArrowDown}{Home}');
    // 2026-06-08 是星期一，这一周从 6 月 7 日（星期日）开始。
    expect(dayCell('2026-06-07')).toHaveFocus();
    await user.keyboard('{End}');
    expect(dayCell('2026-06-13')).toHaveFocus();
    await user.keyboard('{PageUp}');
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('May 2026');
    expect(dayCell('2026-05-13')).toHaveFocus();
    await user.keyboard('{PageDown}{PageDown}');
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('July 2026');
    expect(dayCell('2026-07-13')).toHaveFocus();
  });

  it('moves across a month edge with the arrow keys and changes the month', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services);
    act(() => dayCell(JUNE_1).focus());
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('May 2026');
    expect(dayCell('2026-05-31')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('June 2026');
    expect(dayCell(JUNE_1)).toHaveFocus();
  });

  it('keeps the end of the month when PageDown goes to a shorter month', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services, '2026-01-31');
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('January 2026');
    expect(dayCell('2026-01-31')).toHaveAttribute('tabindex', '0');
    act(() => dayCell('2026-01-31').focus());
    await user.keyboard('{PageDown}');
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('February 2026');
    expect(dayCell('2026-02-28')).toHaveFocus();
  });

  it('does not move before the first month or past the last month', async () => {
    const services = await createTestServices(JUNE_1);
    await seedPerson(services, {
      nickname: 'Test Kid',
      trackingStartDate: '2026-04-15',
      coverage: true,
    });
    const { user } = await openCalendar(services);
    await monthsBack(user, 2);
    act(() => dayCell('2026-04-01').focus());
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('April 2026');
    expect(dayCell('2026-04-01')).toHaveFocus();
    await user.keyboard('{PageUp}');
    expect(screen.getByTestId('calendar-month-title')).toHaveTextContent('April 2026');
  });

  it('ignores keys with a modifier and keys that are not for the grid', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services);
    act(() => dayCell(JUNE_1).focus());
    await user.keyboard('{Control>}{ArrowRight}{/Control}');
    expect(dayCell(JUNE_1)).toHaveFocus();
    await user.keyboard('a');
    expect(dayCell(JUNE_1)).toHaveFocus();
  });

  it('opens the day with Enter or Space, closes it with Escape and returns the focus to that day', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services);
    await user.click(screen.getByTestId('calendar-prev-month'));
    act(() => dayCell('2026-05-15').focus());
    await user.keyboard('{Enter}');
    const detail = await screen.findByTestId('calendar-detail');
    expect(within(detail).getByTestId('calendar-detail-state')).toHaveTextContent(
      'Day: Away all day',
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('calendar-detail')).not.toBeInTheDocument());
    expect(dayCell('2026-05-15')).toHaveFocus();
    await user.keyboard(' ');
    expect(await screen.findByTestId('calendar-detail')).toBeInTheDocument();
  });
});

describe('calendar tab: day detail (US4.10)', () => {
  it('shows the state, the immigration status, the trip and View trip that goes to the Actual tab', async () => {
    const { services } = await momCalendar();
    const { user } = await openCalendar(services);
    await user.click(screen.getByTestId('calendar-prev-month'));
    await user.click(dayCell('2026-05-15'));
    const detail = await screen.findByTestId('calendar-detail');
    expect(detail).toHaveTextContent('Details for May 15, 2026');
    expect(within(detail).getByTestId('calendar-detail-state')).toHaveTextContent(
      'Day: Away all day',
    );
    expect(within(detail).getByTestId('calendar-detail-status')).toHaveTextContent(
      'Immigration status: PR',
    );
    expect(within(detail).getByTestId('calendar-detail-trips')).toHaveTextContent(
      'Trip: May 10, 2026 to May 20, 2026',
    );
    expect(within(detail).queryByTestId('calendar-detail-plans')).not.toBeInTheDocument();
    await user.click(within(detail).getByTestId('calendar-detail-view-trip'));
    expect(await screen.findByTestId('trips-actual-tab')).toBeInTheDocument();
    expect(screen.queryByTestId('calendar-detail')).not.toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/trips');
    const trips = await services.facts.listTrips({ profileId: 'all' });
    const tripId = trips[0]?.trip.id ?? '';
    await waitFor(() => {
      const row = document.querySelector<HTMLElement>(`[data-trip-id="${tripId}"]`);
      expect(row).not.toBeNull();
      expect(row).toHaveFocus();
    });
  });

  it('lists the plan on a planned day and says there are no trips on a day without one', async () => {
    const { services, mom } = await momCalendar();
    await addPlan(services, mom, '2026-06-10', '2026-06-20');
    const { user } = await openCalendar(services);
    await user.click(dayCell('2026-06-15'));
    let detail = await screen.findByTestId('calendar-detail');
    expect(within(detail).getByTestId('calendar-detail-plans')).toHaveTextContent(
      'Plan: Jun 10, 2026 to Jun 20, 2026',
    );
    expect(within(detail).getByTestId('calendar-detail-state')).toHaveTextContent('Day: Planned');
    expect(within(detail).queryByTestId('calendar-detail-view-trip')).not.toBeInTheDocument();
    await user.click(within(detail).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('calendar-detail')).not.toBeInTheDocument());
    await user.click(dayCell('2026-06-25'));
    detail = await screen.findByTestId('calendar-detail');
    expect(within(detail).getByTestId('calendar-detail-none')).toHaveTextContent(
      'No trips or plans on this day.',
    );
  });

  it('shows an ongoing trip as ongoing', async () => {
    const services = await createTestServices(JUNE_1);
    const mom = await seedPerson(services, { ...MOM, trips: [] });
    const saved = await services.facts.saveTrip({
      participants: [{ profileId: mom, departureDate: '2026-05-25', returnDate: null }],
    });
    expect(saved.ok).toBe(true);
    const { user } = await openCalendar(services);
    await user.click(screen.getByTestId('calendar-prev-month'));
    await user.click(dayCell('2026-05-28'));
    expect(await screen.findByTestId('calendar-detail-trips')).toHaveTextContent(
      'Trip: from May 25, 2026, ongoing',
    );
  });
});

describe('calendar tab: loading, errors and no people (US4.10)', () => {
  it('shows a loading message until the data arrives', async () => {
    const services = await createTestServices(JUNE_1);
    await seedPerson(services, MOM);
    vi.spyOn(services.facts, 'getPersonSnapshot').mockReturnValue(new Promise(() => undefined));
    renderApp(services, { path: '/trips?tab=calendar', today: JUNE_1 });
    expect(await screen.findByTestId('calendar-loading')).toHaveTextContent(
      'Loading the calendar…',
    );
    expect(screen.queryByTestId('calendar-grid')).not.toBeInTheDocument();
  });

  it('shows an error view with a retry button, logs only the code, and recovers on retry', async () => {
    const services = await createTestServices(JUNE_1);
    await seedPerson(services, MOM);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const plans = vi.spyOn(services.planner, 'listPlannedTrips');
    plans.mockRejectedValueOnce(new Error('boom Test Mom 2026-05-10'));
    const { user } = renderApp(services, { path: '/trips?tab=calendar', today: JUNE_1 });
    expect(await screen.findByTestId('calendar-error')).toHaveTextContent(
      'The calendar couldn’t be loaded. Try again.',
    );
    expect(screen.queryByTestId('calendar-grid')).not.toBeInTheDocument();
    const logged = errors.mock.calls.map((call) => call.join(' ')).join('\n');
    expect(logged).toContain('RESIVA_ERROR CALENDAR_FAILED');
    expect(logged).not.toMatch(/Test Mom|2026-05-10|boom/);
    await user.click(screen.getByTestId('calendar-retry-button'));
    expect(await screen.findByTestId('calendar-grid')).toBeInTheDocument();
    expect(screen.queryByTestId('calendar-error')).not.toBeInTheDocument();
  });

  it('asks to add a family member first when there is nobody to show', () => {
    const value = { people: [], currentPersonId: null } as unknown as AppContextValue;
    render(
      <I18nextProvider i18n={createI18n('en-CA')}>
        <MemoryRouter>
          <AppContext.Provider value={value}>
            <CalendarTab />
          </AppContext.Provider>
        </MemoryRouter>
      </I18nextProvider>,
    );
    expect(screen.getByTestId('calendar-no-people')).toHaveTextContent(
      'Add a family member first.',
    );
    expect(screen.queryByTestId('calendar-grid')).not.toBeInTheDocument();
  });
});

describe('calendar tab: wording and accessibility (T13, FR12.1)', () => {
  it('has no eligible, qualified or 合格 wording anywhere on the page, in either language', async () => {
    const { services } = await momCalendar();
    await services.settings.update({ language: 'zh-Hans' });
    const { unmount } = await openCalendar(services);
    expect(screen.getByTestId('trips-calendar-tab').textContent).not.toMatch(/合格/);
    unmount();
    await services.settings.update({ language: 'en-CA' });
    await openCalendar(services);
    expect(screen.getByTestId('trips-calendar-tab').textContent).not.toMatch(/eligible|qualified/i);
  });

  it('shows all four states, the no-status mark, today and before-tracking in the legend with text', async () => {
    const { services } = await momCalendar();
    await openCalendar(services);
    const legend = screen.getByTestId('calendar-legend');
    for (const name of ['In Canada', 'Away all day', 'Unknown', 'Planned', 'No status record']) {
      expect(legend).toHaveTextContent(name);
    }
    expect(legend).toHaveTextContent('Today');
    expect(legend).toHaveTextContent('Before tracking started');
  });

  it('has no serious or critical axe violations on the month, and with a day open', async () => {
    const { services, mom } = await momCalendar();
    await addPlan(services, mom, '2026-06-10', '2026-06-20');
    const { user, container } = await openCalendar(services);
    expect(await seriousViolations(container)).toEqual([]);
    await user.click(dayCell('2026-06-15'));
    const detail = await screen.findByTestId('calendar-detail');
    expect(await seriousViolations(detail)).toEqual([]);
  });
});
