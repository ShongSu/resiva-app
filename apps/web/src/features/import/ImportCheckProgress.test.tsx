import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import type { StorageServices } from '@resiva/persistence';
import { buildImportCsv, buildT2ImportFixture, shiftIso } from '@resiva/test-fixtures';
import { createTestServices, renderApp, seedPerson } from '../../test/appHarness';

/**
 * 分段检查的让出、取消和进度（NFR 设计 performance-design 第 2 节，US3.9）。
 * 只把 setTimeout 换成假的：每 500 行让出一次用的是 `setTimeout(0)`，所以检查会停在每个让出点，
 * 由测试一个一个放行。IndexedDB 替身和 React 不依赖 setTimeout，照常运行。
 * 假计时器开着的时候不用 userEvent（它自己要等 setTimeout），只用 fireEvent。
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Test Mom 从 1990 年开始记录，所以 1,500 行互不重叠的出行都是有效行。 */
async function setup() {
  const services = await createTestServices();
  await seedPerson(services, {
    nickname: 'Test Mom',
    trackingStartDate: '1990-01-01',
    trips: [['2026-03-01', '2026-03-10']],
  });
  await seedPerson(services, {
    nickname: 'Test Dad',
    trackingStartDate: '1990-01-01',
    trips: [['2026-04-01', '2026-04-10']],
  });
  return services;
}

function manyRows(count: number): string {
  return buildImportCsv(
    Array.from({ length: count }, (_, i) => ({
      person: 'Test Mom',
      departure_date: shiftIso('1990-01-01', 3 * i),
      return_date: shiftIso('1990-01-01', 3 * i + 1),
      status: 'actual',
    })),
  );
}

const file = (text: string, name: string) => new File([text], name, { type: 'text/csv' });

async function openWithFakeTimers(services: StorageServices) {
  const { user } = renderApp(services, { path: '/trips' });
  const button = await screen.findByTestId('trips-import-button');
  await user.click(button);
  await screen.findByTestId('import-dialog');
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  return button;
}

function chooseFile(selected: File) {
  fireEvent.change(screen.getByTestId('import-file-input'), { target: { files: [selected] } });
}

/** 让已经就绪的异步工作（文件读取、IndexedDB）跑完，直到检查停在下一个让出点。 */
async function settle(rounds = 25) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise<void>((resolve) => setImmediate(resolve));
    });
  }
}

/**
 * 放行此刻已经排好的让出点，并且只放行这些：同步推进 0 毫秒，只触发当前已经在队列里的计时器；
 * 检查接下来排的下一个让出点要等到下一次调用，因为它是在微任务里才排上的。
 */
async function releaseNext() {
  await act(async () => {
    vi.advanceTimersByTime(0);
  });
  await settle(5);
}

async function releaseAll() {
  await act(async () => {
    await vi.runAllTimersAsync();
  });
  await settle(10);
}

const statusText = () => screen.queryByTestId('import-status')?.textContent ?? '';
const tripCount = async (services: StorageServices) =>
  (await services.facts.listTrips({ profileId: 'all' })).length;

describe('import check: yielding and progress (US3.9)', () => {
  it('yields between batches of 500 rows and changes the progress text only at 0, 25, 50 and 75 percent, then shows the preview', async () => {
    const services = await setup();
    await openWithFakeTimers(services);
    chooseFile(file(manyRows(1500), 'big.csv'));
    await settle();
    // 文件已读进来，但检查停在第一个让出点：界面此刻可以响应，预览还没出来。
    expect(screen.getByTestId('import-step')).toHaveTextContent('Checking the file');
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    const seen: string[] = [statusText()];
    let released = 0;
    while (screen.queryByTestId('import-preview') === null && released < 40) {
      await releaseNext();
      released += 1;
      if (screen.queryByTestId('import-preview') === null && seen.at(-1) !== statusText()) {
        seen.push(statusText());
      }
    }
    expect(seen).toEqual([
      'Checking the file…',
      'Checking: 25% done',
      'Checking: 50% done',
      'Checking: 75% done',
    ]);
    // 解析每 500 行让出一次（三次），检查每批让出一次（三次）。
    expect(released).toBeGreaterThanOrEqual(6);
    expect(screen.getByTestId('import-ready')).toHaveTextContent('1500 rows can be imported');
  });

  it('keeps the interface responsive at a yield point: the cancel button is there and the preview is not', async () => {
    const services = await setup();
    await openWithFakeTimers(services);
    chooseFile(file(manyRows(1000), 'big.csv'));
    await settle();
    expect(screen.getByTestId('import-cancel-check-button')).toBeEnabled();
    expect(screen.getByTestId('import-selected-file')).toHaveTextContent('Selected file: big.csv');
    expect(screen.getByTestId('import-status')).toHaveAttribute('aria-live', 'polite');
  });
});

describe('import check: cancelling, closing and changing the file (US3.9)', () => {
  it('stops the check and clears everything when the person cancels it, and a late batch changes nothing', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await openWithFakeTimers(services);
    chooseFile(file(manyRows(1500), 'big.csv'));
    await settle();
    await releaseNext();
    fireEvent.click(screen.getByTestId('import-cancel-check-button'));
    await settle();
    expect(screen.getByTestId('import-step')).toHaveTextContent('Choose a file');
    expect(screen.queryByTestId('import-status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-selected-file')).not.toBeInTheDocument();
    await releaseAll();
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-file-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('import-step')).toHaveTextContent('Choose a file');
    expect(await tripCount(services)).toBe(2);
    expect(errors).not.toHaveBeenCalled();
  });

  it('clears the state when the dialog is closed during the check, and shows no preview when it is opened again', async () => {
    const services = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const button = await openWithFakeTimers(services);
    chooseFile(file(manyRows(1500), 'big.csv'));
    await settle();
    await releaseNext();
    fireEvent.keyDown(screen.getByTestId('import-dialog'), { key: 'Escape' });
    await settle();
    expect(screen.queryByTestId('import-dialog')).not.toBeInTheDocument();
    await releaseAll();
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    fireEvent.click(button);
    await settle();
    expect(screen.getByTestId('import-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('import-step')).toHaveTextContent('Choose a file');
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-selected-file')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-status')).not.toBeInTheDocument();
    await releaseAll();
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(await tripCount(services)).toBe(2);
    expect(errors).not.toHaveBeenCalled();
  });

  it('shows only the result of the newer file when the file is changed during the check', async () => {
    const services = await setup();
    await openWithFakeTimers(services);
    chooseFile(file(manyRows(1500), 'first.csv'));
    await settle();
    await releaseNext();
    chooseFile(file(buildT2ImportFixture().csv, 'second.csv'));
    await settle();
    expect(screen.getByTestId('import-selected-file')).toHaveTextContent(
      'Selected file: second.csv',
    );
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    await releaseAll();
    expect(screen.getByTestId('import-preview')).toBeInTheDocument();
    expect(screen.getByTestId('import-preview')).toHaveTextContent('10 rows of data in the file');
    expect(screen.getByTestId('import-ready')).toHaveTextContent('6 rows can be imported');
    expect(screen.getByTestId('import-section-valid-title')).toHaveTextContent('Valid rows (6)');
    expect(screen.queryByTestId('import-section-valid-show-all')).not.toBeInTheDocument();
  });

  it('shows the newer refusal, not the older preview, when a bad file replaces a file that is still being checked', async () => {
    const services = await setup();
    await openWithFakeTimers(services);
    chooseFile(file(manyRows(1500), 'first.csv'));
    await settle();
    await releaseNext();
    chooseFile(file('x', 'second.txt'));
    await settle();
    expect(screen.getByTestId('import-file-error')).toHaveTextContent(
      'Choose a file that ends in .csv.',
    );
    await releaseAll();
    expect(screen.queryByTestId('import-preview')).not.toBeInTheDocument();
    expect(screen.getByTestId('import-file-error')).toBeInTheDocument();
  });
});
