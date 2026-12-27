# 集成测试说明（Integration Test Instructions，Standard 策略）

范围：跨单元边界和关键边界的测试。所有命令都在仓库根目录执行。测试只用虚构人物，日期写死，不读系统当天日期。

## 1. 测试框架和配置

| 层 | 工具 | 运行环境 |
|---|---|---|
| 规则、存储、迁移、备份、导入解析 | Vitest 5（根 `vitest.config.ts`，按包分项目 `domain`、`persistence`、`i18n`、`ui`、`web`、`scripts`） | Node（`domain`、`persistence`、`scripts`）；存储用 fake-indexeddb |
| 组件和页面装配 | Vitest + React Testing Library + user-event + jest-dom | jsdom（DOM 模拟器，不是真实浏览器） |
| 端到端（跨单元用户流程、离线、安装、无障碍、网络检查） | Playwright 1.66 + @axe-core/playwright | 真实浏览器引擎：Chromium，视口 `chromium-mobile`（360 px 级）和 `chromium-desktop`（1280 px 级），在 `vite preview` 的生产构建上运行 |

## 2. 关键边界和对应测试

| 边界 | 涉及单元 | 测试位置 | 运行环境 |
|---|---|---|---|
| 规则引擎 ⇄ 存储快照（事实读出、`knownThrough`、结果不落库） | U1、U2、U4 | `packages/domain/test`、`packages/persistence/test`、`apps/web/src/app/CalculationProvider.test.tsx` | Node、fake-indexeddb、jsdom |
| 人员删除 ⇄ 出行、计划、证件的同一事务 | U2、U3、U5 | `packages/persistence/test/householdFacts-u2.test.ts`、`trips-u3.test.ts`、`planner-u5.test.ts` | Node、fake-indexeddb |
| 共享出行预览 ⇄ 应用（`basis` 重算、原子回滚） | U3 | `packages/persistence/test/trips-u3.test.ts`、`apps/web/src/features/trips` | Node、jsdom |
| 计划（规划）⇄ 实际结果隔离；转为实际的事务 | U5 ⇄ U4 | `packages/domain/test/planner-u5.test.ts`、`golden/planner-golden.test.ts`、`packages/persistence/test/planner-u5.test.ts`、`apps/web/e2e/planner.spec.ts` | Node、fake-indexeddb、Chromium |
| 备份导出 ⇄ 检查 ⇄ 恢复 ⇄ 重置 往返一致（13 张表） | U6 ⇄ U1 至 U5、U7 | `packages/persistence/test/backup-roundtrip.test.ts`、`backup-u6.test.ts`、`backup-check.test.ts`、`migrations.test.ts`、`apps/web/e2e/backup-reports.spec.ts` | Node、fake-indexeddb、Chromium |
| CSV 解析 ⇄ 导入事务 ⇄ 恢复点（STALE 重检、批次标记） | U7 ⇄ U6 | `packages/domain/test/import`、`packages/persistence/test/import-u7.test.ts`、`apps/web/e2e/import-calendar.spec.ts` | Node、fake-indexeddb、Chromium |
| 日历 ⇄ 每日状态 ⇄ 总览汇总范围 | U7 ⇄ U4 | `packages/domain/test/calendar-u7.test.ts`、`apps/web/src/features/calendar` | Node、jsdom |
| 报告 ⇄ 规则结果 ⇄ 免责和"未完成"标记 | U6 ⇄ U4 | `apps/web/src/features/reports`、`apps/web/e2e/backup-reports.spec.ts` | jsdom、Chromium |
| 中英文文案键一致、整句、词表 | U1 至 U8 | `packages/i18n/test/i18n.test.ts`、`wording-release.test.ts`、`apps/web/src/app/i18nCompleteness.test.tsx` | Node、jsdom |
| 安装、离线、Service Worker、CSP、同源网络请求 | U1、U8 | `apps/web/e2e/install-offline.spec.ts`、`offline.spec.ts`、`network-and-csp.spec.ts` | Chromium |
| 全路由无障碍（axe）、360 px 无横向滚动、触摸目标 | U1 至 U8 | `apps/web/e2e/release-a11y.spec.ts` 及各单元端到端 | Chromium |
| 发布产物（CSP 首位、预缓存、首屏体积、许可证、审计） | U8 | `npm run check:dist`、`npm run licenses:check`、`npm run audit:check`、`npx vitest run --project scripts` | Node |
| 规则核实清单 ⇄ `boundaryStatus` | U4 ⇄ U8 | `packages/domain/test/rules-verification.test.ts` | Node |

## 3. 运行方式

| 目的 | 命令 |
|---|---|
| 全部单元和集成测试（含覆盖率与阈值） | `npx vitest run --coverage` |
| 不含脚本项目的 Vitest | `npx vitest run --project domain --project persistence --project i18n --project ui --project web` |
| 只跑脚本项目 | `npx vitest run --project scripts` |
| 全部端到端（Chromium 两个视口） | `npm run build` 后 `npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop` |
| 单个端到端文件 | 同上，末尾加 `apps/web/e2e/<name>.spec.ts` |
| 一次完整验证 | `npm run verify` |

过滤：Vitest 用 `-t "<测试名>"` 或文件路径；Playwright 用 `--grep "<名称>"`。

## 4. 覆盖率目标（Standard 策略）

- 全项目行覆盖率不低于 80%（Testing Contract、团队实践）；阈值写在 `vitest.config.ts`，低于阈值命令退出非零。
- `packages/domain/src` 行覆盖率不低于 95%（`vitest.config.ts` 的 `coverage.thresholds`）。
- `scripts/` 不在覆盖率范围内，由 `--project scripts` 的单元测试保证。
- 每个组件至少覆盖正常流程和两个错误或边界情况（`construction.md` 阶段规则）。

## 5. 测试数据和环境

- 夹具来自 `packages/test-fixtures`（固定种子的确定性生成函数）；不提交生成后的大文件。
- 端到端沿用 `apps/web/e2e/fixtures.ts`；性能实测的备份 JSON 运行时生成到 `.tmp/perf/`，不提交。
- 存储测试每个用例前新建 fake-indexeddb 数据库。
- 端到端每个测试用独立的浏览器上下文；离线用例用 `context.setOffline(true)`，并先等 Service Worker 就绪。
- 性能和回滚脚本（`npm run perf`、`npm run rollback-check`）不是集成测试，不进 CI，发布前手动运行，结果在 `docs/release/performance.md` 和 `docs/release/rollback-check.md`。

## 6. 本地不能运行的集成检查

- Firefox 和 WebKit 上的端到端：由每周跨浏览器工作流运行，本机没有这两种引擎。
- 托管后的 HTTPS 和响应头检查：托管还没选定，见 `docs/release/hosting-checklist.md`。
- 人工走查（VoiceOver、200% 缩放、Firefox 和 Safari 打印、iOS 主屏幕图标）：见 `docs/release/accessibility-walkthrough.md` 和 `compatibility-walkthrough.md`，记录目前是空表。

## Sources

- `.kiro/aidlc-common/stages/construction/build-and-test.md`（Step 3 至 7，Standard 策略）
- 各单元 `construction/<unit>/code-generation/unit-test-instructions.md`
- 各单元 `construction/<unit>/code-generation/code-summary.md`
- `vitest.config.ts`、`apps/web/playwright.config.ts`、`package.json`
- `docs/release/performance.md`、`rollback-check.md`、`hosting-checklist.md`、`accessibility-walkthrough.md`、`compatibility-walkthrough.md`

## Assumptions & Open Questions

None.
