import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import { addDocument } from '../../test/overviewHelpers';

/**
 * 证件区域（functional-spec 第 8 节，T18、T20 至 T22）。今天写死为 2026-12-22：
 * 到期日在这之前算已到期；提醒范围内（含当天）算即将到期，范围按真实今天算，不跟着计算日期。
 */
afterEach(() => {
  vi.restoreAllMocks();
});

async function setup(options: { reminderDays?: 90 | 180 | 365 } = {}) {
  const services = await createTestServices();
  const mom = await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '2020-01-01',
    prStartDate: '2020-01-01',
    coverage: true,
  });
  if (options.reminderDays) {
    await services.settings.update({ documentReminderDays: options.reminderDays });
  }
  return { services, mom };
}

const reminders = () => screen.findByTestId('document-reminders');

describe('DocumentReminders', () => {
  it('is not on the page when no document is expired or about to expire', async () => {
    const { services, mom } = await setup();
    // 到期日在 180 天之外。
    await addDocument(services, mom, 'passport', '2027-12-01');
    const batch = vi.spyOn(services.facts, 'listDocumentsForProfiles');
    renderApp(services);
    await screen.findByTestId(/^pr-card-/);
    await waitFor(() => expect(batch).toHaveBeenCalled());
    await batch.mock.results[0]?.value;
    await waitFor(() => expect(screen.queryByTestId('document-reminders')).not.toBeInTheDocument());
    expect(screen.queryByText('Document reminders')).not.toBeInTheDocument();
  });

  it('T20, T21: groups expired and soon-to-expire documents, soonest first', async () => {
    const { services, mom } = await setup();
    const expired = await addDocument(services, mom, 'passport', '2026-12-01', 'Blue');
    const soonLater = await addDocument(services, mom, 'other', '2027-03-01');
    const soonFirst = await addDocument(services, mom, 'pr-card', '2027-01-05');
    renderApp(services);
    const section = await reminders();
    const expiredGroup = within(section).getByTestId('reminders-expired');
    expect(within(expiredGroup).getByTestId(`reminder-${expired}`)).toHaveTextContent(
      'Test Mom: Passport (Blue), expires Dec 1, 2026, Expired 21 days ago',
    );
    const soonGroup = within(section).getByTestId('reminders-soon');
    const rows = within(soonGroup).getAllByTestId(/^reminder-/);
    expect(rows.map((row) => row.getAttribute('data-testid'))).toEqual([
      `reminder-${soonFirst}`,
      `reminder-${soonLater}`,
    ]);
    expect(rows[0]).toHaveTextContent('PR card, expires Jan 5, 2027, Expires in 14 days');
  });

  it('says "expires today" for a document that expires on the real today', async () => {
    const { services, mom } = await setup();
    const id = await addDocument(services, mom, 'passport', '2026-12-22');
    renderApp(services);
    const section = await reminders();
    expect(within(section).getByTestId(`reminder-${id}`)).toHaveTextContent('Expires today');
    expect(within(section).queryByTestId('reminders-expired')).not.toBeInTheDocument();
  });

  it.each([
    // 距今天 69、120、254 天的三份证件：[范围, 应该出现的数量]
    [90, 1],
    [180, 2],
    [365, 3],
  ] as const)(
    'T22: a reminder range of %s days shows %s of the three documents',
    async (range, count) => {
      const { services, mom } = await setup({ reminderDays: range });
      await addDocument(services, mom, 'passport', '2027-03-01');
      await addDocument(services, mom, 'other', '2027-04-21');
      await addDocument(services, mom, 'pr-card', '2027-09-01');
      renderApp(services);
      const section = await reminders();
      expect(within(section).getAllByTestId(/^reminder-/)).toHaveLength(count);
    },
  );

  it('T18: shows an expired PR card without changing the residency result', async () => {
    const { services, mom } = await setup();
    const id = await addDocument(services, mom, 'pr-card', '2026-06-01');
    renderApp(services);
    const section = await reminders();
    expect(within(section).getByTestId(`reminder-${id}`)).toHaveTextContent('PR card');
    expect(section).toHaveTextContent(
      'Document expiry and the residency obligation are separate and don’t affect each other.',
    );
    for (const kind of ['pr', 'citizenship']) {
      const card = await screen.findByTestId(`${kind}-card-${mom}`);
      expect(await within(card).findByTestId('card-status')).toHaveAttribute('data-status', 'met');
    }
  });

  it('uses the real today, not the calculation date', async () => {
    const { services, mom } = await setup();
    const id = await addDocument(services, mom, 'passport', '2026-12-01');
    const { user } = renderApp(services);
    const before = await reminders();
    expect(within(before).getByTestId(`reminder-${id}`)).toHaveTextContent('Expired 21 days ago');
    const input = screen.getByTestId('calculation-date-input');
    await user.clear(input);
    await user.type(input, '2027-06-01');
    await screen.findByTestId('calculation-date-future');
    expect(within(await reminders()).getByTestId(`reminder-${id}`)).toHaveTextContent(
      'Expired 21 days ago',
    );
  });

  it('reads all documents with one batched call and refetches after a document change', async () => {
    const { services, mom } = await setup();
    const dad = await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
      coverage: true,
    });
    await addDocument(services, mom, 'passport', '2026-12-01');
    const batch = vi.spyOn(services.facts, 'listDocumentsForProfiles');
    renderApp(services);
    await reminders();
    expect(batch).toHaveBeenCalledTimes(1);
    expect(batch.mock.calls[0]?.[0]).toEqual(expect.arrayContaining([mom, dad]));
    expect(batch.mock.calls[0]?.[0]).toHaveLength(2);

    const added = await addDocument(services, dad, 'other', '2026-12-10');
    await waitFor(() => expect(screen.getByTestId(`reminder-${added}`)).toBeInTheDocument());
    expect(batch).toHaveBeenCalledTimes(2);
  });

  it('does not list documents of archived people', async () => {
    const { services, mom } = await setup();
    const dad = await seedPerson(services, {
      nickname: 'Test Dad',
      trackingStartDate: '2020-01-01',
      prStartDate: '2020-01-01',
      coverage: true,
    });
    const own = await addDocument(services, mom, 'passport', '2026-12-01');
    const archived = await addDocument(services, dad, 'passport', '2026-12-02');
    const archive = await services.facts.setArchived(dad, true);
    expect(archive.ok).toBe(true);
    renderApp(services);
    const section = await reminders();
    expect(within(section).getByTestId(`reminder-${own}`)).toBeInTheDocument();
    expect(within(section).queryByTestId(`reminder-${archived}`)).not.toBeInTheDocument();
  });

  it('shows a plain error with a code when the documents cannot be read, and logs only the code', async () => {
    const { services } = await setup();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(services.facts, 'listDocumentsForProfiles').mockRejectedValue(
      new Error('boom Test Mom 2026-12-01 Blue'),
    );
    renderApp(services);
    const alert = await screen.findByTestId('reminders-error');
    expect(alert).toHaveTextContent(/Can’t read documents right now \(error code [A-Z_]+\)\./);
    await expectOnlyErrorCodes(spy);
  });

  it('logs the corrupt-data code once when rows were skipped, never a nickname or date', async () => {
    const { services, mom } = await setup();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await addDocument(services, mom, 'passport', '2026-12-01', 'Blue');
    const real = services.facts.listDocumentsForProfiles.bind(services.facts);
    vi.spyOn(services.facts, 'listDocumentsForProfiles').mockImplementation(async (ids) => {
      const { documents } = await real(ids);
      return { documents, skipped: 2 };
    });
    renderApp(services);
    const section = await reminders();
    expect(within(section).getByTestId('reminders-skipped')).toHaveTextContent(
      '2 document records couldn’t be read and were skipped.',
    );
    await expectOnlyErrorCodes(spy, ['RESIVA_ERROR CORRUPT_DATA']);
  });
});

/** 控制台里只能出现"RESIVA_ERROR 代码"，不含昵称、日期和证件昵称（security-design 7）。 */
async function expectOnlyErrorCodes(
  spy: { mock: { calls: ReadonlyArray<ReadonlyArray<unknown>> } },
  expected?: ReadonlyArray<string>,
): Promise<void> {
  await waitFor(() => expect(spy.mock.calls.length).toBeGreaterThan(0));
  const lines = spy.mock.calls.map((call) => call.map(String).join(' '));
  for (const line of lines) {
    expect(line).toMatch(/^RESIVA_ERROR [A-Z_]+$/);
    expect(line).not.toMatch(/Test Mom|Test Dad|Blue|\d{4}-\d{2}-\d{2}/);
  }
  if (expected) expect([...new Set(lines)]).toEqual(expected);
}
