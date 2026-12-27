# Component Inventory

每个组件一节，标题就是 `reverse-engineering-timestamp.md` 里 `analyzed.components` 的名称。

### resiva-app

- 类型：npm workspaces 根，私有，版本 0.1.0，`engines.node` 为 22.x。
- 职责：汇总脚本（format、lint、typecheck、test、build、e2e、verify）。
- 依赖：全部工作区包。

### @resiva/domain

- 路径：`packages/domain`。类型：库。
- 职责：整数天数日历、zod 契约与仓库接口、PR 和入籍规则引擎、日分类、单遍扫描、规划、报告、CSV 导入。
- 依赖：外部只有 `zod`；不依赖任何内部包。
- 接口见 `api-documentation.md`。

### @resiva/persistence

- 路径：`packages/persistence`。类型：库。
- 职责：Dexie 仓库实现（`HouseholdFactsRepository`、`SettingsRepository`、`PlannerRepository`、`DataTransaction`）、数据格式迁移、备份检查与导出、恢复点、变更总线。
- 依赖：`@resiva/domain`、`dexie`、`zod`。
- 约束：不得读系统时间（ESLint）。

### @resiva/i18n

- 路径：`packages/i18n`。类型：库，TypeScript 加 JSON。
- 职责：`en-CA.json`、`zh-Hans.json` 词表，中文词表按需加载，日期、天数、期间格式化。
- 依赖：`i18next`、`react-i18next`。

### @resiva/ui

- 路径：`packages/ui`。类型：TSX 库。
- 职责：Radix 加 Tailwind 的基础组件（Button、Card、DateField、Dialog、Input、Select、ResultCard 等）。
- 依赖：`@resiva/domain`、`@resiva/i18n`、`@radix-ui/*`、`lucide-react`。

### @resiva/test-fixtures

- 路径：`packages/test-fixtures`。类型：仅测试用。
- 职责：确定性夹具（`backup.ts`、`builders.ts`、`family.ts`、`planner.ts`、`scale.ts` 等），只用虚构人物。`BACKUP_FIXTURE_SCHEMA_VERSION = 4`。
- 依赖：`@resiva/domain`（只用类型）。

### @resiva/web

- 路径：`apps/web`。类型：应用，React 19 PWA。
- 职责：路由、页面、总览卡片、表单、备份界面、计算缓存、规划 Worker 接入。
- 依赖：`@resiva/domain`、`@resiva/persistence`、`@resiva/i18n`、`@resiva/ui`，`react-router`。
- 主要内部模块：
  - `app/CalculationProvider.tsx`：规则结果缓存与事件失效，唯一允许调用 `evaluate*` 的运行时代码。
  - `app/PlannerProvider.tsx`、`planner.worker.ts`、`plannerRunner.ts`：规划计算。
  - `features/overview/`：`OverviewPage`、`PersonResultSection`、`PrResultCard`、`CitizenshipResultCard`、`RuleResultCard`。
  - `features/family/`：`ProfileSection`、`PersonFormPage`、`usePersonSnapshot`。
  - `features/people/PersonFields.tsx`：新建与引导用字段（不含出生日期）。
  - 其余 `trips`、`planner`、`calendar`、`import`、`backup`、`reports`、`settings`、`privacy`、`onboarding` 各为一个 feature 目录。

### scripts

- 路径：`scripts/`。类型：构建与发布工具，`.mjs` 加 `scripts/test/*.test.ts`。
- 职责：审计检查、许可证列表、构建产物检查（`check:dist`）、构建对比、性能和回滚检查（`rollback-check.mjs`）。
- 依赖：Node 内置模块，无内部包依赖。
