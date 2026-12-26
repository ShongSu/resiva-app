import { defineConfig } from '@playwright/test';

/**
 * 真实浏览器回滚核对的 Playwright 配置（NFR8.22，security-design 13）。
 * 没有 `webServer`：`rollback.spec.ts` 自己依次在端口 4173 上起停三份构建的 `vite preview`。
 * 浏览器由环境变量 `ROLLBACK_BROWSER` 选，用 `npm run rollback-check`（`scripts/rollback-check.mjs`）运行。
 * 不进 CI：`playwright.config.ts` 的 `testDir` 是 `./e2e`，Vitest 只收 `src/`。
 */
export default defineConfig({
  testDir: '.',
  testMatch: 'rollback.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: [['list']],
  outputDir: '../../../.tmp/rollback/test-results',
  timeout: 300_000,
});
