import { describe, expect, it } from 'vitest';
import type { PlannedTripWithParticipations, TripListItem } from '@resiva/domain';
import { evaluationDateErrors, validEvaluationDates } from './EvaluationDatesField';
import {
  defaultEvaluation,
  evaluationLimit,
  overlapFlags,
  plannedRange,
  sortPlanned,
} from './plannedHelpers';

/** 计划标签用的纯函数。今天写死为 2026-06-01，人物都是虚构的。 */
const TODAY = '2026-06-01';

function plan(
  id: string,
  rows: ReadonlyArray<readonly [profileId: string, from: string, to: string]>,
  extra: { status?: 'planned' | 'converted'; createdAt?: string } = {},
): PlannedTripWithParticipations {
  return {
    plannedTrip: {
      id,
      scenarioId: 'scenario',
      status: extra.status ?? 'planned',
      createdAt: extra.createdAt ?? '2026-05-01T10:00:00.000Z',
      updatedAt: '2026-05-01T10:00:00.000Z',
    },
    participations: rows.map(([profileId, from, to], index) => ({
      id: `${id}-p${index}`,
      plannedTripId: id,
      scenarioId: 'scenario',
      profileId,
      plannedDepartureDate: from,
      plannedReturnDate: to,
    })),
  } as unknown as PlannedTripWithParticipations;
}

function actualTrip(profileId: string, departureDate: string, returnDate: string): TripListItem {
  return {
    trip: { id: `actual-${departureDate}` },
    participations: [{ profileId, departureDate, returnDate }],
    matchedParticipationIds: [],
  } as unknown as TripListItem;
}

describe('plannedRange', () => {
  it('uses the person’s own dates when they are on the plan, otherwise the widest range', () => {
    const shared = plan('a', [
      ['mom', '2026-07-01', '2026-07-10'],
      ['dad', '2026-07-03', '2026-07-20'],
    ]);
    expect(plannedRange(shared, 'dad')).toEqual({ from: '2026-07-03', to: '2026-07-20' });
    expect(plannedRange(shared, 'mom')).toEqual({ from: '2026-07-01', to: '2026-07-10' });
    expect(plannedRange(shared, 'kid')).toEqual({ from: '2026-07-01', to: '2026-07-20' });
    expect(plannedRange(shared)).toEqual({ from: '2026-07-01', to: '2026-07-20' });
  });
});

describe('sortPlanned', () => {
  it('puts the latest departure first, then the older creation time, then the id', () => {
    const early = plan('c', [['mom', '2026-07-01', '2026-07-02']]);
    const late = plan('b', [['mom', '2026-09-01', '2026-09-02']]);
    const sameDayOlder = plan('z', [['mom', '2026-07-01', '2026-07-02']], {
      createdAt: '2026-04-01T10:00:00.000Z',
    });
    const sameDaySameTimeLowerId = plan('a', [['mom', '2026-07-01', '2026-07-02']]);
    const sorted = sortPlanned([early, late, sameDayOlder, sameDaySameTimeLowerId], 'mom');
    expect(sorted.map((item) => item.plannedTrip.id)).toEqual(['b', 'z', 'a', 'c']);
  });
});

describe('overlapFlags', () => {
  it('flags overlap with another open plan and with an actual trip for the same person only', () => {
    const one = plan('one', [['mom', '2026-07-01', '2026-07-10']]);
    const two = plan('two', [['mom', '2026-07-05', '2026-07-15']]);
    const other = plan('other', [['dad', '2026-07-01', '2026-07-10']]);
    const converted = plan('done', [['mom', '2026-07-01', '2026-07-10']], { status: 'converted' });
    const flags = overlapFlags(
      [one, two, other, converted],
      [
        actualTrip('mom', '2026-07-12', '2026-07-14'),
        actualTrip('kid', '2026-07-01', '2026-07-10'),
      ],
    );
    expect(flags.get('one')).toEqual({ plan: true, actual: false });
    expect(flags.get('two')).toEqual({ plan: true, actual: true });
    expect(flags.get('other')).toEqual({ plan: false, actual: false });
    // 已转换的计划不参与提醒。
    expect(flags.has('done')).toBe(false);
  });
});

describe('defaultEvaluation (R5)', () => {
  it('is the day after the latest return for a plan in the future', () => {
    const selected = [plan('a', [['mom', '2026-07-01', '2026-07-10']])];
    expect(defaultEvaluation(selected, TODAY)).toEqual({ date: '2026-07-11', pastPlan: false });
  });

  it('uses the latest return of several plans', () => {
    const selected = [
      plan('a', [['mom', '2026-07-01', '2026-07-10']]),
      plan('b', [['mom', '2026-09-01', '2026-09-05']]),
    ];
    expect(defaultEvaluation(selected, TODAY).date).toBe('2026-09-06');
  });

  it('uses today and says so when every selected plan has already ended', () => {
    const selected = [plan('a', [['mom', '2026-04-01', '2026-04-10']])];
    expect(defaultEvaluation(selected, TODAY)).toEqual({ date: TODAY, pastPlan: true });
  });

  it('uses today for a plan that ends today, and caps the date at five years ahead', () => {
    expect(defaultEvaluation([plan('a', [['mom', '2026-05-20', TODAY]])], TODAY)).toEqual({
      date: '2026-06-02',
      pastPlan: false,
    });
    const far = [plan('a', [['mom', '2031-05-01', '2031-06-01']])];
    expect(defaultEvaluation(far, TODAY).date).toBe(evaluationLimit(TODAY));
    expect(defaultEvaluation([], TODAY)).toEqual({ date: TODAY, pastPlan: false });
  });
});

describe('evaluation dates', () => {
  const messages = { range: 'out of range', duplicate: 'duplicate' };

  it('accepts dates from today to five years ahead and rejects the rest', () => {
    expect(evaluationLimit(TODAY)).toBe('2031-06-01');
    expect(
      validEvaluationDates(['2026-05-31', TODAY, '2031-06-01', '2031-06-02', 'nonsense'], TODAY),
    ).toEqual([TODAY, '2031-06-01']);
  });

  it('keeps the first of a repeated date and names the later one as a duplicate', () => {
    expect(validEvaluationDates(['2026-07-01', '2026-07-01', '2026-08-01'], TODAY)).toEqual([
      '2026-07-01',
      '2026-08-01',
    ]);
    expect(
      evaluationDateErrors(['2026-07-01', '2026-07-01', '2026-05-01', '2026-0'], TODAY, messages),
    ).toEqual([undefined, 'duplicate', 'out of range', undefined]);
  });
});
