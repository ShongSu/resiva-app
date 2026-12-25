# U6 u6-reports-backup — 前端组件（Frontend Components）

依据：本单元 `functional-spec.md`（第 2 至 8 节）、`inception/units-generation/unit-of-work.md`（"报告页"和"设置：备份和恢复、隐私和本地数据"归 U6）、`inception/contract-design/contract-summary.md`（C5、C6、C7、C8）、`inception/requirements-analysis/requirements.md`（FR15、FR16、FR18）、U1 至 U5、U7 已建成的设置页、总览和导入对话框。文案全部放在 `packages/i18n`（中英两份），组件里不写界面文字（NFR11）。

## 1. 组件层次

```
ReportsPage（新增，替换 ReportsPlaceholder）
  +-- TripCsvExportPanel（人员、日期范围、导出）
  +-- CalculationReportPanel（人员、规则、评估日期、预览、打印）
        +-- ReportDocument（屏幕预览和打印共用）
              +-- ReportDisclaimer（页眉页脚免责声明和"未完成"标记）
              +-- ReportFacts（事实清单）
              +-- ReportResults（规则结果）

SettingsPage（U1，已有）
  +-- BackupSection（新增：上次导出备份、导出、恢复、提醒、恢复点）
  |     +-- BackupExportDialog（未加密提示）
  |     +-- RestoreDialog（选文件、检查、预览、写入中、结果）
  |     +-- BackupReminderSettings（开关和频率）
  |     +-- RestorePointList（恢复到这个点、下载）
  +-- PrivacySection（替换现有"存储"一节：说明、四种情况、持久存储状态、重置入口）
        +-- ResetDataDialog（先备份、确认文字、删除恢复点选项）

OverviewPage（U4，已有）
  +-- BackupReminderBanner（新增）
```

<!-- Text fallback: 报告页有两块：CSV 出行清单导出（选人员和日期范围），以及计算报告（选人员、规则、评估日期，预览后用浏览器打印）；报告文档分免责声明、事实清单、规则结果三部分。设置页新增备份和恢复一节（导出提示、恢复对话框、提醒设置、恢复点列表），现有的存储一节换成隐私和本地数据（说明、四种情况、持久存储状态、重置对话框）。总览顶部新增备份提醒横幅。 -->

## 2. 各组件

| 组件 | 状态和属性 | 交互 | 依据 |
|---|---|---|---|
| `ReportsPage` | 无人员时显示提示 | 两块各有标题；打印时只打印报告文档 | 规格第 7、8 节 |
| `TripCsvExportPanel` | 人员（一个人或全家）、开始日期、结束日期（默认最近五年）、范围内出行数 | 开始晚于结束时显示错误、按钮不可用；没有出行时说明仍可导出；导出失败显示错误 | 规格第 7 节、AC6.1.1 |
| `CalculationReportPanel` | 人员、规则（PR、入籍、两者）、评估日期、计算中、结果 | 改选项后重新计算；"打印或存为 PDF"在计算完成前不可用；计算失败显示错误 | 规格第 8.1、8.3 节 |
| `ReportDocument` | 事实、结果、生成时间 | 屏幕上是预览；打印样式隐藏导航和选择区，只留报告；表格不跨页截断行 | 规格第 8.2 节 |
| `ReportDisclaimer` | 是否未完成 | 屏幕上首尾各一次，打印时每页页眉页脚重复；"未完成"用醒目边框加文字，不只靠颜色 | AC6.2.2、AC6.3.1 |
| `BackupSection` | 上次导出备份时间、恢复点列表 | "导出完整备份"、"从备份恢复"两个按钮；导出或恢复成功后刷新 | 规格第 2 至 5 节 |
| `BackupExportDialog` | 打开 | 写明未加密；确认后下载，取消不做任何事；焦点回到按钮 | AC7.1.1 |
| `RestoreDialog` | 步骤（选文件、检查中、预览、写入中、结果）；检查结果；冲突 | 预览写明"替换全部记录"和两边的数量；检查不通过时只能关闭；写入中不可关闭；取消不写数据 | 规格第 3.3 节、AC7.2.1 |
| `BackupReminderSettings` | 开关、频率 | 开关默认关；开启后出现 7、30、90 天单选，默认 30 | 规格第 5.2 节 |
| `RestorePointList` | 最多 3 条：时间、原因、人数、出行数 | 每条"恢复到这个点"（打开同一个 `RestoreDialog`，跳过选文件）和"下载为备份文件"；没有恢复点时说明 | 规格第 4 节 |
| `PrivacySection` | 持久存储状态 | 列出四种情况；"重置所有数据"按钮 | AC7.3.1、AC7.3.2 |
| `ResetDataDialog` | 确认文字输入、删除恢复点选项、写入中 | 先写明会删除什么和"先导出备份"按钮；文字一致时"重置"才可用；取消任何时候可用；成功后回到引导 | 规格第 6 节、AC7.5.1、AC7.5.2 |
| `BackupReminderBanner` | 是否到期、天数 | "导出备份"跳到设置的备份一节；"关闭"写入关闭时间 | 规格第 5.2 节、AC7.4.2 |

## 3. 接口调用

| 组件 | 调用 | 说明 |
|---|---|---|
| `TripCsvExportPanel` | C1 列出人员和出行；`buildTripCsv`（`packages/domain`） | 下载用 `Blob` 加锚点 `download`，随后 `revokeObjectURL` |
| `CalculationReportPanel` | `CalculationProvider.computeReport`；`buildReportFacts` | 不直接调用 `evaluate*` |
| `BackupExportDialog` | C6 导出（只读事务）；C5 更新 `lastBackupAt` | 文件由 `apps/web` 下载 |
| `RestoreDialog` | 文件读取（同 U7）；`packages/persistence/src/backup/` 的检查和升级；C6 `replaceAll`、`getRestorePoint` | 检查是纯函数 |
| `RestorePointList` | C6 `listRestorePoints`、`getRestorePoint` | 监听 `DataChanged` 的 `restore`、`reset`、`trip` 重新读取 |
| `ResetDataDialog` | C6 `resetAll` | 成功后跳到引导 |
| `BackupReminderBanner`、`BackupReminderSettings` | C5 设置；`isBackupReminderDue` | "今天"经 `useToday` |

## 4. 无障碍

- 对话框沿用 `packages/ui` 的 Dialog：焦点在对话框内，Esc 关闭（写入中除外），关闭后焦点回到打开它的按钮。
- 恢复检查和写入的进度、结果用 `aria-live="polite"` 读出；错误用 `role="alert"`。
- 确认文字输入框有可读标签，写明要输入的文字；"重置"按钮不可用时说明原因。
- 报告预览是正常的标题和表格结构；"未完成"不只靠颜色。
- 触摸目标不小于 44 × 44 px；360 px 宽度下页面不横向滚动。
