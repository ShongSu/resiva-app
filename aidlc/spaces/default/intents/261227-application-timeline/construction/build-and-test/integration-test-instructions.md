# 集成测试说明：申请进度卡片和时间线

本功能没有后端，也没有多个工作单元。这里的"集成"指几层之间的边界：领域规则、本机存储（Dexie 和 IndexedDB）、备份和恢复点、通知总线、界面。

## 测试框架
- Vitest 多项目配置（根目录 `vitest.config.ts`）：domain、persistence、i18n、ui、web、scripts。
- 存储测试用 fake-indexeddb（`packages/persistence/test/setup.ts`）。这是 Node 里的模拟，不是真实浏览器。
- 界面测试用 React Testing Library 和 jsdom。这是 DOM 模拟，不是真实浏览器。
- 真实浏览器里的行为由 Playwright 端到端测试验证（Chromium 和 WebKit，见下文）。

## 关键边界和对应测试
| 边界 | 测试文件 | 运行环境 |
|---|---|---|
| 领域规则和存储：保存时在事务里再校验 | `packages/persistence/test/applications.test.ts` | Node + fake-indexeddb |
| 第 4 版升到第 5 版，升级失败回滚 | `packages/persistence/test/migrations.test.ts` | Node + fake-indexeddb |
| 备份检查（第 2 到 6 版、上限、引用） | `packages/persistence/test/backup-check.test.ts` | Node |
| 导出和恢复往返，旧恢复点 | `packages/persistence/test/backup-roundtrip.test.ts`、`backup-u6.test.ts` | Node + fake-indexeddb |
| 通知总线：计算、规划、报告忽略 `application` | `apps/web/src/app/CalculationProvider.test.tsx`、`features/planner/PlannerProvider.test.tsx`、`features/reports/CalculationReportPanel.test.tsx` | jsdom |
| 界面和存储服务 | `apps/web/src/features/family/ApplicationsSection.test.tsx`、`features/overview/ApplicationProgressCard.test.tsx` | jsdom |
| 完整流程（详情页、总览、登陆询问、备份恢复、360 像素） | `apps/web/e2e/applications.spec.ts` | 真实浏览器（Playwright） |
| 无障碍 | `apps/web/e2e/accessibility.spec.ts` | 真实浏览器（Playwright + axe） |

## 运行
```bash
npx vitest run packages/persistence/test packages/domain/test apps/web/src
```
```bash
npm run build
```
```bash
npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop
```
跨浏览器（每周工作流 `.github/workflows/cross-browser.yml` 也跑这些项目）：
```bash
npx playwright test --config apps/web/playwright.config.ts --project=webkit-mobile --project=firefox-desktop
```

## 覆盖率目标
- 全仓库代码行覆盖率不低于 80%，`packages/domain/src/**` 不低于 95%（`vitest.config.ts` 的 thresholds；不得调低）。
- 命令：`npm run test:coverage`。

## 测试数据
只用虚构人物和虚构日期；端到端夹具检查这些日期不出现在任何网络请求里。
