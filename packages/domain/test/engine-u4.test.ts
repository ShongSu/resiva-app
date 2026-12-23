/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { generateScaleFixture } from '@resiva/test-fixtures';
import {
  CITIZENSHIP_RULE_ID,
  FORBIDDEN_RESULT_FIELDS,
  LocalSettingsPatchSchema,
  LocalSettingsSchema,
  PR_RULE_ID,
  decide,
  evaluateCitizenshipResidency,
  evaluatePrResidency,
  isOfficialUrl,
  listRuleDefinitions,
  scanWindow,
  sourceRefs,
} from '../src';
import { evalCit, evalPr, snapshotWith } from './helpers';

function readRepoFile(relative: string): string {
  return readFileSync(fileURLToPath(new URL(`../../../${relative}`, import.meta.url)), 'utf8');
}

describe('rule definitions and official links (NFR2.14)', () => {
  it('lists both rules with versions, sources, review date and a pending boundary status', () => {
    const rules = listRuleDefinitions();
    expect(rules.map((rule) => [rule.ruleId, rule.version, rule.boundaryStatus])).toEqual([
      ['CA_PR_RESIDENCY', '0.2.0', 'pending'],
      ['CA_CITIZENSHIP_PRESENCE', '0.1.0', 'pending'],
    ]);
    for (const rule of rules) {
      expect(rule.sourceLinks.length).toBeGreaterThan(0);
      expect(rule.reviewedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('returns copies, so callers cannot change the bundled definitions', () => {
    const first = listRuleDefinitions();
    (first[0]!.sourceLinks as string[]).push('https://evil.example');
    expect(listRuleDefinitions()[0]!.sourceLinks).not.toContain('https://evil.example');
  });

  it('every bundled link, including the PR guidance link, is an official URL', () => {
    for (const rule of listRuleDefinitions()) {
      for (const link of rule.sourceLinks) expect(isOfficialUrl(link)).toBe(true);
    }
    const pr = listRuleDefinitions().find((rule) => rule.ruleId === PR_RULE_ID);
    expect(pr?.guidanceLinks?.prStatus).toBeDefined();
    expect(isOfficialUrl(pr!.guidanceLinks!.prStatus)).toBe(true);
    expect(pr?.sourceLinks).toContain(pr!.guidanceLinks!.prStatus);
  });

  it('picks source references by rule id, not the first definition', () => {
    const citizenship = listRuleDefinitions().find((rule) => rule.ruleId === CITIZENSHIP_RULE_ID);
    expect(sourceRefs(CITIZENSHIP_RULE_ID)).toEqual(citizenship?.sourceLinks);
    expect(sourceRefs(PR_RULE_ID)).not.toEqual(sourceRefs(CITIZENSHIP_RULE_ID));
    const snapshot = snapshotWith({ pr: [{ start: '2015-01-01' }] });
    expect(evalCit(snapshot, '2026-06-01').explanation.sourceRefs).toEqual(
      sourceRefs(CITIZENSHIP_RULE_ID),
    );
    expect(evalPr(snapshot, '2026-06-01').explanation.sourceRefs).toEqual(sourceRefs(PR_RULE_ID));
  });

  it('accepts official hosts and subdomains over https', () => {
    for (const url of [
      'https://www.canada.ca/en/immigration-refugees-citizenship.html',
      'https://ircc.canada.ca/english/pdf/kits/citizen/CIT0407E-2.pdf',
      'https://canada.ca/',
      'https://laws-lois.justice.gc.ca/eng/acts/I-2.5/section-28.html',
      'https://eservices.cic.gc.ca/rescalc/redir.do?redir=faq',
      'HTTPS://WWW.CANADA.CA/en.html',
    ]) {
      expect(isOfficialUrl(url), url).toBe(true);
    }
  });

  it('rejects look-alike hosts, http, credentials, ports and malformed values', () => {
    for (const url of [
      'https://evilcanada.ca/',
      'https://canada.ca.evil.com/',
      'http://www.canada.ca/',
      'https://user@canada.ca/',
      'https://user:pass@canada.ca/',
      'https://www.canada.ca:8443/',
      'https://justice.gc.ca/',
      'javascript:alert(1)',
      'https://',
      '',
      'not a url',
    ]) {
      expect(isOfficialUrl(url), url).toBe(false);
    }
  });
});

describe('contract and code agree on names (infrastructure review)', () => {
  it('the contract summary, the engine and the ESLint restriction use evaluateCitizenshipResidency', () => {
    expect(evaluateCitizenshipResidency.name).toBe('evaluateCitizenshipResidency');
    const contract = readRepoFile(
      'aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md',
    );
    expect(contract).toContain('export function evaluateCitizenshipResidency(');
    expect(contract).not.toContain('export function evaluateCitizenshipPresence(');
    const eslint = readRepoFile('eslint.config.js');
    expect(eslint).toContain("'evaluateCitizenshipResidency'");
    expect(eslint).toContain("'evaluatePrResidency'");
  });
});

describe('result and settings structure (NFR8.6, NFR3.7)', () => {
  const keysOf = (value: unknown, keys = new Set<string>()): Set<string> => {
    if (Array.isArray(value)) value.forEach((item) => keysOf(item, keys));
    else if (value !== null && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        keys.add(key);
        keysOf(child, keys);
      }
    }
    return keys;
  };

  it('no citizenship result in any status carries an eligibility field', () => {
    const snapshots = [
      snapshotWith({}),
      snapshotWith({ pr: [{ start: '2026-06-01' }] }),
      snapshotWith({ pr: [{ start: '2015-01-01' }], coverage: [{ start: '2015-01-01' }] }),
      snapshotWith(
        { pr: [{ start: '2015-01-01' }], coverage: [{ start: '2015-01-01' }] },
        { exclusions: [{ type: 'other', start: '2024-01-01', end: '2024-02-01' }] },
      ),
    ];
    for (const snapshot of snapshots) {
      const keys = keysOf(evalCit(snapshot, '2026-06-01'));
      for (const forbidden of FORBIDDEN_RESULT_FIELDS) expect(keys.has(forbidden)).toBe(false);
    }
  });

  it('LocalSettings has no result fields; reminder range and margin are validated', () => {
    const keys = Object.keys(LocalSettingsSchema.shape);
    expect(keys.some((key) => /result|evaluation|status$/i.test(key))).toBe(false);
    expect(LocalSettingsPatchSchema.safeParse({ citizenshipSafetyMarginDays: 365 }).success).toBe(
      true,
    );
    for (const margin of [-1, 366, 1.5]) {
      expect(
        LocalSettingsPatchSchema.safeParse({ citizenshipSafetyMarginDays: margin }).success,
      ).toBe(false);
    }
    for (const days of [90, 180, 365]) {
      expect(LocalSettingsPatchSchema.safeParse({ documentReminderDays: days }).success).toBe(true);
    }
    expect(LocalSettingsPatchSchema.safeParse({ documentReminderDays: 30 }).success).toBe(false);
  });
});

describe('decide and scanWindow', () => {
  it('decide follows the order: met, review or below-target, then first five years', () => {
    expect(decide({ confirmed: 730, hasUnknown: false, target: 730, bestCase: 730 })).toBe('met');
    expect(decide({ confirmed: 730, hasUnknown: true, target: 730, bestCase: 800 })).toBe(
      'met-with-unconfirmed',
    );
    expect(decide({ confirmed: 700, hasUnknown: true, target: 730, bestCase: 730 })).toBe(
      'needs-review',
    );
    expect(decide({ confirmed: 700, hasUnknown: true, target: 730, bestCase: 729 })).toBe(
      'below-target',
    );
    expect(
      decide({ confirmed: 500, hasUnknown: true, target: 730, bestCase: 600, remaining: 150 }),
    ).toBe('needs-review');
    expect(
      decide({ confirmed: 500, hasUnknown: false, target: 730, bestCase: 500, remaining: 150 }),
    ).toBe('first-five-years-at-risk');
    expect(
      decide({ confirmed: 600, hasUnknown: true, target: 730, bestCase: 650, remaining: 130 }),
    ).toBe('first-five-years-achievable');
  });

  it('scanWindow separates counted, unknown, excluded and status-gap days in one pass', () => {
    const snapshot = snapshotWith(
      {
        pr: [{ start: '2024-01-05' }],
        coverage: [{ start: '2024-01-01', end: '2024-01-20' }],
        trips: [['2024-01-10', '2024-01-13']],
      },
      { exclusions: [{ type: 'parole', start: '2024-01-18', end: '2024-01-19' }] },
    );
    const result = scanWindow(
      snapshot,
      { from: '2024-01-01', to: '2024-01-25' },
      { rule: 'citizenship' },
    );
    expect(result.statusGapDays).toBe(4);
    expect(result.excludedDays).toBe(2);
    expect(result.prDays).toBe(12);
    expect(result.prUnknownDays).toBe(5);
    expect(result.countedRanges).toEqual([
      { from: '2024-01-05', to: '2024-01-10' },
      { from: '2024-01-13', to: '2024-01-17' },
      { from: '2024-01-20', to: '2024-01-20' },
    ]);
    expect(result.unknownRanges).toEqual([{ from: '2024-01-21', to: '2024-01-25' }]);
    expect(result.excludedRanges).toEqual([
      { from: '2024-01-01', to: '2024-01-04', reason: 'status-gap' },
      { from: '2024-01-18', to: '2024-01-19', reason: 'exclusion-period' },
    ]);
  });
});

describe('scale: 20 people, both rules (NFR6.14)', () => {
  it('evaluates 20 fixtures of 1,000 trips each under 3 seconds', () => {
    const people = Array.from({ length: 20 }, (_, index) =>
      generateScaleFixture({
        seed: 1000 + index,
        tripCount: 1000,
        years: 10,
        startDate: '2015-01-01',
      }),
    );
    const started = performance.now();
    let evaluated = 0;
    for (const person of people) {
      for (const evaluate of [evaluatePrResidency, evaluateCitizenshipResidency]) {
        const result = evaluate({
          snapshot: person.snapshot,
          evaluationDate: '2025-06-01',
          knownThrough: '2025-05-31',
        });
        expect(result.ok).toBe(true);
        evaluated += 1;
      }
    }
    const elapsed = performance.now() - started;
    expect(evaluated).toBe(40);
    expect(elapsed).toBeLessThan(3000);
  });
});
