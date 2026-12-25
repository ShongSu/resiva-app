import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { TRIP_CSV_TEMPLATE_FILE_NAME } from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';
import { buildImportCsv, buildT2ImportFixture, shiftIso } from '@resiva/test-fixtures';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/**
 * 导入对话框的组件测试（US3.9，functional-spec 第 3 至 5 节，T1、T2、T5、T6、T13、T17）。
 * 只用虚构人物，日期写死；"今天"是 2026-12-22（appHarness）。
 * 文件用 `fireEvent.change` 交给文件输入：测试里要选的文件不一定符合 accept。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Test Mom 已有 2026-03-01 至 03-10，Test Dad 已有 2026-04-01 至 04-10：规格 T2 的前提。 */
async function household(trackingStartDate = '2020-01-01', withTrips = true) {
  const services = await createTestServices();
  const mom = await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate,
    ...(withTrips ? { trips: [['2026-03-01', '2026-03-10']] as const } : {}),
  });
  const dad = await seedPerson(services, {
    nickname: 'Test Dad',
    trackingStartDate,
    ...(withTrips ? { trips: [['2026-04-01', '2026-04-10']] as const } : {}),
  });
  return { services, mom, dad };
}

const csvFile = (text: string, name = 'trips.csv') => new File([text], name, { type: 'text/csv' });

async function openDialog(services: StorageServices) {
  const view = renderApp(services, { path: '/trips' });
  const button = await screen.findByTestId('trips-import-button');
  await view.user.click(button);
  await screen.findByTestId('import-dialog');
  return { ...view, button };
}

function chooseFile(file: File) {
  fireEvent.change(screen.getByTestId('import-file-input'), { target: { files: [file] } });
}

async function previewOf(file: File) {
  chooseFile(file);
  return screen.findByTestId('import-preview');
}

const rowNumbers = (sectionId: string) =>
  within(screen.getByTestId(`import-section-${sectionId}`))
    .queryAllByTestId('import-preview-row')
    .map((row) => Number(row.dataset.row));

const tripCount = async (services: StorageServices) =>
  (await services.facts.listTrips({ profileId: 'all' })).length;

async function seriousViolations(root: HTMLElement) {
  const results = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(' | ')}`,
    );
}

const T2 = buildT2ImportFixture().csv;

describe('import dialog: before a file is chosen (T1)', () => {
  it('opens from the Import CSV button with the title focused, the file picker, the template and the privacy note', async () => {
    const { services } = await household();
    const { button } = await openDialog(services);
    expect(button).toHaveTextContent('Import CSV');
    expect(screen.getByTestId('import-title')).toHaveFocus();
    expect(screen.getByTestId('import-step')).toHaveTextContent('Choose a file');
    const input = screen.getByTestId('import-file-input');
    expect(input).toHaveAttribute('type', 'file');
    expect(input).toHaveAttribute('accept', '.csv,text/csv');
    expect(screen.getByLabelText('CSV file')).toBe(input);
    expect(screen.getByTestId('import-template-button')).toHaveTextContent('Download template');
    expect(screen.getByTestId('import-file-picker')).toHaveTextContent('isn’t saved or uploaded');
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-confirm-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-file-error')).not.toBeInTheDocument();
  });

  it('T1 downloads the template through a blob link, revokes the address at once and makes no network request', async () => {
    const { services } = await household();
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:resiva-test');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const clicked: Array<{ download: string; href: string }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push({ download: this.download, href: this.href });
    });
    const { user } = await openDialog(services);
    await user.click(screen.getByTestId('import-template-button'));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:resiva-test');
    expect(clicked).toEqual([{ download: TRIP_CSV_TEMPLATE_FILE_NAME, href: 'blob:resiva-test' }]);
    const blob = createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(blob.type).toBe('text/csv;charset=utf-8');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes).split('\n')[0]).toContain(
      'person,departure_date,return_date,destinations,purpose,notes,status',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(document.querySelector('a[download]')).toBeNull();
  });
});

describe('import dialog: files that are refused (T6)', () => {
  it('refuses a file that does not end in .csv and says so', async () => {
    const { services } = await household();
    await openDialog(services);
    chooseFile(csvFile('person\n', 'trips.txt'));
    expect(await screen.findByTestId('import-file-error')).toHaveTextContent(
      'Choose a file that ends in .csv.',
    );
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
  });

  it('refuses a file over 1 MB without reading its content', async () => {
    const { services } = await household();
    await openDialog(services);
    const big = new File([new Uint8Array(1_048_577)], 'big.csv', { type: 'text/csv' });
    const read = vi.spyOn(big, 'arrayBuffer');
    chooseFile(big);
    expect(await screen.findByTestId('import-file-error')).toHaveTextContent(
      'The file is larger than 1 MB. Nothing was read.',
    );
    expect(read).not.toHaveBeenCalled();
  });

  it('refuses a file that is not UTF-8 and tells the person how to save it again', async () => {
    const { services } = await household();
    await openDialog(services);
    chooseFile(new File([new Uint8Array([0x70, 0xff, 0xfe])], 'trips.csv'));
    expect(await screen.findByTestId('import-file-error')).toHaveTextContent(
      'The file isn’t UTF-8 text. Save it as “CSV UTF-8” and try again.',
    );
  });

  it('names the missing columns', async () => {
    const { services } = await household();
    await openDialog(services);
    const columns = ['person', 'departure_date', 'return_date', 'destinations', 'purpose'];
    chooseFile(csvFile(buildImportCsv([{ person: 'Test Mom' }], { columns })));
    expect(await screen.findByTestId('import-file-error')).toHaveTextContent(
      'These columns are missing: notes, status.',
    );
  });

  it('refuses a file with an unclosed quote as not a valid CSV file', async () => {
    const { services } = await household();
    await openDialog(services);
    chooseFile(csvFile(`${buildImportCsv([])}"Test Mom,2026-05-01`));
    expect(await screen.findByTestId('import-file-error')).toHaveTextContent(
      'The file isn’t a valid CSV file.',
    );
  });

  it('T6 refuses a file with more than 5,000 rows of data', async () => {
    const { services } = await household();
    await openDialog(services);
    const rows = Array.from({ length: 5001 }, () => ({
      person: 'Test Mom',
      departure_date: '2026-05-01',
      return_date: '2026-05-02',
      status: 'actual',
    }));
    chooseFile(csvFile(buildImportCsv(rows)));
    expect(await screen.findByTestId('import-file-error')).toHaveTextContent(
      'The file has more than 5,000 rows of data. Split it into smaller files.',
    );
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
  });

  it('accepts a file of exactly 5,000 rows, all of them errors, and shows no importable row', async () => {
    const { services } = await household();
    await openDialog(services);
    const rows = Array.from({ length: 5000 }, () => ({
      person: 'Nobody Here',
      departure_date: '2026-05-01',
      return_date: '2026-05-02',
      status: 'actual',
    }));
    await previewOf(csvFile(buildImportCsv(rows)));
    expect(screen.getByTestId('import-section-errors-title')).toHaveTextContent(
      'Rows with errors (5000)',
    );
    expect(screen.getByTestId('import-confirm-button')).toBeDisabled();
  });

  it('shows a short message and logs only the code when the file cannot be read', async () => {
    const { services } = await household();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await openDialog(services);
    const file = csvFile(T2);
    vi.spyOn(file, 'arrayBuffer').mockRejectedValue(new Error('secret Test Mom'));
    chooseFile(file);
    expect(await screen.findByTestId('import-file-error')).toHaveTextContent(
      'The file couldn’t be read. Choose it again.',
    );
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR IMPORT_READ_FAILED']]);
  });

  it('shows a short message and logs only the code when the check itself fails', async () => {
    const { services } = await household();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await openDialog(services);
    vi.spyOn(services.facts, 'listTrips').mockRejectedValue(new Error('secret Test Mom'));
    chooseFile(csvFile(T2));
    expect(await screen.findByTestId('import-file-error')).toHaveTextContent(
      'Something went wrong while checking the file. Choose it again.',
    );
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR IMPORT_FAILED']]);
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
  });

  it('lets the person choose another file after a refusal and then shows its preview', async () => {
    const { services } = await household();
    await openDialog(services);
    chooseFile(csvFile('x', 'trips.txt'));
    await screen.findByTestId('import-file-error');
    expect(screen.getByLabelText('Choose another file')).toBeInTheDocument();
    await previewOf(csvFile(T2));
    expect(screen.queryByTestId('import-file-error')).not.toBeInTheDocument();
  });
});

describe('import dialog: the preview (T2, AC3.9.2)', () => {
  it('T2 shows 6 valid rows, 5 trips with 1 shared, 2 errors, 1 repeated row and 1 overlap, each with its row number and reason', async () => {
    const { services } = await household();
    await openDialog(services);
    await previewOf(csvFile(T2));
    expect(screen.getByTestId('import-step')).toHaveTextContent('Check the preview');
    expect(screen.getByTestId('import-preview')).toHaveTextContent('10 rows of data in the file');
    expect(screen.getByTestId('import-ready')).toHaveTextContent(
      '6 rows can be imported, 4 skipped',
    );
    expect(screen.getByTestId('import-trip-count')).toHaveTextContent(
      '5 trips will be imported, 1 of them shared',
    );
    expect(screen.getByTestId('import-section-valid-title')).toHaveTextContent('Valid rows (6)');
    expect(screen.getByTestId('import-section-errors-title')).toHaveTextContent(
      'Rows with errors (2)',
    );
    expect(screen.getByTestId('import-section-duplicates-title')).toHaveTextContent(
      'Repeated row (1)',
    );
    expect(screen.getByTestId('import-section-conflicts-title')).toHaveTextContent(
      'Overlapping row (1)',
    );
    expect(rowNumbers('valid')).toEqual([2, 3, 4, 5, 6, 7]);
    expect(rowNumbers('errors')).toEqual([8, 9]);
    expect(rowNumbers('duplicates')).toEqual([10]);
    expect(rowNumbers('conflicts')).toEqual([11]);
    const errors = screen.getByTestId('import-section-errors');
    expect(errors).toHaveTextContent(
      'Row 8 (Test Mom): Column “departure_date” isn’t a valid date. Use YYYY-MM-DD.',
    );
    expect(errors).toHaveTextContent(
      'Row 9 (Nobody Here): No family member is named “Nobody Here”.',
    );
    expect(screen.getByTestId('import-section-duplicates')).toHaveTextContent(
      'Row 10 (Test Mom): This trip already exists (Mar 1, 2026 to Mar 10, 2026).',
    );
    expect(screen.getByTestId('import-section-conflicts')).toHaveTextContent(
      'Row 11 (Test Dad): Overlaps an existing trip (Apr 1, 2026 to Apr 10, 2026).',
    );
    expect(screen.getByTestId('import-section-valid')).toHaveTextContent(
      'Row 2: Test Mom, Dec 20, 2025 to Jan 5, 2026',
    );
    expect(screen.getByTestId('import-confirm-button')).toHaveTextContent('Import 6 valid rows');
    expect(screen.getByTestId('import-confirm-button')).toBeEnabled();
    // 预览不写数据。
    expect(await tripCount(services)).toBe(2);
  });

  it('puts the counts in a polite live region', async () => {
    const { services } = await household();
    await openDialog(services);
    await previewOf(csvFile(T2));
    const status = screen.getByTestId('import-status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toContainElement(screen.getByTestId('import-ready'));
  });

  it('T2 leaves the data unchanged when the person cancels, and starts clean the next time', async () => {
    const { services } = await household();
    const { user, button } = await openDialog(services);
    await previewOf(csvFile(T2));
    await user.click(screen.getByTestId('import-cancel-button'));
    await waitFor(() => expect(screen.queryByTestId('import-dialog')).not.toBeInTheDocument());
    expect(await tripCount(services)).toBe(2);
    expect(button).toHaveFocus();
    await user.click(button);
    await screen.findByTestId('import-dialog');
    expect(screen.getByTestId('import-step')).toHaveTextContent('Choose a file');
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-selected-file')).not.toBeInTheDocument();
  });

  it('shows at most 200 rows on the first screen and the rest only after Show all', async () => {
    const { services } = await household('1990-01-01', false);
    await openDialog(services);
    const valid = Array.from({ length: 120 }, (_, i) => ({
      person: 'Test Mom',
      departure_date: shiftIso('2021-01-01', 3 * i),
      return_date: shiftIso('2021-01-01', 3 * i + 1),
      status: 'actual',
    }));
    const invalid = Array.from({ length: 120 }, (_, i) => ({
      person: 'Nobody Here',
      departure_date: shiftIso('2021-01-01', 3 * i),
      return_date: shiftIso('2021-01-01', 3 * i + 1),
      status: 'actual',
    }));
    await previewOf(csvFile(buildImportCsv([...valid, ...invalid])));
    expect(screen.getByTestId('import-ready')).toHaveTextContent('120 rows can be imported');
    expect(screen.getAllByTestId('import-preview-row').length).toBeLessThanOrEqual(200);
    expect(rowNumbers('valid')).toHaveLength(50);
    expect(rowNumbers('errors')).toHaveLength(50);
    expect(screen.getByTestId('import-section-valid')).toHaveTextContent(
      'Showing the first 50 rows.',
    );
    const showAll = screen.getByTestId('import-section-valid-show-all');
    expect(showAll).toHaveTextContent('Show all 120 rows');
    expect(showAll).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(showAll);
    expect(rowNumbers('valid')).toHaveLength(120);
    expect(rowNumbers('errors')).toHaveLength(50);
    expect(screen.getByTestId('import-section-valid-show-all')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('import-section-valid')).not.toHaveTextContent(
      'Showing the first 50 rows.',
    );
    // 没有超过 50 行的块不出现"显示全部"。
    expect(screen.queryByTestId('import-section-duplicates-show-all')).not.toBeInTheDocument();
  });

  it('disables the confirm button and says so when no row can be imported', async () => {
    const { services } = await household();
    await openDialog(services);
    await previewOf(
      csvFile(
        buildImportCsv([
          { person: 'Nobody Here', departure_date: '2026-05-01', return_date: '2026-05-02' },
        ]),
      ),
    );
    expect(screen.getByTestId('import-confirm-button')).toBeDisabled();
    expect(screen.getByTestId('import-no-valid-rows')).toHaveTextContent(
      'There are no rows to import.',
    );
    expect(screen.getByTestId('import-confirm-button')).toHaveTextContent('Import 0 valid rows');
    expect(screen.getByTestId('import-cancel-button')).toBeEnabled();
  });

  it('shows the file contents only as text, so a markup-looking nickname does nothing', async () => {
    const { services } = await household();
    await openDialog(services);
    const nasty = '<img src=x onerror=alert(1)>';
    await previewOf(
      csvFile(
        buildImportCsv([
          { person: nasty, departure_date: '2026-05-01', return_date: '2026-05-02' },
        ]),
      ),
    );
    const dialog = screen.getByTestId('import-dialog');
    expect(dialog.querySelector('img')).toBeNull();
    expect(screen.getByTestId('import-section-errors')).toHaveTextContent(
      `No family member is named “${nasty}”.`,
    );
  });

  it('shows the preview in Chinese with no leftover keys and no eligible-style wording', async () => {
    const { services } = await household();
    await services.settings.update({ language: 'zh-Hans' });
    await openDialog(services);
    await previewOf(csvFile(T2));
    const text = screen.getByTestId('import-dialog').textContent ?? '';
    expect(text).not.toMatch(/合格/);
    expect(text).not.toMatch(/\bimport\.[a-zA-Z]/);
    expect(text).toContain('Test Mom');
    expect(screen.getByTestId('import-confirm-button').textContent).toContain('6');
  });

  it('has no serious or critical axe violations in the file step and in the preview step', async () => {
    const { services } = await household();
    await openDialog(services);
    expect(await seriousViolations(screen.getByTestId('import-dialog'))).toEqual([]);
    await previewOf(csvFile(T2));
    expect(await seriousViolations(screen.getByTestId('import-dialog'))).toEqual([]);
  });
});

describe('import dialog: writing (T3, T5, T17)', () => {
  it('imports the valid rows, shows the result, gives the focus back to Import CSV and updates the list', async () => {
    const { services } = await household();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user, button } = await openDialog(services);
    await previewOf(csvFile(T2));
    await user.click(screen.getByTestId('import-confirm-button'));
    expect(await screen.findByTestId('import-result')).toBeInTheDocument();
    expect(screen.getByTestId('import-result-summary')).toHaveTextContent(
      'Imported 5 trips. Rows skipped: 4.',
    );
    expect(screen.getByTestId('import-step')).toHaveTextContent('Finished');
    expect(screen.getByTestId('import-result-restore-point')).toHaveTextContent(
      'Your records from before the import were saved as a restore point.',
    );
    // 文件和预览已经丢弃。
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-selected-file')).not.toBeInTheDocument();
    const stored = await services.facts.listTrips({ profileId: 'all' });
    expect(stored).toHaveLength(7);
    const markers = new Set(
      stored
        .flatMap((item) => item.participations.map((p) => p.source))
        .filter((s) => s !== undefined),
    );
    expect(markers.size).toBe(1);
    expect([...markers][0]).toMatch(/^import:[0-9a-f]{12}$/);
    await user.click(screen.getByTestId('import-done-button'));
    await waitFor(() => expect(screen.queryByTestId('import-dialog')).not.toBeInTheDocument());
    expect(button).toHaveFocus();
    await waitFor(() => expect(screen.queryAllByTestId('trip-list-row').length).toBeGreaterThan(2));
    expect(errors).not.toHaveBeenCalled();
  });

  it('shows the writing step with the dialog locked while the write is in progress', async () => {
    const { services } = await household();
    const { user } = await openDialog(services);
    await previewOf(csvFile(T2));
    let finish: (value: unknown) => void = () => undefined;
    const real = services.dataTransaction.importTrips.bind(services.dataTransaction);
    const spy = vi.spyOn(services.dataTransaction, 'importTrips').mockImplementation(
      (groups, options) =>
        new Promise((resolve) => {
          finish = () => resolve(real(groups, options));
        }),
    );
    await user.click(screen.getByTestId('import-confirm-button'));
    expect(await screen.findByTestId('import-writing')).toHaveTextContent('Importing trips…');
    expect(screen.getByTestId('import-step')).toHaveTextContent('Importing');
    expect(screen.queryByTestId('import-confirm-button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('import-dialog'), { key: 'Escape' });
    expect(screen.getByTestId('import-dialog')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(1);
    await act(async () => finish(undefined));
    expect(await screen.findByTestId('import-result')).toBeInTheDocument();
  });

  it('T5, T17 writes nothing when the data changed after the preview, refreshes the preview and says why', async () => {
    const { services, mom } = await household();
    const { user } = await openDialog(services);
    await previewOf(csvFile(T2));
    expect(screen.getByTestId('import-ready')).toHaveTextContent('6 rows can be imported');
    // 预览之后，另一处给 Test Mom 加了一条与第 4 行（2026-02-01 至 02-10）重叠的出行。
    const saved = await services.facts.saveTrip({
      participants: [{ profileId: mom, departureDate: '2026-02-03', returnDate: '2026-02-04' }],
    });
    expect(saved.ok).toBe(true);
    await user.click(screen.getByTestId('import-confirm-button'));
    expect(await screen.findByTestId('import-stale')).toHaveTextContent(
      'The data changed while you were checking. The preview was refreshed with the latest data.',
    );
    expect(await tripCount(services)).toBe(3);
    expect(screen.getByTestId('import-ready')).toHaveTextContent('5 rows can be imported');
    expect(screen.getByTestId('import-trip-count')).toHaveTextContent('4 trips will be imported');
    expect(rowNumbers('conflicts')).toEqual([4, 11]);
    expect(screen.getByTestId('import-section-conflicts')).toHaveTextContent(
      'Row 4 (Test Mom): Overlaps an existing trip (Feb 3, 2026 to Feb 4, 2026).',
    );
    await user.click(screen.getByTestId('import-confirm-button'));
    expect(await screen.findByTestId('import-result-summary')).toHaveTextContent(
      'Imported 4 trips. Rows skipped: 5.',
    );
    expect(await tripCount(services)).toBe(7);
  });

  it('T5 refreshes the preview when a person in the file was archived after the preview', async () => {
    const { services, dad } = await household();
    const { user } = await openDialog(services);
    await previewOf(csvFile(T2));
    const archived = await services.facts.setArchived(dad, true);
    expect(archived.ok).toBe(true);
    await user.click(screen.getByTestId('import-confirm-button'));
    expect(await screen.findByTestId('import-stale')).toBeInTheDocument();
    expect(await tripCount(services)).toBe(2);
    expect(screen.getByTestId('import-section-errors')).toHaveTextContent(
      '“Test Dad” is archived.',
    );
  });

  it('goes back to the preview with the rows kept when the store refuses, and the person can try again', async () => {
    const { services } = await household();
    const { user } = await openDialog(services);
    await previewOf(csvFile(T2));
    const spy = vi.spyOn(services.dataTransaction, 'importTrips').mockResolvedValueOnce({
      ok: false,
      error: { code: 'VALIDATION_FAILED', issues: [{ code: 'QUOTA_EXCEEDED' }] },
    } as never);
    await user.click(screen.getByTestId('import-confirm-button'));
    expect(await screen.findByTestId('import-save-failed')).toHaveTextContent(
      'The trips couldn’t be saved. Nothing was changed. Try again.',
    );
    expect(screen.getByTestId('import-preview')).toBeInTheDocument();
    expect(screen.getByTestId('import-confirm-button')).toBeEnabled();
    expect(rowNumbers('valid')).toEqual([2, 3, 4, 5, 6, 7]);
    expect(await tripCount(services)).toBe(2);
    await user.click(screen.getByTestId('import-confirm-button'));
    expect(await screen.findByTestId('import-result')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(await tripCount(services)).toBe(7);
  });

  it('goes back to the preview and logs only the code when the write throws', async () => {
    const { services } = await household();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = await openDialog(services);
    await previewOf(csvFile(T2));
    vi.spyOn(services.dataTransaction, 'importTrips').mockRejectedValue(
      new Error('secret Test Mom 2026-05-01'),
    );
    await user.click(screen.getByTestId('import-confirm-button'));
    expect(await screen.findByTestId('import-save-failed')).toBeInTheDocument();
    expect(screen.getByTestId('import-confirm-button')).toBeEnabled();
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR IMPORT_FAILED']]);
    expect(await tripCount(services)).toBe(2);
  });

  it('does not write twice when Import is pressed twice in a row', async () => {
    const { services } = await household();
    const { user } = await openDialog(services);
    await previewOf(csvFile(T2));
    const spy = vi.spyOn(services.dataTransaction, 'importTrips');
    const confirm = screen.getByTestId('import-confirm-button');
    await user.dblClick(confirm);
    await screen.findByTestId('import-result');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await tripCount(services)).toBe(7);
  });
});

describe('import dialog: keyboard only (US3.9)', () => {
  it('opens, imports and finishes with the keyboard, and returns the focus to Import CSV', async () => {
    const { services } = await household();
    const { user } = renderApp(services, { path: '/trips' });
    const button = await screen.findByTestId('trips-import-button');
    act(() => button.focus());
    await user.keyboard('{Enter}');
    await screen.findByTestId('import-dialog');
    expect(screen.getByTestId('import-title')).toHaveFocus();
    await previewOf(csvFile(T2));
    act(() => screen.getByTestId('import-confirm-button').focus());
    await user.keyboard('{Enter}');
    await screen.findByTestId('import-result');
    act(() => screen.getByTestId('import-done-button').focus());
    await user.keyboard(' ');
    await waitFor(() => expect(screen.queryByTestId('import-dialog')).not.toBeInTheDocument());
    expect(button).toHaveFocus();
  });

  it('closes with Escape from the file step and from the preview, and returns the focus', async () => {
    const { services } = await household();
    const { user, button } = await openDialog(services);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('import-dialog')).not.toBeInTheDocument());
    expect(button).toHaveFocus();
    await user.click(button);
    await screen.findByTestId('import-dialog');
    await previewOf(csvFile(T2));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('import-dialog')).not.toBeInTheDocument());
    expect(await tripCount(services)).toBe(2);
    expect(button).toHaveFocus();
  });
});
