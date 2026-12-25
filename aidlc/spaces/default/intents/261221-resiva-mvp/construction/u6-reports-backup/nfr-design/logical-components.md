# U6 u6-reports-backup — 逻辑组件（Logical Components）

依据：本单元 `nfr-design/performance-design.md`、`nfr-design/security-design.md`、`nfr-requirements/tech-stack-decisions.md`、`functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C5、C6、C7、C8）。

| 组件 | 位置 | 职责 | 故障范围 | 隔离方式 |
|---|---|---|---|---|
| 备份结构 | `packages/domain/src/contracts/backup.ts` | `BackupFileSchema`、13 张表的 strict 结构、`RestorePointSchema`、`BackupCheckResult` 类型 | — | 纯类型和 zod 结构 |
| CSV 写出 | `packages/domain/src/import/csvWriter.ts` | `buildTripCsv`、`escapeCell` | 只影响这一次导出 | 纯函数；与 U7 的 `unguardCell` 对称 |
| 报告事实 | `packages/domain/src/engine/report.ts` | `buildReportFacts` | 只影响报告页 | 纯函数，不判断规则 |
| 提醒判定 | `packages/domain/src/engine/backupReminder.ts` | `isBackupReminderDue(settings, today)` | 只影响总览横幅 | 纯函数 |
| 全表读出 | `packages/persistence/src/backup/readAll.ts` | `readAllTables(tx)`，13 张表原样行 | 随调用方的事务 | 只读 |
| 形状转换 | `packages/persistence/src/backup/shape.ts` | `dataToTables`、`tablesToData`（备份文件的 `data` 与表形状互转） | — | 纯函数 |
| 备份组装 | `packages/persistence/src/backup/payload.ts` | `toBackupPayload(raw)`：按依赖图剔除损坏行、规范化设置、自检 | 只影响这一次导出或下载 | 纯函数 |
| 备份检查 | `packages/persistence/src/backup/checkBackup.ts` | `parseBackupText`、`migrateTables`、`validateRows`（可分段）、`checkRelations`、`findConflicts`、`checkBackupSync` | 只影响这一次恢复 | 同步纯函数，让出由 `apps/web` 负责 |
| 备份迁移 | `packages/persistence/src/migrations/backup.ts` | 表形状上的 2 → 3、3 → 4；备份文件和恢复点共用 | 只影响这一次恢复或下载 | 纯函数 |
| 本地升级 | `packages/persistence/src/migrations/index.ts`（`MIGRATION_V4`） | 新建 `restorePoints`（元数据）和 `restorePointData`（内容）两张表 | 失败时 Dexie 回滚整个升级 | Dexie 版本升级 |
| 跨组件事务 | `packages/persistence/src/dataTransaction.ts` | `replaceAll`、`resetAll`、`listRestorePoints`、`getRestorePoint`、`exportBackup`，`importTrips` 加恢复点 | 失败时整体回滚 | Dexie 读写事务 |
| 设置 | `packages/persistence/src/settingsRepository.ts` | `normalizeSettingsRow` 增加两个提醒字段和频率规范化 | — | 读出宽松，写入严格 |
| 报告计算入口 | `apps/web/src/app/CalculationProvider.tsx`（`computeReport`） | 与总览同一套计算 | 只影响报告页 | ESLint 限制不变 |
| 应用刷新 | `apps/web/src/app/App.tsx`（`ReadyApp`） | `restore`、`reset`、`settings` 时重读设置、重新应用语言和主题、重设引导和当前人员、导航（security-design 第 9 节） | 整个应用 | 订阅 `DataChanged` |
| U7 导入的调整 | `packages/domain/src/import/csvParser.ts`、`validateImport.ts` | 每格上限 2,001；先 trim 再 `unguardCell`；字段长度在去前缀后检查 | 只影响导入 | 纯函数 |
| 报告界面 | `apps/web/src/features/reports/*` | CSV 导出面板、计算报告面板、报告文档、打印样式 | 只影响报告页 | 不含规则判断 |
| 备份界面 | `apps/web/src/features/backup/*` | 导出提示、恢复对话框、提醒设置、恢复点列表、`readBackupFile`、`useRestoreCheck` | 只影响设置页的这一节 | 文件读取只在 `apps/web` |
| 隐私界面 | `apps/web/src/features/privacy/*` | 说明、持久存储状态、重置对话框 | 只影响设置页的这一节 | — |
| 备份提醒横幅 | `apps/web/src/features/overview/BackupReminderBanner.tsx` | 到期提醒、关闭 | 只影响总览顶部 | — |

```mermaid
flowchart LR
  BUI["备份界面"] -->|"导出"| TX["跨组件事务"]
  TX --> RA["全表读出"]
  TX --> PL["备份组装"]
  BUI -->|"选文件"| CK["备份检查"]
  CK --> MG["备份迁移"]
  BUI -->|"确认恢复"| TX
  PUI["隐私界面"] -->|"重置"| TX
  IMP["U7 导入"] -->|"导入"| TX
  RUI["报告界面"] --> CP["报告计算入口"]
  RUI --> CW["CSV 写出"]
  RUI --> RF["报告事实"]
  TX -->|"restore 或 reset"| APP["应用刷新"]
  OV["备份提醒横幅"] --> BR["提醒判定"]
```

<!-- Text fallback: 备份界面导出时调用跨组件事务，事务用全表读出和备份组装生成文件；选文件后由备份检查（含备份迁移）检查，确认后再调用跨组件事务恢复。隐私界面的重置和 U7 的导入也走跨组件事务。报告界面调用报告计算入口、CSV 写出和报告事实。跨组件事务完成恢复或重置后发通知，应用刷新组件重读设置和人员。总览上的备份提醒横幅使用提醒判定。 -->

## 共享资源

- IndexedDB：恢复、重置、导入的事务覆盖 13 张数据表和 `restorePoints`、`restorePointData`；导出用只读事务覆盖 13 张数据表。
- `DataChanged` 总线：`restore`、`reset` 时总览、出行、计划、日历、恢复点列表和应用刷新都重读。
- `today()`：提醒判定、CSV 默认范围、报告默认评估日期经 `useToday` 读取；纯函数里不读时间。

## Sources

- `construction/u6-reports-backup/nfr-design/performance-design.md`、`security-design.md`
- `construction/u6-reports-backup/nfr-requirements/tech-stack-decisions.md`
- `construction/u6-reports-backup/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
