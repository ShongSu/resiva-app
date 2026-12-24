import { describe, expect, it } from 'vitest';
import { MIGRATION_V2, openDatabase } from '../src';
import { FIXED_NOW, personInput, setupStorage, tripInput } from './helpers';

/**
 * 回滚实测（代码生成计划 Step 13，不进入发布代码）：数据库已升级到版本 3、写入了计划之后，
 * 用只声明到版本 2（U4 的 10 张业务表加设置表）的旧代码再打开同一个数据库，记录 Dexie 4.4.7 的实际行为
 * （测试环境是 fake-indexeddb，真实浏览器的 IndexedDB 另由发布前人工核对）。
 * 实测结果：能打开，连接的版本号显示为 2，旧表定义下的人员和出行都能读；
 * 三张计划表仍然留在数据库里（没有被删除），只是旧代码的表定义不认识它们；
 * 再用新代码打开，计划数据完好。
 */
describe('回滚：用版本 2 的表定义打开已升级到版本 3 的数据库', () => {
  it('能打开、能读人员和出行、三张计划表仍在，新代码再打开计划完好', async () => {
    const storage = await setupStorage();
    const name = storage.db.name;
    const created = await storage.facts.createPerson(personInput('Test Mom'));
    if (!created.ok) throw new Error('person setup failed');
    const mom = created.value.id;
    expect((await storage.facts.saveTrip(tripInput(mom, '2026-03-01', '2026-03-10'))).ok).toBe(
      true,
    );
    const planned = await storage.planner.savePlannedTrip({
      participants: [
        { profileId: mom, plannedDepartureDate: '2027-03-01', plannedReturnDate: '2027-03-10' },
      ],
    });
    expect(planned.ok).toBe(true);
    expect(storage.db.verno).toBe(3);
    storage.db.close();

    const old = await openDatabase({ name, migrations: [MIGRATION_V2], now: FIXED_NOW });
    expect(old.isOpen()).toBe(true);
    expect(old.verno).toBe(2);
    expect(old.tables.map((table) => table.name)).not.toContain('plannedTrips');
    expect((await old.people.toArray()).map((row) => row.nickname)).toEqual(['Test Mom']);
    expect(await old.trips.count()).toBe(1);
    expect(await old.tripParticipations.count()).toBe(1);
    expect([...old.backendDB().objectStoreNames].sort()).toEqual(
      expect.arrayContaining(['plannedParticipations', 'plannedTrips', 'scenarios']),
    );
    old.close();

    const again = await openDatabase({ name, now: FIXED_NOW });
    expect(again.verno).toBe(3);
    expect(await again.plannedTrips.count()).toBe(1);
    expect(await again.plannedParticipations.count()).toBe(1);
    expect(await again.scenarios.count()).toBe(1);
    again.close();
  });
});
