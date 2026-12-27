# 单元测试说明：OAS 居住年限参考统计

## 测试框架

- Vitest（根目录 `vitest.config.ts` 的多项目配置：domain、persistence、i18n、ui、web）；React Testing Library 做组件测试；Playwright 做端到端测试。不新增依赖，不改测试配置。
- 测试只用虚构人物；评估日期、knownThrough、记录覆盖区间和出生日期都写死，不依赖系统当天日期（team Testing Posture）。

## 运行命令

所有命令都在仓库根目录运行。

1. 运行前检查（Step 1，现有测试，不改代码）：

```bash
npx vitest run packages/domain/test/engine-u4.test.ts apps/web/src/features/overview/ResultCards.test.tsx
```

2. 计算模块（Step 3）：

```bash
npx vitest run packages/domain/test/oas-residence.test.ts
```

3. 存储和备份（Step 4）：

```bash
npx vitest run packages/persistence/test/householdFacts.test.ts packages/persistence/test/backup-roundtrip.test.ts
```

4. 计算入口（Step 6）：

```bash
npx vitest run apps/web/src/app/CalculationProvider.test.tsx
```

5. 界面组件（Step 8）：

```bash
npx vitest run apps/web/src/features/overview/OasResultCard.test.tsx apps/web/src/features/overview/ResultCards.test.tsx apps/web/src/features/family/PersonFormPage.test.tsx
```

6. 文案检查（Step 8）：

```bash
npx vitest run --project i18n
```

```bash
npx vitest run apps/web/src/app/i18nCompleteness.test.tsx
```

7. 端到端（Step 9，先停掉占用 4173 端口的预览服务）：

```bash
npx playwright test --config apps/web/playwright.config.ts apps/web/e2e/overview.spec.ts apps/web/e2e/accessibility.spec.ts
```

## 预期覆盖率

- 全仓库代码行覆盖率不低于 80%，domain 包不低于 95%（team Testing Posture、现有配置）。这些门槛由构建测试阶段在完整测试集上检查；上面按文件运行的命令不判断它们。不改任何覆盖率门槛。
- `oasResidence.ts` 自身目标：每个分支都有测试（BR2.4 三种状态、BR3.4 两条路径和相同取前一年、BR3.5 优先级、失败结果）。

## 测试数量

- 计算模块：约 24 个（E1–E14 加上计划 Step 3 的补充情形）。
- 存储和备份：4 个。
- 计算入口：4 个。
- 界面组件：约 10 个（OAS 卡片 6 个、结果区 2 个、新建页 2 个）。
- 端到端：2 个。

## 模拟和替身

- 计算模块测试直接构造 `PersonFactsSnapshot`，可用 `@resiva/test-fixtures` 的 builders。
- 存储测试用现有的 `packages/persistence/test/setup.ts`（fake-indexeddb）。
- 界面测试沿用现有测试的服务替身和 `renderApp` 辅助函数；CalculationProvider 测试注入固定的 `today`。

## 测试数据

- 只用虚构人物（例如 Test Dad、Test Mom 的命名方式）。不放真实个人数据。
- 端到端测试里新建的人物和记录只在测试浏览器的本地存储里。
