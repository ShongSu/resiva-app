# 构建与测试摘要：OAS 居住年限参考统计

## 构建状态

- `npm run verify` 通过（第三次；前两次停在两个新文件的 Prettier 格式，已用 Prettier 修好）。
- 没有新增依赖、环境变量或配置。数据格式保持第 4 版。

## 测试类型

| 类型 | 文件 | 运行位置 |
|---|---|---|
| 单元（计算规则） | `packages/domain/test/oas-residence.test.ts` | Node |
| 存储和备份 | `packages/persistence/test/householdFacts.test.ts`、`backup-roundtrip.test.ts` | Node + fake-indexeddb |
| 组件和集成 | `CalculationProvider.test.tsx`、`OasResultCard.test.tsx`、`ResultCards.test.tsx`、`PersonFormPage.test.tsx`、i18n 项目、`i18nCompleteness.test.tsx` | Node + jsdom |
| 端到端和无障碍 | `apps/web/e2e/overview.spec.ts`、`accessibility.spec.ts` | 真实浏览器：Chromium、WebKit 通过；Firefox 失败 |
| 性能 | `npm run perf -- --only NFR6.2,NFR6.14,NFR6.15` | 真实浏览器（Chromium） |

生成的说明文件：`build-instructions.md`、`integration-test-instructions.md`（Standard 策略）。没有单独的性能和安全说明文件（Standard 策略不要求）；性能命令和结果写在 `test-results.md` 第 5 节。

## 覆盖率

- 全仓库行覆盖率 96.7%，高于 80% 门槛；domain 包 95% 门槛由 vitest 配置检查通过。
- `oasResidence.ts` 行、分支 100%。

## Target Verification Matrix

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| TC-SUITE-GREEN | `code-generation-plan.md` Testing Contract（scope_floor） | 现有测试全部通过 | `npm run verify` 全部通过；单元命令 U1–U6 全部通过 | `test-results.md` B3、U1–U6 | build-and-test | Met |
| TC-STRATEGY | Testing Contract（standard：每组件 5–8 个，加关键边界的集成测试） | 每个组件 5–8 个以上测试和集成测试 | 计算 33、存储备份 4、计算入口 4、卡片 8、结果区 2、新建页 2、端到端 2 | `test-results.md` U2–U5、U7 | build-and-test | Met |
| TC-CI | Testing Contract / team.md "由 CI 检查" | 合并前 CI 运行 | 本计划不运行 CI Pipeline | — | — | N/A（the plan runs no CI Pipeline） |
| TEAM-COV-80 | team.md Testing Posture | 全仓库行覆盖率不低于 80% | 96.7% | `test-results.md` 第 4 节，`coverage/coverage-summary.json` | build-and-test | Met |
| TEAM-COV-DOMAIN-95 | 现有 vitest 覆盖率配置（domain 包） | domain 包行覆盖率不低于 95% | 门槛检查通过 | B3 `npm run test:coverage` 退出码 0 | build-and-test | Met |
| UNIT-CMDS | `unit-test-instructions.md` 第 1–7 条 | 每条命令退出码 0 | 第 1–6 条为 0；第 7 条为 1（Firefox 8 个失败） | `test-results.md` U1–U7 | build-and-test | Not Met |
| NFR1 | requirements.md | FR2、FR3 每条规则有测试，含列出的边界情形 | 33 个测试覆盖 E1–E14 和全部列出的边界 | U2 | build-and-test | Met |
| NFR2 | requirements.md | 达到现有覆盖率门槛 | 达到（见上两行） | B3 | build-and-test | Met |
| NFR3 | requirements.md | 总览重算耗时比加 OAS 之前增加不超过 20% | NFR6.14 +17.1%，NFR6.15 +18.5%，NFR6.2 +13.3%（两次共 10 个样本的中位数，对比 MVP 基线） | `test-results.md` 第 5 节 | build-and-test | Met |
| NFR4 | requirements.md | 不新增外部请求或脚本 | 构建产物检查和网络 / CSP 端到端测试通过；新代码没有网络调用 | B3（`check:dist`、`network-and-csp.spec.ts` 在 Chromium） | build-and-test | Met |
| NFR5 | requirements.md | 中英文齐全，过键一致性和词表检查 | 通过 | U6a、U6b、`OasResultCard.test.tsx` 禁用词测试 | build-and-test | Met |
| NFR6 | requirements.md | OAS 卡片过 axe，360 像素无横向滚动 | Chromium 移动、Chromium 桌面、WebKit 通过；Firefox 没跑到这一步（卡在引导） | U7（真实浏览器） | build-and-test | Met |
| NFR7 | requirements.md | 计算在 domain 包，不读系统日期，只经 CalculationProvider | ESLint 边界规则通过；domain 包里没有系统日期调用 | B3 `npm run lint`；代码审阅 | build-and-test | Met |

## 准备情况

- 可构建：是。
- 可测试：Chromium 和 WebKit 是；Firefox 否，首次引导提交后不跳转（本次没改引导，旧的引导测试同样失败）。
- 可部署：本计划没有部署阶段；托管仍未选定。

## 已知限制和遗留

- Firefox 端到端：首次引导提交后不跳转到总览，影响所有经过引导的端到端测试，原因还没查明。
- NFR3 基线来自另一天的运行；单次运行里 NFR6.15 有一次是 +21.4%。
- 门槛和条例措辞还没对照 S7、S8 原文核对（`docs/rules/rules-verification.md`）。
- 工作区未提交：本次全部改动，以及你自己改的 `apps/web/vite.config.ts`（`host: true`）。
