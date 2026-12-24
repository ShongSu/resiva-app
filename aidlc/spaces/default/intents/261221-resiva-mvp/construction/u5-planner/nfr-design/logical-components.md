# U5 u5-planner — 逻辑组件（Logical Components）

依据：本单元 `nfr-design/performance-design.md`、`nfr-design/security-design.md`、`nfr-requirements/tech-stack-decisions.md`、`functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C1 至 C4）。

| 组件 | 位置 | 职责 | 故障范围 | 隔离方式 |
|---|---|---|---|---|
| 规划计算 | `packages/domain/src/engine/planner.ts`、`projection.ts`（分类和前缀和） | 投影分类、前缀和取数、`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`；复用 `decide` | 只影响规划结果，不影响总览 | 纯函数；边界 lint 规则禁止引用界面、存储和浏览器接口 |
| 规划存储 | `packages/persistence/src/plannerRepository.ts` | 计划的增删改查、上限、`convertToActual` 事务、读出宽松 | 一次失败的写入整体回滚 | Dexie 事务；只写三张计划表，转换时才写出行 |
| 出行写入核心 | `packages/persistence/src/householdFactsRepository.ts` 的 `writeTripInTx`（从 `saveTrip` 拆出） | 在调用方的事务里写出行，不发通知 | 随调用方的事务回滚 | 公开的 `saveTrip` 和 `convertToActual` 共用 |
| 规划 Worker | `apps/web/src/features/planner/planner.worker.ts` | 接收请求号、快照、计划、`knownThrough`，逐人算完并发回结果，检查作废 | Worker 崩溃时只有规划区域显示错误，可以重试 | 独立线程；不访问 IndexedDB，不读时间 |
| 主线程退回 | `apps/web/src/features/planner/plannerRunner.ts` | Worker 不可用时逐人计算并让出主线程 | 同上 | 与 Worker 调用同一个纯函数 |
| 规划提供者 | `apps/web/src/features/planner/PlannerProvider.tsx` | 读计划和快照，传 `knownThrough`（`useToday` 的前一天），管理请求号，监听 `DataChanged` | 只影响"计划"标签 | ESLint 限制，只有它和上面两个文件能导入规划函数 |
| 计划界面 | `apps/web/src/features/planner/*`（`PlannedTripsTab`、对比面板、对话框） | 显示和交互（frontend-components） | 只影响"计划"标签 | 不含规则判断 |
| 总览（不变） | `apps/web/src/app/CalculationProvider.tsx` | 实际结果 | — | `eslintGuards.test.ts` 检查它不碰计划 |

```mermaid
flowchart LR
  UI["计划界面"] --> PP["规划提供者"]
  PP -->|"读写计划"| PR["规划存储"]
  PP -->|"读快照"| HF["事实存储"]
  PP -->|"请求和结果"| W["规划 Worker 或主线程退回"]
  W --> PC["规划计算（纯函数）"]
  PR -->|"转为实际"| WT["出行写入核心"]
  CP["CalculationProvider（总览）"] --> ENG["规则计算（U1、U4）"]
  PC --> ENG
```

<!-- Text fallback: 计划界面只和规划提供者打交道。规划提供者从规划存储读写计划，从事实存储读快照，把计算请求交给规划 Worker（或主线程退回路径），Worker 调用纯函数的规划计算，规划计算复用 U1 和 U4 的规则判断。规划存储在转为实际时调用出行写入核心。总览的 CalculationProvider 只调用规则计算，与规划完全分开。 -->

## 共享资源

- IndexedDB：事实表和计划表在同一个数据库，转换和删除人员用跨表事务。
- `DataChanged` 总线：规划提供者订阅；规划存储在事务提交后发 `planned` 和 `trip`。
- `today()`：只有规划提供者读取（经 `useToday`），Worker 不读。

## Sources

- `construction/u5-planner/nfr-design/performance-design.md`、`security-design.md`
- `construction/u5-planner/nfr-requirements/tech-stack-decisions.md`
- `construction/u5-planner/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
