import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { Id } from '@resiva/domain';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';
import { blobText, seriousViolations, stubDownloads } from '../../test/backupHelpers';

/**
 * CSV 出行清单导出（functional-spec 第 7 节，T11，R10，AC6.1.1、AC6.1.2）。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22，所以默认范围是 2021-12-22 至 2026-12-22。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

interface Family {
  readonly services: Awaited<ReturnType<typeof createTestServices>>;
  readonly mom: Id;
  readonly dad: Id;
  readonly oldKid: Id;
}

/**
 * Test Mom：范围外的一次（2021-11-20 至 12-05）、返回日正好是默认范围开始日的一次（2021-12-10 至 12-22）、
 * 与 Test Dad 共享的一次、进行中的一次。Test Dad：共享的一次和目的为 `-work` 的一次。
 * Test Old Kid 已归档，只有 2017 年的一次出行。
 */
async function setup(): Promise<Family> {
  const services = await createTestServices();
  const mom = await seedPerson(services, { nickname: 'Test Mom', trackingStartDate: '2015-01-01' });
  const dad = await seedPerson(services, { nickname: 'Test Dad', trackingStartDate: '2015-01-01' });
  const oldKid = await seedPerson(services, {
    nickname: 'Test Old Kid',
    trackingStartDate: '2015-01-01',
  });
  const save = async (input: Parameters<typeof services.facts.saveTrip>[0]) => {
    const saved = await services.facts.saveTrip(input);
    if (!saved.ok) throw new Error(`SEED_TRIP_FAILED ${saved.error.code}`);
  };
  await save({
    participants: [{ profileId: mom, departureDate: '2021-11-20', returnDate: '2021-12-05' }],
  });
  await save({
    participants: [{ profileId: mom, departureDate: '2021-12-10', returnDate: '2021-12-22' }],
  });
  await save({
    purpose: 'Test holiday',
    destinations: ['CN', 'JP'],
    notes: '=Test note, with "quotes"',
    participants: [
      { profileId: mom, departureDate: '2022-03-01', returnDate: '2022-03-10' },
      { profileId: dad, departureDate: '2022-03-01', returnDate: '2022-03-10' },
    ],
  });
  await save({
    purpose: '-work',
    participants: [{ profileId: dad, departureDate: '2024-05-01', returnDate: '2024-05-05' }],
  });
  await save({
    destinations: ['FR'],
    participants: [{ profileId: mom, departureDate: '2026-12-20', returnDate: null }],
  });
  await save({
    purpose: 'Test camp',
    participants: [{ profileId: oldKid, departureDate: '2017-06-01', returnDate: '2017-06-10' }],
  });
  const archived = await services.facts.setArchived(oldKid, true);
  if (!archived.ok) throw new Error('ARCHIVE_FAILED');
  return { services, mom, dad, oldKid };
}

async function openPanel(family: Family) {
  const view = renderApp(family.services, { path: '/reports' });
  const panel = await screen.findByTestId('csv-export-panel');
  await waitFor(() => expect(screen.getByTestId('csv-export-button')).toBeEnabled());
  return { ...view, panel };
}

async function typeDate(
  user: ReturnType<typeof renderApp>['user'],
  id: 'csv-from-input' | 'csv-to-input',
  value: string,
) {
  const field = screen.getByTestId(id);
  await user.clear(field);
  await user.type(field, value);
}

async function exportedText(downloads: ReturnType<typeof stubDownloads>) {
  return blobText(downloads.blobs[0] as Blob);
}

describe('CSV export panel: the choices (US6.1)', () => {
  it('starts with the whole family and the last five years, and says how many trips are in the range', async () => {
    const family = await setup();
    await openPanel(family);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Export trip list (CSV)' }),
    ).toBeInTheDocument();
    const select = screen.getByTestId('csv-person-select') as HTMLSelectElement;
    expect(select.value).toBe('all');
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Whole family',
      'Test Mom',
      'Test Dad',
      'Test Old Kid (archived)',
    ]);
    expect(screen.getByTestId('csv-from-input')).toHaveValue('2021-12-22');
    expect(screen.getByTestId('csv-to-input')).toHaveValue('2026-12-22');
    // Test Mom 的 3 次（返回日正好是范围开始日的一次、共享的一次、进行中的一次）和 Test Dad 的 2 次。
    expect(screen.getByTestId('csv-count')).toHaveTextContent('5 trips in this range');
    expect(screen.queryByTestId('csv-range-error')).not.toBeInTheDocument();
    expect(screen.queryByTestId('csv-archived-note')).not.toBeInTheDocument();
  });

  it('counts the trips of one person only', async () => {
    const family = await setup();
    const { user } = await openPanel(family);
    await user.selectOptions(screen.getByTestId('csv-person-select'), family.dad);
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent('2 trips in this range'),
    );
    await user.selectOptions(screen.getByTestId('csv-person-select'), family.mom);
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent('3 trips in this range'),
    );
  });

  it('counts trips that touch the range on its first or last day, and trips still going on', async () => {
    const family = await setup();
    const { user } = await openPanel(family);
    await user.selectOptions(screen.getByTestId('csv-person-select'), family.mom);
    // 范围正好是 2021-12-10 一天：返回日 2021-12-22 的那次在里面，2021-11-20 至 12-05 那次不在。
    await typeDate(user, 'csv-from-input', '2021-12-10');
    await typeDate(user, 'csv-to-input', '2021-12-10');
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent('1 trip in this range'),
    );
    // 范围结束日正好是进行中那次的离开日。
    await typeDate(user, 'csv-from-input', '2026-12-20');
    await typeDate(user, 'csv-to-input', '2026-12-20');
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent('1 trip in this range'),
    );
    // 范围结束在进行中那次的离开日之前一天：它不在里面。
    await typeDate(user, 'csv-from-input', '2026-12-19');
    await typeDate(user, 'csv-to-input', '2026-12-19');
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent(/There are no trips in this range/),
    );
  });

  it('says the range is wrong when the start date is after the end date, and does not let the person export', async () => {
    const family = await setup();
    const { user } = await openPanel(family);
    await typeDate(user, 'csv-from-input', '2026-12-23');
    expect(await screen.findByTestId('csv-range-error')).toHaveTextContent(
      'The start date can’t be after the end date.',
    );
    expect(screen.getByTestId('csv-range-error')).toHaveAttribute('role', 'alert');
    expect(screen.getByTestId('csv-export-button')).toBeDisabled();
    expect(screen.queryByTestId('csv-count')).not.toBeInTheDocument();
    // 改回来后恢复。
    await typeDate(user, 'csv-from-input', '2021-12-22');
    await waitFor(() => expect(screen.getByTestId('csv-export-button')).toBeEnabled());
    expect(screen.queryByTestId('csv-range-error')).not.toBeInTheDocument();
  });

  it('allows a one-day range where the start and the end date are the same', async () => {
    const family = await setup();
    const { user } = await openPanel(family);
    await typeDate(user, 'csv-from-input', '2024-05-03');
    await typeDate(user, 'csv-to-input', '2024-05-03');
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent('1 trip in this range'),
    );
    expect(screen.queryByTestId('csv-range-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('csv-export-button')).toBeEnabled();
  });

  it('disables export, without a range message, while a date is not a real date', async () => {
    const family = await setup();
    const { user } = await openPanel(family);
    await typeDate(user, 'csv-to-input', '2026-13-45');
    expect(screen.getByTestId('csv-export-button')).toBeDisabled();
    expect(screen.queryByTestId('csv-range-error')).not.toBeInTheDocument();
    expect(screen.queryByTestId('csv-count')).not.toBeInTheDocument();
  });

  it('says rows for an archived person are skipped on import, and still exports that person', async () => {
    const family = await setup();
    const downloads = stubDownloads();
    const { user } = await openPanel(family);
    await user.selectOptions(screen.getByTestId('csv-person-select'), family.oldKid);
    expect(await screen.findByTestId('csv-archived-note')).toHaveTextContent(
      'Rows for an archived person are skipped when the file is imported again.',
    );
    await typeDate(user, 'csv-from-input', '2017-01-01');
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent('1 trip in this range'),
    );
    await user.click(screen.getByTestId('csv-export-button'));
    const text = await exportedText(downloads);
    expect(text).toContain('Test Old Kid,2017-06-01,2017-06-10,,Test camp,,actual');
  });

  it('shows a short message and logs only the code when the trips cannot be read', async () => {
    const family = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(family.services.facts, 'listTrips').mockRejectedValue(new Error('secret Test Mom'));
    renderApp(family.services, { path: '/reports' });
    expect(await screen.findByTestId('csv-load-error')).toHaveTextContent(
      'Can’t read trips right now (error code CSV_EXPORT_FAILED).',
    );
    expect(screen.getByTestId('csv-export-button')).toBeDisabled();
    // 同一页的报告面板也读同一份出行，所以日志里还有它的代码；每一条都只有代码。
    expect(errors.mock.calls).toContainEqual(['RESIVA_ERROR CSV_EXPORT_FAILED']);
    for (const call of errors.mock.calls) {
      expect(String(call[0])).toMatch(/^RESIVA_ERROR [A-Z_]+$/);
    }
  });

  it('reads the trips again when a trip is added while the panel is open', async () => {
    const family = await setup();
    await openPanel(family);
    expect(screen.getByTestId('csv-count')).toHaveTextContent('5 trips in this range');
    await act(async () => {
      const saved = await family.services.facts.saveTrip({
        participants: [
          { profileId: family.dad, departureDate: '2025-01-01', returnDate: '2025-01-05' },
        ],
      });
      expect(saved.ok).toBe(true);
    });
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent('6 trips in this range'),
    );
  });

  it('says there are no trips in the range, but can still export a file with only the header row', async () => {
    const family = await setup();
    const downloads = stubDownloads();
    const { user } = await openPanel(family);
    await typeDate(user, 'csv-from-input', '2000-01-01');
    await typeDate(user, 'csv-to-input', '2000-01-02');
    await waitFor(() =>
      expect(screen.getByTestId('csv-count')).toHaveTextContent(
        'There are no trips in this range. You can still export a file that has only the header row.',
      ),
    );
    await user.click(screen.getByTestId('csv-export-button'));
    const text = await exportedText(downloads);
    expect(text).toBe('\uFEFFperson,departure_date,return_date,destinations,purpose,notes,status');
  });
});

describe('CSV export panel: the file (T11, R10)', () => {
  it('T11 downloads one UTF-8 file with a BOM, CRLF line ends, guarded cells, shared trips on two rows and an empty return date for the trip still going on', async () => {
    const family = await setup();
    const downloads = stubDownloads();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { user } = await openPanel(family);
    await user.click(screen.getByTestId('csv-export-button'));
    expect(await screen.findByTestId('csv-exported')).toHaveTextContent(
      'The file was created and handed to your browser to download.',
    );
    expect(downloads.createObjectURL).toHaveBeenCalledTimes(1);
    expect(downloads.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(downloads.downloads).toEqual([
      { download: 'resiva-trips-2021-12-22-2026-12-22.csv', href: 'blob:resiva-test-1' },
    ]);
    const blob = downloads.blobs[0] as Blob;
    expect(blob.type).toBe('text/csv;charset=utf-8');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const lines = (await exportedText(downloads)).replace(/^\uFEFF/, '').split('\r\n');
    expect(lines).toEqual([
      'person,departure_date,return_date,destinations,purpose,notes,status',
      `Test Dad,2022-03-01,2022-03-10,CN;JP,Test holiday,"'=Test note, with ""quotes""",actual`,
      "Test Dad,2024-05-01,2024-05-05,,'-work,,actual",
      'Test Mom,2021-12-10,2021-12-22,,,,actual',
      `Test Mom,2022-03-01,2022-03-10,CN;JP,Test holiday,"'=Test note, with ""quotes""",actual`,
      'Test Mom,2026-12-20,,FR,,,ongoing',
    ]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('only exports the person that was chosen', async () => {
    const family = await setup();
    const downloads = stubDownloads();
    const { user } = await openPanel(family);
    await user.selectOptions(screen.getByTestId('csv-person-select'), family.dad);
    await waitFor(() => expect(screen.getByTestId('csv-count')).toHaveTextContent('2 trips'));
    await user.click(screen.getByTestId('csv-export-button'));
    const lines = (await exportedText(downloads)).replace(/^\uFEFF/, '').split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines.slice(1).every((line) => line.startsWith('Test Dad,'))).toBe(true);
    expect(downloads.downloads[0]?.download).toBe('resiva-trips-2021-12-22-2026-12-22.csv');
  });

  it('puts the chosen dates in the file name', async () => {
    const family = await setup();
    const downloads = stubDownloads();
    const { user } = await openPanel(family);
    await typeDate(user, 'csv-from-input', '2024-01-01');
    await typeDate(user, 'csv-to-input', '2024-12-31');
    await waitFor(() => expect(screen.getByTestId('csv-count')).toHaveTextContent('1 trip'));
    await user.click(screen.getByTestId('csv-export-button'));
    expect(downloads.downloads[0]?.download).toBe('resiva-trips-2024-01-01-2024-12-31.csv');
  });

  it('removes the done message once a choice changes, so it never describes an older file', async () => {
    const family = await setup();
    stubDownloads();
    const { user } = await openPanel(family);
    await user.click(screen.getByTestId('csv-export-button'));
    await screen.findByTestId('csv-exported');
    await user.selectOptions(screen.getByTestId('csv-person-select'), family.mom);
    expect(screen.queryByTestId('csv-exported')).not.toBeInTheDocument();
    // 等新的人的出行读完，导出按钮才可用。
    await waitFor(() => expect(screen.getByTestId('csv-count')).toHaveTextContent('3 trips'));
    await waitFor(() => expect(screen.getByTestId('csv-export-button')).toBeEnabled());
    await user.click(screen.getByTestId('csv-export-button'));
    await screen.findByTestId('csv-exported');
    await typeDate(user, 'csv-from-input', '2020-01-01');
    expect(screen.queryByTestId('csv-exported')).not.toBeInTheDocument();
  });

  it('shows a short message and logs only the code when the browser cannot hand over the file', async () => {
    const family = await setup();
    const downloads = stubDownloads();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    downloads.createObjectURL.mockImplementation(() => {
      throw new Error('secret Test Mom');
    });
    const { user } = await openPanel(family);
    await user.click(screen.getByTestId('csv-export-button'));
    expect(await screen.findByTestId('csv-export-failed')).toHaveTextContent(
      'The file couldn’t be created. Nothing was changed.',
    );
    expect(screen.queryByTestId('csv-exported')).not.toBeInTheDocument();
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR CSV_EXPORT_FAILED']]);
    expect(screen.getByTestId('csv-export-button')).toBeEnabled();
  });

  it('works with the keyboard alone', async () => {
    const family = await setup();
    const downloads = stubDownloads();
    const { user } = await openPanel(family);
    act(() => screen.getByTestId('csv-export-button').focus());
    await user.keyboard('{Enter}');
    await screen.findByTestId('csv-exported');
    expect(downloads.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('keeps the export button at least 44 px tall, and has no serious or critical axe violations', async () => {
    const family = await setup();
    const { panel, user } = await openPanel(family);
    expect(screen.getByTestId('csv-export-button')).toHaveClass('min-h-11');
    expect(await seriousViolations(panel)).toEqual([]);
    await typeDate(user, 'csv-from-input', '2026-12-23');
    await screen.findByTestId('csv-range-error');
    expect(await seriousViolations(panel)).toEqual([]);
  });

  it('shows the panel in Chinese with no leftover keys and no eligible-style wording (T17)', async () => {
    const family = await setup();
    await family.services.settings.update({ language: 'zh-Hans' });
    const { panel } = await openPanel(family);
    expect(panel.textContent).toContain('导出出行清单');
    expect(panel.textContent).not.toMatch(/合格|\breports\.csv/);
    fireEvent.change(screen.getByTestId('csv-from-input'), { target: { value: '2026-12-23' } });
    expect((await screen.findByTestId('csv-range-error')).textContent).not.toMatch(/\breports\./);
  });
});
