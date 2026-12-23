import { computeTripBasis, type DataChanged } from '@resiva/domain';
import { createDataChangeBus, createStorageServices, openDatabase, type ResivaDb } from '../src';

export const TODAY = '2026-12-22';

/** 固定时钟：只用于不检查时间戳的打开数据库场景。 */
export const FIXED_NOW = (): string => '2026-12-22T10:00:00.000Z';

let databaseCounter = 0;

/** 每个测试新建一个数据库（unit-test-instructions"测试框架和配置"）。 */
export async function setupStorage() {
  databaseCounter += 1;
  // 每次调用前进一秒的时钟，保证创建顺序可预测。
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 11, 22, 10, 0, tick++)).toISOString();
  const db: ResivaDb = await openDatabase({
    name: `resiva-test-${databaseCounter}-${Date.now()}`,
    now,
  });
  const events: DataChanged[] = [];
  const bus = createDataChangeBus();
  bus.subscribe((event) => events.push(event));
  const services = createStorageServices({ db, bus, today: () => TODAY, now });
  return { db, events, ...services };
}

export const personInput = (nickname = 'Test Mom') => ({
  nickname,
  homeCountry: 'CA' as const,
  trackingStartDate: '2024-01-01',
});

export const tripInput = (profileId: string, departureDate: string, returnDate: string) => ({
  participants: [{ profileId, departureDate, returnDate }],
});

/** 读出一次出行当前的内容指纹，供测试构造 TripChange 的 basis。 */
export async function basisOf(db: ResivaDb, tripId: string): Promise<string> {
  const trip = await db.trips.get(tripId);
  if (!trip) throw new Error('trip not found in test setup');
  const participations = await db.tripParticipations.where('tripId').equals(tripId).toArray();
  return computeTripBasis({ trip, participations });
}
