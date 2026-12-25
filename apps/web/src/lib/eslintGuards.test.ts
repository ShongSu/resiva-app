/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import * as domain from '@resiva/domain';

/**
 * ESLint 自检（基础设施设计审阅）：违规代码必须被报告；限制的导入名必须是真实导出，
 * 且和契约文档里的名字一致；引擎调用点只在 CalculationProvider.tsx。
 */
// 根目录的 vitest.config.ts 决定了测试从仓库根目录运行（jsdom 环境下 import.meta.url 不是 file 地址）。
const ROOT = process.cwd();
const WEB_SRC = join(ROOT, 'apps', 'web', 'src');
const ENGINE_NAMES = ['evaluatePrResidency', 'evaluateCitizenshipResidency'] as const;
const SLOW = 60_000;

const eslint = new ESLint({ cwd: ROOT });

async function lint(code: string, relativePath: string) {
  const [result] = await eslint.lintText(code, { filePath: join(ROOT, relativePath) });
  return result?.messages ?? [];
}

const FEATURE_FILE = 'apps/web/src/features/overview/Violation.tsx';

describe('ESLint self-checks for apps/web/src', () => {
  it('reports a direct new Date() read', { timeout: SLOW }, async () => {
    const messages = await lint('export const now = new Date();\n', FEATURE_FILE);
    expect(messages.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(true);
    expect(messages.map((m) => m.message).join(' ')).toContain('new Date()');
  });

  it('reports Date.now()', { timeout: SLOW }, async () => {
    const messages = await lint('export const now = Date.now();\n', FEATURE_FILE);
    expect(messages.map((m) => m.message).join(' ')).toContain('Date.now()');
  });

  it('still allows new Date(value) with an argument', { timeout: SLOW }, async () => {
    const messages = await lint('export const d = new Date(2026, 11, 22);\n', FEATURE_FILE);
    expect(messages).toEqual([]);
  });

  it('reports importing evaluatePrResidency by name', { timeout: SLOW }, async () => {
    const messages = await lint(
      "import { evaluatePrResidency } from '@resiva/domain';\nexport const f = evaluatePrResidency;\n",
      FEATURE_FILE,
    );
    expect(messages.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
  });

  it('reports importing evaluateCitizenshipResidency by name', { timeout: SLOW }, async () => {
    const messages = await lint(
      "import { evaluateCitizenshipResidency } from '@resiva/domain';\nexport const f = evaluateCitizenshipResidency;\n",
      FEATURE_FILE,
    );
    expect(messages.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
  });

  it('reports a namespace import of the domain package', { timeout: SLOW }, async () => {
    const messages = await lint(
      "import * as domain from '@resiva/domain';\nexport const f = domain.evaluatePrResidency;\n",
      FEATURE_FILE,
    );
    expect(messages.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
  });

  it('allows other imports from the domain package', { timeout: SLOW }, async () => {
    const messages = await lint(
      "import { addDays } from '@resiva/domain';\nexport const f = addDays;\n",
      FEATURE_FILE,
    );
    expect(messages).toEqual([]);
  });

  it('reports dangerouslySetInnerHTML', { timeout: SLOW }, async () => {
    const messages = await lint(
      "export const View = () => <div dangerouslySetInnerHTML={{ __html: 'x' }} />;\n",
      FEATURE_FILE,
    );
    expect(messages.map((m) => m.message).join(' ')).toContain('dangerouslySetInnerHTML');
  });

  it('reports dexie imports in apps/web/src', { timeout: SLOW }, async () => {
    const messages = await lint(
      "import Dexie from 'dexie';\nexport const d = Dexie;\n",
      FEATURE_FILE,
    );
    expect(messages.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
  });

  it(
    'lets CalculationProvider.tsx import the engine but keeps the clock ban there',
    { timeout: SLOW },
    async () => {
      const path = 'apps/web/src/app/CalculationProvider.tsx';
      const allowed = await lint(
        "import { evaluatePrResidency } from '@resiva/domain';\nexport const f = evaluatePrResidency;\n",
        path,
      );
      expect(allowed).toEqual([]);
      const clock = await lint('export const now = Date.now();\n', path);
      expect(clock.map((m) => m.message).join(' ')).toContain('Date.now()');
    },
  );

  it(
    'lets test files read the clock and import the engine, but not use dexie',
    { timeout: SLOW },
    async () => {
      const path = 'apps/web/src/app/Example.test.tsx';
      expect(
        await lint(
          "import { evaluatePrResidency } from '@resiva/domain';\nexport const f = [evaluatePrResidency, new Date()];\n",
          path,
        ),
      ).toEqual([]);
      const dexie = await lint("import Dexie from 'dexie';\nexport const d = Dexie;\n", path);
      expect(dexie.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
    },
  );

  it('lets lib/today.ts read the clock', { timeout: SLOW }, async () => {
    expect(await lint('export const now = new Date();\n', 'apps/web/src/lib/today.ts')).toEqual([]);
  });

  it('reports target="_blank" in an ordinary component', { timeout: SLOW }, async () => {
    const messages = await lint(
      'export const View = () => <a href="https://example.com" target="_blank">x</a>;\n',
      FEATURE_FILE,
    );
    expect(messages.some((m) => m.ruleId === 'no-restricted-syntax')).toBe(true);
    expect(messages.map((m) => m.message).join(' ')).toContain('OfficialLink');
  });

  it(
    'lets OfficialLink.tsx use target="_blank" but keeps its other bans',
    { timeout: SLOW },
    async () => {
      const path = 'apps/web/src/components/OfficialLink.tsx';
      const allowed = await lint(
        'export const View = () => <a href="https://example.com" target="_blank" rel="noopener noreferrer">x</a>;\n',
        path,
      );
      expect(allowed).toEqual([]);
      const clock = await lint('export const now = Date.now();\n', path);
      expect(clock.map((m) => m.message).join(' ')).toContain('Date.now()');
    },
  );
});

describe('restricted engine names', () => {
  it(
    'are real exports of @resiva/domain and match the contract summary',
    { timeout: SLOW },
    async () => {
      const config = (await eslint.calculateConfigForFile(join(ROOT, FEATURE_FILE))) as unknown as {
        rules: Record<string, [string, { paths?: Array<{ importNames?: string[] }> }]>;
      };
      const restricted = config.rules['no-restricted-imports']?.[1].paths?.[0]?.importNames ?? [];
      expect([...restricted].sort()).toEqual([...ENGINE_NAMES].sort());

      const contract = readFileSync(
        join(
          ROOT,
          'aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md',
        ),
        'utf8',
      );
      const exports = domain as unknown as Record<string, unknown>;
      for (const name of restricted) {
        expect(typeof exports[name], name).toBe('function');
        expect(contract, name).toContain(`export function ${name}(`);
      }
    },
  );
});

const PLANNER_NAMES = [
  'comparePlan',
  'findEarliestMetDate',
  'findLatestReturnDate',
  'planScenario',
  'preparePlan',
  'missingInfoForCell',
];
const PLANNER_FILES = new Set([
  'features/planner/PlannerProvider.tsx',
  'features/planner/planner.worker.ts',
  'features/planner/plannerRunner.ts',
]);
const PLANNER_FEATURE_FILE = 'apps/web/src/features/planner/PlannerPanel.tsx';

describe('planner guards', () => {
  it(
    'reports importing a planner function in an ordinary component',
    { timeout: SLOW },
    async () => {
      for (const name of PLANNER_NAMES) {
        const messages = await lint(
          `import { ${name} } from '@resiva/domain';\nexport const f = ${name};\n`,
          PLANNER_FEATURE_FILE,
        );
        expect(
          messages.some((m) => m.ruleId === 'no-restricted-imports'),
          name,
        ).toBe(true);
      }
    },
  );

  it('lets the three planner files import planner functions', { timeout: SLOW }, async () => {
    for (const file of PLANNER_FILES) {
      const messages = await lint(
        "import { comparePlan, planScenario } from '@resiva/domain';\nexport const f = [comparePlan, planScenario];\n",
        `apps/web/src/${file}`,
      );
      expect(messages, file).toEqual([]);
    }
  });

  it('reports evaluatePrResidency and dexie in the planner files', { timeout: SLOW }, async () => {
    const engine = await lint(
      "import { evaluatePrResidency } from '@resiva/domain';\nexport const f = evaluatePrResidency;\n",
      'apps/web/src/features/planner/plannerRunner.ts',
    );
    expect(engine.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
    const dexie = await lint(
      "import Dexie from 'dexie';\nexport const d = Dexie;\n",
      'apps/web/src/features/planner/PlannerProvider.tsx',
    );
    expect(dexie.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
  });

  it('keeps the clock ban in the planner files', { timeout: SLOW }, async () => {
    const messages = await lint(
      'export const now = Date.now();\n',
      'apps/web/src/features/planner/planner.worker.ts',
    );
    expect(messages.map((m) => m.message).join(' ')).toContain('Date.now()');
  });

  it('keeps the planner ban in CalculationProvider.tsx', { timeout: SLOW }, async () => {
    const messages = await lint(
      "import { comparePlan } from '@resiva/domain';\nexport const f = comparePlan;\n",
      'apps/web/src/app/CalculationProvider.tsx',
    );
    expect(messages.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
  });

  it('keeps the planner functions out of the engine paths entry', { timeout: SLOW }, async () => {
    const config = (await eslint.calculateConfigForFile(join(ROOT, FEATURE_FILE))) as unknown as {
      rules: Record<string, [string, { paths?: Array<{ importNames?: string[] }> }]>;
    };
    const paths = config.rules['no-restricted-imports']?.[1].paths ?? [];
    expect([...(paths[1]?.importNames ?? [])].sort()).toEqual([...PLANNER_NAMES].sort());
  });

  it('calls planner functions only in the three planner files', () => {
    const callers = new Set<string>();
    for (const file of sourceFiles(WEB_SRC)) {
      const text = readFileSync(file, 'utf8');
      const name = relative(WEB_SRC, file).split(sep).join('/');
      for (const planner of PLANNER_NAMES) {
        if (new RegExp(`\\b${planner}\\s*\\(`).test(text)) callers.add(name);
      }
    }
    for (const caller of callers) expect(PLANNER_FILES.has(caller), caller).toBe(true);
    expect(callers.has('features/planner/plannerRunner.ts')).toBe(true);
  });

  it('keeps planning terms out of CalculationProvider.tsx', () => {
    const text = readFileSync(join(WEB_SRC, 'app', 'CalculationProvider.tsx'), 'utf8');
    for (const term of [
      'planned',
      'projection',
      'PlannerRepository',
      'listPlannedTrips',
      ...PLANNER_NAMES,
    ]) {
      expect(text, term).not.toContain(term);
    }
  });

  it('keeps the planner files free of evaluate* calls', () => {
    for (const file of PLANNER_FILES) {
      const text = readFileSync(join(WEB_SRC, file), 'utf8');
      for (const engine of ENGINE_NAMES) {
        expect(new RegExp(`\\b${engine}\\b`).test(text), `${file} ${engine}`).toBe(false);
      }
    }
  });
});

const REPORT_FILES = [
  'apps/web/src/features/reports/ReportsPage.tsx',
  'apps/web/src/features/reports/CalculationReportPanel.tsx',
  'apps/web/src/features/reports/ReportDocument.tsx',
  'apps/web/src/features/reports/TripCsvExportPanel.tsx',
];

/** 报告页（U6，R12）：规则结果只经 CalculationProvider，报告页文件不能自己调用计算引擎。 */
describe('report page guards (R12)', () => {
  it('reports a report page file that imports evaluatePrResidency', { timeout: SLOW }, async () => {
    for (const path of REPORT_FILES) {
      const messages = await lint(
        "import { evaluatePrResidency } from '@resiva/domain';\nexport const f = evaluatePrResidency;\n",
        path,
      );
      expect(
        messages.some((m) => m.ruleId === 'no-restricted-imports'),
        path,
      ).toBe(true);
    }
  });

  it(
    'reports a report page file that imports evaluateCitizenshipResidency or the whole domain package',
    { timeout: SLOW },
    async () => {
      const named = await lint(
        "import { evaluateCitizenshipResidency } from '@resiva/domain';\nexport const f = evaluateCitizenshipResidency;\n",
        'apps/web/src/features/reports/CalculationReportPanel.tsx',
      );
      expect(named.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
      const namespace = await lint(
        "import * as domain from '@resiva/domain';\nexport const f = domain.evaluatePrResidency;\n",
        'apps/web/src/features/reports/ReportDocument.tsx',
      );
      expect(namespace.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
    },
  );

  it(
    'reports a planner function, a direct clock read and a dexie import in a report page file',
    { timeout: SLOW },
    async () => {
      const path = 'apps/web/src/features/reports/CalculationReportPanel.tsx';
      const planner = await lint(
        "import { comparePlan } from '@resiva/domain';\nexport const f = comparePlan;\n",
        path,
      );
      expect(planner.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
      const clock = await lint('export const now = new Date();\n', path);
      expect(clock.map((m) => m.message).join(' ')).toContain('new Date()');
      const dexie = await lint("import Dexie from 'dexie';\nexport const d = Dexie;\n", path);
      expect(dexie.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
    },
  );

  it(
    'still lets a report page file import the report helpers and the CSV writer',
    { timeout: SLOW },
    async () => {
      const messages = await lint(
        "import { buildReportFacts, buildTripCsv } from '@resiva/domain';\nexport const f = [buildReportFacts, buildTripCsv];\n",
        'apps/web/src/features/reports/CalculationReportPanel.tsx',
      );
      expect(messages).toEqual([]);
    },
  );

  it('keeps the report page files free of engine calls and imports', () => {
    for (const file of REPORT_FILES.concat(
      sourceFiles(join(WEB_SRC, 'features', 'reports')).map((full) =>
        relative(ROOT, full).split(sep).join('/'),
      ),
    )) {
      const text = readFileSync(join(ROOT, file), 'utf8');
      for (const engine of ENGINE_NAMES) {
        expect(new RegExp(`\\b${engine}\\b`).test(text), `${file} ${engine}`).toBe(false);
      }
    }
  });

  it('gets the report results through the calculation provider hook', () => {
    const text = readFileSync(
      join(WEB_SRC, 'features', 'reports', 'CalculationReportPanel.tsx'),
      'utf8',
    );
    expect(text).toContain("from '../../app/CalculationProvider'");
    expect(text).toContain('useComputeReport()');
  });
});

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'test') continue;
      found.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      found.push(full);
    }
  }
  return found;
}

describe('engine call sites', () => {
  it('exist only in app/CalculationProvider.tsx (test files excluded)', () => {
    const offenders: string[] = [];
    const callers: string[] = [];
    for (const file of sourceFiles(WEB_SRC)) {
      const text = readFileSync(file, 'utf8');
      const name = relative(WEB_SRC, file).split(sep).join('/');
      for (const engine of ENGINE_NAMES) {
        if (new RegExp(`\\b${engine}\\s*\\(`).test(text)) {
          callers.push(name);
          if (name !== 'app/CalculationProvider.tsx') offenders.push(`${name}: ${engine}`);
        }
      }
    }
    expect(offenders).toEqual([]);
    expect(new Set(callers)).toEqual(new Set(['app/CalculationProvider.tsx']));
  });
});
