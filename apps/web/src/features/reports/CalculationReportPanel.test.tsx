import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { StorageFailure, type Id } from '@resiva/domain';
import { createTestServices, renderApp, seedPerson, type SeedPerson } from '../../test/appHarness';
import { deferred, seriousViolations } from '../../test/backupHelpers';
import { addExclusion, addStatus } from '../../test/overviewHelpers';

/**
 * 计算报告面板和报告文档（functional-spec 第 8 节，T13 至 T15，R11、R12，AC6.2.1、AC6.2.2、AC6.3.1）。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22，评估日默认是今天。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** 记录完整：PR 和入籍结果都不需要确认。 */
const COMPLETE: SeedPerson = {
  nickname: 'Test Mom',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: true,
  trips: [['2026-03-01', '2026-03-10']],
};

/** 没有记录覆盖区间：结果是"需要确认"。 */
const INCOMPLETE: SeedPerson = {
  nickname: 'Test Dad',
  trackingStartDate: '2020-01-01',
  prStartDate: '2020-01-01',
  coverage: false,
};

const DISCLAIMER = 'This is not an IRCC official form and is not legal advice.';
const INCOMPLETE_MARK = 'Incomplete. Not to be used as a conclusion.';
const DISCLAIMER_IDS = [
  'report-disclaimer-page-head',
  'report-disclaimer-start',
  'report-disclaimer-end',
  'report-disclaimer-page-foot',
] as const;

async function setup(...people: SeedPerson[]) {
  const services = await createTestServices();
  const ids: Id[] = [];
  for (const person of people) ids.push(await seedPerson(services, person));
  return { services, ids };
}

type Services = Awaited<ReturnType<typeof setup>>['services'];

async function openReport(
  services: Services,
  options: Parameters<typeof renderApp>[1] = { path: '/reports' },
) {
  const view = renderApp(services, options);
  const preview = await screen.findByTestId('report-preview');
  return { ...view, preview };
}

const text = (id: string) => screen.getByTestId(id).textContent ?? '';

describe('calculation report: the complete case (T13)', () => {
  it('T13 puts the records before the results, with version, sources, check date, warnings and assumptions', async () => {
    const { services } = await setup(COMPLETE);
    await openReport(services);
    const doc = screen.getByTestId('report-document');
    expect(screen.getByTestId('report-title')).toHaveTextContent('Resiva calculation report');
    expect(screen.getByTestId('report-person')).toHaveTextContent('Person: Test Mom');
    expect(screen.getByTestId('report-evaluation-date')).toHaveTextContent(
      'Evaluation date: Dec 22, 2026',
    );
    expect(screen.getByTestId('report-generated-at')).toHaveTextContent(/^Generated at Dec /);
    // 事实清单在前，规则结果在后。
    const facts = screen.getByTestId('report-facts');
    const results = screen.getByTestId('report-results');
    expect(facts.compareDocumentPosition(results) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(doc).toContainElement(facts);
    expect(screen.getByTestId('report-tracking-start')).toHaveTextContent(
      'Tracking start date: Jan 1, 2020',
    );
    expect(screen.getAllByTestId('report-status-row')).toHaveLength(1);
    expect(screen.getAllByTestId('report-coverage-row')).toHaveLength(1);
    expect(screen.getByTestId('report-trips-range')).toHaveTextContent(/^Trips from /);
    const trips = screen.getAllByTestId('report-trip-row');
    expect(trips).toHaveLength(1);
    expect(trips[0]).toHaveTextContent('Mar 1, 2026');
    expect(trips[0]).toHaveTextContent('Mar 10, 2026');
    // 两条规则各一节，PR 在前。
    const pr = screen.getByTestId('report-rule-pr');
    const citizenship = screen.getByTestId('report-rule-citizenship');
    expect(pr.compareDocumentPosition(citizenship) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const rule of ['pr', 'citizenship']) {
      expect(screen.getByTestId(`report-rule-${rule}-state`).textContent).toMatch(/^Result: /);
      expect(screen.getByTestId(`report-rule-${rule}-days`)).toHaveTextContent(
        /Days counted: [\d,.]+/,
      );
      expect(screen.getByTestId(`report-rule-${rule}-days`)).toHaveTextContent(
        /Days required: [\d,]+/,
      );
      expect(screen.getByTestId(`report-rule-${rule}-window`)).toHaveTextContent(/^Window: /);
      expect(screen.getByTestId(`report-rule-${rule}-reviewed`)).toHaveTextContent(
        /^Sources checked on [A-Z][a-z]{2} \d{1,2}, \d{4}$/,
      );
      expect(
        within(screen.getByTestId(`report-rule-${rule}`)).getByText(/^Rule version /),
      ).toBeInTheDocument();
      expect(screen.getByTestId(`report-rule-${rule}-source-0`)).toHaveAttribute(
        'target',
        '_blank',
      );
      expect(screen.getByTestId(`report-rule-${rule}-source-0`)).toHaveAttribute(
        'rel',
        'noopener noreferrer',
      );
      // 警告和假设两节总在：没有内容时写"None."
      expect(
        within(screen.getByTestId(`report-rule-${rule}`)).getByText('Warnings'),
      ).toBeInTheDocument();
      expect(
        within(screen.getByTestId(`report-rule-${rule}`)).getByText('Assumptions'),
      ).toBeInTheDocument();
      // 完整时没有"信息不完整"的说明。
      expect(screen.queryByTestId(`report-rule-${rule}-note`)).not.toBeInTheDocument();
    }
  });

  it('T13 prints the disclaimer once at the start, once at the end, and in the repeating table head and foot', async () => {
    const { services } = await setup(COMPLETE);
    await openReport(services);
    for (const id of DISCLAIMER_IDS) {
      expect(screen.getByTestId(`${id}-text`), id).toHaveTextContent(DISCLAIMER);
      expect(screen.queryByTestId(`${id}-incomplete`), id).not.toBeInTheDocument();
    }
    expect(screen.getAllByText(DISCLAIMER)).toHaveLength(4);
    // 表头和表尾在布局表格里（打印时每页重复）；正文里的两处各在一个只在屏幕上显示的容器里。
    expect(screen.getByTestId('report-disclaimer-page-head').closest('thead')).not.toBeNull();
    expect(screen.getByTestId('report-disclaimer-page-foot').closest('tfoot')).not.toBeNull();
    for (const id of ['report-disclaimer-start', 'report-disclaimer-end']) {
      const wrapper = screen.getByTestId(id).closest('.report-body-disclaimer');
      expect(wrapper, id).not.toBeNull();
      expect(wrapper?.closest('tbody'), id).not.toBeNull();
    }
    // 布局表格是展示用的，读屏软件不把它当数据表。
    expect(screen.getByTestId('report-document').querySelector('table')).toHaveAttribute(
      'role',
      'presentation',
    );
  });

  it('shows the trip table with destinations, purpose and notes as plain text only', async () => {
    const { services, ids } = await setup(COMPLETE);
    const nasty = '<img src=x onerror=alert(1)>';
    const saved = await services.facts.saveTrip({
      purpose: 'Test holiday',
      destinations: ['CN', 'JP'],
      notes: nasty,
      participants: [
        { profileId: ids[0] as Id, departureDate: '2026-05-01', returnDate: '2026-05-05' },
      ],
    });
    expect(saved.ok).toBe(true);
    const ongoing = await services.facts.saveTrip({
      participants: [{ profileId: ids[0] as Id, departureDate: '2026-12-20', returnDate: null }],
    });
    expect(ongoing.ok).toBe(true);
    const { preview } = await openReport(services);
    const rows = screen.getAllByTestId('report-trip-row');
    expect(rows).toHaveLength(3);
    const holiday = rows.find((row) => row.textContent?.includes('Test holiday'));
    expect(holiday).toHaveTextContent('China and Japan');
    expect(holiday).toHaveTextContent(nasty);
    expect(preview.querySelector('img')).toBeNull();
    expect(rows.some((row) => row.textContent?.includes('Ongoing'))).toBe(true);
  });

  it('says there are no trips in the range when the person has none', async () => {
    const { services } = await setup({ ...COMPLETE, trips: [] });
    await openReport(services);
    expect(screen.getByTestId('report-trips-empty')).toHaveTextContent('No trips in this range.');
    expect(screen.queryByTestId('report-trip-row')).not.toBeInTheDocument();
  });

  it('has no serious or critical axe violations in the preview', async () => {
    const { services } = await setup(COMPLETE);
    const { preview } = await openReport(services);
    expect(await seriousViolations(preview)).toEqual([]);
  });
});

describe('calculation report: needs confirmation (T14, AC6.3.1)', () => {
  it('T14 marks every page as incomplete and still shows the days and the missing list', async () => {
    const { services } = await setup(INCOMPLETE);
    await openReport(services);
    for (const id of DISCLAIMER_IDS) {
      expect(screen.getByTestId(`${id}-incomplete`), id).toHaveTextContent(INCOMPLETE_MARK);
      expect(screen.getByTestId(`${id}-text`), id).toHaveTextContent(DISCLAIMER);
    }
    expect(screen.getAllByText(INCOMPLETE_MARK)).toHaveLength(4);
    expect(screen.getByTestId('report-disclaimer-page-head').closest('thead')).not.toBeNull();
    expect(screen.getByTestId('report-disclaimer-page-foot').closest('tfoot')).not.toBeNull();
    const citizenship = screen.getByTestId('report-rule-citizenship-state');
    expect(citizenship).toHaveAttribute('data-status', 'needs-review');
    expect(citizenship).toHaveTextContent('Result: Needs confirmation');
    // 总览卡片这时不显示天数，报告照常显示，并说明结果不完整。
    const days = screen.getByTestId('report-rule-citizenship-days');
    expect(days).toHaveTextContent(/Days counted: [\d,.]+/);
    expect(days).toHaveTextContent(/Days with unknown location: [\d,.]+/);
    expect(days).toHaveTextContent(/Days required: 1,095/);
    expect(screen.getByTestId('report-rule-citizenship-note')).toHaveTextContent(
      'The days above are shown as they stand today. The result is not complete.',
    );
    expect(screen.getByTestId('report-rule-pr-note')).toBeInTheDocument();
    const missing = screen.getByTestId('report-rule-citizenship-missing');
    expect(within(missing).getByTestId('report-missing-COVERAGE_GAP')).toBeInTheDocument();
    expect(within(missing).getByTestId('report-missing-COVERAGE_GAP').textContent).not.toMatch(
      /\{\{|result\.missing/,
    );
  });

  it('does not mark the report as incomplete when only the complete rule is chosen for a complete person', async () => {
    const { services } = await setup(COMPLETE);
    const { user } = await openReport(services);
    await user.selectOptions(screen.getByTestId('report-rules-select'), 'pr');
    await waitFor(() =>
      expect(screen.queryByTestId('report-rule-citizenship')).not.toBeInTheDocument(),
    );
    for (const id of DISCLAIMER_IDS) {
      expect(screen.queryByTestId(`${id}-incomplete`), id).not.toBeInTheDocument();
    }
  });

  it('names the manual-review case, marks every page incomplete and keeps the PR section as it was', async () => {
    const { services, ids } = await setup(COMPLETE);
    await addExclusion(services, ids[0] as Id, 'other', '2025-01-01', '2025-01-10');
    await openReport(services);
    expect(screen.getByTestId('report-rule-citizenship-state')).toHaveAttribute(
      'data-status',
      'needs-manual-review',
    );
    expect(screen.getByTestId('report-rule-citizenship-state')).toHaveTextContent(
      'Result: Needs manual review',
    );
    expect(screen.getByTestId('report-rule-citizenship-warnings')).toHaveTextContent(
      'No conclusion is given',
    );
    expect(screen.getByTestId('report-missing-COMPLEX_CASE')).toBeInTheDocument();
    // 这个结果的状态是"需要确认"，所以每页都标"未完成"，天数照常列出并说明不完整。
    for (const id of DISCLAIMER_IDS) {
      expect(screen.getByTestId(`${id}-incomplete`), id).toBeInTheDocument();
    }
    expect(screen.getByTestId('report-rule-citizenship-note')).toBeInTheDocument();
    // 排除期只属于入籍计算，PR 一节不受影响。
    expect(screen.getByTestId('report-rule-pr-state')).not.toHaveAttribute(
      'data-status',
      'needs-manual-review',
    );
    expect(screen.queryByTestId('report-rule-pr-note')).not.toBeInTheDocument();
  });

  it('has no serious or critical axe violations for an incomplete report', async () => {
    const { services } = await setup(INCOMPLETE);
    const { preview } = await openReport(services);
    expect(await seriousViolations(preview)).toEqual([]);
  });
});

describe('calculation report: same results as the overview (T15, R12)', () => {
  async function overviewNumbers(services: Services, date?: string) {
    const { user } = renderApp(services, { path: '/' });
    const pr = await screen.findByTestId(/^pr-card-/);
    const citizenship = await screen.findByTestId(/^citizenship-card-/);
    if (date) {
      const input = screen.getByTestId('calculation-date-input');
      await user.clear(input);
      await user.type(input, date);
    }
    const read = async (card: HTMLElement) => {
      const status = await within(card).findByTestId('card-status');
      const raw = within(card).queryByTestId('days-count')?.textContent ?? '';
      // 卡片的天数行后面还跟着拆分和建议，只取"已计 x / 目标"这一段。
      const number = String.raw`\d{1,3}(?:,\d{3})*(?:\.\d)?`;
      const days = new RegExp(`Days counted: ${number} / ${number}`).exec(raw)?.[0] ?? '';
      return { status: status.getAttribute('data-status'), days };
    };
    await waitFor(async () => expect((await read(pr)).days).not.toBe(''));
    return { user, pr: await read(pr), citizenship: await read(citizenship) };
  }

  it('T15 shows the same status and the same counted days as the overview for the same evaluation date', async () => {
    const { services, ids } = await setup({
      nickname: 'Test Dad',
      trackingStartDate: '2021-01-01',
      prStartDate: '2025-01-01',
      coverage: true,
    });
    await addStatus(services, ids[0] as Id, {
      statusType: 'temporary-worker',
      startDate: '2021-01-01',
      endDate: '2024-12-31',
    });
    const overview = await overviewNumbers(services);
    expect(overview.citizenship.days).toBe('Days counted: 1,085 / 1,095');
    // 同一个应用里换到报告页，选同一个评估日。
    await overview.user.click(screen.getByTestId('nav-reports-link'));
    await screen.findByTestId('report-preview');
    const counted = (id: string) => /Days counted: ([\d,.]+)/.exec(text(id))?.[1];
    const required = (id: string) => /Days required: ([\d,.]+)/.exec(text(id))?.[1];
    expect(screen.getByTestId('report-rule-citizenship-state')).toHaveAttribute(
      'data-status',
      overview.citizenship.status ?? '',
    );
    expect(screen.getByTestId('report-rule-pr-state')).toHaveAttribute(
      'data-status',
      overview.pr.status ?? '',
    );
    expect(counted('report-rule-citizenship-days')).toBe('1,085');
    expect(required('report-rule-citizenship-days')).toBe('1,095');
    expect(
      `Days counted: ${counted('report-rule-pr-days')} / ${required('report-rule-pr-days')}`,
    ).toBe(overview.pr.days);
  });

  it('T15 shows the same counted days as the overview for an earlier evaluation date', async () => {
    const { services } = await setup({
      nickname: 'Test Kid',
      trackingStartDate: '2025-01-01',
      prStartDate: '2025-01-01',
      coverage: true,
    });
    const overview = await overviewNumbers(services, '2025-01-11');
    // 2025-01-01 至 2025-01-10，共 10 天。
    expect(overview.pr.days).toBe('Days counted: 10 / 730');
    await overview.user.click(screen.getByTestId('nav-reports-link'));
    await screen.findByTestId('report-preview');
    const field = screen.getByTestId('report-evaluation-date-field-input');
    await overview.user.clear(field);
    await overview.user.type(field, '2025-01-11');
    await waitFor(() =>
      expect(screen.getByTestId('report-evaluation-date')).toHaveTextContent(
        'Evaluation date: Jan 11, 2025',
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId('report-rule-pr-days')).toHaveTextContent('Days counted: 10'),
    );
    expect(screen.getByTestId('report-rule-pr-days')).toHaveTextContent('Days required: 730');
  });

  it('reads the person once and calculates once for both rules, and shares the read when the rule choice changes', async () => {
    const { services } = await setup(COMPLETE);
    const spy = vi.spyOn(services.facts, 'getPersonSnapshot');
    const { user } = await openReport(services);
    expect(spy).toHaveBeenCalledTimes(1);
    await user.selectOptions(screen.getByTestId('report-rules-select'), 'pr');
    await waitFor(() =>
      expect(screen.queryByTestId('report-rule-citizenship')).not.toBeInTheDocument(),
    );
    // 快照缓存和总览共用：改选规则不再读一次。
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('calculation report: the choices', () => {
  it('starts with the current person and both rules, and lists archived people with a mark', async () => {
    const { services, ids } = await setup(COMPLETE, INCOMPLETE);
    await services.facts.setArchived(ids[1] as Id, true);
    await openReport(services);
    const person = screen.getByTestId('report-person-select') as HTMLSelectElement;
    expect(person.value).toBe(ids[0]);
    expect([...person.options].map((option) => option.textContent)).toEqual([
      'Test Mom',
      'Test Dad (archived)',
    ]);
    expect((screen.getByTestId('report-rules-select') as HTMLSelectElement).value).toBe('both');
    expect(screen.getByTestId('report-evaluation-date-field-input')).toHaveValue('2026-12-22');
  });

  it('calculates again for another person and names that person in the report', async () => {
    const { services, ids } = await setup(COMPLETE, INCOMPLETE);
    const { user } = await openReport(services);
    expect(screen.getByTestId('report-person')).toHaveTextContent('Person: Test Mom');
    await user.selectOptions(screen.getByTestId('report-person-select'), ids[1] as string);
    await waitFor(() =>
      expect(screen.getByTestId('report-person')).toHaveTextContent('Person: Test Dad'),
    );
    expect(screen.getByTestId('report-disclaimer-start-incomplete')).toBeInTheDocument();
  });

  it.each([
    ['pr', ['report-rule-pr'], ['report-rule-citizenship']],
    ['citizenship', ['report-rule-citizenship'], ['report-rule-pr']],
    ['both', ['report-rule-pr', 'report-rule-citizenship'], []],
  ])('shows only the rules that were chosen (%s)', async (choice, shown, hidden) => {
    const { services } = await setup(COMPLETE);
    const { user } = await openReport(services);
    await user.selectOptions(screen.getByTestId('report-rules-select'), choice);
    await waitFor(() => {
      for (const id of shown) expect(screen.getByTestId(id)).toBeInTheDocument();
      for (const id of hidden) expect(screen.queryByTestId(id)).not.toBeInTheDocument();
    });
  });

  it('keeps the last good report and shows the reason when the evaluation date is not a real date', async () => {
    const { services } = await setup(COMPLETE);
    const { user } = await openReport(services);
    const field = screen.getByTestId('report-evaluation-date-field-input');
    await user.clear(field);
    await user.type(field, '2026-13-45');
    expect(await screen.findByTestId('report-evaluation-date-field-error')).toHaveTextContent(
      'Enter a real date as YYYY-MM-DD.',
    );
    expect(screen.getByTestId('report-evaluation-date')).toHaveTextContent('Dec 22, 2026');
    expect(screen.getByTestId('report-print-button')).toBeEnabled();
  });

  it.each([
    ['1899-12-31', 'The date can’t be before 1900.'],
    ['2032-01-01', 'The date can’t be more than 5 years from today.'],
  ])('refuses the evaluation date %s with a reason', async (date, message) => {
    const { services } = await setup(COMPLETE);
    const { user } = await openReport(services);
    const field = screen.getByTestId('report-evaluation-date-field-input');
    await user.clear(field);
    await user.type(field, date);
    expect(await screen.findByTestId('report-evaluation-date-field-error')).toHaveTextContent(
      message,
    );
    expect(screen.getByTestId('report-evaluation-date')).toHaveTextContent('Dec 22, 2026');
  });

  it('accepts a date up to 5 years ahead and calculates for it', async () => {
    const { services } = await setup(COMPLETE);
    const { user } = await openReport(services);
    const field = screen.getByTestId('report-evaluation-date-field-input');
    await user.clear(field);
    await user.type(field, '2027-06-01');
    await waitFor(() =>
      expect(screen.getByTestId('report-evaluation-date')).toHaveTextContent('Jun 1, 2027'),
    );
    expect(screen.queryByTestId('report-evaluation-date-field-error')).not.toBeInTheDocument();
  });

  it('calculates again when a trip is added while the report is open', async () => {
    const { services, ids } = await setup(COMPLETE);
    await openReport(services);
    expect(screen.getAllByTestId('report-trip-row')).toHaveLength(1);
    await act(async () => {
      const saved = await services.facts.saveTrip({
        participants: [
          { profileId: ids[0] as Id, departureDate: '2026-06-01', returnDate: '2026-06-05' },
        ],
      });
      expect(saved.ok).toBe(true);
    });
    await waitFor(() => expect(screen.getAllByTestId('report-trip-row')).toHaveLength(2));
  });

  it('does not calculate again after an ordinary settings change', async () => {
    const { services } = await setup(COMPLETE);
    await openReport(services);
    const spy = vi.spyOn(services.facts, 'listTrips');
    await act(async () => {
      await services.settings.update({ citizenshipSafetyMarginDays: 40 });
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(spy).not.toHaveBeenCalled();
  });

  it('does not calculate again after an application change', async () => {
    const { services } = await setup(COMPLETE);
    await openReport(services);
    const spy = vi.spyOn(services.facts, 'listTrips');
    await act(async () => {
      services.bus.publish({
        kind: 'application',
        profileIds: [],
        occurredAt: '2026-12-22T00:00:00.000Z',
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('calculation report: printing', () => {
  it('prints through the browser once, and only when the calculation has finished', async () => {
    const { services } = await setup(COMPLETE);
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const gate = deferred<void>();
    const real = services.facts.getPersonSnapshot.bind(services.facts);
    vi.spyOn(services.facts, 'getPersonSnapshot').mockImplementation(async (id) => {
      await gate.promise;
      return real(id);
    });
    const { user } = renderApp(services, { path: '/reports' });
    const button = await screen.findByTestId('report-print-button');
    expect(screen.getByTestId('report-computing')).toHaveTextContent('Calculating…');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-describedby', 'report-print-hint');
    expect(document.getElementById('report-print-hint')).toHaveTextContent(
      'Printing is available once the calculation has finished.',
    );
    expect(screen.queryByTestId('report-preview')).not.toBeInTheDocument();
    await act(async () => gate.resolve());
    await screen.findByTestId('report-preview');
    expect(screen.queryByTestId('report-computing')).not.toBeInTheDocument();
    expect(screen.getByTestId('report-print-button')).toBeEnabled();
    expect(screen.getByTestId('report-print-button')).not.toHaveAttribute('aria-describedby');
    await user.click(screen.getByTestId('report-print-button'));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('keeps the print button 44 px tall, marks the controls as screen-only and the preview as a keyboard-reachable region', async () => {
    const { services } = await setup(COMPLETE);
    const { preview } = await openReport(services);
    expect(screen.getByTestId('report-print-button')).toHaveClass('min-h-11');
    expect(
      screen.getByTestId('report-person-select').closest('.report-screen-only'),
    ).not.toBeNull();
    expect(screen.getByTestId('reports-page').querySelector('h1')).toHaveClass(
      'report-screen-only',
    );
    expect(preview).toHaveAttribute('role', 'region');
    expect(preview).toHaveAttribute('aria-label', 'Report preview');
    expect(preview).toHaveAttribute('tabindex', '0');
    // 打印时只印报告：报告本身不在"只在屏幕上"的容器里。
    expect(screen.getByTestId('report-document').closest('.report-screen-only')).toBeNull();
  });

  it('works with the keyboard alone', async () => {
    const { services } = await setup(COMPLETE);
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const { user } = await openReport(services);
    act(() => screen.getByTestId('report-print-button').focus());
    await user.keyboard('{Enter}');
    expect(print).toHaveBeenCalledTimes(1);
  });
});

describe('calculation report: failures', () => {
  it('shows a short message and logs only the code when the calculation fails', async () => {
    const { services } = await setup(COMPLETE);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.facts, 'getPersonSnapshot').mockResolvedValue({
      ok: false,
      error: { code: 'NOT_FOUND' },
    } as never);
    renderApp(services, { path: '/reports' });
    expect(await screen.findByTestId('report-error')).toHaveTextContent(
      'The report couldn’t be created (error code REPORT_FAILED).',
    );
    expect(screen.getByTestId('report-error')).toHaveAttribute('role', 'alert');
    expect(screen.getByTestId('report-print-button')).toBeDisabled();
    expect(screen.queryByTestId('report-preview')).not.toBeInTheDocument();
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR REPORT_FAILED']]);
  });

  it('names the storage error code when the store itself fails', async () => {
    const { services } = await setup(COMPLETE);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.facts, 'listTrips').mockRejectedValue(new StorageFailure('CORRUPT_DATA'));
    renderApp(services, { path: '/reports' });
    expect(await screen.findByTestId('report-error')).toHaveTextContent('error code CORRUPT_DATA');
    expect(errors.mock.calls).toContainEqual(['RESIVA_ERROR CORRUPT_DATA']);
  });

  it('logs only a code, never a nickname or a date, when the read throws', async () => {
    const { services } = await setup(COMPLETE);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.facts, 'listTrips').mockRejectedValue(
      new Error('secret Test Mom 2026-03-01'),
    );
    renderApp(services, { path: '/reports' });
    await screen.findByTestId('report-error');
    for (const call of errors.mock.calls) {
      expect(String(call[0])).toMatch(/^RESIVA_ERROR [A-Z_]+$/);
    }
  });
});

describe('calculation report: language and wording (T17)', () => {
  it('shows the whole report in Chinese with the Chinese disclaimer and incomplete mark, no leftover keys and no eligible-style wording', async () => {
    const { services } = await setup(INCOMPLETE);
    await services.settings.update({ language: 'zh-Hans' });
    const { preview } = await openReport(services);
    for (const id of DISCLAIMER_IDS) {
      expect(screen.getByTestId(`${id}-text`), id).toHaveTextContent(
        '本报告不是 IRCC 官方表格，也不是法律意见。',
      );
      expect(screen.getByTestId(`${id}-incomplete`), id).toHaveTextContent(
        '未完成，不可作为结论。',
      );
    }
    expect(preview.textContent).not.toMatch(/合格/);
    expect(preview.textContent).not.toMatch(/\b(reports|result|explanation)\.[a-zA-Z]/);
  });

  it('has no eligible-style wording in the English report', async () => {
    const { services } = await setup(COMPLETE, INCOMPLETE);
    const { preview } = await openReport(services);
    expect(preview.textContent).not.toMatch(/eligible|qualified|guaranteed/i);
  });
});

describe('reports page', () => {
  it('asks to add a family member first, and shows neither panel, when there is nobody', async () => {
    const services = await createTestServices();
    await services.settings.update({ onboardingCompleted: true });
    renderApp(services, { path: '/reports' });
    expect(await screen.findByTestId('reports-no-people')).toHaveTextContent(
      'Add a family member first, then you can create reports.',
    );
    expect(screen.queryByTestId('csv-export-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('calculation-report-panel')).not.toBeInTheDocument();
  });

  it('shows both panels, and marks the page body for the print styles only while it is open', async () => {
    const { services } = await setup(COMPLETE);
    const { user } = await openReport(services);
    expect(screen.getByTestId('csv-export-panel')).toBeInTheDocument();
    expect(screen.getByTestId('calculation-report-panel')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument();
    expect(document.body).toHaveClass('reports-page-active');
    await user.click(screen.getByTestId('nav-settings-link'));
    await screen.findByTestId('settings-page');
    expect(document.body).not.toHaveClass('reports-page-active');
  });
});
