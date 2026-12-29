# 单元测试说明：申请进度卡片和时间线

依据：`code-generation-plan.md`、`requirements.md`、`nfr-requirements/`。

## 测试框架

- Vitest（根目录 `vitest.config.ts` 的多项目配置：domain、persistence、i18n、ui、web）；React Testing Library；fake-indexeddb（`packages/persistence/test/setup.ts`）；Playwright（`apps/web/playwright.config.ts`、`apps/web/perf/perf.config.ts`）。不新增依赖，不改测试配置。
- 测试只用虚构人物；今天、评估日期和所有日期都写死，不依赖系统当天日期。

## 运行命令

全部在仓库根目录运行。

1. 运行前检查（Step 1，现有测试，不改代码）：

```bash
npx vitest run packages/persistence/test/migrations.test.ts packages/persistence/test/backup-check.test.ts apps/web/src/features/family/PersonDetail.test.tsx
```

2. 领域规则（Step 3）：

```bash
npx vitest run packages/domain/test/applications.test.ts
```

3. 存储、迁移和备份（Step 7）：

```bash
npx vitest run packages/persistence/test/applications.test.ts packages/persistence/test/migrations.test.ts packages/persistence/test/backup-check.test.ts packages/persistence/test/backup-roundtrip.test.ts packages/persistence/test/backup-u6.test.ts packages/domain/test/backup-u6.test.ts apps/web/src/features/backup
```

4. 通知订阅（Step 9）：

```bash
npx vitest run apps/web/src/app/CalculationProvider.test.tsx apps/web/src/features/planner/PlannerProvider.test.tsx apps/web/src/features/reports/CalculationReportPanel.test.tsx
```

5. 界面组件（Step 11）：

```bash
npx vitest run apps/web/src/features/family/ApplicationsSection.test.tsx apps/web/src/features/overview/ApplicationProgressCard.test.tsx apps/web/src/features/family/PersonDetail.test.tsx apps/web/src/features/family/PersonFormPage.test.tsx
```

6. 文案（Step 11）：

```bash
npx vitest run --project i18n
```

```bash
npx vitest run apps/web/src/app/i18nCompleteness.test.tsx
```

7. 端到端（Step 11；先 `npm run build`，并停掉 4173 端口的预览服务）：

```bash
npx playwright test --config apps/web/playwright.config.ts apps/web/e2e/applications.spec.ts apps/web/e2e/accessibility.spec.ts apps/web/e2e/backup-reports.spec.ts
```

8. 性能快速模式（Step 12；先 `npm run build`）：

```bash
npm run perf -- --only NFR8.1,NFR8.2 --skip-build
```

## 预期覆盖率

- 全仓库代码行覆盖率不低于 80%，domain 包不低于 95%（team Testing Posture、现有配置）。由构建测试阶段在完整测试集上检查；上面按文件运行的命令不判断它们。不改任何门槛。
- 新的 `applications/progress.ts` 和 `validateApplicationInput` 每个分支都要有测试。

## 测试数量

- 领域：约 30 个。
- 存储、迁移、备份：约 20 个（含更新的现有测试）。
- 通知订阅：4 个。
- 界面组件：约 15 个。
- 端到端：4 个（新文件 3 个场景，加 axe 1 个）。
- 性能：2 项。

## 模拟和替身

- 领域测试直接构造输入和 `existing` 列表。
- 存储测试用 fake-indexeddb；写入失败用 `vi.spyOn` 让 Dexie 写入抛错，检查 `console.error`。
- 界面测试用现有的 `appHarness` 和服务替身；通知用现有的变更总线。

## 测试数据

- 只用虚构人物（Test Dad、Test Mom 的命名方式）和虚构日期；不填任何号码。
