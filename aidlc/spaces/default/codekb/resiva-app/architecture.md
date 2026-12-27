# Architecture

## Architecture Analysis

### System Overview

单仓库（npm workspaces）的纯前端应用。`@resiva/web` 是 React 19 PWA，业务计算在纯函数包 `@resiva/domain`，存储在 `@resiva/persistence`（Dexie 封装 IndexedDB），文案在 `@resiva/i18n`，通用组件在 `@resiva/ui`。没有后端。各包直接以源码入口（`exports: ./src/index.ts`）暴露，没有单独的包构建步骤。组件清单见 `component-inventory.md`。

### Architectural Style

分层单体加端口与适配器：

- `domain` 定义契约（zod 实体、输入、仓库接口 `HouseholdFactsRepository`、`SettingsRepository`、`DataTransaction`、`DataChangeBus`）和纯计算引擎。
- `persistence` 实现这些接口。
- `web` 通过 `createStorageServices` 装配并以 React Context 注入。

证据是 `packages/domain/src/contracts/repositories.ts` 与 `packages/persistence/src/index.ts`。架构边界由 ESLint 强制，而不是靠约定（规则清单见 `code-quality-assessment.md`）。

### Component Relationships

```mermaid
flowchart TD
  web["@resiva/web"] --> domain["@resiva/domain"]
  web --> persistence["@resiva/persistence"]
  web --> i18n["@resiva/i18n"]
  web --> ui["@resiva/ui"]
  persistence --> domain
  ui --> domain
  ui --> i18n
  fixtures["@resiva/test-fixtures"] -.类型.-> domain
```

文字说明：`web` 依赖其余四个运行时包；`persistence` 依赖 `domain`；`ui` 依赖 `domain` 和 `i18n`；`test-fixtures` 只引用 `domain` 的类型；`domain` 不依赖任何内部包。

### Data Flow

1. 用户在表单中输入，`web` 调用仓库接口写入 IndexedDB，仓库层写入前再校验一次。
2. 写入后仓库经 `DataChangeBus` 发布事件（`person`、`status`、`coverage`、`special`、`document`、`trip`、`planned`、`settings`、`restore`、`reset`）。
3. `CalculationProvider` 订阅事件，清掉受影响人员的快照缓存与结果缓存（`settings` 事件除外）。
4. 总览组件经 `useRuleEvaluation` 取结果。缓存未命中时读 `getPersonSnapshot`，调用 `evaluatePrResidency` 或 `evaluateCitizenshipResidency`。结果缓存键为 人员、评估日、规则、规则版本、`knownThrough`。
5. 引擎内部：`DayClassifier` 按优先级给每天分类，`scanWindow` 单遍扫描并计数，`decide` 给出状态，输出 `Result<RuleEvaluation>`。"今天"始终由调用方传入（`evaluationDate`、`knownThrough`），`domain` 内禁止读系统时间。

### Key Design Decisions

- 日期一律用不带时间的 ISO 日期，内部转整数天数（`toDayNumber`）计算，开放区间用 `Infinity` 结束。
- 日分类优先级：晚于 `knownThrough` 时看计划或投影；否则整天在外 → 计划 → 落在 `completenessAttested` 为真的覆盖区间内则 `in-canada` → 否则 `unknown`。出入境当天按在加拿大处理。
- 只有 `CalculationProvider.tsx` 能调用 `evaluate*`（NFR10.5），只有 `PlannerProvider.tsx`、`planner.worker.ts`、`plannerRunner.ts` 能调用规划函数（NFR10.6）。
- 备份行用 strict 校验。新增字段必须在实体里是可选的，旧备份升级后才能通过。
- 数据格式升级有四处联动（Dexie 迁移、备份表升级步骤、备份检查、版本常量写入点），详见 `code-quality-assessment.md`。
- Workbox 预缓存全部构建产物，没有运行时缓存，支持离线。
- 规划计算在 Web Worker 中运行。

### Improvement Opportunities

- `updatePerson` 用传入的 `PersonInput` 重建行，不合并旧字段，调用方必须传完整输入。
- 数据格式版本散落在测试、夹具、脚本中，硬编码多处。
- 引擎入口 `engine/index.ts` 未再导出 `DayClassifier` 等内部类型，新规则要复用需要决定导出面。

## Interaction Diagrams

### 1. 新增出行后重新计算

```mermaid
sequenceDiagram
  participant UI as Trips page
  participant Repo as HouseholdFactsRepository
  participant DB as Dexie IndexedDB
  participant Bus as DataChangeBus
  participant Calc as CalculationProvider
  participant Eng as Domain engine
  UI->>Repo: previewTripChange(input)
  Repo-->>UI: 影响预览
  UI->>Repo: applyTripChange(input)
  Repo->>Repo: 校验输入
  Repo->>DB: 写入出行行
  Repo->>Bus: publish(trip)
  Bus->>Calc: 通知
  Calc->>Calc: 清除该人员快照与结果缓存
  UI->>Calc: useRuleEvaluation(person, rule)
  Calc->>Repo: getPersonSnapshot(profileId)
  Repo-->>Calc: PersonFactsSnapshot
  Calc->>Eng: evaluate*(EvaluationInput)
  Eng-->>Calc: Result of RuleEvaluation
  Calc-->>UI: 结果卡片数据
```

文字回退：用户先预览再应用出行变更；仓库校验并写库，发布 `trip` 事件；`CalculationProvider` 清缓存；总览重新取快照并调用引擎，返回新结果。

### 2. 备份导出与恢复（含数据格式升级）

```mermaid
flowchart TD
  A["导出: exportBackup"] --> B["toBackupPayload 逐行校验"]
  B --> C["剔除损坏行并计数 droppedCount"]
  C --> D["写信封 schemaVersion 为当前版本"]
  E["恢复: 选择文件"] --> F["parseBackupText / parseBackupValue"]
  F -->|"版本高于当前"| X1["NEWER_BACKUP_VERSION"]
  F -->|"版本低于 MIN_BACKUP_SCHEMA_VERSION"| X2["UNSUPPORTED_VERSION"]
  F --> G["prepareBackup: 键检查与 migrateTables"]
  G --> H["validateRows: 逐行 strict 校验"]
  H --> I["finishBackupCheck: checkRelations 与 findConflicts"]
  I --> J["生成当前版本 payload"]
  J --> K["用户确认后 replaceAll"]
  K --> L["先保存恢复点 snapshotToRestorePoint"]
  K --> M["发布 restore 事件"]
```

文字回退：导出时逐行校验并写当前版本信封。恢复时先检查外层和版本（过新或过旧直接拒绝），再升级表形状、逐行 strict 校验、检查关系和冲突，生成当前版本的数据；用户确认后 `replaceAll` 先保存恢复点再替换数据并发布 `restore` 事件。恢复点读回时按其记录的 `schemaVersion` 经 `migrateTables` 升级。

### 3. 查看总览人员结果

```mermaid
flowchart LR
  P["OverviewPage"] --> S["PersonResultSection per person"]
  S --> C1["PrResultCard"]
  S --> C2["CitizenshipResultCard"]
  C1 --> R["RuleResultCard kind pr"]
  C2 --> R2["RuleResultCard kind citizenship"]
  R --> H["useRuleEvaluation"]
  R2 --> H
  H --> E["CalculationProvider cache then engine"]
```

文字回退：`OverviewPage` 为每位未归档人员渲染 `PersonResultSection`，其中两张卡片都是 `RuleResultCard` 的包装，经 `useRuleEvaluation` 从 `CalculationProvider` 取缓存或调用引擎。
