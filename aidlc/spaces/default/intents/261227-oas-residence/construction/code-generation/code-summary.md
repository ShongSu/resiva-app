# 代码生成摘要：OAS 居住年限参考统计

按已批准的 `code-generation-plan.md`（Step 1–10）构建。数据格式保持第 4 版，没有迁移。

## 新增文件

| 文件 | 内容 |
|---|---|
| `packages/domain/src/engine/oasResidence.ts` | `evaluateOasResidence`、`OAS_STAT_VERSION`（0.1.0）、`OAS_SOURCE_LINKS`（S7、S8）、门槛 10/20/40、长时间离境阈值 183；结果是按 `state` 区分的联合类型（missing-birth-date、under-eighteen、computed） |
| `packages/domain/test/oas-residence.test.ts` | 33 个测试：算例 E1–E14 和计划 Step 3 的补充情形；该文件行、分支覆盖率 100% |
| `apps/web/src/features/overview/OasResultCard.tsx` | 总览 OAS 卡片：加载、无法计算、缺出生日期（链接到编辑页）、未满 18 岁、已计算五种状态，固定说明带官方链接 |
| `apps/web/src/features/overview/OasResultCard.test.tsx` | 8 个测试 |

## 修改文件

| 文件 | 改动 |
|---|---|
| `packages/domain/src/engine/index.ts` | 导出 OAS 统计 |
| `packages/domain/src/contracts/repositories.ts` | `updatePerson` 注释：整份替换，没带的选填字段会被删除（行为不变） |
| `apps/web/src/app/CalculationProvider.tsx` | 单独的 `oasCache`，键"人员 id、评估日期、oas、版本、knownThrough"；两种清理同时作用于两个缓存；`evaluateOas`、`peekOas`、`useOasResidence` |
| `apps/web/src/features/overview/PersonResultSection.tsx` | OAS 卡片在 PR、入籍两列网格下方占满一行 |
| `apps/web/src/features/family/ProfileSection.tsx` | 出生日期栏在新建和编辑时都显示（引导页不变） |
| `packages/i18n/src/en-CA.json`、`zh-Hans.json` | 新增 `oas.*` 文案键 |
| `apps/web/src/test/appHarness.tsx` | 测试辅助：`SeedPerson` 可带 `birthDate` |
| `apps/web/e2e/fixtures.ts` | `MOM_BIRTH_DATE`、`addBirthDateViaUi` |
| `docs/rules/rules-verification.md` | 新增 OAS 一节，标"待对照原文核对" |

## 测试改动

- `packages/persistence/test/householdFacts.test.ts`：+2（只改名字出生日期不变；不带出生日期保存则删除）。
- `packages/persistence/test/backup-roundtrip.test.ts`：+2（往返保留出生日期；第 2 版旧备份恢复后保留出生日期）。
- `apps/web/src/app/CalculationProvider.test.tsx`：+4（命中缓存、数据变化后重算、knownThrough 变化后清除、设置变化不影响）。
- `apps/web/src/features/overview/ResultCards.test.tsx`：+2；`apps/web/src/features/family/PersonFormPage.test.tsx`：+2。
- `apps/web/src/features/overview/OverviewSafety.test.tsx`：20 人总览里"带名字的区域"数量 40 改为 60（每人多一张卡片；计划外的必要改动）。
- `apps/web/e2e/overview.spec.ts`：+1（缺出生日期到已计算、axe、360 像素无横向滚动）；`apps/web/e2e/accessibility.spec.ts`：+1（axe）。

## 运行结果

| 命令 | 结果 |
|---|---|
| 第 1 条（运行前检查） | 36 通过 |
| 第 2 条（计算模块） | 33 通过 |
| 第 3 条（存储和备份） | 26 通过 |
| 第 4 条（计算入口） | 9 通过 |
| 第 5 条（界面组件） | 43 通过 |
| 第 6 条（i18n 项目；完整性检查） | 73 通过；4 通过 |
| 第 7 条（端到端，Chromium 两个项目） | 16 通过 |

## 已知事项

- 端到端测试在本机只跑了 Chromium；Firefox 和 WebKit 本机没装，由 CI 的 cross-browser 工作流运行。
- 跑端到端前执行了 `npm run build`，`dist/` 已更新。
- 全仓库覆盖率和性能（NFR3）由构建测试阶段检查。
- 门槛和条例措辞尚未对照 S7、S8 原文核对（`docs/rules/rules-verification.md`）。
