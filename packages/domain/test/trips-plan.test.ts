import { describe, expect, it } from 'vitest';
import {
  computeOriginalShared,
  computeTripBasis,
  findTripParticipantIssues,
  planTripChange,
  toTripChangePreview,
  tripIssuesErrorCode,
  validateTripInput,
  type Id,
  type TripChangePlan,
  type TripDateRange,
  type TripPlanContext,
  type TripUpdateAllParticipants,
  type TripUpdatePlan,
  type TripWithParticipations,
} from '../src';

/** 出行计划规则的测试：只用虚构人物，日期写死（T7、T10 至 T12、T25 至 T31）。 */

const TODAY = '2026-12-22';
const uid = (n: number): Id => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MOM = uid(1);
const DAD = uid(2);
const KID = uid(3);
const AUNT = uid(4);
const TRIP_ID = uid(100);
const OTHER_TRIP = uid(101);
const STAMP = '2026-01-01T00:00:00.000Z';

type Row = readonly [profileId: Id, departure: string, returned: string | null];

function makeTrip(
  rows: ReadonlyArray<Row>,
  trip: Partial<TripWithParticipations['trip']> = {},
): TripWithParticipations {
  return {
    trip: {
      id: TRIP_ID,
      purpose: 'Visit',
      destinations: ['CN'],
      notes: 'Test note',
      createdAt: STAMP,
      updatedAt: STAMP,
      ...trip,
    },
    participations: rows.map(([profileId, departureDate, returnDate], index) => ({
      id: uid(200 + index),
      tripId: TRIP_ID,
      profileId,
      departureDate,
      returnDate,
      ongoing: returnDate === null,
    })),
  };
}

function makeContext(overrides: Partial<TripPlanContext> = {}): TripPlanContext {
  return {
    today: TODAY,
    archivedProfileIds: new Set(),
    knownProfileIds: new Set([MOM, DAD, KID, AUNT]),
    otherParticipationsByProfile: new Map(),
    ...overrides,
  };
}

const range = (departureDate: string, returnDate: string | null): TripDateRange => ({
  departureDate,
  returnDate,
});

/** Mom 和 Dad 的日期等于共用日期，Kid 的日期曾被单独改过。 */
const SHARED_RANGE = range('2025-07-01', '2025-07-15');
const threePeople = () =>
  makeTrip([
    [MOM, '2025-07-01', '2025-07-15'],
    [DAD, '2025-07-01', '2025-07-15'],
    [KID, '2025-07-03', '2025-07-12'],
  ]);

function updateAll(
  existing: TripWithParticipations,
  extra: Partial<TripUpdateAllParticipants> = {},
): TripUpdateAllParticipants {
  return {
    kind: 'update',
    scope: 'all-participants',
    tripId: existing.trip.id,
    profileId: MOM,
    basis: computeTripBasis(existing),
    common: { purpose: 'Visit', destinations: ['CN'], notes: 'Test note' },
    participantIds: existing.participations.map((item) => item.profileId),
    originalShared: computeOriginalShared(existing.participations) ?? SHARED_RANGE,
    newShared: range('2025-07-01', '2025-07-20'),
    overrides: [],
    ...extra,
  };
}

function asUpdate(plan: TripChangePlan): TripUpdatePlan {
  if (plan.kind !== 'update') throw new Error('expected an update plan');
  return plan;
}

describe('computeOriginalShared（WF2 第 3 步，T28）', () => {
  it('取人数最多的日期组', () => {
    expect(computeOriginalShared(threePeople().participations)).toEqual(SHARED_RANGE);
  });

  it('人数并列时取离开日期最早的一组（四人分成两组）', () => {
    const rows = makeTrip([
      [MOM, '2025-07-05', '2025-07-10'],
      [DAD, '2025-07-05', '2025-07-10'],
      [KID, '2025-07-01', '2025-07-10'],
      [AUNT, '2025-07-01', '2025-07-10'],
    ]);
    expect(computeOriginalShared(rows.participations)).toEqual(range('2025-07-01', '2025-07-10'));
  });

  it('离开日期也相同时取返回日期较早的一组，进行中排在有返回日期之后', () => {
    const early = makeTrip([
      [MOM, '2025-07-01', '2025-07-20'],
      [DAD, '2025-07-01', '2025-07-10'],
    ]);
    expect(computeOriginalShared(early.participations)).toEqual(range('2025-07-01', '2025-07-10'));
    const ongoing = makeTrip([
      [MOM, '2025-07-01', null],
      [DAD, '2025-07-01', '2025-07-10'],
    ]);
    expect(computeOriginalShared(ongoing.participations)).toEqual(
      range('2025-07-01', '2025-07-10'),
    );
    // 顺序颠倒结果相同，进行中的一组排在后面。
    expect(computeOriginalShared([...ongoing.participations].reverse())).toEqual(
      range('2025-07-01', '2025-07-10'),
    );
  });

  it('进行中的日期组人数最多时返回进行中，没有参与记录时返回 null', () => {
    const rows = makeTrip([
      [MOM, '2025-07-01', null],
      [DAD, '2025-07-01', null],
      [KID, '2025-07-01', '2025-07-10'],
    ]);
    expect(computeOriginalShared(rows.participations)).toEqual(range('2025-07-01', null));
    expect(computeOriginalShared([])).toBeNull();
  });
});

describe('computeTripBasis（内容指纹）', () => {
  it('同样的内容得到同样的指纹，与参与记录的顺序无关', () => {
    const trip = threePeople();
    const reversed = { ...trip, participations: [...trip.participations].reverse() };
    expect(computeTripBasis(reversed)).toBe(computeTripBasis(trip));
  });

  it('更新时间、目的地、日期或进行中状态变化时指纹变化', () => {
    const base = computeTripBasis(threePeople());
    expect(
      computeTripBasis({
        ...threePeople(),
        trip: { ...threePeople().trip, updatedAt: '2026-02-01T00:00:00.000Z' },
      }),
    ).not.toBe(base);
    expect(computeTripBasis(makeTrip([[MOM, '2025-07-01', '2025-07-16']]))).not.toBe(
      computeTripBasis(makeTrip([[MOM, '2025-07-01', '2025-07-15']])),
    );
    expect(computeTripBasis(makeTrip([[MOM, '2025-07-01', null]]))).not.toBe(
      computeTripBasis(makeTrip([[MOM, '2025-07-01', '2025-07-15']])),
    );
    expect(
      computeTripBasis(makeTrip([[MOM, '2025-07-01', '2025-07-15']], { destinations: ['US'] })),
    ).not.toBe(computeTripBasis(makeTrip([[MOM, '2025-07-01', '2025-07-15']])));
  });

  it('目的和备注内容互换、文字里含引号和逗号时指纹不同', () => {
    const rows: Row[] = [[MOM, '2025-07-01', '2025-07-15']];
    const a = computeTripBasis(makeTrip(rows, { purpose: 'a', notes: 'b' }));
    const swapped = computeTripBasis(makeTrip(rows, { purpose: 'b', notes: 'a' }));
    expect(swapped).not.toBe(a);
    const quoted1 = computeTripBasis(makeTrip(rows, { purpose: 'x","y', notes: 'z' }));
    const quoted2 = computeTripBasis(makeTrip(rows, { purpose: 'x', notes: 'y","z' }));
    expect(quoted1).not.toBe(quoted2);
    const commas1 = computeTripBasis(makeTrip(rows, { purpose: 'a,b', notes: 'c' }));
    const commas2 = computeTripBasis(makeTrip(rows, { purpose: 'a', notes: 'b,c' }));
    expect(commas1).not.toBe(commas2);
  });

  it('没有目的地和目的地为空列表的指纹不同，结果是合法的 JSON 数组', () => {
    const rows: Row[] = [[MOM, '2025-07-01', '2025-07-15']];
    const none = computeTripBasis(makeTrip(rows, { destinations: undefined }));
    const empty = computeTripBasis(makeTrip(rows, { destinations: [] }));
    expect(none).not.toBe(empty);
    expect(Array.isArray(JSON.parse(none))).toBe(true);
  });
});

describe('planTripChange：所有同行人（WF2 第 3、4 步）', () => {
  it('共用日期改给日期与原共用日期相同的人，日期曾被单独改过的人保持不变（T11）', () => {
    const existing = threePeople();
    const plan = asUpdate(planTripChange(existing, updateAll(existing), makeContext()));
    expect(plan.issues).toEqual([]);
    expect(plan.changed).toEqual([
      { profileId: MOM, from: SHARED_RANGE, to: range('2025-07-01', '2025-07-20') },
      { profileId: DAD, from: SHARED_RANGE, to: range('2025-07-01', '2025-07-20') },
    ]);
    expect(plan.unchanged).toEqual([{ profileId: KID, reason: 'individually-set' }]);
    expect(plan.added).toEqual([]);
    expect(plan.removed).toEqual([]);
    expect(plan.commonChanged).toBe(false);
    expect(plan.nextParticipants).toEqual([
      { profileId: MOM, ...range('2025-07-01', '2025-07-20') },
      { profileId: DAD, ...range('2025-07-01', '2025-07-20') },
      { profileId: KID, ...range('2025-07-03', '2025-07-12') },
    ]);
  });

  it('单独日期优先，其次是共用日期，最后保持不变（T29）', () => {
    const existing = threePeople();
    const change = updateAll(existing, {
      overrides: [{ profileId: MOM, ...range('2025-07-02', '2025-07-18') }],
    });
    const plan = asUpdate(planTripChange(existing, change, makeContext()));
    expect(plan.issues).toEqual([]);
    expect(plan.changed.map((item) => [item.profileId, item.to])).toEqual([
      [MOM, range('2025-07-02', '2025-07-18')],
      [DAD, range('2025-07-01', '2025-07-20')],
    ]);
    expect(plan.unchanged).toEqual([{ profileId: KID, reason: 'individually-set' }]);
  });

  it('日期已经等于新日期，或单独日期等于现有日期的人列为 not-affected', () => {
    const existing = threePeople();
    const plan = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, {
          newShared: range('2025-07-03', '2025-07-12'),
          overrides: [{ profileId: DAD, ...SHARED_RANGE }],
        }),
        makeContext(),
      ),
    );
    expect(plan.changed.map((item) => item.profileId)).toEqual([MOM]);
    expect(plan.unchanged).toEqual([
      { profileId: DAD, reason: 'not-affected' },
      { profileId: KID, reason: 'not-affected' },
    ]);
  });

  it('共用日期没有变化时没有任何人被改动', () => {
    const existing = threePeople();
    const plan = asUpdate(
      planTripChange(existing, updateAll(existing, { newShared: SHARED_RANGE }), makeContext()),
    );
    expect(plan.changed).toEqual([]);
    expect(plan.unchanged.map((item) => item.reason)).toEqual([
      'not-affected',
      'not-affected',
      'individually-set',
    ]);
  });

  it('新勾上的人加一条参与记录，取消勾选的人被移除（T12）', () => {
    const existing = threePeople();
    const plan = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, { participantIds: [MOM, DAD, AUNT], newShared: SHARED_RANGE }),
        makeContext(),
      ),
    );
    expect(plan.issues).toEqual([]);
    expect(plan.added).toEqual([{ profileId: AUNT, ...SHARED_RANGE }]);
    expect(plan.removed).toEqual([{ profileId: KID }]);
    expect(plan.nextParticipants.map((item) => item.profileId)).toEqual([MOM, DAD, AUNT]);
  });

  it('单人出行加一个同行人，日期用新共用日期，也可以用他的单独日期（T30）', () => {
    const existing = makeTrip([[MOM, '2025-07-01', '2025-07-15']]);
    const base = updateAll(existing, {
      participantIds: [MOM, DAD],
      newShared: range('2025-07-01', '2025-07-15'),
    });
    const plan = asUpdate(planTripChange(existing, base, makeContext()));
    expect(plan.added).toEqual([{ profileId: DAD, ...range('2025-07-01', '2025-07-15') }]);
    expect(plan.changed).toEqual([]);
    const own = asUpdate(
      planTripChange(
        existing,
        { ...base, overrides: [{ profileId: DAD, ...range('2025-07-02', null) }] },
        makeContext(),
      ),
    );
    expect(own.added).toEqual([{ profileId: DAD, ...range('2025-07-02', null) }]);
  });

  it('共同内容有改动时 commonChanged 为真，空字符串和缺省等价，目的地顺序有意义', () => {
    const existing = threePeople();
    const commonChanged = (common: TripUpdateAllParticipants['common']) =>
      asUpdate(planTripChange(existing, updateAll(existing, { common }), makeContext()))
        .commonChanged;
    expect(commonChanged({ purpose: 'Visit', destinations: ['CN'], notes: 'Test note' })).toBe(
      false,
    );
    expect(commonChanged({ purpose: 'Trip', destinations: ['CN'], notes: 'Test note' })).toBe(true);
    expect(commonChanged({ purpose: 'Visit', destinations: ['CN'] })).toBe(true);
    expect(
      commonChanged({ purpose: 'Visit', destinations: ['CN', 'US'], notes: 'Test note' }),
    ).toBe(true);
    const bare = makeTrip([[MOM, '2025-07-01', '2025-07-15']], {
      purpose: undefined,
      destinations: undefined,
      notes: undefined,
    });
    const same = asUpdate(
      planTripChange(
        bare,
        updateAll(bare, { common: { purpose: '', destinations: [], notes: '' } }),
        makeContext(),
      ),
    );
    expect(same.commonChanged).toBe(false);
    expect(same.nextCommon).toEqual({ destinations: [] });
  });

  it('输入有错时整次不生效，并列出全部问题（T26、V3）', () => {
    const existing = threePeople();
    const plan = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, {
          participantIds: [],
          newShared: range('2025-07-10', '2025-07-01'),
          common: {
            purpose: 'x'.repeat(201),
            destinations: ['XX', 'CN', 'CN'],
            notes: 'n'.repeat(2001),
          },
        }),
        makeContext(),
      ),
    );
    expect(plan.changed).toEqual([]);
    expect(plan.issues).toEqual([
      { path: ['participantIds'], code: 'REQUIRED' },
      { path: ['newShared', 'returnDate'], code: 'RETURN_BEFORE_DEPARTURE' },
      { path: ['common', 'purpose'], code: 'TOO_LONG' },
      { path: ['common', 'notes'], code: 'TOO_LONG' },
      { path: ['common', 'destinations', 0], code: 'INVALID' },
      { path: ['common', 'destinations', 2], code: 'DUPLICATE' },
    ]);
    expect(tripIssuesErrorCode(plan.issues)).toBe('PARTICIPANT_REQUIRED');
  });

  it('同行人重复、单独日期指向不在名单里的人、日期晚于今天都被拒绝', () => {
    const existing = threePeople();
    const plan = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, {
          participantIds: [MOM, MOM],
          newShared: range('2025-07-01', '2026-12-23'),
          overrides: [{ profileId: AUNT, ...range('2025-07-01', '2025-07-02') }],
        }),
        makeContext(),
      ),
    );
    expect(plan.issues).toEqual([
      { path: ['participantIds', 1], code: 'DUPLICATE' },
      { path: ['newShared', 'returnDate'], code: 'FUTURE_DATE' },
      { path: ['overrides', 0, 'profileId'], code: 'INVALID' },
    ]);
    expect(tripIssuesErrorCode(plan.issues)).toBe('VALIDATION_FAILED');
  });

  it('发起操作的人不在这次出行里时返回 NOT_FOUND', () => {
    const existing = threePeople();
    const plan = planTripChange(existing, updateAll(existing, { profileId: AUNT }), makeContext());
    expect(plan.issues).toEqual([{ path: ['profileId'], code: 'NOT_FOUND' }]);
  });

  it('basis 与现有内容不一致时返回 STALE，不做任何计划', () => {
    const existing = threePeople();
    const stale = updateAll(existing, { basis: 'old' });
    const plan = asUpdate(planTripChange(existing, stale, makeContext()));
    expect(plan.issues).toEqual([{ path: ['trip'], code: 'STALE' }]);
    expect(plan.changed).toEqual([]);
    expect(plan.nextParticipants).toHaveLength(3);
    // 只改了备注（更新时间不变）也不同。
    const edited = { ...existing, trip: { ...existing.trip, notes: 'Changed elsewhere' } };
    const other = asUpdate(planTripChange(edited, updateAll(existing), makeContext()));
    expect(other.issues).toEqual([{ path: ['trip'], code: 'STALE' }]);
  });
});

describe('planTripChange：重叠和归档（V4、V5、V6）', () => {
  const otherTrip = (dep: string, ret: string | null) => ({
    tripId: OTHER_TRIP,
    departureDate: dep,
    returnDate: ret,
  });

  it('改动后与这个人另一条出行重叠时报冲突，并指出冲突的出行（T7）', () => {
    const existing = threePeople();
    const context = makeContext({
      otherParticipationsByProfile: new Map([[MOM, [otherTrip('2025-07-20', '2025-08-05')]]]),
    });
    const plan = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, { newShared: range('2025-07-01', '2025-07-25') }),
        context,
      ),
    );
    expect(plan.issues).toEqual([
      { path: ['participants', 0], code: 'TRIP_OVERLAP', conflictingId: OTHER_TRIP },
    ]);
    expect(tripIssuesErrorCode(plan.issues)).toBe('TRIP_OVERLAP');
    // 冲突不影响改动明细，预览仍然列出。
    expect(plan.changed).toHaveLength(2);
  });

  it('另一条出行是进行中的，把结束看作无限远（T25）', () => {
    const existing = makeTrip([[MOM, '2025-07-01', '2025-07-15']]);
    const context = makeContext({
      otherParticipationsByProfile: new Map([[MOM, [otherTrip('2025-09-01', null)]]]),
    });
    const later = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, { newShared: range('2025-10-01', '2025-10-05') }),
        context,
      ),
    );
    expect(later.issues.map((issue) => issue.code)).toEqual(['TRIP_OVERLAP']);
    const earlier = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, { newShared: range('2025-08-01', '2025-08-20') }),
        context,
      ),
    );
    expect(earlier.issues).toEqual([]);
  });

  it('自己这次出行的参与记录不算冲突；日期没有改动的人不重新检查', () => {
    const existing = threePeople();
    const context = makeContext({
      otherParticipationsByProfile: new Map([
        [KID, [{ tripId: TRIP_ID, departureDate: '2025-07-03', returnDate: '2025-07-12' }]],
        [MOM, [otherTrip('2025-07-05', '2025-07-10')]],
      ]),
    });
    // Mom 的日期没有变，即使数据里有重叠也不报；Kid 自己这次出行的记录被排除。
    const plan = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, {
          newShared: SHARED_RANGE,
          overrides: [{ profileId: KID, ...range('2025-07-04', '2025-07-12') }],
        }),
        context,
      ),
    );
    expect(plan.issues).toEqual([]);
    expect(plan.changed.map((item) => item.profileId)).toEqual([KID]);
  });

  it('只检查新加入的人是否已归档，已在出行里的已归档的人保持不变（T27）', () => {
    const existing = threePeople();
    const context = makeContext({ archivedProfileIds: new Set([KID, AUNT]) });
    const kept = asUpdate(planTripChange(existing, updateAll(existing), context));
    expect(kept.issues).toEqual([]);
    const added = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, { participantIds: [MOM, DAD, KID, AUNT] }),
        context,
      ),
    );
    expect(added.issues).toEqual([
      { path: ['participants', 3, 'profileId'], code: 'PERSON_ARCHIVED' },
    ]);
    expect(tripIssuesErrorCode(added.issues)).toBe('PERSON_ARCHIVED');
  });

  it('新加入的人不存在时返回 NOT_FOUND', () => {
    const existing = makeTrip([[MOM, '2025-07-01', '2025-07-15']]);
    const stranger = uid(99);
    const plan = asUpdate(
      planTripChange(
        existing,
        updateAll(existing, { participantIds: [MOM, stranger] }),
        makeContext(),
      ),
    );
    expect(plan.issues).toEqual([{ path: ['participants', 1, 'profileId'], code: 'NOT_FOUND' }]);
    expect(tripIssuesErrorCode(plan.issues)).toBe('NOT_FOUND');
  });
});

describe('planTripChange：只改这一个人', () => {
  const thisPerson = (existing: TripWithParticipations, dates: TripDateRange) =>
    ({
      kind: 'update',
      scope: 'this-person',
      tripId: existing.trip.id,
      profileId: DAD,
      basis: computeTripBasis(existing),
      dates,
    }) as const;

  it('只有这个人改动，其他同行人全部不受影响，共同内容和名单不变（T10、T31）', () => {
    const existing = threePeople();
    const plan = asUpdate(
      planTripChange(
        existing,
        thisPerson(existing, range('2025-07-01', '2025-07-18')),
        makeContext(),
      ),
    );
    expect(plan.issues).toEqual([]);
    expect(plan.changed).toEqual([
      { profileId: DAD, from: SHARED_RANGE, to: range('2025-07-01', '2025-07-18') },
    ]);
    expect(plan.unchanged).toEqual([
      { profileId: MOM, reason: 'not-affected' },
      { profileId: KID, reason: 'not-affected' },
    ]);
    expect(plan.added).toEqual([]);
    expect(plan.removed).toEqual([]);
    expect(plan.commonChanged).toBe(false);
    expect(plan.nextCommon).toEqual({ purpose: 'Visit', destinations: ['CN'], notes: 'Test note' });
    expect(plan.nextParticipants.map((item) => item.profileId)).toEqual([MOM, DAD, KID]);
  });

  it('改成进行中，日期没有变化时没有改动', () => {
    const existing = threePeople();
    const ongoing = asUpdate(
      planTripChange(existing, thisPerson(existing, range('2025-07-01', null)), makeContext()),
    );
    expect(ongoing.changed[0]?.to).toEqual(range('2025-07-01', null));
    const same = asUpdate(
      planTripChange(existing, thisPerson(existing, SHARED_RANGE), makeContext()),
    );
    expect(same.changed).toEqual([]);
    expect(same.unchanged).toHaveLength(3);
  });

  it('日期不合法、与另一条出行重叠、这个人不在出行里时分别被拒绝', () => {
    const existing = threePeople();
    const bad = asUpdate(
      planTripChange(
        existing,
        thisPerson(existing, range('2025-07-10', '2025-07-01')),
        makeContext(),
      ),
    );
    expect(bad.issues).toEqual([
      { path: ['dates', 'returnDate'], code: 'RETURN_BEFORE_DEPARTURE' },
    ]);
    const clash = asUpdate(
      planTripChange(
        existing,
        thisPerson(existing, range('2025-07-01', '2025-07-25')),
        makeContext({
          otherParticipationsByProfile: new Map([
            [DAD, [{ tripId: OTHER_TRIP, departureDate: '2025-07-20', returnDate: '2025-08-01' }]],
          ]),
        }),
      ),
    );
    expect(clash.issues).toEqual([
      { path: ['participants', 1], code: 'TRIP_OVERLAP', conflictingId: OTHER_TRIP },
    ]);
    const missing = planTripChange(
      existing,
      { ...thisPerson(existing, SHARED_RANGE), profileId: AUNT },
      makeContext(),
    );
    expect(missing.issues).toEqual([{ path: ['profileId'], code: 'NOT_FOUND' }]);
  });
});

describe('planTripChange：删除（WF3）', () => {
  const remove = (
    existing: TripWithParticipations,
    scope: 'this-person' | 'all-participants',
    profileId: Id = DAD,
    basis: string = computeTripBasis(existing),
  ) => ({ kind: 'delete', scope, tripId: existing.trip.id, profileId, basis }) as const;

  it('只删这一个人：其他人保留，出行不删除（T15）', () => {
    const existing = threePeople();
    expect(planTripChange(existing, remove(existing, 'this-person'), makeContext())).toEqual({
      kind: 'delete',
      removed: [{ profileId: DAD }],
      kept: [{ profileId: MOM }, { profileId: KID }],
      tripDeleted: false,
      issues: [],
    });
  });

  it('删除所有同行人：整条出行删除（T16）；删掉最后一个人时出行一并删除（T17）', () => {
    const existing = threePeople();
    const all = planTripChange(existing, remove(existing, 'all-participants'), makeContext());
    expect(all).toMatchObject({ tripDeleted: true, kept: [], issues: [] });
    expect(all.kind === 'delete' && all.removed).toHaveLength(3);
    const single = makeTrip([[MOM, '2025-07-01', '2025-07-15']]);
    const last = planTripChange(single, remove(single, 'this-person', MOM), makeContext());
    expect(last).toMatchObject({ tripDeleted: true, kept: [], removed: [{ profileId: MOM }] });
  });

  it('basis 过期返回 STALE，这个人不在出行里返回 NOT_FOUND', () => {
    const existing = threePeople();
    expect(
      planTripChange(existing, remove(existing, 'this-person', DAD, 'old'), makeContext()).issues,
    ).toEqual([{ path: ['trip'], code: 'STALE' }]);
    expect(
      planTripChange(existing, remove(existing, 'this-person', AUNT), makeContext()).issues,
    ).toEqual([{ path: ['profileId'], code: 'NOT_FOUND' }]);
  });
});

describe('toTripChangePreview 与 tripIssuesErrorCode', () => {
  it('没有问题时预览与计划一致，冲突放进 conflicts 并保留明细', () => {
    const existing = threePeople();
    const ok = toTripChangePreview(planTripChange(existing, updateAll(existing), makeContext()));
    expect(ok.ok && ok.value).toMatchObject({
      kind: 'update',
      conflicts: [],
      commonChanged: false,
    });
    const clashing = toTripChangePreview(
      planTripChange(
        existing,
        updateAll(existing),
        makeContext({
          otherParticipationsByProfile: new Map([
            [DAD, [{ tripId: OTHER_TRIP, departureDate: '2025-07-18', returnDate: '2025-07-30' }]],
          ]),
        }),
      ),
    );
    expect(clashing.ok && clashing.value.kind === 'update' && clashing.value.conflicts).toEqual([
      { path: ['participants', 1], code: 'TRIP_OVERLAP', conflictingId: OTHER_TRIP },
    ]);
  });

  it('删除的预览带 removed、kept 和 tripDeleted', () => {
    const existing = threePeople();
    const preview = toTripChangePreview(
      planTripChange(
        existing,
        {
          kind: 'delete',
          scope: 'this-person',
          tripId: TRIP_ID,
          profileId: MOM,
          basis: computeTripBasis(existing),
        },
        makeContext(),
      ),
    );
    expect(preview).toEqual({
      ok: true,
      value: {
        kind: 'delete',
        removed: [{ profileId: MOM }],
        kept: [{ profileId: DAD }, { profileId: KID }],
        tripDeleted: false,
      },
    });
  });

  it('STALE、输入错误和 NOT_FOUND 让预览整体失败，issues 与计划相同', () => {
    const existing = threePeople();
    const stale = toTripChangePreview(
      planTripChange(existing, updateAll(existing, { basis: 'old' }), makeContext()),
    );
    expect(stale).toEqual({
      ok: false,
      error: { code: 'VALIDATION_FAILED', issues: [{ path: ['trip'], code: 'STALE' }] },
    });
    const missing = toTripChangePreview(
      planTripChange(existing, updateAll(existing, { profileId: AUNT }), makeContext()),
    );
    expect(missing.ok ? null : missing.error.code).toBe('NOT_FOUND');
  });

  it('顶层错误代码取第一条问题；没有问题时是 VALIDATION_FAILED', () => {
    expect(tripIssuesErrorCode([])).toBe('VALIDATION_FAILED');
    expect(tripIssuesErrorCode([{ path: ['participants'], code: 'REQUIRED' }])).toBe(
      'PARTICIPANT_REQUIRED',
    );
    expect(
      tripIssuesErrorCode([
        { path: ['participants', 0], code: 'TRIP_OVERLAP' },
        { path: ['participants', 1, 'profileId'], code: 'PERSON_ARCHIVED' },
      ]),
    ).toBe('TRIP_OVERLAP');
  });
});

describe('findTripParticipantIssues 与保存校验（V1 至 V8，T26）', () => {
  const entry = (profileId: Id, index: number, dates: TripDateRange, isNew = true) => ({
    profileId,
    index,
    dates,
    isNew,
  });

  it('按名单顺序返回每个人的问题：不存在、已归档、重叠', () => {
    const context = makeContext({
      archivedProfileIds: new Set([KID]),
      otherParticipationsByProfile: new Map([
        [DAD, [{ tripId: OTHER_TRIP, departureDate: '2025-07-01', returnDate: '2025-07-10' }]],
      ]),
    });
    const issues = findTripParticipantIssues(
      [
        entry(MOM, 0, range('2025-07-02', '2025-07-05')),
        entry(DAD, 1, range('2025-07-05', '2025-07-15')),
        entry(KID, 2, range('2025-07-05', '2025-07-15')),
        entry(uid(98), 3, range('2025-07-05', '2025-07-15')),
      ],
      context,
      null,
    );
    expect(issues).toEqual([
      { path: ['participants', 1], code: 'TRIP_OVERLAP', conflictingId: OTHER_TRIP },
      { path: ['participants', 2, 'profileId'], code: 'PERSON_ARCHIVED' },
      { path: ['participants', 3, 'profileId'], code: 'NOT_FOUND' },
    ]);
  });

  it('当天回来又走不算重叠，进行中的出行与之后的出行重叠', () => {
    const context = makeContext({
      otherParticipationsByProfile: new Map([
        [MOM, [{ tripId: OTHER_TRIP, departureDate: '2025-07-01', returnDate: '2025-07-10' }]],
        [DAD, [{ tripId: OTHER_TRIP, departureDate: '2025-07-01', returnDate: null }]],
      ]),
    });
    expect(
      findTripParticipantIssues([entry(MOM, 0, range('2025-07-10', '2025-07-12'))], context, null),
    ).toEqual([]);
    expect(
      findTripParticipantIssues([entry(DAD, 0, range('2026-01-01', '2026-01-05'))], context, null),
    ).toHaveLength(1);
  });

  const participant = (profileId: Id, returnDate: string | null) => ({
    profileId,
    departureDate: '2025-07-01',
    returnDate,
  });

  it('多人和进行中的出行通过校验；返回日期为 null 表示进行中（T2、T6）', () => {
    const result = validateTripInput(
      { participants: [participant(MOM, '2025-07-10'), participant(DAD, null)] },
      TODAY,
    );
    expect(result.ok).toBe(true);
  });

  it('缺少返回日期是 REQUIRED，空字符串也是；离开日期晚于今天被拒绝', () => {
    const missing = validateTripInput(
      { participants: [{ profileId: MOM, departureDate: '2025-07-01' }] },
      TODAY,
    );
    expect(missing.ok ? null : missing.error.issues).toEqual([
      { path: ['participants', 0, 'returnDate'], code: 'REQUIRED' },
    ]);
    const empty = validateTripInput({ participants: [participant(MOM, '')] }, TODAY);
    expect(empty.ok ? null : empty.error.issues).toEqual([
      { path: ['participants', 0, 'returnDate'], code: 'REQUIRED' },
    ]);
    const future = validateTripInput(
      { participants: [{ profileId: MOM, departureDate: '2026-12-23', returnDate: null }] },
      TODAY,
    );
    expect(future.ok ? null : future.error.issues[0]?.code).toBe('FUTURE_DATE');
  });

  it('目的地无效或重复、目的和备注过长被拒绝，有效的国家代码通过（T26）', () => {
    const base = { participants: [participant(MOM, '2025-07-10')] };
    expect(
      validateTripInput({ ...base, destinations: ['CN', 'US'], purpose: '探亲' }, TODAY).ok,
    ).toBe(true);
    const bad = validateTripInput(
      {
        ...base,
        destinations: ['cn', 'Beijing', 'CN', 'CN'],
        purpose: 'p'.repeat(201),
        notes: 'n'.repeat(2001),
      },
      TODAY,
    );
    expect(bad.ok ? null : bad.error.issues).toEqual([
      { path: ['purpose'], code: 'TOO_LONG' },
      { path: ['notes'], code: 'TOO_LONG' },
      { path: ['destinations', 0], code: 'INVALID' },
      { path: ['destinations', 1], code: 'INVALID' },
      { path: ['destinations', 3], code: 'DUPLICATE' },
    ]);
    const exact = validateTripInput(
      { ...base, purpose: 'p'.repeat(200), notes: 'n'.repeat(2000) },
      TODAY,
    );
    expect(exact.ok).toBe(true);
  });
});
