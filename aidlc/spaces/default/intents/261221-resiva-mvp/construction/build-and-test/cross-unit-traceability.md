# 跨单元最终覆盖关口（Cross-Unit Traceability）

## 1. 判定

**判定：不通过（有未覆盖的编号）。** 主持流程的一方已运行 `aidlc engine sensor-traceability --stage build-and-test`，结果 `pass: false`，未覆盖的编号是：`FR9.5`、`NFR2`、`NFR4`、`NFR5`、`NFR6`、`NFR14`、`AC2.8.1`。

| 未覆盖编号 | 传感器给出的原因 | 实际情况 |
|---|---|---|
| AC2.8.1，以及经它的 FR9.5 | `not_built`：U2 标为交给 U4，U4 的记录没有列出它 | 有测试：`citizenship-golden.test.ts` 的 T5（Node，通过）。追溯记录缺口 |
| NFR2 | `not_built`：U1 的 NFR2.7（HTTPS）标为推迟 | U8 已写托管清单，但托管未选定，HTTPS 本身未核对（矩阵 `Unverified`） |
| NFR4 | 没有任何单元的代码生成记录列出 NFR4.x | 无障碍要求有 axe 端到端测试（真实 Chromium，通过）；人工走查未做。追溯记录缺口加 `Unverified` |
| NFR5 | `not_built`：U2、U3、U4 的 NFR5.2 推迟到 U8，U8 记录未列出 | U8 的 `release-a11y.spec.ts` 已补测（真实 Chromium，通过）。追溯记录缺口 |
| NFR6 | `not_built`：NFR6.6、NFR6.9（U8 记录未列出，实测已达到）；NFR6.13（分页未做） | NFR6.13 是真实未覆盖，产品负责人已决定推迟；其余是记录缺口 |
| NFR14 | 没有任何单元的代码生成记录列出 NFR14.x | 覆盖率 96.65%（域层 99.29%），测试全部通过。追溯记录缺口 |

AC8.3.2 在传感器里算作已覆盖（U1 的 `N/A` 说明被接受），下面第 3 节的手工汇总把它列为缺口，以传感器为准。第 2 节至第 4 节是此前按八个 `traceability.json` 手工汇总的明细，保留作参考。

## 2. 汇总

| 项 | 数量 |
|---|---|
| 八个单元记录的不同编号（验收标准和 NFR） | 237 |
| 至少有一个单元标为 `OK`（已构建，有目标文件） | 231 |
| 没有任何单元标为 `OK` | 6（见第 3 节） |
| 反向条目（`reverse`，产出了但追溯不到上游的内容） | 0（八个单元都是 0） |
| 单元内 `GAP` 或 `ORPHAN` | 0 |

各单元的记录行数（`OK` / `N/A` / `Deferred`）：

| 单元 | 上游编号 | OK | N/A | Deferred |
|---|---|---|---|---|
| u1-walking-skeleton | 53 | 51 | 1（AC8.3.2） | 1（NFR2.7） |
| u2-household-profiles | 27 | 24 | 0 | 3（AC2.8.1、NFR6.6、NFR5.2） |
| u3-travel-ledger | 36 | 27 | 6（NFR6.1、NFR6.5、NFR7.1、NFR6.6、NFR6.8、NFR6.7） | 3（NFR6.9、NFR6.13、NFR5.2） |
| u4-citizenship-results | 38 | 34 | 2（NFR6.9、NFR6.10） | 2（NFR6.13、NFR5.2） |
| u5-planner | 28 | 25 | 2（NFR6.14、NFR6.15） | 1（NFR6.13） |
| u6-reports-backup | 39 | 39 | 0 | 0 |
| u7-import-calendar | 21 | 21 | 0 | 0 |
| u8-release | 13 | 13 | 0 | 0 |

## 3. 未覆盖的编号（发现）

| 编号 | 内容 | 谁交给谁 | 现状 | 严重程度 |
|---|---|---|---|---|
| AC8.3.2 | 飞行模式下导出 CSV 或报告，导出成功 | U1 标为 `N/A`，理由"CSV 和报告导出在 U6 构建，离线导出随 U6 一起实现和测试"（`handed_off`：U1 到 U6） | U6 的 `traceability.json` 没有列出 AC8.3.2。测试存在：`apps/web/e2e/backup-reports.spec.ts` 的"export, restore, reset and the report all work with no network"（真实 Chromium，断网，已通过） | 追溯记录缺口；功能有测试证据 |
| AC2.8.1 | 40 天排除期从入籍天数里扣除 | U2 标为 `Deferred`，交给 u4-citizenship-results（`handed_off`：U2 到 U4） | U4 的 `traceability.json` 没有列出 AC2.8.1（同一组的 AC2.8.2 由 U2 自己构建，在 U2 的记录里是 `OK`）。测试存在：`packages/domain/test/golden/citizenship-golden.test.ts` 的 "T5: a 40-day exclusion period removes 40 days from citizenship only"（Node，已通过）；U4 `functional-spec.md` 的 T5 也引用 AC2.8.1 | 追溯记录缺口；功能有测试证据 |
| NFR6.6 | 打开人员详情少于 1 秒 | U2 标为 `Deferred` 到 u8-release | U8 的记录里没有。性能实测在 `docs/release/performance.md`（110 ms，达到）；矩阵里 `Met` | 追溯记录缺口；有实测 |
| NFR5.2 | 人员详情在 360 px 的触摸目标 | U2、U3、U4 标为 `Deferred` 到 u8-release | U8 的记录里没有。U8 的 NFR5.8 把它补做：`release-a11y.spec.ts` 通过（真实 Chromium） | 追溯记录缺口；有测试 |
| NFR6.9 | 打开出行页少于 1 秒 | U3 标为 `Deferred`，U4 标为 `N/A`（数值实测列入 U8） | U8 的记录里没有。实测 268 ms，达到 | 追溯记录缺口；有实测 |
| NFR6.13 | 出行列表分页或虚拟滚动 | U3、U4、U5 标为 `Deferred` 到 u8-release | U8 没有构建它：NFR6.10 未达标时本应加分页或虚拟滚动，产品负责人决定推迟。矩阵里 `Not Met` | 真实未覆盖（已决定推迟，见 `build-and-test-summary.md`） |

另外，U1 标为 `Deferred` 的 NFR2.7（HTTPS）在 U8 的记录里是 `OK`，目标文件是 `docs/release/hosting-checklist.md`（清单已写，托管选定后才执行）。这是"清单已构建"，不代表 HTTPS 已核对；矩阵里 NFR2.7 是 `Unverified`。

## 4. 每个编号的覆盖（`OK`，按单元和目标文件）

每个 `OK` 的编号都对应一个已构建的目标文件或测试文件。下面按"目标文件 <= 编号"列出，每个单元取其 `traceability.json` 里第一个目标文件。

### u1-walking-skeleton

- `apps/web/src/features/onboarding/OnboardingFlow.tsx` <= AC1.1.1、AC1.3.1
- `apps/web/src/features/onboarding/OnboardingFlow.test.tsx` <= AC1.1.2、AC1.3.2、AC1.3.3
- `packages/i18n/src/zh-Hans.json` <= AC1.2.1、NFR3.1；`packages/i18n/src/en-CA.json` <= AC1.2.2
- `apps/web/e2e/onboarding.spec.ts` <= AC1.4.1；`apps/web/e2e/network-and-csp.spec.ts` <= AC1.4.2、NFR1.1
- `apps/web/src/features/family/PersonFormPage.tsx` <= AC2.1.1；`apps/web/src/features/people/PersonFields.tsx` <= AC2.1.2；`apps/web/src/app/CalculationProvider.tsx` <= AC2.1.3、NFR6.4
- `packages/domain/test/golden/pr-golden.test.ts` <= AC2.5.1、AC2.6.2、AC3.1.2、AC3.1.3、AC4.1.2、AC4.1.4、AC4.2.2
- `packages/domain/src/engine/days.ts` <= AC2.6.1、NFR6.5；`apps/web/src/features/family/CoverageSection.tsx` <= AC2.6.3
- `apps/web/src/features/trips/TripForm.tsx` <= AC3.1.1；`apps/web/src/features/trips/TripsPage.test.tsx` <= AC3.1.4
- `packages/domain/src/engine/prResidency.ts` <= AC4.1.1、AC4.2.1、NFR6.1；`packages/ui/src/components/result-card.tsx` <= AC4.1.3
- `apps/web/src/features/settings/SettingsPage.tsx` <= AC8.1.1；`packages/i18n/src/index.ts` <= AC8.1.2；`apps/web/e2e/offline.spec.ts` <= AC8.3.1
- NFR：`apps/web/vite.config.ts` <= NFR6.2；`packages/domain/src/engine/intervals.ts` <= NFR6.3；`apps/web/playwright.config.ts` <= NFR5.1；`packages/domain/test/scale.test.ts` <= NFR7.1；`apps/web/csp-plugin.ts` <= NFR1.2、NFR2.1；`eslint.config.js` <= NFR2.2、NFR10.1；`packages/persistence/src/householdFactsRepository.ts` <= NFR2.3；`package-lock.json` <= NFR2.4；`scripts/audit-check.mjs` <= NFR2.5；`packages/persistence/src/storagePersistence.ts` <= NFR3.2；`apps/web/src/lib/logErrorCode.ts` <= NFR12.1；`.github/workflows/ci.yml` <= NFR10.2、NFR2.6；`packages/test-fixtures/src/builders.ts` <= NFR12.2；`apps/web/src/app/AppShell.tsx` <= NFR12.3

### u2-household-profiles

- `apps/web/src/features/family/ManageSection.tsx` <= AC2.2.1、AC2.3.1；`apps/web/e2e/household.spec.ts` <= AC2.2.2、NFR1.3
- `packages/persistence/src/householdFactsRepository.ts` <= AC2.3.2、NFR6.7；`apps/web/src/features/family/PersonDetail.test.tsx` <= AC2.3.3、NFR3.3、NFR12.4
- `apps/web/src/features/family/StatusTimelineSection.tsx` <= AC2.4.1；`packages/domain/test/intervals.test.ts` <= AC2.4.2、NFR7.2；`packages/domain/src/contracts/validation.ts` <= AC2.4.3
- `apps/web/src/features/family/SpecialCasesSection.tsx` <= AC2.7.1、AC2.8.2；`packages/persistence/test/householdFacts-u2.test.ts` <= AC2.7.2、NFR6.8、NFR3.4、NFR2.9；`apps/web/src/features/family/DocumentsSection.tsx` <= AC2.9.1、NFR3.5
- `packages/domain/src/engine/prResidency.ts` <= NFR6.1；`packages/domain/src/engine/days.ts` <= NFR6.5；`packages/domain/test/contracts-u2.test.ts` <= NFR2.8

### u3-travel-ledger

- `apps/web/src/features/trips/TripForm.tsx` <= AC3.2.1、AC3.5.1；`apps/web/src/features/trips/TripsFlows.test.tsx` <= AC3.2.2、NFR12.5
- `packages/persistence/test/trips-u3.test.ts` <= AC3.3.1、AC3.5.3、AC3.7.2、NFR6.12、NFR7.3、NFR8.4
- `packages/domain/src/engine/tripPlan.ts` <= AC3.4.1、NFR8.5；`apps/web/e2e/trips.spec.ts` <= AC3.5.2、NFR5.3、NFR1.4
- `packages/domain/src/contracts/validation.ts` <= AC3.5.4、NFR2.10；`apps/web/src/features/trips/TripScopeDialog.tsx` <= AC3.6.1；`packages/domain/test/trips-plan.test.ts` <= AC3.6.2、NFR2.12
- `apps/web/src/features/trips/TripDeleteDialog.tsx` <= AC3.7.1；`apps/web/src/features/trips/TripsPage.tsx` <= AC3.8.1；`apps/web/src/features/trips/TripFilters.tsx` <= AC3.8.2
- `packages/persistence/src/householdFactsRepository.ts` <= NFR6.10、NFR6.11；`apps/web/src/features/trips/TripChangePreviewDialog.tsx` <= NFR3.6；`packages/domain/src/contracts/countries.ts` <= NFR2.11

### u4-citizenship-results

- `apps/web/src/features/overview/PrResultCard.tsx` <= AC4.3.1；`apps/web/src/features/overview/DocumentReminders.test.tsx` <= AC4.3.2、AC4.11.2
- `packages/domain/test/golden/citizenship-golden.test.ts` <= AC4.4.1、AC4.4.2、AC4.4.3；`packages/domain/src/engine/citizenshipResidency.ts` <= AC4.4.4
- `apps/web/src/features/overview/CitizenshipResultCard.tsx` <= AC4.5.1；`apps/web/src/features/overview/OverviewSafety.test.tsx` <= AC4.5.2、NFR12.6
- `packages/domain/src/engine/prResidency.ts` <= AC4.6.1；`packages/domain/src/engine/decide.ts` <= AC4.7.1、AC4.7.3；`apps/web/src/features/overview/MissingInfoList.tsx` <= AC4.7.2
- `packages/domain/test/engine-u4.test.ts` <= AC4.8.1、NFR8.7；`apps/web/src/features/overview/ExplanationPanel.tsx` <= AC4.9.1；`apps/web/e2e/overview.spec.ts` <= AC4.9.2、NFR5.4、NFR1.5
- `packages/i18n/test/i18n.test.ts` <= AC4.9.3、NFR11.5；`apps/web/src/features/overview/DocumentReminders.tsx` <= AC4.11.1
- NFR：`packages/domain/src/engine/scan.ts` <= NFR6.14；`apps/web/src/app/CalculationProvider.cache.test.tsx` <= NFR6.15；`apps/web/src/features/overview/ExplanationPanel.test.tsx` <= NFR6.16；`packages/persistence/test/settings-u4.test.ts` <= NFR6.17、NFR3.7；`packages/domain/test/fixtures-u4.test.ts` <= NFR7.4；`apps/web/src/features/overview/ResultCards.test.tsx` <= NFR8.6；`apps/web/src/lib/eslintGuards.test.ts` <= NFR13.4；`packages/persistence/src/settingsRepository.ts` <= NFR2.13；`packages/domain/src/engine/rules.ts` <= NFR2.14；`apps/web/src/lib/calculationDate.ts` <= NFR2.15

### u5-planner

- `apps/web/src/features/planner/PlannedTripsTab.tsx` <= AC5.1.1；`apps/web/src/features/planner/PlannedTab.test.tsx` <= AC5.1.2、NFR6.22；`apps/web/src/features/planner/ComparisonResults.tsx` <= AC5.2.1
- `packages/domain/test/golden/planner-golden.test.ts` <= AC5.2.2、AC5.3.2；`packages/persistence/test/planner-u5.test.ts` <= AC5.2.3；`packages/domain/src/engine/planner.ts` <= AC5.3.1、NFR8.11；`apps/web/src/features/planner/ConvertToActualDialog.tsx` <= AC5.4.1
- NFR：`packages/domain/src/engine/projection.ts` <= NFR6.18；`packages/domain/test/planner-u5.test.ts` <= NFR6.19；`apps/web/src/features/planner/planner.worker.ts` <= NFR6.20；`apps/web/src/features/planner/PlannerProvider.tsx` <= NFR6.21；`packages/persistence/src/plannerRepository.ts` <= NFR7.5、NFR8.9、NFR2.16；`apps/web/e2e/planner.spec.ts` <= NFR5.5；`apps/web/src/lib/eslintGuards.test.ts` <= NFR8.8；`packages/persistence/src/householdFactsRepository.ts` <= NFR8.10；`packages/i18n/test/i18n.test.ts` <= NFR13.5；`packages/domain/src/contracts/planner.ts` <= NFR2.17；`apps/web/src/lib/logErrorCode.ts` <= NFR12.7；`scripts/check-dist.mjs` <= NFR1.6；`packages/persistence/src/migrations/index.ts` <= NFR3.8

### u6-reports-backup

- `apps/web/src/features/reports/TripCsvExportPanel.tsx` <= AC6.1.1；`packages/domain/src/import/csvWriter.ts` <= AC6.1.2、NFR2.22；`apps/web/src/features/reports/ReportDocument.tsx` <= AC6.2.1；`apps/web/src/features/reports/ReportDisclaimer.tsx` <= AC6.2.2；`apps/web/src/features/reports/ReportResults.tsx` <= AC6.3.1
- `apps/web/src/features/backup/BackupExportDialog.tsx` <= AC7.1.1；`packages/persistence/src/backup/payload.ts` <= AC7.1.2；`apps/web/src/features/backup/RestoreDialog.tsx` <= AC7.2.1、NFR8.21；`packages/persistence/test/backup-roundtrip.test.ts` <= AC7.2.2、NFR8.17；`packages/persistence/src/backup/checkBackup.ts` <= AC7.2.3
- `packages/persistence/src/dataTransaction.ts` <= AC7.2.4、NFR8.19、NFR7.7、NFR8.15；`apps/web/src/features/privacy/PrivacySection.tsx` <= AC7.3.1、AC7.3.2；`apps/web/src/features/backup/BackupReminderSettings.tsx` <= AC7.4.1；`apps/web/src/features/overview/BackupReminderBanner.tsx` <= AC7.4.2；`apps/web/src/features/privacy/ResetDataDialog.tsx` <= AC7.5.1、NFR3.10；`apps/web/src/features/privacy/ResetDataDialog.test.tsx` <= AC7.5.2
- NFR：`packages/persistence/test/backup-u6.test.ts` <= NFR6.27、NFR6.29、NFR8.18；`apps/web/src/features/backup/useRestoreCheck.ts` <= NFR6.28；`packages/persistence/test/import-u7.test.ts` <= NFR6.32、NFR6.24；`packages/domain/test/backup-u6.test.ts` <= NFR6.30；`apps/web/src/features/reports/CalculationReportPanel.tsx` <= NFR6.31；`apps/web/src/features/reports/print.css` <= NFR5.7；`apps/web/src/features/backup/readBackupFile.ts` <= NFR2.21；`packages/persistence/src/db.ts` <= NFR8.16；`packages/persistence/src/migrations/index.ts` <= NFR8.20；`apps/web/src/lib/logErrorCode.ts` <= NFR12.9；`apps/web/e2e/backup-reports.spec.ts` <= NFR13.7、NFR1.8

### u7-import-calendar

- `packages/domain/src/import/template.ts` <= AC3.9.1；`apps/web/src/features/import/ImportPreview.tsx` <= AC3.9.2、NFR6.26；`packages/persistence/src/dataTransaction.ts` <= AC3.9.3、NFR8.13；`apps/web/src/features/calendar/DayCell.tsx` <= AC4.10.1；`packages/domain/src/engine/calendar.ts` <= AC4.10.2
- NFR：`packages/persistence/test/import-u7.test.ts` <= NFR6.24、NFR8.12；`apps/web/src/features/import/useImportCheck.ts` <= NFR6.23；`packages/domain/src/import/overlapIndex.ts` <= NFR2.20；`apps/web/src/features/calendar/useCalendarData.ts` <= NFR6.25；`packages/domain/src/import/csvParser.ts` <= NFR7.6；`apps/web/e2e/import-calendar.spec.ts` <= NFR5.6、NFR1.7；`apps/web/src/features/import/readCsvFile.ts` <= NFR2.18；`packages/domain/test/import/csvParser.test.ts` <= NFR2.19；`apps/web/src/features/import/ImportCheckProgress.test.tsx` <= NFR3.9；`apps/web/src/lib/logErrorCode.ts` <= NFR12.8；`packages/domain/test/calendar-u7.test.ts` <= NFR8.14；`packages/i18n/test/i18n.test.ts` <= NFR13.6

### u8-release

- `apps/web/src/features/settings/InstallSection.tsx` <= AC8.2.1；`apps/web/src/features/settings/useInstallPrompt.ts` <= AC8.2.2；`apps/web/src/features/settings/about/AboutSection.tsx` <= AC8.4.1、NFR3.11；`apps/web/src/features/settings/RuleSourcesSection.tsx` <= AC8.4.2
- NFR：`docs/release/hosting-checklist.md` <= NFR2.7、NFR2.25；`apps/web/src/components/OfficialLink.tsx` <= NFR1.9；`packages/i18n/test/wording-release.test.ts` <= NFR13.8；`packages/domain/test/rules-verification.test.ts` <= NFR13.9；`scripts/lib/distChecks.mjs` <= NFR2.23；`scripts/licenses.mjs` <= NFR2.24；`scripts/test/release-docs.test.ts` <= NFR12.10

## 5. 与矩阵的关系

- 追溯关口只说明"有没有构建和测试它"；目标是否达到由 `build-and-test-summary.md` 的矩阵判定。例如 NFR2.7、NFR2.25 在这里是 `OK`（清单文件已构建），在矩阵里是 `Unverified`（托管没选定，无法核对）。
- 浏览器行为目标的证据范围：端到端引用的文件都在真实 Chromium 里运行；组件测试（`*.test.tsx`）在 jsdom 里运行，是集成证据，不是浏览器证据。

## Sources

- `.kiro/aidlc-common/stages/construction/build-and-test.md`（Step 10）
- `construction/u1-walking-skeleton` 至 `construction/u8-release` 的 `code-generation/traceability.json`（汇总来源，手工）
- `inception/user-stories/` 下的 AC8.3.2、AC2.8.1 原文
- `construction/u4-citizenship-results/functional-design/functional-spec.md`（T5 引用 AC2.8.1）
- `apps/web/e2e/backup-reports.spec.ts`、`packages/domain/test/golden/citizenship-golden.test.ts`（交接项的测试证据）
- `docs/release/performance.md`（NFR6.6、NFR6.9 实测）

## Assumptions & Open Questions

- [assumption] 由于 `aidlc engine sensor-traceability` 被权限规则拒绝，本文用各单元 `code-generation/traceability.json` 的 `coverage` 汇总；"未覆盖"的判定沿用阶段文件的规则（一个单元标 `N/A` 或 `Deferred` 并交给另一个单元，而接收单元没有构建记录）。
- [Q1] 请用有权限的会话重跑 `aidlc engine sensor-traceability --stage build-and-test`，并用它的 `handed_off` 和未覆盖列表核对第 3 节；两个交接缺口（AC8.3.2、AC2.8.1）是否需要在审批关口让产品负责人决定补记录，还是接受现有测试作为证据。
