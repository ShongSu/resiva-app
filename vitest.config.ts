import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// 与 apps/web/vite.config.ts 一致：应用版本取自根 package.json。
const rootPackage = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

// JSX 由 Vite 内置的 oxc 按 tsconfig 的 react-jsx 转换；测试不需要 React 插件的热更新功能。
const reactJsx = { jsx: { runtime: 'automatic' as const } };

// 根目录统一配置：按包分项目，覆盖率在全部包上合并计算（cicd-pipeline 2.1）。
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(rootPackage.version),
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'domain',
          environment: 'node',
          include: ['packages/domain/test/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'persistence',
          environment: 'node',
          include: ['packages/persistence/test/**/*.test.ts'],
          setupFiles: ['packages/persistence/test/setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'i18n',
          environment: 'node',
          include: ['packages/i18n/test/**/*.test.ts'],
          setupFiles: ['packages/i18n/test/setup.ts'],
        },
      },
      {
        // U8：发布脚本的单元测试（Step 3）。
        extends: true,
        test: {
          name: 'scripts',
          environment: 'node',
          include: ['scripts/test/**/*.test.ts'],
        },
      },
      {
        extends: true,
        oxc: reactJsx,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['packages/ui/test/**/*.test.tsx'],
          setupFiles: ['packages/ui/test/setup.ts'],
        },
      },
      {
        extends: true,
        oxc: reactJsx,
        test: {
          name: 'web',
          environment: 'jsdom',
          include: ['apps/web/src/**/*.test.{ts,tsx}'],
          setupFiles: ['apps/web/src/test/setup.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**', 'apps/web/src/**'],
      exclude: [
        '**/*.d.ts',
        '**/*.test.{ts,tsx}',
        '**/test/**',
        'packages/test-fixtures/**',
        'apps/web/src/main.tsx',
        'packages/i18n/**/*.json',
      ],
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: {
        lines: 80,
        // 计算层行覆盖率不低于 95%（Testing Contract；不得为通过某一步而调低）。
        'packages/domain/src/**': { lines: 95 },
      },
    },
  },
});
