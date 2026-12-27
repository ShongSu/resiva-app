# Code Structure

## 顶层布局

```
./
├── apps/web/                 React 19 PWA（@resiva/web）
├── packages/domain/          契约、日历、引擎、导入（@resiva/domain）
├── packages/persistence/     Dexie 仓库、迁移、备份（@resiva/persistence）
├── packages/i18n/            en-CA.json、zh-Hans.json、格式化（@resiva/i18n）
├── packages/ui/              Radix + Tailwind 组件（@resiva/ui）
├── packages/test-fixtures/   确定性夹具（@resiva/test-fixtures）
├── scripts/                  审计、许可证、构建检查、性能与回滚检查（.mjs）
├── docs/                     requirements、rules、release、security
├── .github/workflows/        ci.yml、cross-browser.yml
└── 根配置                    package.json、tsconfig.base.json、vitest.config.ts、eslint.config.js、.prettierrc、.nvmrc
```

## 模块组织

### packages/domain/src

| 目录 | 分类 | 内容 |
|---|---|---|
| `calendar/` | 工具 | 整数天数日历：`toDayNumber`、`fromDayNumber`、`addDays`、`daysBetween`、`countDaysInclusive`、`sameDayYearsBefore`、`sameDayYearsAfter` |
| `contracts/` | 模型与接口 | `entities.ts`、`inputs.ts`、`validation.ts`、`backup.ts`、`repositories.ts`、`planner.ts`、`events.ts`、`common.ts` |
| `engine/` | 纯计算 | `days.ts`、`scan.ts`、`intervals.ts`、`evaluation.ts`、`decide.ts`、`rules.ts`、`prResidency.ts`、`citizenshipResidency.ts`，以及规划与报告相关的 `planner.ts`、`projection.ts`、`report.ts`、`tripPlan.ts`、`overlap.ts`、`dateRanges.ts`、`backupReminder.ts` |
| `import/` | 导入 | CSV 导入 |

### packages/persistence/src

- 仓库：`householdFactsRepository.ts`、`settingsRepository.ts`、`plannerRepository.ts`、`dataTransaction.ts`。
- 基础：`db.ts`（数据库 `resiva`）、`rows.ts`、`tripWrite.ts`、`dataChangeBus.ts`、`errors.ts`、`storagePersistence.ts`。
- `migrations/`：`index.ts`（Dexie `MIGRATIONS`）、`backup.ts`（表形状升级 `STEPS`）。
- `backup/`：`checkBackup.ts`、`shape.ts`、`payload.ts`、`readAll.ts`、`countUnreadable.ts`。

### apps/web/src

- `app/`：`App.tsx`、`AppContext.tsx`、`CalculationProvider.tsx`、`PlannerProvider.tsx`、`i18nCompleteness.test.tsx`。
- `features/<功能>/`：页面组件与同目录测试（见 `business-overview.md` 的功能表）。
- `components/`、`lib/`、`test/`（共用测试辅助，如 `appHarness.tsx`）。
- `e2e/`：11 个 Playwright spec 与 `data/`；`perf/`：性能和回滚检查。

## 代码模式

- 单向依赖和纯函数：`domain` 无副作用、无时间读取、无随机数。
- 契约先行：zod schema 同时作为类型来源和运行时校验；仓库写入前二次校验。
- 返回 `Result<T>` 而不是抛出（引擎入口）。
- 缓存加事件失效：`CalculationProvider` 按 `DataChangeBus` 事件失效。
- 包内部分文件拆分：每个 feature 目录放页面、子组件和测试。
- 注释用中文，常引用设计文档章节号；设计文档不在本仓库。
- 测试文件与源文件同目录（`apps/web`），其余包用各自的 `test/` 目录。

## 文件分类规则

- 源码：`*.ts`、`*.tsx`；测试：`*.test.ts(x)`、`e2e/*.spec.ts`；配置：根与各包的 `tsconfig*.json`、`vite.config.ts`、`playwright.config.ts`；生成文件：`apps/web/src/features/settings/about/licenses.generated.json`（由 `scripts/licenses.mjs` 维护）。

## 备注

本文件按目录归类，包与组件的职责见 `component-inventory.md`，接口见 `api-documentation.md`。
