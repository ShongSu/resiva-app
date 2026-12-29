# 构建测试摘要：申请进度卡片和时间线

## 总体状态
- **构建：** 成功（`npm run build`、`npm run check:dist` 通过）。
- **测试：** 未全部通过。全仓库单元和集成测试 1800 个里有 2 个失败，都在新加的 `scripts/test/perfJudge.test.ts`（测试本身的期望值写错了，见 `test-results.md`）。
- **目标：** 3 项 Not Met（TC-SUITE、NFR4.5、NFR4.7），其余 Met 或 N/A。
- **结论：** 本阶段有失败；产品负责人选择接受这些失败并进入审批（见"产品负责人的决定"）。

## 前提
- Node（`.nvmrc`）、`npm ci`、Playwright 浏览器。没有环境变量和本地服务。

## 生成的测试说明
| 文件 | 内容 |
|---|---|
| `build-instructions.md` | 安装、构建、构建检查、完整检查 |
| `integration-test-instructions.md` | 各层边界的测试和运行环境（Standard 策略要求） |
| `performance-test-instructions.md` | NFR8.1、NFR8.2 的运行方式和测量范围 |

没有单独的安全测试说明：安全要求 NFR4.x 由单元、集成和端到端测试覆盖，计划没有 SAST/DAST 阶段。

## 覆盖率要求
- 全仓库代码行覆盖率不低于 80%；`packages/domain/src/**` 不低于 95%。本计划没有工作单元，所以没有按单元的覆盖率目标。

## Target Verification Matrix
| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| TC-COV-ALL | `code-generation-plan.md` Testing Contract；`team.md` Testing Posture；`vitest.config.ts` | 全仓库行覆盖率 ≥ 80% | 96.23% | `npx vitest run --coverage --coverage.reportOnFailure`（全量，Node + jsdom），没有门槛错误 | build-and-test | Met |
| TC-COV-DOMAIN | `vitest.config.ts` thresholds；`unit-test-instructions.md` | `packages/domain/src/**` 行覆盖率 ≥ 95% | 达到（同一次运行没有报门槛错误） | 同上 | build-and-test | Met |
| TC-SUITE | Testing Contract scope_floor；`org.md` | 现有测试保持通过，全部测试通过 | 1798 通过，2 失败 | `npm run verify` 第 4 步失败：`scripts/test/perfJudge.test.ts` 的 `judgeOverhead` 两个测试 | build-and-test | Not Met |
| TC-REGRESSION | Testing Contract scope_floor | 有针对本次改动的测试 | 新增领域 53、存储 16、界面 22、端到端 4、性能 2 项 | `code-summary.md`；全量运行 | build-and-test | Met |
| TC-CI | Testing Contract | 合并前在 CI 跑测试 | — | 本计划不运行 CI Pipeline | — | N/A（the plan runs no CI Pipeline） |
| TC-LINT | `team.md` Code Style | prettier、eslint、typecheck 无错误 | 通过 | `npm run verify` 第 1–3 步 | build-and-test | Met |
| TC-DIST | 现有发布检查 | `audit:check`、`licenses:check`、`check:dist` 通过 | 通过；首屏 JS 256,157 字节（gzip），上限 307,200 | 单独运行这三条命令 | build-and-test | Met |
| NFR1.1 | `reliability-requirements.md` | 第 4 版升到第 5 版，13 张表不变，申请表为空 | 通过 | `migrations.test.ts`（Node + fake-indexeddb） | build-and-test | Met |
| NFR1.2 | 同上 | 升级出错时保持第 4 版内容 | 通过 | `migrations.test.ts`"upgrade 抛错：整个升级回滚，用版本 4 的定义仍能原样打开" | build-and-test | Met |
| NFR2.1 | 同上 | 第 2–4 版备份能恢复 | 通过 | `backup-check.test.ts`、`backup-u6.test.ts` | build-and-test | Met |
| NFR2.2 | 同上 | 第 4 版恢复点升级后能预览、恢复 | 通过 | `backup-roundtrip.test.ts` | build-and-test | Met |
| NFR2.3 | 同上 | 第 5 版往返逐字段一致 | 通过 | `backup-roundtrip.test.ts`；端到端"导出、重置、恢复后申请还在"（真实 Chromium） | build-and-test | Met |
| NFR2.4 | 同上 | 第 6 版及以上被拒绝 | 通过 | `backup-check.test.ts`；端到端 T-22（`backup-v6.json`，真实 Chromium） | build-and-test | Met |
| NFR2.5 | 同上 | 删除和清空不留申请 | 通过 | `packages/persistence/test/applications.test.ts` | build-and-test | Met |
| NFR2.6 | 同上 | 写入失败显示提示，弹窗和内容保留 | 通过 | `ApplicationsSection.test.tsx`（jsdom） | build-and-test | Met |
| NFR3.1 | `performance-requirements.md` | `application` 通知后不调用计算 | 通过 | `CalculationProvider.test.tsx` | build-and-test | Met |
| NFR3.2 | 同上 | `application` 通知后规划不重新加载 | 通过 | `PlannerProvider.test.tsx` | build-and-test | Met |
| NFR3.3 | 同上 | 现有黄金测试和规则测试全部通过 | 通过（domain 项目全部通过） | 全量运行 | build-and-test | Met |
| NFR4.1 | `security-requirements.md` | 无网络请求；网络和 CSP 端到端通过；`check:dist` 通过 | 通过 | 端到端 94 个通过（真实 Chromium）；`check:dist` | build-and-test | Met |
| NFR4.2 | 同上 | 没有号码栏位，有提示 | 通过 | `entities.ts` 严格结构；`ApplicationsSection.test.tsx` | build-and-test | Met |
| NFR4.3 | 同上 | 保存前和存储层按同一套规则校验 | 通过 | `packages/domain/test/applications.test.ts`、`packages/persistence/test/applications.test.ts` | build-and-test | Met |
| NFR4.4 | 同上 | 50/40 上限，超限拒绝 | 通过 | 同上；`backup-check.test.ts`（`LIMIT_EXCEEDED`） | build-and-test | Met |
| NFR4.5 | 同上 | 恢复前对申请行使用与保存相同的形状和规则 | 部分：结束状态与结束日期是否一致、"其他"是否有名称、预设是否重复都没有检查 | `checkBackup.ts`、`applicationRows.ts` 代码核对；代码生成审阅 R-02 | build-and-test | Not Met |
| NFR4.6 | 同上 | 明文存储提示，中英文 | 通过 | `ApplicationsSection.test.tsx`；i18n 测试 | build-and-test | Met |
| NFR4.7 | 同上 | 名称、备注按原样文字显示 | 不成立：备注和"其他"名称经 `t()` 插值，i18n 开了 `escapeValue: true`，`&`、`'`、`<` 会显示成 `&amp;`、`&#39;`、`&lt;` | `packages/i18n/src/index.ts` 第 66 行；`ApplicationsSection.tsx` 第 180 行；代码生成审阅 R-01 | build-and-test | Not Met |
| NFR4.8 | 同上 | 只用虚构数据 | 通过 | 端到端夹具 `SENSITIVE_VALUES` 网络检查；测试数据核对 | build-and-test | Met |
| NFR5 | `observability-requirements.md` NFR5.1 | 新文案中英文齐全，通过词表检查 | 通过 | `npx vitest run --project i18n`（73）；`i18nCompleteness.test.tsx`（4） | build-and-test | Met |
| NFR6 | 同上 NFR6.1 | axe 无 serious/critical；360 像素无横向滚动 | 通过 | `accessibility.spec.ts`、`applications.spec.ts`（真实 Chromium 手机和桌面） | build-and-test | Met |
| NFR7 | 同上 NFR7.1、NFR7.2 | 只记错误码；覆盖率达到；规定的 FR 都有测试 | 错误码和覆盖率达到；但全部测试通过这一条见 TC-SUITE | `ApplicationsSection.test.tsx`（`console.error` 只输出错误码）；覆盖率运行 | build-and-test | Met |
| NFR8.1 | `performance-requirements.md` | 有申请不超过无申请的 1.2 倍且多出 ≤ 150 ms（原文 ≤ 20%） | 无申请 758 ms，有申请 768 ms（慢 1.2%，多 9 ms） | `npm run perf -- --only NFR8.1,NFR8.2 --skip-build`（真实 Chromium，4 倍降速，各 5 次）；`.tmp/perf/performance-smoke.md` | build-and-test | Met |
| NFR8.2 | 同上 | 上限数据下"申请"分组少于 1 秒 | 139 ms | 同上 | build-and-test | Met |
| NFR8.3 | `scalability-requirements.md` | 上限 50/40，家庭最多 1,000 行 | 上限由校验和备份检查执行；性能夹具按上限生成 | `validation.ts`、`scale.ts` | build-and-test | Met |
| NFR8.4 | 同上 | 上限数据下仍可用 | NFR8.1、NFR8.2 都达到 | 同 NFR8.1 | build-and-test | Met |

## 就绪评估
- **可以构建：** 是。
- **可以测试：** 是。全部命令都能在本机运行。
- **可以部署：** 否。3 项目标未达到；本计划也不包含部署阶段。

## 已知限制和遗留事项
- **Firefox：** firefox-desktop 端到端在本机因为 `navigator.storage.persist()` 不返回而失败。这是已有问题，产品负责人在代码生成阶段已接受为已知失败。每周的 `.github/workflows/cross-browser.yml` 会在 Firefox 上跑全部项目，所以那里也会显示这些失败。新的申请端到端场景没有在 Firefox 上验证过。webkit-mobile 在代码生成阶段全部通过，本阶段没有重跑。
- **NFR8.1 的范围：** 计时不包括申请卡片本身的渲染（审阅 R-04）。
- **正式性能报告：** `docs/release/performance.md` 只能在工作区没有未提交改动时运行，本次只写了 `.tmp/perf/performance-smoke.md`。
- 代码生成审阅的 R-03、R-05、R-06、R-07 已在审批时作为风险接受。

## 产品负责人的决定
2026-12-28，产品负责人选择 **Accept failure**：TC-SUITE、NFR4.5、NFR4.7 三项按已接受的失败记录，判定保持 Not Met，不回到代码生成。候选修复（约 1–1.5 小时，见 `test-results.md` 的"失败处理"）留作后续工作。
