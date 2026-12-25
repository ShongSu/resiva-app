import { describe, expect, it } from 'vitest';
import {
  buildLicenseList,
  collectProductionPackages,
  serializeLicenseList,
} from '../lib/licenseList.mjs';

const lockfile = {
  packages: {
    '': { version: '1.0.0' },
    'apps/web': { version: '0.1.0' },
    'node_modules/@resiva/domain': { link: true },
    'node_modules/zeta': { version: '1.0.0', license: 'MIT' },
    'node_modules/@scope/alpha': { version: '2.0.0', license: 'Apache-2.0' },
    'node_modules/dev-only': { version: '3.0.0', license: 'GPL-3.0-only', dev: true },
    'node_modules/maybe-dev': { version: '3.0.0', license: 'GPL-3.0-only', devOptional: true },
    'node_modules/parent/node_modules/@scope/nested': { version: '4.0.0', license: 'ISC' },
  },
};

describe('collectProductionPackages', () => {
  it('skips dev, devOptional, workspace links and non node_modules paths', () => {
    const names = collectProductionPackages(lockfile).map((pkg) => pkg.name);
    expect(names).toEqual(['zeta', '@scope/alpha', '@scope/nested']);
  });

  it('takes the name after the last node_modules segment', () => {
    const nested = collectProductionPackages(lockfile).find((pkg) => pkg.version === '4.0.0');
    expect(nested?.name).toBe('@scope/nested');
  });
});

describe('buildLicenseList', () => {
  it('sorts by name and reports no problems for allowed licenses', () => {
    const { entries, problems } = buildLicenseList(lockfile);
    expect(problems).toEqual([]);
    expect(entries.map((entry) => entry.name)).toEqual(['@scope/alpha', '@scope/nested', 'zeta']);
  });

  it('reports a package whose license is not allowed or missing', () => {
    const { problems } = buildLicenseList({
      packages: {
        'node_modules/bad': { version: '1.0.0', license: 'GPL-3.0-only' },
        'node_modules/none': { version: '2.0.0' },
      },
    });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('bad@1.0.0');
    expect(problems[1]).toContain('none@2.0.0');
  });

  it('serializes to stable JSON with a trailing newline', () => {
    const { entries } = buildLicenseList(lockfile);
    const text = serializeLicenseList(entries);
    expect(text.endsWith('\n')).toBe(true);
    expect(JSON.parse(text)).toEqual(entries);
    expect(serializeLicenseList(buildLicenseList(lockfile).entries)).toBe(text);
  });
});
