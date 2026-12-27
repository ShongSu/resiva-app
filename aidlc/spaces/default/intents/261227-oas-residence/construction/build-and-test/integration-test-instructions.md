# 集成测试说明：OAS 居住年限参考统计

本计划没有工作单元划分，"跨单元"的关键边界是计算模块、计算入口、界面和存储之间的接口。

## 关键边界和覆盖它们的测试

| 边界 | 测试 | 运行位置 |
|---|---|---|
| 存储 → 计算入口 → 计算模块（快照读取、OAS 计算、缓存和失效） | `apps/web/src/app/CalculationProvider.test.tsx`（OAS cache 4 个） | Node + jsdom |
| 计算入口 → 卡片（五种状态、文案） | `apps/web/src/features/overview/OasResultCard.test.tsx`、`ResultCards.test.tsx` | Node + jsdom |
| 表单 → 存储（新建时出生日期、修改时保留或清空） | `apps/web/src/features/family/PersonFormPage.test.tsx`、`packages/persistence/test/householdFacts.test.ts` | Node + jsdom / fake-indexeddb |
| 备份导出 → 恢复 → OAS 结果 | `packages/persistence/test/backup-roundtrip.test.ts` | Node + fake-indexeddb |
| 整个应用：引导 → 补出生日期 → 总览 OAS 卡片、axe、360 像素 | `apps/web/e2e/overview.spec.ts`、`apps/web/e2e/accessibility.spec.ts` | 真实浏览器（Playwright 驱动 Chromium、Firefox、WebKit） |

## 运行

在仓库根目录：

```bash
npx vitest run apps/web/src/app/CalculationProvider.test.tsx apps/web/src/features/overview/OasResultCard.test.tsx apps/web/src/features/overview/ResultCards.test.tsx apps/web/src/features/family/PersonFormPage.test.tsx packages/persistence/test/householdFacts.test.ts packages/persistence/test/backup-roundtrip.test.ts
```

```bash
npx playwright test --config apps/web/playwright.config.ts apps/web/e2e/overview.spec.ts apps/web/e2e/accessibility.spec.ts
```

第二条先 `npm run build`，并停掉 4173 端口的预览服务。

## 覆盖率目标

- 全仓库代码行覆盖率不低于 80%，domain 包不低于 95%，由 `npm run test:coverage`（`npm run verify` 的一步）检查。

## 测试数据

- 只用虚构人物（Test Dad、Test Mom）；端到端里的出生日期是 1990-06-15，测试里固定"今天"为 2026-12-21。
