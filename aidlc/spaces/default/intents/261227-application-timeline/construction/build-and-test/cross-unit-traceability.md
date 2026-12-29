# 跨单元追溯：申请进度卡片和时间线

来源：`aidlc engine sensor-traceability --stage build-and-test`（2026-12-28）。本计划没有工作单元，所有编号都由同一次代码生成实现。

**结论：通过**。没有未覆盖的编号，也没有转交给别的单元而没人实现的编号。

注意：这里的"已覆盖"只说明每个编号都有实现文件，不代表验收通过。NFR4.5 和 NFR4.7 的验收没有达到，见 `build-and-test-summary.md` 的 Target Verification Matrix。

| 编号 | 覆盖 | 所在阶段 | 目标文件或子编号 |
|---|---|---|---|
| FR1.1 | 是 | code-generation | `packages/domain/src/contracts/entities.ts` |
| FR1.2 | 是 | code-generation | `packages/domain/src/contracts/validation.ts` |
| FR1.3 | 是 | code-generation | `packages/domain/src/contracts/validation.ts` |
| FR1.4 | 是 | code-generation | `packages/domain/src/contracts/entities.ts` |
| FR1.5 | 是 | code-generation | `packages/persistence/src/householdFactsRepository.ts` |
| FR2.1 | 是 | code-generation | `packages/domain/src/contracts/entities.ts` |
| FR2.2 | 是 | code-generation | `packages/domain/src/contracts/entities.ts` |
| FR2.3 | 是 | code-generation | `packages/domain/src/contracts/validation.ts` |
| FR2.4 | 是 | code-generation | `packages/domain/src/applications/progress.ts` |
| FR2.5 | 是 | code-generation | `packages/domain/src/contracts/validation.ts` |
| FR2.6 | 是 | code-generation | `apps/web/src/features/family/ApplicationFormDialog.tsx` |
| FR3.1 | 是 | code-generation | `apps/web/src/features/overview/ApplicationProgressCard.tsx` |
| FR3.2 | 是 | code-generation | `packages/domain/src/applications/progress.ts` |
| FR3.3 | 是 | code-generation | `apps/web/src/features/overview/ApplicationProgressCard.tsx` |
| FR3.4 | 是 | code-generation | `packages/i18n/src/zh-Hans.json` |
| FR4.1 | 是 | code-generation | `apps/web/src/features/family/ApplicationsSection.tsx` |
| FR4.2 | 是 | code-generation | `apps/web/src/features/family/ApplicationsSection.tsx` |
| FR4.3 | 是 | code-generation | `packages/domain/src/applications/progress.ts` |
| FR5.1 | 是 | code-generation | `packages/domain/src/applications/progress.ts` |
| FR5.2 | 是 | code-generation | `packages/domain/src/applications/progress.ts` |
| FR5.3 | 是 | code-generation | `apps/web/src/features/family/LandingStatusPrompt.tsx` |
| FR6.1 | 是 | code-generation | `packages/persistence/src/migrations/index.ts` |
| FR6.2 | 是 | code-generation | `packages/domain/src/contracts/backup.ts` |
| FR6.3 | 是 | code-generation | `packages/persistence/src/backup/checkBackup.ts` |
| FR6.4 | 是 | code-generation | `packages/persistence/src/dataTransaction.ts` |
| FR6.5 | 是 | code-generation | `packages/persistence/src/householdFactsRepository.ts` |
| FR6.6 | 是 | code-generation | `packages/persistence/src/householdFactsRepository.ts`（没有专门断言，审阅 R-03） |
| FR6.7 | 是 | code-generation | `packages/persistence/src/householdFactsRepository.ts` |
| NFR1 | 是 | code-generation | NFR1.1、NFR1.2 |
| NFR2 | 是 | code-generation | NFR2.1–NFR2.6 |
| NFR3 | 是 | code-generation | NFR3.1–NFR3.3 |
| NFR4 | 是 | code-generation | NFR4.1–NFR4.8 |
| NFR5 | 是 | code-generation | `packages/i18n/src/en-CA.json` |
| NFR6 | 是 | code-generation | `apps/web/e2e/accessibility.spec.ts` |
| NFR7 | 是 | code-generation | `apps/web/src/features/family/ApplicationsSection.test.tsx` |
| NFR8 | 是 | code-generation | NFR8.1–NFR8.4 |

未覆盖：无。
