# 测试结果：OAS 居住年限参考统计

日期：2026-12-27。工作区：`main`，HEAD `b83ba13` 加本次未提交的改动。

## 1. 构建

| # | 命令 | 退出码 | 结果 |
|---|---|---|---|
| B1 | `npm run verify`（第一次） | 1 | 停在 Prettier 检查：`OasResultCard.tsx`、`OasResultCard.test.tsx` 格式不对 |
| B1-fix | `npx prettier --write apps/web/src/features/overview/OasResultCard.tsx apps/web/src/features/overview/OasResultCard.test.tsx` | 0 | 两个文件已格式化（阶段内修复第 1 次） |
| B2 | `npm run verify`（第二次） | 1 | 仍停在 Prettier 检查：上一步写入还没落盘就开始了检查；单独 `npx prettier --check` 该文件通过 |
| B3 | `npm run verify`（第三次） | 0 | 格式、ESLint、类型检查、带覆盖率的全部单元测试、审计、许可证、构建、产物检查、Chromium 端到端（84 个通过，5.5 分钟）全部通过 |

## 2. 单元测试命令（`unit-test-instructions.md`，去重后各跑一次）

| # | 命令 | 退出码 | 结果 |
|---|---|---|---|
| U1 | `npx vitest run packages/domain/test/engine-u4.test.ts apps/web/src/features/overview/ResultCards.test.tsx` | 0 | 2 个文件，38 个通过 |
| U2 | `npx vitest run packages/domain/test/oas-residence.test.ts` | 0 | 33 个通过 |
| U3 | `npx vitest run packages/persistence/test/householdFacts.test.ts packages/persistence/test/backup-roundtrip.test.ts` | 0 | 26 个通过 |
| U4 | `npx vitest run apps/web/src/app/CalculationProvider.test.tsx` | 0 | 9 个通过 |
| U5 | `npx vitest run apps/web/src/features/overview/OasResultCard.test.tsx apps/web/src/features/overview/ResultCards.test.tsx apps/web/src/features/family/PersonFormPage.test.tsx` | 0 | 43 个通过 |
| U6a | `npx vitest run --project i18n` | 0 | 73 个通过 |
| U6b | `npx vitest run apps/web/src/app/i18nCompleteness.test.tsx` | 0 | 4 个通过 |
| U7-env | `npx playwright install firefox webkit` | 0 | 本机补装 Firefox 162.0.1、WebKit 27.2（环境准备，阶段内修复第 2 次） |
| U7 | `npx playwright test --config apps/web/playwright.config.ts apps/web/e2e/overview.spec.ts apps/web/e2e/accessibility.spec.ts` | 1 | 32 个里 24 个通过、8 个失败：Chromium 移动、Chromium 桌面、WebKit 各 8 个全部通过；Firefox 桌面 8 个全部失败 |

## 3. 失败详情

U7 的 8 个 Firefox 失败都在同一处：`apps/web/e2e/fixtures.ts:274` 的 `completeOnboarding`，点了首次引导的"Get started"之后，5 秒内没有出现 `overview-page`；页面停在引导第 3 步，表单已填好（Test Mom、Canada、2019-01-01）。失败的包括本次没改过的旧测试（例如"a future calculation date shows the hint..."）。

为判断是不是本次引入的，单独运行了没有任何改动的引导测试：

| # | 命令 | 退出码 | 结果 |
|---|---|---|---|
| D1 | `npx playwright test --config apps/web/playwright.config.ts apps/web/e2e/onboarding.spec.ts --project=firefox-desktop` | 1 | 2 个全部失败，同一处 |

诊断：Firefox 下首次引导提交后不跳转到总览。本次没有改动首次引导（`OnboardingFlow.tsx`、`PersonFields.tsx` 都没动），所以原因不在本次的代码里；但本机之前从没装过 Firefox，无法证明 MVP 时就这样。MVP 已把 Firefox 和 WebKit 记为未验证的已知事项。

## 4. 覆盖率（B3 的 `npm run test:coverage`）

| 范围 | 行 | 分支 | 函数 |
|---|---|---|---|
| 全仓库 | 96.7%（6,053 / 6,259） | 87.8% | 95.54% |
| `apps/web/src/app/CalculationProvider.tsx` | 97.97% | 80.61% | 100% |
| `packages/domain/src/engine/oasResidence.ts` | 100%（代码生成阶段按文件测得） | 100% | 100% |

项目的覆盖率门槛（全仓库 80%，domain 包 95%）由 vitest 配置检查，B3 通过。

## 5. 性能（NFR3）

命令：`npm run perf -- --only NFR6.2,NFR6.14,NFR6.15 --skip-build`，运行两次（P1、P2），每次每项 5 个样本，结果在 `.tmp/perf/performance-smoke.md`。基线是 MVP 发布前的实测（`docs/release/performance.md`，另一天、同一台机器、同一脚本）。

| 项 | 基线中位数 | P1 中位数 | P2 中位数 | 两次 10 个样本的中位数 | 增加 |
|---|---|---|---|---|---|
| NFR6.2 打开总览到全部结果出现 | 615 ms | 684 ms | 701 ms | 697 ms | +13.3% |
| NFR6.14 改计算日期到 20 人全部更新 | 245 ms | 283 ms | 289 ms | 287 ms | +17.1% |
| NFR6.15 改计算日期到第一张卡片更新 | 248 ms | 301 ms | 288 ms | 294 ms | +18.5% |

说明：P1 里 NFR6.15 单次是 +21.4%；10 个样本合起来的中位数在 20% 以内。基线不是同一次运行测的，结果有这次运行之间的波动。性能夹具里的人没有出生日期，所以 OAS 计算走的是最短路径；测量的卡片数仍是 PR 和入籍的 40 张。

## 6. 目标核对（最终）

见 `build-and-test-summary.md` 的 Target Verification Matrix。

## 7. 已知偶发测试

U4 `OverviewPage.test.tsx` "follows today by default..."、U4 `SettingsAnalysis.test.tsx` "sets the margin..."：B3 里都通过，没有重跑，没有修改。

## 8. 失败处理

- 阶段内修复用了 2 次：Prettier 格式化两个新文件；补装 Firefox 和 WebKit。
- 失败原因不在本次生成的代码里，没有找到可替换的修法，按无修法的方式询问产品负责人。
- 产品负责人选择 **Accept failure**（2026-12-27）：Firefox 端到端失败作为已知问题记录，进入本阶段审批。
