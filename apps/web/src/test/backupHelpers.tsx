import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import axe from 'axe-core';
import { vi } from 'vitest';
import type { BackupPayload, BackupTables, Id } from '@resiva/domain';
import { createI18n, type SupportedLanguage } from '@resiva/i18n';
import type { StorageServices } from '@resiva/persistence';
import { buildBackupFamily } from '@resiva/test-fixtures';
import { AppContext, type AppContextValue } from '../app/AppContext';
import { LocationProbe, TODAY } from './appHarness';

/**
 * U6 备份、恢复、重置、报告组件测试共用的小工具：只用虚构人物，日期写死。
 * `renderWithApp` 不带 App 的刷新逻辑，用来单独测对话框；整个应用的刷新用 `renderApp`。
 */

/** 用 JSON 文本（或对象）造一个备份文件；文件名缺省为 `backup.json`。 */
export function backupFile(content: unknown, name = 'backup.json'): File {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  return new File([text], name, { type: 'application/json' });
}

/** 把文件交给恢复对话框的文件输入（测试里要选的文件不一定符合 accept）。 */
export function chooseBackupFile(file: File): void {
  fireEvent.change(screen.getByTestId('restore-file-input'), { target: { files: [file] } });
}

/** 规格 T2 的家庭（3 人，其中 1 人已归档；4 次出行；2 条计划）的备份对象，每次返回一份新拷贝。 */
export function familyPayload(): BackupPayload {
  return structuredClone(buildBackupFamily().payload);
}

export function familyTables(): BackupTables {
  return structuredClone(buildBackupFamily().tables);
}

/** 把家庭夹具写成这台设备上的数据（走真实的 `replaceAll`；会留下一个 `before-restore` 恢复点）。 */
export async function loadFamily(services: StorageServices): Promise<void> {
  const outcome = await services.dataTransaction.replaceAll({
    source: 'file',
    payload: familyPayload(),
  });
  if (!outcome.ok) throw new Error(`SEED_FAMILY_FAILED ${outcome.error.code}`);
}

/** 读出 `exportBackup` 的备份对象。 */
export async function exportedPayload(services: StorageServices): Promise<BackupPayload> {
  const outcome = await services.dataTransaction.exportBackup();
  if (!outcome.ok) throw new Error(`EXPORT_FAILED ${outcome.error.code}`);
  return outcome.value.payload;
}

export async function restorePointReasons(services: StorageServices): Promise<string[]> {
  const outcome = await services.dataTransaction.listRestorePoints();
  if (!outcome.ok) throw new Error('LIST_FAILED');
  return outcome.value.map((point) => point.reason);
}

export async function tripCount(services: StorageServices): Promise<number> {
  return (await services.facts.listTrips({ profileId: 'all' })).length;
}

export async function nicknames(services: StorageServices): Promise<string[]> {
  return (await services.facts.listPeople({ includeArchived: true }))
    .map((person) => person.nickname)
    .sort();
}

/** 读出一个 Blob 的文字。 */
export async function blobText(blob: Blob): Promise<string> {
  // ignoreBOM: true 保留开头的 BOM，测试要看到它。
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(
    new Uint8Array(await blob.arrayBuffer()),
  );
}

/** 替换 `URL.createObjectURL`、`revokeObjectURL` 和锚点的 `click`，记录下载了什么。 */
export function stubDownloads() {
  const blobs: Blob[] = [];
  const createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return `blob:resiva-test-${blobs.length}`;
  });
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
  const downloads: Array<{ download: string; href: string }> = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push({ download: this.download, href: this.href });
  });
  return { blobs, createObjectURL, revokeObjectURL, downloads };
}

/** 一个手动放行的 Promise：用来让存储调用停在"写入中"。 */
export function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

export async function seriousViolations(root: HTMLElement): Promise<string[]> {
  const results = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(' | ')}`,
    );
}

/** 让已经就绪的异步工作跑完（检查停在下一个让出点之前）。 */
export async function settle(rounds = 25): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise<void>((resolve) => setImmediate(resolve));
    });
  }
}

/** 放行此刻已经排好的让出点，并且只放行这些。 */
export async function releaseNext(): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(0);
  });
  await settle(5);
}

export async function releaseAll(): Promise<void> {
  await act(async () => {
    await vi.runAllTimersAsync();
  });
  await settle(10);
}

/**
 * 不带 App 刷新逻辑地渲染一个组件：提供存储接口、设置和人员列表。
 * 恢复和重置成功后不会自动回到总览，所以对话框的"结果"一步也能看到。
 */
export async function renderWithApp(
  services: StorageServices,
  ui: React.ReactNode,
  options: { language?: SupportedLanguage; path?: string; today?: string } = {},
) {
  const settings = await services.settings.get();
  const everyone = await services.facts.listPeople({ includeArchived: true });
  const language = options.language ?? settings.language;
  const i18n = createI18n(language);
  const todayDate = options.today ?? TODAY;
  const value: AppContextValue = {
    services,
    today: () => todayDate,
    settings,
    updateSettings: (patch) => services.settings.update(patch),
    people: everyone.filter((person) => !person.archived),
    allPeople: everyone,
    peopleLoaded: true,
    currentPersonId: (everyone.find((person) => !person.archived)?.id ?? null) as Id | null,
    setCurrentPersonId: () => undefined,
  };
  const user = userEvent.setup();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <AppContext.Provider value={value}>
        <MemoryRouter initialEntries={[options.path ?? '/']}>
          {ui}
          <LocationProbe />
        </MemoryRouter>
      </AppContext.Provider>
    </I18nextProvider>,
  );
  return { user, i18n, ...view };
}
