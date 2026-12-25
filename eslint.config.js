import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// 所有包共用的禁用语法：不允许把 HTML 字符串直接插入页面（NFR2.2）。
const NO_INNER_HTML = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message: 'dangerouslySetInnerHTML is forbidden (security-design 2).',
};

// packages/domain 是纯计算：不读系统时间、不用随机数（NFR13.1）。
const DOMAIN_PURITY = [
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message: 'Date.now() is forbidden in packages/domain (NFR13.1).',
  },
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'new Date() without arguments is forbidden in packages/domain (NFR13.1).',
  },
  {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: 'Math.random is forbidden in packages/domain (NFR13.1).',
  },
];

// packages/persistence/src 不读系统时间："今天"和"现在"由调用方注入（NFR13.1）。
const PERSISTENCE_CLOCK = [
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message: 'Date.now() is forbidden in packages/persistence/src; inject now() instead.',
  },
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'new Date() without arguments is forbidden in packages/persistence/src; inject now().',
  },
];

// apps/web/src 里的外部链接只经 OfficialLink，不直接写 target="_blank"（NFR1.9）。
const WEB_NO_BLANK_TARGET = {
  selector: "JSXAttribute[name.name='target'][value.value='_blank']",
  message: 'Use OfficialLink instead of target="_blank" (NFR1.9).',
};

// apps/web/src 不直接读系统时间："今天"只经 useToday 和注入的 today()（NFR13.4）。
const WEB_CLOCK = [
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message: 'Date.now() is forbidden in apps/web/src; use the injected today() (NFR13.4).',
  },
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'new Date() without arguments is forbidden in apps/web/src; use useToday() (NFR13.4).',
  },
];

// flat config 里同名规则会整体替换前一个块的设置，所以 apps/web/src 下的每个块
// 都要把 dexie 限制原样带上（基础设施设计"仓库级配置改动"）。
const WEB_DEXIE_PATTERN = {
  group: ['dexie', 'dexie/*'],
  message: 'apps/web must use the repository interfaces, not IndexedDB (contract rule).',
};

// 只有 CalculationProvider.tsx 和测试文件能调用计算引擎（NFR10.5）。
const ENGINE_FUNCTIONS = ['evaluatePrResidency', 'evaluateCitizenshipResidency'];
const WEB_ENGINE_IMPORT_MESSAGE =
  'Only CalculationProvider.tsx may call the residency engine (NFR10.5).';
const WEB_ENGINE_PATHS = [
  {
    name: '@resiva/domain',
    importNames: ENGINE_FUNCTIONS,
    message: WEB_ENGINE_IMPORT_MESSAGE,
  },
];
const WEB_ENGINE_PATTERNS = [
  {
    group: ['@resiva/domain/*', '**/engine', '**/engine/*'],
    importNames: ENGINE_FUNCTIONS,
    message: WEB_ENGINE_IMPORT_MESSAGE,
  },
];

// U5：规划函数只有规划提供者、Worker 和执行器三个文件能调用（NFR10.6）。
// 单独的 paths 和 patterns 条目，与上面的引擎限制并列，互不替换。
const PLANNER_FUNCTIONS = [
  'comparePlan',
  'findEarliestMetDate',
  'findLatestReturnDate',
  'planScenario',
  'preparePlan',
  'missingInfoForCell',
];
const WEB_PLANNER_IMPORT_MESSAGE =
  'Only the planner provider, worker and runner may call the planner functions (NFR10.6).';
const WEB_PLANNER_PATHS = [
  {
    name: '@resiva/domain',
    importNames: PLANNER_FUNCTIONS,
    message: WEB_PLANNER_IMPORT_MESSAGE,
  },
];
const WEB_PLANNER_PATTERNS = [
  {
    group: ['@resiva/domain/*', '**/engine', '**/engine/*'],
    importNames: PLANNER_FUNCTIONS,
    message: WEB_PLANNER_IMPORT_MESSAGE,
  },
];

export default tseslint.config(
  {
    ignores: [
      '.kiro/**',
      'aidlc/**',
      'docs/**',
      '**/dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/node_modules/**',
      '**/dev-dist/**',
      '.tmp/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-console': ['error', { allow: ['error'] }],
      'no-restricted-syntax': ['error', NO_INNER_HTML],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // 边界规则：计算规则模块不能引用界面、存储、浏览器框架或 Capacitor（PRD 8.1、NFR10.1）。
    files: ['packages/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-*',
                'react/*',
                'dexie',
                'dexie/*',
                '@resiva/persistence',
                '@resiva/persistence/*',
                '@resiva/ui',
                '@resiva/ui/*',
                '@resiva/web',
                '@resiva/web/*',
                '@resiva/i18n',
                '@resiva/i18n/*',
                '@capacitor/*',
                '**/persistence/**',
                '**/ui/**',
                '**/apps/**',
                '**/i18n/**',
              ],
              message: 'packages/domain must not depend on UI, storage or browser code (NFR10.1).',
            },
          ],
        },
      ],
      'no-restricted-syntax': ['error', NO_INNER_HTML, ...DOMAIN_PURITY],
    },
  },
  {
    files: ['packages/persistence/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-*', '@resiva/ui', '@resiva/web', '**/ui/**', '**/apps/**'],
              message: 'packages/persistence must not depend on UI code.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/persistence/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', NO_INNER_HTML, ...PERSISTENCE_CLOCK],
    },
  },
  {
    files: ['packages/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['dexie', '@resiva/persistence', '@resiva/web', '**/persistence/**'],
              message: 'packages/ui must not access storage directly.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['dexie', 'dexie/*'],
              message:
                'apps/web must use the repository interfaces, not IndexedDB (contract rule).',
            },
          ],
        },
      ],
    },
  },
  {
    // U4：apps/web/src 禁止直接读系统时间，并限制引擎函数的导入。
    files: ['apps/web/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...WEB_ENGINE_PATHS, ...WEB_PLANNER_PATHS],
          patterns: [WEB_DEXIE_PATTERN, ...WEB_ENGINE_PATTERNS, ...WEB_PLANNER_PATTERNS],
        },
      ],
      'no-restricted-syntax': ['error', NO_INNER_HTML, ...WEB_CLOCK, WEB_NO_BLANK_TARGET],
    },
  },
  {
    // 例外零：OfficialLink.tsx 可以写 target="_blank"；其余选择器原样保留。
    files: ['apps/web/src/components/OfficialLink.tsx'],
    rules: {
      'no-restricted-syntax': ['error', NO_INNER_HTML, ...WEB_CLOCK],
    },
  },
  {
    // 例外一：唯一读系统时间的文件、入口文件、测试文件；时间限制关掉，其余限制保留。
    files: [
      'apps/web/src/lib/today.ts',
      'apps/web/src/main.tsx',
      'apps/web/src/**/*.test.{ts,tsx}',
      'apps/web/src/test/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': ['error', NO_INNER_HTML],
    },
  },
  {
    // 例外二：测试文件可以调用引擎和规划函数；其余限制（dexie）保留。
    files: ['apps/web/src/**/*.test.{ts,tsx}', 'apps/web/src/test/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [WEB_DEXIE_PATTERN] }],
    },
  },
  {
    // 例外三：CalculationProvider.tsx 是唯一调用引擎的非测试文件；时钟限制和 NO_INNER_HTML 保留，
    // 规划函数的限制保留（总览不碰计划，FR7.3）。
    files: ['apps/web/src/app/CalculationProvider.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: WEB_PLANNER_PATHS,
          patterns: [WEB_DEXIE_PATTERN, ...WEB_PLANNER_PATTERNS],
        },
      ],
    },
  },
  {
    // 例外四：规划提供者、Worker 和执行器可以调用规划函数；仍禁止 evaluate*、dexie、
    // 直接读系统时间和 dangerouslySetInnerHTML（时钟和 NO_INNER_HTML 来自上面的通用块）。
    files: [
      'apps/web/src/features/planner/PlannerProvider.tsx',
      'apps/web/src/features/planner/planner.worker.ts',
      'apps/web/src/features/planner/plannerRunner.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: WEB_ENGINE_PATHS, patterns: [WEB_DEXIE_PATTERN, ...WEB_ENGINE_PATTERNS] },
      ],
    },
  },
);
