import { defineConfig, devices } from '@playwright/test';

/**
 * 发布前性能实测的 Playwright 配置（NFR6.33）：只跑 Chromium，一个 worker，
 * 在生产构建的 `vite preview`（端口 4173）上运行。
 * 不进 CI：`playwright.config.ts` 的 `testDir` 是 `./e2e`，Vitest 只收 `src/`，都不会收到这里。
 * 用 `npm run perf`（`scripts/perf.mjs`）运行：它先检查工作区、再构建。
 *
 * 两个项目：先跑自检（降速是否生效、路径标记是否正确），自检通过才跑场景。
 * `PERF_SELFCHECK_ONLY=1` 时只跑自检。
 */
const selfcheckOnly = process.env['PERF_SELFCHECK_ONLY'] === '1';

export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: [['list'], ['./report.ts']],
  outputDir: '../../.tmp/perf/test-results',
  globalSetup: './global-setup.ts',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    baseURL: 'http://localhost:4173',
    // 不注册 Service Worker：每次导航都从预览服务器取文件，结果不受缓存状态影响。
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'selfcheck', testMatch: 'selfcheck.spec.ts' },
    ...(selfcheckOnly
      ? []
      : [{ name: 'scenarios', testMatch: 'scenarios.spec.ts', dependencies: ['selfcheck'] }]),
  ],
  webServer: {
    command: 'npm run preview -w apps/web',
    cwd: '../../..',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
