# 跨单元追溯：OAS 居住年限参考统计

来源：`aidlc engine sensor-traceability --stage build-and-test` 的输出。本计划没有工作单元划分，所有条目由代码生成阶段整体构建。

**结论：未全部通过**：NFR3 在代码生成阶段标为交给构建与测试，追溯表里没有构建文件。本阶段已实测（`test-results.md` 第 5 节），目标核对为 Met，但追溯检查仍把它列为未覆盖。

| ID | 覆盖 | 负责阶段 | 文件 |
|---|---|---|---|
| FR1.1 | 是 | code-generation | `apps/web/src/features/family/ProfileSection.tsx` |
| FR1.2 | 是 | code-generation | `packages/persistence/test/householdFacts.test.ts` |
| FR1.3 | 是 | code-generation | `packages/persistence/test/householdFacts.test.ts` |
| FR2.1 | 是 | code-generation | `packages/domain/src/engine/oasResidence.ts` |
| FR2.2 | 是 | code-generation | `packages/domain/src/engine/oasResidence.ts` |
| FR2.3 | 是 | code-generation | `packages/domain/src/engine/oasResidence.ts` |
| FR3.1 | 是 | code-generation | `packages/domain/src/engine/oasResidence.ts` |
| FR3.2 | 是 | code-generation | `packages/domain/src/engine/oasResidence.ts` |
| FR3.3 | 是 | code-generation | `packages/domain/src/engine/oasResidence.ts` |
| FR4.1 | 是 | code-generation | `apps/web/src/features/overview/PersonResultSection.tsx` |
| FR4.2 | 是 | code-generation | `apps/web/src/features/overview/OasResultCard.tsx` |
| FR4.3 | 是 | code-generation | `apps/web/src/features/overview/OasResultCard.tsx` |
| FR4.4 | 是 | code-generation | `apps/web/src/features/overview/OasResultCard.tsx` |
| FR4.5 | 是 | code-generation | `apps/web/src/features/overview/OasResultCard.tsx` |
| FR4.6 | 是 | code-generation | `apps/web/src/features/overview/OasResultCard.tsx` |
| FR4.7 | 是 | code-generation | `apps/web/src/features/overview/OasResultCard.test.tsx` |
| FR5.1 | 是 | code-generation | `apps/web/src/app/CalculationProvider.tsx` |
| FR6.1 | 是 | code-generation | `packages/persistence/test/backup-roundtrip.test.ts` |
| FR6.2 | 是 | code-generation | `packages/persistence/test/backup-roundtrip.test.ts` |
| FR6.3 | 是 | code-generation | `packages/persistence/test/backup-roundtrip.test.ts` |
| NFR1 | 是 | code-generation | `packages/domain/test/oas-residence.test.ts` |
| NFR2 | 是 | code-generation | `packages/domain/test/oas-residence.test.ts` |
| NFR3 | 否 | build-and-test | 没有构建文件；实测证据见 `test-results.md` 第 5 节 |
| NFR4 | 是 | code-generation | `apps/web/src/features/overview/OasResultCard.tsx` |
| NFR5 | 是 | code-generation | `packages/i18n/src/zh-Hans.json` |
| NFR6 | 是 | code-generation | `apps/web/e2e/accessibility.spec.ts` |
| NFR7 | 是 | code-generation | `packages/domain/src/engine/oasResidence.ts` |

## 未覆盖

- **NFR3**（性能）：追溯检查里没有构建文件，因为它是测量要求，不是代码。本阶段实测见 `test-results.md` 第 5 节。
