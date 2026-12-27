import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { vi } from 'vitest';
import type { Id } from '@resiva/domain';
import {
  createDataChangeBus,
  createStorageServices,
  openDatabase,
  type StorageServices,
} from '@resiva/persistence';
import { App } from '../app/App';

/** 测试里写死的"今天"（unit-test-instructions"模拟和替身"）。 */
export const TODAY = '2026-12-22';

let databaseCounter = 0;

/** 每个测试新建一个 fake-indexeddb 数据库，用真实的存储实现。 */
export async function createTestServices(todayDate: string = TODAY): Promise<StorageServices> {
  databaseCounter += 1;
  // 每次调用前进一秒的时钟，保证人员创建顺序可预测。
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 11, 22, 10, 0, tick++)).toISOString();
  const db = await openDatabase({ name: `resiva-web-test-${databaseCounter}`, now });
  return createStorageServices({ db, bus: createDataChangeBus(), today: () => todayDate, now });
}

export interface SeedPerson {
  readonly nickname: string;
  readonly trackingStartDate: string;
  readonly prStartDate?: string;
  readonly birthDate?: string;
  readonly coverage?: boolean;
  readonly trips?: ReadonlyArray<readonly [departure: string, returned: string]>;
}

/** 建立虚构人员和出行，并把引导标记设为已完成。 */
export async function seedPerson(services: StorageServices, seed: SeedPerson): Promise<Id> {
  const created = await services.facts.createPersonWithInitialFacts({
    person: {
      nickname: seed.nickname,
      homeCountry: 'CA',
      trackingStartDate: seed.trackingStartDate,
      ...(seed.birthDate ? { birthDate: seed.birthDate } : {}),
    },
    ...(seed.prStartDate ? { prStartDate: seed.prStartDate } : {}),
    coverageFromTrackingStart: seed.coverage ?? false,
  });
  if (!created.ok) throw new Error(`SEED_FAILED ${created.error.code}`);
  for (const [departureDate, returnDate] of seed.trips ?? []) {
    const trip = await services.facts.saveTrip({
      participants: [{ profileId: created.value.id, departureDate, returnDate }],
    });
    if (!trip.ok) throw new Error(`SEED_TRIP_FAILED ${trip.error.code}`);
  }
  await services.settings.update({ onboardingCompleted: true });
  return created.value.id;
}

export function storageManagerStub(persisted = false) {
  return {
    persist: vi.fn(async () => true),
    persisted: vi.fn(async () => persisted),
  };
}

/** 把当前路径和 hash 写到页面上，供测试检查跳转目标。 */
export function LocationProbe() {
  const location = useLocation();
  return (
    <span hidden data-testid="location-probe">
      {`${location.pathname}${location.hash}`}
    </span>
  );
}

export function renderApp(
  services: StorageServices,
  options: {
    path?: string;
    storageManager?: ReturnType<typeof storageManagerStub>;
    today?: string;
  } = {},
) {
  const user = userEvent.setup();
  const openStorage = () => Promise.resolve(services);
  const storageManager = options.storageManager ?? storageManagerStub();
  const todayDate = options.today ?? TODAY;
  const today = () => todayDate;
  const view = render(
    <MemoryRouter initialEntries={[options.path ?? '/']}>
      <App openStorage={openStorage} today={today} storageManager={storageManager} />
      <LocationProbe />
    </MemoryRouter>,
  );
  return { user, storageManager, ...view };
}
