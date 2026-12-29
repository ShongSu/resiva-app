# Code Structure

## 顶层布局

```
./
├── apps/web/                 React 19 PWA（@resiva/web），含 e2e/ 与 perf/
├── packages/domain/          契约、日历、引擎、导入（@resiva/domain）
├── packages/persistence/     Dexie 仓库、迁移、备份（@resiva/persistence）
├── packages/i18n/            en-CA.json、zh-Hans.json（@resiva/i18n）
├── packages/ui/              Radix + Tailwind 组件（@resiva/ui）
├── packages/test-fixtures/   确定性夹具（@resiva/test-fixtures）
├── scripts/                  审计、许可证、构建检查、性能与回滚检查（.mjs）及测试
├── docs/                     requirements、release 等文档
├── .github/workflows/        ci.yml、cross-browser.yml
└── 根配置                    package.json、tsconfig.base.json、vitest.config.ts、eslint.config.js、.prettierrc、.nvmrc
```

根目录没有 README。

## 模块组织

### packages/domain/src

| 目录 | 内容 |
|---|---|
| `calendar/` | 整数天数日历（`toDayNumber`、`addDays`、`sameDayYearsAfter` 等） |
| `contracts/` | `entities.ts`、`inputs.ts`、`validation.ts`、`backup.ts`、`repositories.ts`、`events.ts`，另有 `planner.ts`、`common.ts` |
| `engine/` | `days.ts`、`scan.ts`、`intervals.ts`、`decide.ts`、`rules.ts`、`prResidency.ts`、`citizenshipResidency.ts`、`oasResidence.ts`，及规划、报告、出行计划等文件；`index.ts` 是出口 |
| `import/` | CSV 导入 |

### packages/persistence/src

- 仓库实现：`householdFactsRepository.ts`、`settingsRepository.ts`、`plannerRepository.ts`、`dataTransaction.ts`。
- 基础：`db.ts`（Dexie 库 `resiva`，`ResivaDb` 声明每张表）、`rows.ts`、`dataChangeBus.ts`、`errors.ts`、`index.ts`（`createStorageServices`）。
- `migrations/`：`index.ts`（Dexie `MIGRATIONS`、`SCHEMA_VERSION`）、`backup.ts`（备份与恢复点用的 `STEPS`、`migrateTables`、`MIN_BACKUP_SCHEMA_VERSION`）。
- `backup/`：`checkBackup.ts`、`shape.ts`、`payload.ts`、`readAll.ts`、`countUnreadable.ts`。

### apps/web/src

- `app/`：`AppShell.tsx`（路由）、`CalculationProvider.tsx`、`PlannerProvider.tsx` 等。
- `features/<功能>/`：页面、子组件、同目录测试。
- `components/`、`lib/`（`runSave`、`fieldErrorsFrom`、`focusFirstError` 等表单辅助）、`test/`。
- 路由（`AppShell.tsx`）：`/`、`/family`、`/family/new`、`/family/:personId`、`/trips`、`/reports`、`/settings`，其余页面懒加载。
- `e2e/`：Playwright spec 与 `data/`；`perf/`：性能和回滚检查，不在 `verify` 和 CI 里。

## 证件链路（最接近新增"按人、带日期条目"的现成模式）

这是意图相关的模式清单，每一层一个文件。

| 层 | 位置 | 内容 |
|---|---|---|
| 实体 | `contracts/entities.ts` | `DocumentMetadataSchema { id, profileId, documentType, expiryDate, nickname? }` |
| 输入 | `contracts/inputs.ts` | `DocumentInputSchema` |
| 校验 | `contracts/validation.ts` | `validateDocumentInput`（到期日必填，可为将来日期，昵称最长 40 个字素） |
| 仓库接口 | `contracts/repositories.ts` | `saveDocument`、`deleteSpecialRecord('document', id)`、`listDocumentsForProfiles(profileIds)` |
| 事件 | `contracts/events.ts` | `DataChanged { kind: 'document', profileIds }` |
| 存储 | `persistence/src/householdFactsRepository.ts` | `write()` 辅助在一个 `rw` 事务里写入，成功后发事件 |
| 表 | `persistence/src/db.ts`、`migrations/index.ts` | `documents: 'id, profileId'`（版本 2 加入） |
| 详情页分组 | `web/src/features/family/PersonFormPage.tsx`、`DocumentsSection.tsx`、`RecordParts.tsx` | `Section` 是六个 `<details>`，`SectionId` 联合类型，`id` 和 `data-testid` 为 `section-<id>`，标题键 `detail.sections.<id>`；`FormDialog`、`DateField`、`RowActions`、`DeleteRecordDialog` |
| 快照读取 | `web/src/features/family/usePersonSnapshot.ts` | 事件到来时重读 |
| 总览提醒 | `web/src/features/overview/DocumentReminders.tsx` | 见 `architecture.md` 的交互图 1 |
| 删除人员 | `householdFactsRepository.ts`、`ManageSection.tsx`、`FamilyPage.tsx` | 手写表清单，见 `code-quality-assessment.md` |

总览布局（`OverviewPage.tsx`）：标题、`RestoreDoneNotice`、`BackupReminderBanner`、`CalculationDateBar`、`PersonSwitcher`（默认"全部家人"）、每位成员一个 `PersonResultSection`（外包 `ErrorBoundary`）、`DocumentReminders`、`QuickAddTripButton`。`PersonResultSection` 里 `lg:grid-cols-2` 网格放 PR 与入籍卡片，网格下面单独一行放 `OasResultCard`。

## 代码模式

- 契约先行：zod schema 同时是类型来源和运行时校验，仓库写入前再校验一次。
- 引擎入口返回 `Result<T>`，输入不合法时不抛出。
- 缓存加事件失效：`CalculationProvider` 按 `DataChangeBus` 事件失效。
- 注释用中文，常引用不在本仓库里的设计文档章节号。
- 测试：`apps/web` 的测试与源文件同目录；其余包用各自的 `test/` 目录。

## 文件分类

源码 `*.ts`、`*.tsx`；测试 `*.test.ts(x)` 和 `e2e/*.spec.ts`；配置是根与各包的 `tsconfig*.json`、`vite.config.ts`、`playwright.config.ts`。包与组件的职责见 `component-inventory.md`。
