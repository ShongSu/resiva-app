import { describe, expect, it } from 'vitest';
import {
  buildFamily,
  buildSnapshot,
  createSeededRandom,
  fixtureId,
  shiftIso,
} from '@resiva/test-fixtures';
import {
  DOMAIN_ERROR_CODES,
  PLANNER_SEARCH_YEARS,
  addDays,
  compareIsoDate,
  evaluateCitizenshipResidency,
  evaluatePrResidency,
  fromDayNumber,
  missingInfoForCell,
  normalizeDays,
  planScenario,
  sameDayYearsAfter,
  sameDayYearsBefore,
  toDayNumber,
  type ExclusionType,
  type PersonFactsSnapshot,
  type PlanScenarioInput,
  type PlannedParticipationInput,
  type RuleId,
} from '../src';
import { evaluateFast, plannerTestHooks, type SumFn } from '../src/engine/projection';
import { deepFreeze, snapshotWith } from './helpers';
import {
  CIT_RULE,
  KNOWN_THROUGH,
  PERSON_A_SPEC,
  PR_RULE,
  TODAY,
  contextOf,
  plannedFor,
  planInput,
  runPlan,
  slowColumn,
} from './plannerHelpers';

const RULES: ReadonlyArray<RuleId> = [PR_RULE, CIT_RULE];
const personA = buildSnapshot(PERSON_A_SPEC);

/** 快路径的一列（直接取上下文里的前缀和）。 */
function fastColumn(
  input: PlanScenarioInput,
  ruleId: RuleId,
  column: 'baseline' | 'plan',
  evaluationDate: string,
) {
  const context = contextOf(input);
  const sums: SumFn = column === 'baseline' ? context.baseline : context.plan;
  return evaluateFast(ruleId, context.ruleContext, sums, evaluationDate);
}

describe('normalizeDays and the day classifier', () => {
  const range = { from: '2026-06-28', to: '2026-07-04' };

  it('without planned it is identical to the U4 behaviour', () => {
    expect(normalizeDays(personA, range, [])).toEqual(normalizeDays(personA, range));
    expect(normalizeDays(personA, range).every((day) => day.state === 'in-canada')).toBe(true);
  });

  it('marks the planned full days as planned; departure and return days stay in Canada', () => {
    const days = normalizeDays(personA, range, [plannedFor(personA, '2026-07-01', '2026-07-03')]);
    expect(days.map((day) => [day.date, day.state])).toEqual([
      ['2026-06-28', 'in-canada'],
      ['2026-06-29', 'in-canada'],
      ['2026-06-30', 'in-canada'],
      ['2026-07-01', 'in-canada'],
      ['2026-07-02', 'planned'],
      ['2026-07-03', 'in-canada'],
      ['2026-07-04', 'in-canada'],
    ]);
  });

  it('ignores planned participations of other people', () => {
    const other = { ...plannedFor(personA, '2026-07-01', '2026-07-03'), profileId: fixtureId(999) };
    expect(normalizeDays(personA, range, [other])).toEqual(normalizeDays(personA, range));
  });

  it('keeps actual abroad days as abroad when a plan overlaps them', () => {
    const days = normalizeDays(personA, { from: '2021-06-01', to: '2021-06-03' }, [
      plannedFor(personA, '2021-05-31', '2021-06-04'),
    ]);
    expect(days.map((day) => day.state)).toEqual([
      'full-day-abroad',
      'full-day-abroad',
      'full-day-abroad',
    ]);
  });

  it('an unknown day inside a plan is planned, not unknown', () => {
    const empty = buildSnapshot({ pr: [{ start: '2018-01-01' }] });
    const days = normalizeDays(empty, { from: '2026-07-01', to: '2026-07-03' }, [
      plannedFor(empty, '2026-07-01', '2026-07-03'),
    ]);
    expect(days.map((day) => day.state)).toEqual(['unknown', 'planned', 'unknown']);
  });
});

describe('evaluate* options: projection and planned', () => {
  it('rejects a planned participation whose return is before its departure', () => {
    const result = evaluatePrResidency({
      snapshot: personA,
      evaluationDate: '2026-09-02',
      knownThrough: KNOWN_THROUGH,
      options: { planned: [plannedFor(personA, '2026-07-05', '2026-07-01')] },
    });
    expect(result.ok).toBe(false);
  });

  it('projection counts days after knownThrough as in Canada for the citizenship rule', () => {
    const result = evaluateCitizenshipResidency({
      snapshot: personA,
      evaluationDate: '2026-09-02',
      knownThrough: KNOWN_THROUGH,
      options: { projection: true },
    });
    expect(result.ok && result.value.counts?.unknownDays).toBe(0);
    expect(result.ok && result.value.explanation.assumptions).toContain('OUTSIDE_PLAN_IN_CANADA');
  });

  it('planned days in the past count as abroad even when the record says in Canada', () => {
    const base = evalPr('2026-06-01');
    const planned = evalPr('2026-06-01', [plannedFor(personA, '2026-03-01', '2026-03-10')]);
    expect((base.confirmedDays ?? 0) - (planned.confirmedDays ?? 0)).toBe(8);
  });

  it('exposes the new error code and assumption in the contract constants', () => {
    expect(DOMAIN_ERROR_CODES).toContain('LIMIT_REACHED');
    expect(PLANNER_SEARCH_YEARS).toBe(5);
  });

  function evalPr(evaluationDate: string, planned?: PlannedParticipationInput[]) {
    const result = evaluatePrResidency({
      snapshot: personA,
      evaluationDate,
      knownThrough: KNOWN_THROUGH,
      options: { projection: true, ...(planned ? { planned } : {}) },
    });
    if (!result.ok) throw new Error('unexpected');
    return { confirmedDays: result.value.counts?.confirmedDays };
  }
});

describe('planScenario input handling', () => {
  it('returns VALIDATION_FAILED instead of throwing for bad input', () => {
    const bad: Array<[string, PlanScenarioInput]> = [
      ['no evaluation dates', planInput(personA, [], [])],
      [
        'four evaluation dates',
        planInput(personA, [], ['2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04']),
      ],
      ['invalid date', planInput(personA, [], ['2026-02-30'])],
      [
        'return before departure',
        planInput(personA, [plannedFor(personA, '2026-07-05', '2026-07-01')], ['2026-09-02']),
      ],
    ];
    for (const [, input] of bad) {
      const result = planScenario(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('VALIDATION_FAILED');
    }
  });

  it('removes duplicate evaluation dates and keeps the given order', () => {
    const result = runPlan(planInput(personA, [], ['2027-01-05', '2026-09-02', '2027-01-05']));
    expect([...new Set(result.comparison.cells.map((item) => item.evaluationDate))]).toEqual([
      '2027-01-05',
      '2026-09-02',
    ]);
    expect(result.comparison.cells).toHaveLength(4);
  });

  it('ignores planned participations that belong to other people', () => {
    const other = { ...plannedFor(personA, '2026-07-01', '2026-09-01'), profileId: fixtureId(998) };
    const result = runPlan(planInput(personA, [other], ['2026-09-02']));
    expect(result.comparison.cells.every((item) => item.deltaDays === 0)).toBe(true);
    expect(result.comparison.warnings).toEqual([]);
  });

  it('reports a person with no PR period as cannot-calculate in both columns', () => {
    const none = buildSnapshot({ coverage: [{ start: '2018-01-01' }] });
    const result = runPlan(planInput(none, [], ['2026-09-02']));
    for (const item of result.comparison.cells) {
      expect(item.withoutTrip).toEqual({ status: 'cannot-calculate', counts: null });
      expect(item.deltaDays).toBeNull();
    }
    expect(result.earliestMet[0]).toMatchObject({
      found: false,
      reason: 'INCOMPLETE_INFO',
      missingInfo: [{ code: 'PR_START_DATE_MISSING' }],
    });
  });

  it('an evaluation date before the PR start is not-applicable with zero days', () => {
    const late = buildSnapshot({
      pr: [{ start: '2027-01-01' }],
      coverage: [{ start: '2027-01-01' }],
    });
    const result = runPlan(planInput(late, [], ['2026-09-02']));
    expect(result.comparison.cells[0]?.withoutTrip).toEqual({
      status: 'not-applicable',
      counts: { confirmedDays: 0, unknownDays: 0, targetDays: 730 },
    });
    expect(result.comparison.cells[0]?.deltaDays).toBe(0);
  });

  it('latest return date: evaluation date at or before the departure is not applicable', () => {
    const result = runPlan(planInput(personA, [planA()], ['2026-07-01']));
    expect(result.latestReturn[0]).toMatchObject({
      found: false,
      reason: 'NOT_APPLICABLE',
      cause: 'EVALUATION_BEFORE_DEPARTURE',
    });
  });

  it('latest return date: undecidable evaluation date is INCOMPLETE_INFO, not unreachable', () => {
    const lost = buildSnapshot({
      pr: [{ start: '2020-01-01' }],
      coverage: [{ start: '2020-01-01', end: '2020-02-01' }],
    });
    const result = runPlan(
      planInput(lost, [plannedFor(lost, '2026-06-10', '2026-06-11')], ['2027-01-01'], 1),
    );
    // 只有 33 天确认，其余未知：需要确认，不是"无法达标"。
    expect(result.latestReturn[0]).toMatchObject({
      found: false,
      reason: 'INCOMPLETE_INFO',
      blockingDate: '2027-01-01',
    });
  });

  it('latest return date: unreachable even with a same-day return', () => {
    const away = buildSnapshot({
      pr: [{ start: '2018-01-01' }],
      coverage: [{ start: '2018-01-01' }],
      trips: [['2021-01-01', '2024-12-01']],
    });
    const result = runPlan(
      planInput(away, [plannedFor(away, '2026-07-01', '2026-07-05')], ['2026-09-02'], 1),
    );
    expect(result.latestReturn[0]).toEqual({
      ruleId: PR_RULE,
      found: false,
      reason: 'NOT_REACHABLE_WITHIN_5_YEARS',
    });
  });

  it('missingInfoForCell gives the gaps of one cell on demand', () => {
    const partial = buildSnapshot({
      pr: [{ start: '2018-01-01' }],
      coverage: [{ start: '2018-01-01', end: '2022-12-31' }],
    });
    const context = contextOf(planInput(partial, [], ['2026-09-02']));
    const info = missingInfoForCell(context, PR_RULE, 'baseline', '2026-09-02');
    expect(info.map((item) => item.code)).toEqual(['COVERAGE_GAP']);
  });

  function planA() {
    return plannedFor(personA, '2026-07-01', '2026-09-01');
  }
});

describe('fast path vs the slow reference (full rule functions)', () => {
  const fixtures: Array<[string, PersonFactsSnapshot]> = [
    ['person A', personA],
    ['no PR period', buildSnapshot({ coverage: [{ start: '2018-01-01' }] })],
    [
      'evaluation not after PR start',
      buildSnapshot({ pr: [{ start: '2026-08-01' }], coverage: [{ start: '2026-08-01' }] }),
    ],
    [
      'first five years',
      buildSnapshot({ pr: [{ start: '2025-03-01' }], coverage: [{ start: '2025-03-01' }] }),
    ],
    [
      'citizenship pre-PR cap and a status gap',
      snapshotWith(
        { pr: [{ start: '2024-01-01' }], coverage: [{ start: '2019-01-01' }] },
        { statuses: [{ type: 'temporary-worker', start: '2019-01-01', end: '2022-12-31' }] },
      ),
    ],
    [
      'exclusion period of type other',
      snapshotWith(
        { pr: [{ start: '2019-01-01' }], coverage: [{ start: '2019-01-01' }] },
        { exclusions: [{ type: 'other', start: '2024-01-01', end: '2024-03-01' }] },
      ),
    ],
    [
      'incarceration exclusion',
      snapshotWith(
        { pr: [{ start: '2019-01-01' }], coverage: [{ start: '2019-01-01' }] },
        { exclusions: [{ type: 'incarceration', start: '2024-01-01', end: '2024-03-01' }] },
      ),
    ],
    [
      'ongoing actual trip',
      buildSnapshot({
        pr: [{ start: '2019-01-01' }],
        coverage: [{ start: '2019-01-01' }],
        trips: [['2026-03-01', null]],
      }),
    ],
    [
      'coverage gap',
      buildSnapshot({
        pr: [{ start: '2019-01-01' }],
        coverage: [{ start: '2019-01-01', end: '2023-12-31' }, { start: '2025-01-01' }],
      }),
    ],
  ];
  const dates = [
    '2026-06-01',
    '2026-06-02',
    '2026-09-02',
    '2027-09-02',
    '2029-06-01',
    '2031-06-01',
  ];

  for (const [name, snapshot] of fixtures) {
    it(`matches on every rule, date and column: ${name}`, () => {
      const planned = [plannedFor(snapshot, '2026-07-01', '2026-09-01')];
      const input = planInput(snapshot, planned, dates.slice(0, 3));
      const input2 = planInput(snapshot, planned, dates.slice(3));
      for (const request of [input, input2]) {
        for (const ruleId of RULES) {
          for (const date of request.evaluationDates) {
            expect(fastColumn(request, ruleId, 'baseline', date)).toEqual(
              slowColumn(ruleId, snapshot, date),
            );
            expect(fastColumn(request, ruleId, 'plan', date)).toEqual(
              slowColumn(ruleId, snapshot, date, planned),
            );
          }
        }
      }
    });
  }

  it('matches on 200 random small cases with a fixed seed', () => {
    const random = createSeededRandom(20261222);
    const int = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
    const exclusionTypes: ExclusionType[] = ['incarceration', 'parole', 'probation', 'other'];
    let compared = 0;
    const seenStatuses = new Set<string>();
    for (let caseIndex = 0; caseIndex < 200; caseIndex += 1) {
      const hasPr = random() > 0.1;
      const prStart = shiftIso('2018-01-01', int(0, 3100));
      const trips: Array<readonly [string, string | null]> = [];
      for (let k = int(0, 4); k > 0; k -= 1) {
        const departure = shiftIso('2016-01-01', int(0, 3800));
        trips.push([departure, shiftIso(departure, int(1, 300))]);
      }
      if (random() < 0.12) trips.push([shiftIso('2026-01-01', int(0, 140)), null]);
      const coverage: Array<{ start: string; end?: string | null }> = [];
      const coverageStart = shiftIso(prStart, -int(0, 800));
      if (random() < 0.5) {
        coverage.push({ start: coverageStart });
      } else {
        const end = shiftIso(coverageStart, int(100, 1500));
        coverage.push({ start: coverageStart, end });
        if (random() < 0.5) coverage.push({ start: shiftIso(end, int(5, 400)) });
      }
      const snapshot = snapshotWith(
        { ...(hasPr ? { pr: [{ start: prStart }] } : {}), coverage, trips },
        {
          statuses:
            random() < 0.5
              ? [
                  {
                    type: 'temporary-worker',
                    start: shiftIso(prStart, -int(100, 1200)),
                    end: shiftIso(prStart, -1),
                  },
                ]
              : [],
          exclusions:
            random() < 0.35
              ? [
                  {
                    type: exclusionTypes[int(0, 3)] as ExclusionType,
                    start: shiftIso('2021-01-01', int(0, 1800)),
                    end: shiftIso('2021-01-01', int(1801, 2200)),
                  },
                ]
              : [],
        },
      );
      const planned: PlannedParticipationInput[] = [];
      for (let k = int(0, 2); k > 0; k -= 1) {
        const departure = shiftIso('2026-04-01', int(0, 1600));
        planned.push(plannedFor(snapshot, departure, shiftIso(departure, int(0, 200))));
      }
      const evaluationDates = Array.from({ length: int(1, 3) }, () =>
        shiftIso(TODAY, int(0, 1825)),
      );
      const request = planInput(snapshot, planned, evaluationDates);
      for (const ruleId of RULES) {
        for (const date of new Set(evaluationDates)) {
          const base = [
            fastColumn(request, ruleId, 'baseline', date),
            slowColumn(ruleId, snapshot, date),
          ];
          const plan = [
            fastColumn(request, ruleId, 'plan', date),
            slowColumn(ruleId, snapshot, date, planned),
          ];
          if (JSON.stringify(base[0]) !== JSON.stringify(base[1])) {
            throw new Error(
              `seed case ${caseIndex} baseline ${ruleId} ${date}: ${JSON.stringify(base)}`,
            );
          }
          if (JSON.stringify(plan[0]) !== JSON.stringify(plan[1])) {
            throw new Error(
              `seed case ${caseIndex} plan ${ruleId} ${date}: ${JSON.stringify(plan)}`,
            );
          }
          seenStatuses.add(`${ruleId}:${(plan[0] as { status: string }).status}`);
          compared += 1;
        }
      }
    }
    expect(compared).toBeGreaterThan(400);
    // 随机数据要覆盖多种状态，否则对照没有意义。
    expect(seenStatuses.size).toBeGreaterThanOrEqual(8);
    // 覆盖率插桩下本机约 2.2 秒，CI 的机器更慢，默认 5 秒会超时；与 U6 的规模测试一样单独放宽。
  }, 30_000);
});

describe('searches vs a day-by-day reference', () => {
  const search: Array<[string, PersonFactsSnapshot]> = [
    ['person A', personA],
    [
      'first five years',
      buildSnapshot({ pr: [{ start: '2025-03-01' }], coverage: [{ start: '2025-03-01' }] }),
    ],
    [
      'coverage gap',
      buildSnapshot({
        pr: [{ start: '2019-01-01' }],
        coverage: [{ start: '2019-01-01', end: '2023-12-31' }, { start: '2025-01-01' }],
      }),
    ],
  ];

  for (const [name, snapshot] of search) {
    it(`earliest met date equals the first day the slow path stops: ${name}`, () => {
      const planned = [plannedFor(snapshot, '2026-07-01', '2026-12-31')];
      const result = runPlan(planInput(snapshot, planned, ['2027-01-01']));
      result.earliestMet.forEach((outcome, index) => {
        const ruleId = RULES[index] as RuleId;
        const last = toDayNumber(sameDayYearsAfter(TODAY, 5));
        let expected: { date: string; kind: 'met' | 'undecidable' } | null = null;
        for (let day = toDayNumber(addDays(TODAY, 1)); day <= last; day += 1) {
          const date = fromDayNumber(day);
          const { status } = slowColumn(ruleId, snapshot, date, planned);
          if (status === 'met' || status === 'met-with-unconfirmed') {
            expected = { date, kind: 'met' };
            break;
          }
          if (status === 'needs-review' || status === 'cannot-calculate') {
            expected = { date, kind: 'undecidable' };
            break;
          }
        }
        if (expected === null) {
          expect(outcome).toMatchObject({ found: false, reason: 'NOT_REACHABLE_WITHIN_5_YEARS' });
        } else if (expected.kind === 'met') {
          expect(outcome).toMatchObject({ found: true, date: expected.date });
        } else {
          expect(outcome).toMatchObject({ found: false, blockingDate: expected.date });
        }
      });
    });

    it(`latest return date equals the largest accepted return date: ${name}`, () => {
      const departure = '2026-07-01';
      const evaluationDate = '2028-01-01';
      const result = runPlan(
        planInput(snapshot, [plannedFor(snapshot, departure, '2026-07-02')], [evaluationDate]),
      );
      result.latestReturn.forEach((outcome, index) => {
        const ruleId = RULES[index] as RuleId;
        const accepted = ['met', 'met-with-unconfirmed', 'first-five-years-achievable'];
        let best: string | null = null;
        let blocked = false;
        for (let day = toDayNumber(departure); day <= toDayNumber(evaluationDate) - 1; day += 1) {
          const status = slowColumn(ruleId, snapshot, evaluationDate, [
            plannedFor(snapshot, departure, fromDayNumber(day)),
          ]).status;
          if (accepted.includes(status)) best = fromDayNumber(day);
          else if (
            day === toDayNumber(departure) &&
            (status === 'needs-review' || status === 'cannot-calculate')
          )
            blocked = true;
        }
        if (blocked) {
          expect(outcome).toMatchObject({ found: false, reason: 'INCOMPLETE_INFO' });
        } else if (best === null) {
          expect(outcome).toMatchObject({ found: false });
        } else {
          expect(outcome).toMatchObject({ found: true, date: best });
        }
      });
    });
  }
});

describe('classification count (NFR6.19)', () => {
  it('classifies each day once per person; the search length does not change the count', () => {
    plannerTestHooks.reset();
    runPlan(
      planInput(
        personA,
        [plannedFor(personA, '2026-07-01', '2026-09-01')],
        ['2026-09-02', '2027-09-02', '2031-06-01'],
      ),
    );
    const classified = plannerTestHooks.classifiedDays;
    const from = toDayNumber(sameDayYearsBefore('2026-06-02', 5)) - 3;
    const to = toDayNumber('2031-06-01') - 1;
    const rangeDays = to - from + 1;
    expect(classified).toBeGreaterThan(0);
    expect(classified).toBeLessThanOrEqual(2 * rangeDays);
    // 同一范围、不同的搜索结果：计数相同。
    plannerTestHooks.reset();
    runPlan(
      planInput(
        buildSnapshot({ pr: [{ start: '2026-05-01' }], coverage: [{ start: '2026-05-01' }] }),
        [],
        ['2031-06-01'],
      ),
    );
    expect(plannerTestHooks.classifiedDays).toBe(classified);
  });

  it('the cost does not grow with the number of selected plans', () => {
    plannerTestHooks.reset();
    runPlan(planInput(personA, [], ['2026-09-02']));
    const none = plannerTestHooks.classifiedDays;
    plannerTestHooks.reset();
    const many = Array.from({ length: 10 }, (_, k) =>
      plannedFor(personA, shiftIso('2026-07-01', k * 40), shiftIso('2026-07-10', k * 40)),
    );
    runPlan(planInput(personA, many, ['2026-09-02']));
    expect(plannerTestHooks.classifiedDays).toBe(none);
  });
});

describe('determinism and purity', () => {
  it('shuffling the planned participations and freezing the input gives identical results', () => {
    const plans = [
      plannedFor(personA, '2026-07-01', '2026-07-20'),
      plannedFor(personA, '2026-09-01', '2026-09-25'),
      plannedFor(personA, '2026-08-10', '2026-08-30'),
    ];
    const first = runPlan(deepFreeze(planInput(personA, plans, ['2026-10-02', '2027-03-01'])));
    const second = runPlan(
      deepFreeze(
        planInput(personA, [plans[2]!, plans[0]!, plans[1]!], ['2026-10-02', '2027-03-01']),
      ),
    );
    expect(second).toEqual(first);
    expect(runPlan(planInput(personA, plans, ['2026-10-02', '2027-03-01']))).toEqual(first);
  });

  it('does not touch the snapshot it was given', () => {
    const copy = structuredClone(personA);
    runPlan(planInput(personA, [plannedFor(personA, '2026-07-01', '2026-09-01')], ['2026-09-02']));
    expect(personA).toEqual(copy);
  });

  it('results contain no forbidden verdict fields', () => {
    const text = JSON.stringify(runPlan(planInput(personA, [], ['2026-09-02'])));
    expect(text).not.toMatch(/isEligible|eligible|qualified/);
  });

  it('comparison cells come in date order, PR before citizenship', () => {
    const result = runPlan(planInput(personA, [], ['2026-09-02', '2027-09-02']));
    expect(result.comparison.cells.map((item) => [item.evaluationDate, item.ruleId])).toEqual([
      ['2026-09-02', PR_RULE],
      ['2026-09-02', CIT_RULE],
      ['2027-09-02', PR_RULE],
      ['2027-09-02', CIT_RULE],
    ]);
    expect(compareIsoDate('2026-09-02', '2027-09-02')).toBeLessThan(0);
  });
});

describe('scale: 20 people', () => {
  it('computes every person in a coarse time budget (3 s, unthrottled)', () => {
    const family = buildFamily(20);
    const started = performance.now();
    for (const snapshot of family.snapshots) {
      const planned = [
        plannedFor(snapshot, '2026-07-01', '2026-07-20'),
        plannedFor(snapshot, '2026-12-20', '2027-01-10'),
      ];
      const result = planScenario({
        snapshot,
        planned,
        knownThrough: KNOWN_THROUGH,
        evaluationDates: ['2026-08-01', '2027-02-01', '2028-02-01'],
        selectedPlanCount: 2,
      });
      expect(result.ok).toBe(true);
    }
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
