import { describe, expect, it } from 'vitest';
import { StorageFailure, type PersonProfile } from '@resiva/domain';
import { openDatabase } from '../src';
import { FIXED_NOW, basisOf, personInput, setupStorage, tripInput } from './helpers';

describe('persistence: household and people', () => {
  it('creates exactly one household on first open and keeps it on reopen', async () => {
    const name = `resiva-household-${Date.now()}`;
    const first = await openDatabase({ name, now: FIXED_NOW });
    expect(await first.households.count()).toBe(1);
    first.close();
    const second = await openDatabase({ name, now: FIXED_NOW });
    expect(await second.households.count()).toBe(1);
    second.close();
  });

  it('creates a person with a colour and publishes one person event', async () => {
    const { facts, events, db } = await setupStorage();
    const result = await facts.createPerson({ ...personInput(), nickname: '  Test Mom ' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const household = await db.households.toCollection().first();
    expect(result.value).toMatchObject({
      nickname: 'Test Mom',
      householdId: household?.id,
      archived: false,
      homeCountry: 'CA',
    });
    expect(result.value.displayColor).toMatch(/^#/);
    expect(events).toEqual([
      { kind: 'person', profileIds: [result.value.id], occurredAt: expect.any(String) },
    ]);
  });

  it('rejects invalid input without writing or publishing', async () => {
    const { facts, events, db } = await setupStorage();
    const result = await facts.createPerson({ ...personInput(), nickname: '' });
    expect(result.ok ? null : result.error.code).toBe('VALIDATION_FAILED');
    expect(await db.people.count()).toBe(0);
    expect(events).toEqual([]);
  });

  it('updates a person, keeping identity and creation time; unknown ids are NOT_FOUND', async () => {
    const { facts } = await setupStorage();
    const created = await facts.createPerson(personInput());
    if (!created.ok) throw new Error('setup failed');
    const updated = await facts.updatePerson(created.value.id, {
      ...personInput('测试爸爸'),
      trackingStartDate: '2023-05-01',
    });
    expect(updated.ok && updated.value).toMatchObject({
      id: created.value.id,
      nickname: '测试爸爸',
      trackingStartDate: '2023-05-01',
      createdAt: created.value.createdAt,
      displayColor: created.value.displayColor,
    });
    const missing = await facts.updatePerson(crypto.randomUUID(), personInput());
    expect(missing.ok ? null : missing.error.code).toBe('NOT_FOUND');
  });

  it('keeps the birth date when the update carries it along with a new name (BR1.2)', async () => {
    const { facts } = await setupStorage();
    const created = await facts.createPerson({ ...personInput(), birthDate: '1980-03-15' });
    if (!created.ok) throw new Error('setup failed');
    const updated = await facts.updatePerson(created.value.id, {
      ...personInput('Test Mom 2'),
      birthDate: '1980-03-15',
    });
    expect(updated.ok && updated.value).toMatchObject({
      nickname: 'Test Mom 2',
      birthDate: '1980-03-15',
    });
  });

  it('removes the birth date when the update omits it (full replacement, BR1.2)', async () => {
    const { facts } = await setupStorage();
    const created = await facts.createPerson({ ...personInput(), birthDate: '1980-03-15' });
    if (!created.ok) throw new Error('setup failed');
    const updated = await facts.updatePerson(created.value.id, personInput());
    if (!updated.ok) throw new Error('update failed');
    expect(updated.value.birthDate).toBeUndefined();
    const listed = await facts.listPeople();
    expect(listed[0]?.birthDate).toBeUndefined();
  });

  it('lists people in creation order', async () => {
    const { facts } = await setupStorage();
    await facts.createPerson(personInput('Test Mom'));
    await facts.createPerson(personInput('Test Dad'));
    const people = await facts.listPeople();
    expect(people.map((person) => person.nickname)).toEqual(['Test Mom', 'Test Dad']);
  });
});

describe('persistence: createPersonWithInitialFacts', () => {
  it('writes the person, PR period and open-ended attested coverage in one go', async () => {
    const { facts, events } = await setupStorage();
    const result = await facts.createPersonWithInitialFacts({
      person: personInput(),
      prStartDate: '2024-06-01',
      coverageFromTrackingStart: true,
    });
    if (!result.ok) throw new Error('create failed');
    const snapshot = await facts.getPersonSnapshot(result.value.id);
    expect(snapshot.ok && snapshot.value.statusPeriods).toEqual([
      expect.objectContaining({
        statusType: 'permanent-resident',
        startDate: '2024-06-01',
        endDate: null,
      }),
    ]);
    expect(snapshot.ok && snapshot.value.coveragePeriods).toEqual([
      expect.objectContaining({
        startDate: '2024-01-01',
        endDate: null,
        initialLocation: 'CA',
        completenessAttested: true,
      }),
    ]);
    expect(events).toHaveLength(1);
  });

  it('writes nothing when a later step of the transaction fails', async () => {
    const { facts, events, db } = await setupStorage();
    db.statusPeriods.hook('creating', () => {
      throw new Error('SIMULATED_WRITE_FAILURE');
    });
    await expect(
      facts.createPersonWithInitialFacts({
        person: personInput(),
        prStartDate: '2024-06-01',
        coverageFromTrackingStart: true,
      }),
    ).rejects.toBeInstanceOf(StorageFailure);
    expect(await db.people.count()).toBe(0);
    expect(await db.statusPeriods.count()).toBe(0);
    expect(await db.coveragePeriods.count()).toBe(0);
    expect(events).toEqual([]);
  });

  it('writes only the person when the optional facts are not given', async () => {
    const { facts, db } = await setupStorage();
    const result = await facts.createPersonWithInitialFacts({
      person: personInput(),
      coverageFromTrackingStart: false,
    });
    expect(result.ok).toBe(true);
    expect(await db.statusPeriods.count()).toBe(0);
    expect(await db.coveragePeriods.count()).toBe(0);
  });
});

describe('persistence: status and coverage periods', () => {
  it('edits and deletes the PR period and publishes status events', async () => {
    const { facts, events } = await setupStorage();
    const person = await facts.createPersonWithInitialFacts({
      person: personInput(),
      prStartDate: '2024-06-01',
      coverageFromTrackingStart: false,
    });
    if (!person.ok) throw new Error('setup failed');
    const before = await facts.getPersonSnapshot(person.value.id);
    const period = before.ok ? before.value.statusPeriods[0] : undefined;
    if (!period) throw new Error('missing period');
    const moved = await facts.saveStatusPeriod({ ...period, startDate: '2024-07-01' });
    expect(moved.ok && moved.value.startDate).toBe('2024-07-01');
    expect((await facts.deleteStatusPeriod(period.id)).ok).toBe(true);
    const after = await facts.getPersonSnapshot(person.value.id);
    expect(after.ok && after.value.statusPeriods).toEqual([]);
    expect(events.slice(1).map((event) => event.kind)).toEqual(['status', 'status']);
    const again = await facts.deleteStatusPeriod(period.id);
    expect(again.ok ? null : again.error.code).toBe('NOT_FOUND');
  });

  it('rejects periods for unknown people', async () => {
    const { facts } = await setupStorage();
    const result = await facts.saveStatusPeriod({
      profileId: crypto.randomUUID(),
      country: 'CA',
      statusType: 'permanent-resident',
      startDate: '2024-01-01',
      endDate: null,
    });
    expect(result.ok ? null : result.error.code).toBe('NOT_FOUND');
  });

  it('adds, edits, rejects reversed dates and deletes coverage periods', async () => {
    const { facts } = await setupStorage();
    const person = await facts.createPerson(personInput());
    if (!person.ok) throw new Error('setup failed');
    const base = {
      profileId: person.value.id,
      startDate: '2024-01-01',
      endDate: null,
      initialLocation: 'CA' as const,
      completenessAttested: false,
    };
    const saved = await facts.saveCoveragePeriod(base);
    if (!saved.ok) throw new Error('save failed');
    const attested = await facts.saveCoveragePeriod({ ...saved.value, completenessAttested: true });
    expect(attested.ok && attested.value.completenessAttested).toBe(true);
    const reversed = await facts.saveCoveragePeriod({ ...base, endDate: '2023-01-01' });
    expect(reversed.ok ? null : reversed.error.issues[0]?.code).toBe('END_BEFORE_START');
    expect((await facts.deleteCoveragePeriod(saved.value.id)).ok).toBe(true);
    const snapshot = await facts.getPersonSnapshot(person.value.id);
    expect(snapshot.ok && snapshot.value.coveragePeriods).toEqual([]);
  });
});

describe('persistence: trips', () => {
  async function withPerson() {
    const storage = await setupStorage();
    const person = await storage.facts.createPerson(personInput());
    if (!person.ok) throw new Error('setup failed');
    return { ...storage, person: person.value as PersonProfile };
  }

  it('saves a single-person trip and publishes a trip event after commit', async () => {
    const { facts, person, events } = await withPerson();
    const result = await facts.saveTrip(tripInput(person.id, '2025-07-01', '2025-07-15'));
    expect(result.ok && result.value.participations).toEqual([
      expect.objectContaining({
        profileId: person.id,
        departureDate: '2025-07-01',
        returnDate: '2025-07-15',
        ongoing: false,
      }),
    ]);
    expect(events.at(-1)).toMatchObject({ kind: 'trip', profileIds: [person.id] });
  });

  it('G18: rejects an overlapping trip, names the conflict and writes nothing', async () => {
    const { facts, person, db, events } = await withPerson();
    const first = await facts.saveTrip(tripInput(person.id, '2025-07-01', '2025-07-15'));
    if (!first.ok) throw new Error('setup failed');
    const eventCount = events.length;
    const second = await facts.saveTrip(tripInput(person.id, '2025-07-10', '2025-07-20'));
    expect(second.ok ? null : second.error).toEqual({
      code: 'TRIP_OVERLAP',
      issues: [
        { path: ['participants', 0], code: 'TRIP_OVERLAP', conflictingId: first.value.trip.id },
      ],
    });
    expect(await db.trips.count()).toBe(1);
    expect(events).toHaveLength(eventCount);
  });

  it('G19: allows returning and leaving again on the same day', async () => {
    const { facts, person } = await withPerson();
    await facts.saveTrip(tripInput(person.id, '2025-07-01', '2025-07-10'));
    const second = await facts.saveTrip(tripInput(person.id, '2025-07-10', '2025-07-20'));
    expect(second.ok).toBe(true);
  });

  it('editing a trip does not conflict with itself but does with others', async () => {
    const { facts, person, db } = await withPerson();
    const a = await facts.saveTrip(tripInput(person.id, '2025-07-01', '2025-07-10'));
    const b = await facts.saveTrip(tripInput(person.id, '2025-08-01', '2025-08-10'));
    if (!a.ok || !b.ok) throw new Error('setup failed');
    const self = await facts.applyTripChange({
      kind: 'update',
      tripId: a.value.trip.id,
      scope: 'this-person',
      profileId: person.id,
      basis: await basisOf(db, a.value.trip.id),
      dates: { departureDate: '2025-07-02', returnDate: '2025-07-12' },
    });
    expect(self.ok && self.value?.participations[0]?.returnDate).toBe('2025-07-12');
    const clash = await facts.applyTripChange({
      kind: 'update',
      tripId: a.value.trip.id,
      scope: 'this-person',
      profileId: person.id,
      basis: await basisOf(db, a.value.trip.id),
      dates: { departureDate: '2025-07-02', returnDate: '2025-08-05' },
    });
    expect(clash.ok ? null : clash.error.issues[0]?.conflictingId).toBe(b.value.trip.id);
  });

  it('deletes a trip together with its only participation', async () => {
    const { facts, person, db } = await withPerson();
    const trip = await facts.saveTrip(tripInput(person.id, '2025-07-01', '2025-07-10'));
    if (!trip.ok) throw new Error('setup failed');
    const deleted = await facts.applyTripChange({
      kind: 'delete',
      tripId: trip.value.trip.id,
      scope: 'this-person',
      profileId: person.id,
      basis: await basisOf(db, trip.value.trip.id),
    });
    expect(deleted).toEqual({ ok: true, value: null });
    expect(await db.trips.count()).toBe(0);
    expect(await db.tripParticipations.count()).toBe(0);
    const missing = await facts.applyTripChange({
      kind: 'delete',
      tripId: trip.value.trip.id,
      scope: 'this-person',
      profileId: person.id,
      basis: 'gone',
    });
    expect(missing.ok ? null : missing.error.code).toBe('NOT_FOUND');
  });

  it('lists only the selected person, newest departure first', async () => {
    const { facts, person } = await withPerson();
    const other = await facts.createPerson(personInput('Test Dad'));
    if (!other.ok) throw new Error('setup failed');
    await facts.saveTrip(tripInput(person.id, '2024-03-01', '2024-03-05'));
    await facts.saveTrip(tripInput(person.id, '2025-07-01', '2025-07-10'));
    await facts.saveTrip(tripInput(other.value.id, '2025-09-01', '2025-09-10'));
    const trips = await facts.listTrips({ profileId: person.id });
    expect(trips.map((item) => item.participations[0]?.departureDate)).toEqual([
      '2025-07-01',
      '2024-03-01',
    ]);
    expect(await facts.listTrips()).toHaveLength(3);
  });
});

describe('persistence: corrupt data', () => {
  it('throws CORRUPT_DATA when a stored record fails validation', async () => {
    const { facts, db } = await setupStorage();
    const person = await facts.createPerson(personInput());
    if (!person.ok) throw new Error('setup failed');
    await db.people.put({ ...person.value, trackingStartDate: 'not-a-date' });
    await expect(facts.getPersonSnapshot(person.value.id)).rejects.toMatchObject({
      reason: 'CORRUPT_DATA',
    });
    await expect(facts.listPeople()).rejects.toMatchObject({ reason: 'CORRUPT_DATA' });
  });
});
