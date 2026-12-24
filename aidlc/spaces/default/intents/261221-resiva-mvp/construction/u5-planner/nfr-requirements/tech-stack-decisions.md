# U5 u5-planner — 技术栈决定（Tech Stack Decisions）

依据：U1 至 U4 的技术栈决定（已建成并通过 `npm run verify`：Node.js 22、npm workspaces、React、Vite、Tailwind、shadcn/ui、React Router、Dexie、zod、i18next、Vitest、React Testing Library、Playwright、axe）、`construction/u5-planner/functional-design/functional-spec.md`、`inception/requirements-analysis/requirements.md`、`inception/contract-design/contract-summary.md`、本阶段 `nfr-requirements-questions.md`。

U5 不引入新的依赖。是否把搜索放到后台线程（Vite 原生支持的 Web Worker，不需要新依赖）在 NFR 设计里根据 NFR6.19、NFR6.20 决定。

| 层 | 选择 | 说明 | 来源 |
|---|---|---|---|
| 计算 | `packages/domain/src/engine/planner.ts`：`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`；扩充 `scanWindow` 和 `normalizeDays` 接受 `planned` 和 `projection` | 沿用 `DayClassifier` 和游标扫描；不读系统日期，`knownThrough` 由调用方传入 | functional-spec 第 3、5、6 节 |
| 存储 | Dexie 版本 2 升到 3：新增 `scenarios`、`plannedTrips`、`plannedParticipations`（`plannedParticipations` 按 `profileId` 和 `plannedTripId` 建索引）；`PlannerRepository` 在 `packages/persistence` 实现；`convertToActual` 和 `deletePerson` 在 Dexie 事务里跨表写入 | 升级只建表 | functional-spec 第 2、7、8 节 |
| 校验 | zod：`PlannedTripInput`、`PlannedTrip`、`PlannedParticipation`、`EvaluationInput.options.projection`；写入严格、读出宽松 | 沿用 U2 至 U4 的做法 | NFR2.16 |
| 界面 | 复用 U3 的 `TripForm`（计划模式）、`CountryMultiSelect`、Dialog、U2 的日期字段、U4 的状态标签；对比表用原生 `<table>` | 不引入图表库 | frontend-components |
| 测试 | Vitest（规划计算、黄金 T-16、存储事务）、React Testing Library（计划标签、对比、转换）、Playwright（计划到转换的端到端、断网） | 沿用已有配置 | 团队实践 Testing Posture |

## 其他技术栈要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR10.6 | 所有规划判断（投影、重叠只算一次、搜索、差值）只在 `packages/domain`；`apps/web` 只负责取数、传入 `knownThrough` 和评估日期、显示。`apps/web` 里调用规划计算的地方只有一个提供者（与 `CalculationProvider` 一样用 ESLint 的 `no-restricted-imports` 限制），`eslintGuards.test.ts` 的调用点扫描相应更新；边界 lint 规则不变 | CI lint；`eslintGuards.test.ts`；代码审阅 | NFR10 |
| NFR4.5 | U5 新界面以 WCAG 2.2 AA 为目标：键盘可完成勾选、对比、改评估日期、转为实际；"计划中"、重叠提醒、达标状态、差值都是图标加文字；对比表有表头和 `scope`；"正在计算"和新结果通过 `aria-live="polite"` 读出；对话框的焦点管理沿用 U3 | Playwright 加 axe 扫描"计划"标签和对话框，无严重问题；组件测试检查名称和读出 | NFR4 |
| NFR11.7 | 规划的文案放在 `planner.*` 命名空间，中英两份键一致；带人数、天数、日期的句子用整句插值，英文复数用 `_one` / `_other`；差值带正负号，按当前语言格式化，入籍可以显示 .5 天（沿用 U4 的 `formatHalfDays`） | 文案键一致性测试、整句测试 | NFR11 |
| NFR9.4 | 只用 U1 已支持的浏览器能力；若用 Web Worker，用模块 worker（`new Worker(new URL(...), { type: 'module' })`），并在不支持时退回主线程分段计算，结果相同 | 每周跨浏览器工作流覆盖 U5 的端到端用例；单元测试对照两种路径 | NFR9 |
| NFR14.5 | 全项目行覆盖率不低于 80%，`packages/domain/src` 不低于 95%；规格的规则 R1 至 R10 和场景 T1 至 T20 都有测试；PRD T-16 有黄金测试；U1 至 U4 的黄金测试不改 | CI 覆盖率检查 | NFR14 |

## Sources

- `construction/u5-planner/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/requirements-analysis/requirements.md`
- `inception/contract-design/contract-summary.md`
- [Q1] 搜索不挡页面，算法和是否用后台线程在 NFR 设计里定

## Assumptions & Open Questions

None.
