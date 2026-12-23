import { describe, expect, it } from 'vitest';
import {
  CoveragePeriodSchema,
  LocalSettingsPatchSchema,
  LocalSettingsSchema,
  PersonProfileSchema,
  StorageFailure,
  TripParticipationSchema,
  countGraphemes,
  isStorageFailure,
  validateCoveragePeriodInput,
  validateCreatePersonWithInitialFactsInput,
  validatePersonInput,
  validateStatusPeriodInput,
  validateTripInput,
} from '../src';

const TODAY = '2026-12-22';
const PROFILE_ID = '6f1c1a8e-2b7d-4c4e-9a51-1d2f3e4a5b6c';
const HOUSEHOLD_ID = '0b7e9b2c-4f1d-4a8e-8c3b-2a1d0e9f8c7b';

function validPerson() {
  return { nickname: 'Test Mom', homeCountry: 'CA' as const, trackingStartDate: '2024-01-01' };
}

describe('contracts: person input', () => {
  it('accepts the minimal required fields and trims the nickname', () => {
    const result = validatePersonInput({ ...validPerson(), nickname: '  测试妈妈 ' }, TODAY);
    expect(result).toEqual({ ok: true, value: { ...validPerson(), nickname: '测试妈妈' } });
  });

  it('rejects an empty nickname and a future tracking start date with field codes', () => {
    const result = validatePersonInput(
      { ...validPerson(), nickname: '   ', trackingStartDate: '2026-12-23' },
      TODAY,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('VALIDATION_FAILED');
    expect(result.error.issues).toEqual([
      { path: ['nickname'], code: 'REQUIRED' },
      { path: ['trackingStartDate'], code: 'FUTURE_DATE' },
    ]);
  });

  it('counts the nickname limit in user-visible characters', () => {
    const fortyEmoji = '👨‍👩‍👧'.repeat(40);
    expect(countGraphemes(fortyEmoji)).toBe(40);
    expect(validatePersonInput({ ...validPerson(), nickname: fortyEmoji }, TODAY).ok).toBe(true);
    const tooLong = validatePersonInput({ ...validPerson(), nickname: 'a'.repeat(41) }, TODAY);
    expect(tooLong.ok ? null : tooLong.error.issues).toEqual([
      { path: ['nickname'], code: 'TOO_LONG' },
    ]);
  });

  it('reports missing and malformed fields without throwing', () => {
    const missing = validatePersonInput({ homeCountry: 'CA' }, TODAY);
    expect(missing.ok ? null : missing.error.issues).toEqual(
      expect.arrayContaining([
        { path: ['nickname'], code: 'REQUIRED' },
        { path: ['trackingStartDate'], code: 'REQUIRED' },
      ]),
    );
    const wrongCountry = validatePersonInput({ ...validPerson(), homeCountry: 'US' }, TODAY);
    expect(wrongCountry.ok ? null : wrongCountry.error.issues).toEqual([
      { path: ['homeCountry'], code: 'INVALID' },
    ]);
    const badDate = validatePersonInput(
      { ...validPerson(), trackingStartDate: '2025-02-29' },
      TODAY,
    );
    expect(badDate.ok ? null : badDate.error.issues).toEqual([
      { path: ['trackingStartDate'], code: 'INVALID_DATE' },
    ]);
  });
});

describe('contracts: onboarding input', () => {
  it('accepts an optional PR date and drops an empty one', () => {
    const withDate = validateCreatePersonWithInitialFactsInput(
      { person: validPerson(), prStartDate: '2024-06-01', coverageFromTrackingStart: true },
      TODAY,
    );
    expect(withDate.ok && withDate.value.prStartDate).toBe('2024-06-01');
    const empty = validateCreatePersonWithInitialFactsInput(
      { person: validPerson(), prStartDate: '', coverageFromTrackingStart: false },
      TODAY,
    );
    expect(empty.ok && 'prStartDate' in empty.value).toBe(false);
  });

  it('rejects a future PR date', () => {
    const result = validateCreatePersonWithInitialFactsInput(
      { person: validPerson(), prStartDate: '2027-01-01', coverageFromTrackingStart: false },
      TODAY,
    );
    expect(result.ok ? null : result.error.issues).toEqual([
      { path: ['prStartDate'], code: 'FUTURE_DATE' },
    ]);
  });
});

describe('contracts: period and trip inputs', () => {
  it('accepts an open-ended coverage period and rejects end before start', () => {
    const base = {
      profileId: PROFILE_ID,
      startDate: '2024-01-01',
      endDate: null,
      initialLocation: 'CA' as const,
      completenessAttested: true,
    };
    expect(validateCoveragePeriodInput(base, TODAY).ok).toBe(true);
    const reversed = validateCoveragePeriodInput({ ...base, endDate: '2023-12-31' }, TODAY);
    expect(reversed.ok ? null : reversed.error.issues).toEqual([
      { path: ['endDate'], code: 'END_BEFORE_START' },
    ]);
  });

  it('validates PR status periods', () => {
    const base = {
      profileId: PROFILE_ID,
      country: 'CA' as const,
      statusType: 'permanent-resident' as const,
      startDate: '2020-01-01',
      endDate: null,
    };
    expect(validateStatusPeriodInput(base, TODAY).ok).toBe(true);
    expect(validateStatusPeriodInput({ ...base, statusType: 'citizen' }, TODAY).ok).toBe(false);
    expect(validateStatusPeriodInput({ ...base, endDate: '2019-01-01' }, TODAY).ok).toBe(false);
  });

  it('rejects trips without participants or with reversed or future dates', () => {
    const participant = {
      profileId: PROFILE_ID,
      departureDate: '2025-07-01',
      returnDate: '2025-07-15',
    };
    expect(validateTripInput({ participants: [participant] }, TODAY).ok).toBe(true);
    const none = validateTripInput({ participants: [] }, TODAY);
    expect(none.ok ? null : none.error.code).toBe('PARTICIPANT_REQUIRED');
    // U3 起一次出行的参与人数没有上限，同一个人重复才被拒绝。
    const other = { ...participant, profileId: '0b7e9b2c-4f1d-4a8e-8c3b-2a1d0e9f8c7b' };
    expect(validateTripInput({ participants: [participant, other] }, TODAY).ok).toBe(true);
    const twice = validateTripInput({ participants: [participant, participant] }, TODAY);
    expect(twice.ok ? null : twice.error.issues).toEqual([
      { path: ['participants', 1, 'profileId'], code: 'DUPLICATE' },
    ]);
    const reversed = validateTripInput(
      { participants: [{ ...participant, returnDate: '2025-06-30' }] },
      TODAY,
    );
    expect(reversed.ok ? null : reversed.error.issues).toEqual([
      { path: ['participants', 0, 'returnDate'], code: 'RETURN_BEFORE_DEPARTURE' },
    ]);
    const future = validateTripInput(
      { participants: [{ ...participant, returnDate: '2026-12-23' }] },
      TODAY,
    );
    expect(future.ok ? null : future.error.issues[0]?.code).toBe('FUTURE_DATE');
  });
});

describe('contracts: entity schemas', () => {
  it('accepts stored records with optional later-unit fields omitted', () => {
    const profile = {
      id: PROFILE_ID,
      householdId: HOUSEHOLD_ID,
      nickname: 'Test Dad',
      homeCountry: 'CA',
      trackingStartDate: '2024-01-01',
      archived: false,
      createdAt: '2026-12-22T10:00:00.000Z',
      updatedAt: '2026-12-22T10:00:00.000Z',
    };
    expect(PersonProfileSchema.safeParse(profile).success).toBe(true);
    expect(
      PersonProfileSchema.safeParse({ ...profile, birthDate: '1990-05-05', notes: 'x' }).success,
    ).toBe(true);
    expect(
      CoveragePeriodSchema.safeParse({
        id: PROFILE_ID,
        profileId: PROFILE_ID,
        startDate: '2024-01-01',
        endDate: null,
        initialLocation: 'CA',
        completenessAttested: true,
      }).success,
    ).toBe(true);
  });

  it('rejects corrupt records', () => {
    expect(
      TripParticipationSchema.safeParse({
        id: 'not-a-uuid',
        tripId: PROFILE_ID,
        profileId: PROFILE_ID,
        departureDate: '2025-02-30',
        returnDate: null,
        ongoing: false,
      }).success,
    ).toBe(false);
    expect(
      LocalSettingsSchema.safeParse({
        id: 'local',
        language: 'fr-CA',
        theme: 'system',
        citizenshipSafetyMarginDays: 30,
        backupReminderEnabled: false,
        lastBackupAt: null,
        onboardingCompleted: false,
        schemaVersion: 1,
      }).success,
    ).toBe(false);
  });

  it('only lets settings patches change user-editable fields', () => {
    expect(LocalSettingsPatchSchema.safeParse({ language: 'zh-Hans' }).success).toBe(true);
    expect(LocalSettingsPatchSchema.safeParse({ schemaVersion: 9 }).success).toBe(false);
  });
});

describe('contracts: StorageFailure', () => {
  it('carries a reason code and can be recognised', () => {
    const failure = new StorageFailure('CORRUPT_DATA');
    expect(failure.reason).toBe('CORRUPT_DATA');
    expect(isStorageFailure(failure)).toBe(true);
    expect(isStorageFailure(new Error('x'))).toBe(false);
  });
});
