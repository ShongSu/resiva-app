# U7 u7-import-calendar — 逻辑组件（Logical Components）

依据：本单元 `nfr-design/performance-design.md`、`nfr-design/security-design.md`、`nfr-requirements/tech-stack-decisions.md`、`functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C1、C2、C6、C8）。

| 组件 | 位置 | 职责 | 故障范围 | 隔离方式 |
|---|---|---|---|---|
| CSV 解析器 | `packages/domain/src/import/csvParser.ts` | 单遍状态机，产出行；文件级拒绝 | 只影响这一次导入 | 纯函数，不依赖浏览器接口 |
| 导入检查 | `packages/domain/src/import/validateImport.ts`、`import/overlapIndex.ts` | 五步检查、合并、重叠索引查询、预览、`ValidatedImportGroup`；`checkGroupsAgainstContext` 供写入时重用 | 只影响这一次导入 | 纯函数；重叠判定与 `tripsOverlap` 等价，有两两比较的参考实现对照 |
| 模板 | `packages/domain/src/import/template.ts` | 生成模板文本（C8 列名和一行示例） | — | 纯函数 |
| 日历计算 | `packages/domain/src/engine/days.ts`（`normalizeDays` 第四个参数）、`engine/calendar.ts`（`summarizeDays`、`clipPlannedToFuture`） | 一个月的每日状态和汇总 | 只影响日历标签 | 纯函数 |
| 写入核心 | `packages/persistence/src/tripWrite.ts`（新增 `buildTripRecords`） | 只生成出行和参与记录（id、时间戳、可选 `source`），不检查、不写 | 不涉及存储 | 同步函数；`writeTripInTx` 改为检查后调用它再写入，行为不变 |
| 跨组件事务 | `packages/persistence/src/dataTransaction.ts`（`importTrips`） | 一个读写事务：一次读上下文、一次扫描标记、只读的重新检查、生成记录、每张表一次 `bulkAdd`、提交后通知 | 失败时整体回滚 | Dexie 事务；只新增 |
| 文件读取 | `apps/web/src/features/import/readCsvFile.ts` | 大小检查、`arrayBuffer`、严格解码 | 只影响这一次导入 | 只在 `apps/web` |
| 导入界面 | `apps/web/src/features/import/*`（`ImportCsvDialog` 等） | 选文件、分段检查、预览、确认、结果 | 只影响导入对话框 | 不含规则判断 |
| 日历界面 | `apps/web/src/features/calendar/*`（`CalendarTab` 等） | 读快照和计划、按月显示、详情、汇总 | 只影响日历标签 | 不含规则判断 |

```mermaid
flowchart LR
  F["文件读取"] --> P["CSV 解析器"]
  P --> V["导入检查"]
  UI["导入界面"] --> F
  UI --> V
  UI -->|"确认"| T["跨组件事务 importTrips"]
  T --> V
  T --> W["写入核心"]
  CAL["日历界面"] --> D["日历计算"]
  CAL -->|"读快照和计划"| HF["事实存储和规划存储"]
```

<!-- Text fallback: 导入界面先调用文件读取，再由 CSV 解析器和导入检查生成预览；确认后调用跨组件事务 importTrips，它重用导入检查的重新检查函数，并通过写入核心写入出行。日历界面从事实存储和规划存储读取快照和计划，交给日历计算得到一个月的每日状态和汇总。 -->

## 共享资源

- IndexedDB：导入写 `trips`、`tripParticipations`，读 `people`；与 U3、U5 的写入共用 `tripWrite.ts` 的核心。
- `DataChanged` 总线：导入提交后发一条 `trip`；日历订阅，涉及当前人员时按 kind 重读快照或计划（performance-design 第 4 节）。
- `today()`：导入对话框（"不晚于今天"）和日历（`knownThrough`）经 `useToday` 读取；纯函数里不读时间。

## Sources

- `construction/u7-import-calendar/nfr-design/performance-design.md`、`security-design.md`
- `construction/u7-import-calendar/nfr-requirements/tech-stack-decisions.md`
- `construction/u7-import-calendar/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
