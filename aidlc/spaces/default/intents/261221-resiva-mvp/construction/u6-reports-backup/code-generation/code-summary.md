# U6 u6-reports-backup — 代码总结

## 做了什么
- **备份和恢复（US7.1、US7.2）**：
  - 设置里的"备份和恢复"：导出完整备份（未加密提示；紧凑 JSON；超过 50 MB 不下载；剔除损坏行并提示条数；导出后更新上次导出时间）。
  - 从备份恢复：50 MB 上限、严格解码、分段检查可取消、预览两边数量和冲突、确认后在一个事务里先建恢复点再整体替换。
  - 最近 3 个恢复点：可以恢复到任一个，也可以下载成备份文件。
- **本地数据和重置（US7.3、US7.5）**：
  - "隐私和本地数据"：说明、四种丢失情况、持久存储状态。
  - 重置所有数据：确认文字随界面语言；可选同时删除恢复点；重置后写入新的家庭记录，回到首次引导。
- **备份提醒（US7.4）**：开关加 7、30、90 天频率；总览上显示可关闭的提醒；日期按设备当地日期判断。
- **报告（US6.1 至 US6.3）**：
  - 报告页的 CSV 出行清单导出：一个人或全家、日期范围、防公式注入、可再导入。
  - 计算报告：事实清单和规则结果分开；每页免责声明；"需要确认"时每页"未完成"并照常显示天数；用浏览器打印或存为 PDF。
- **应用刷新**：恢复或重置后重读设置、重新应用语言和主题、重设引导和当前人员；恢复后总览顶部显示一条结果提示。
- **给 U7 的导入补上导入前恢复点**；CSV 导出和导入的单引号规则改为对称。

## 如何运行
- 全部检查：`npm run verify`
- 只运行本单元：见 `unit-test-instructions.md`

## 验证结果（`npm run verify`，Step 14）
| 检查 | 结果 |
|---|---|
| 格式、lint、类型检查 | 通过 |
| 单元、规则和组件测试 | 87 个文件、1,462 个测试通过（U6 新增约 380 个） |
| 覆盖率 | 行 96.62%（门槛 80%）；`packages/domain/src` 99.29%（门槛 95%） |
| 依赖审计、构建、`check:dist` | 通过 |
| 端到端（两个 Chromium 视口） | 64 次运行全部通过（U6 新增 8 个用例，共 16 次） |
| 总耗时 | 约 4 分 39 秒（CI 的超时是 20 分钟） |

一次完整运行中，U4 的 `OverviewPage.test.tsx` 里 `follows today by default…` 用 1 秒的 `findBy` 超时，在整套高负载下偶发超时一次，重跑通过。这个用例不涉及 U6 代码，没有改动。

## 新增和修改的文件
见 `source-manifest.json`，按层次归纳如下。
- **计算层**：
  - 新增：`contracts/backup.ts`（strict 结构、备份外层、恢复点、`DataTransaction` 接口）、`import/csvWriter.ts`（`escapeCell`、`unguardCell`、`buildTripCsv`）、`engine/report.ts`、`engine/backupReminder.ts`。
  - 修改：`contracts/entities.ts`（两个提醒字段，频率 7、30、90）、`contracts/importCalendar.ts`（每格上限 2,001）、`import/validateImport.ts`（先 trim 再 `unguardCell`）。
- **存储层**：
  - 新增：`backup/`（readAll、shape、payload、checkBackup）、`migrations/backup.ts`。
  - 修改：`migrations/index.ts`（`MIGRATION_V4`，两张恢复点表，共 15 张表）、`db.ts`（`buildHousehold`）、`dataTransaction.ts`（五个新方法、`snapshotToRestorePoint`、带恢复点的 `importTrips`）、`settingsRepository.ts`、`index.ts`。
- **文案**：`reports.*`、`backup.*`、`privacy.*` 各约 60、105、25 个键；删掉 `reports.placeholder`、`import.result.noRestorePoint`。
- **网页应用**：
  - 新增：`features/backup/*`、`features/privacy/*`、`features/reports/*`（含 `print.css`）、`features/overview/BackupReminderBanner.tsx`、`RestoreDoneNotice.tsx`、`lib/localDate.ts`、`download.ts`、`dateTime.ts`、`appVersion.ts`。
  - 修改：`app/App.tsx`、`CalculationProvider.tsx`（`computeReport`）、`AppShell.tsx`、`SettingsPage.tsx`、`ImportResult.tsx`、`logErrorCode.ts`（五个新代码）、`today.ts`（`nowTimestamp`）。
  - 删除：`ReportsPlaceholder.tsx`。
- **契约**：`inception/contract-design/contract-summary.md` 写回 C3、C5、C6、C7、C8。

## 更新的现有测试
- U7 导入：`validateImport.test.ts` 里"开头单引号无条件去掉"改为"单引号后跟防公式字符或单引号才去掉"；`csvParser.test.ts` 的上限改为 2,001；`import-u7.test.ts` 的表数和版本改为 15 张、版本 4，规模测试上限改为 10 秒。
- 版本 4：`infrastructure.test.ts`、`planner-u5.test.ts`、`rollback-u5.test.ts`、`settings-u4.test.ts`、`migrations.test.ts` 按版本 4 和新表更新，其他断言不变。
- 报告页：`App.test.tsx`、`e2e/accessibility.spec.ts` 把报告占位改为报告页；`ImportCsvDialog.test.tsx` 的结果提示改为恢复点提示。

## 偏离
- **恢复点原样保存**：恢复点保存 13 张表的原样行，不剔除损坏行；只有导出和"下载为备份文件"会剔除并提示。
- **代码审查后补上（NFR8.19、print.css）**：新增纯函数 `countUnreadable` 和 `DataTransaction.countUnreadableRows`，"从文件恢复"、"恢复到恢复点"和"重置"的确认步骤现在显示带数量的"本设备有 N 条记录无法读取"提示（读取失败时不显示、不阻止操作）；`print.css` 去掉全局 `@page` 和不带前缀的规则，全部限定在 `body.reports-page-active` 下，外层布局表格的行不再设 `break-inside: avoid`。
- **备份大小**：备份用紧凑 JSON，恢复上限 50 MB，功能规格里的"缩进两格"和"20 MB"以 NFR 设计为准。
- **重置**：重置会写入新的家庭记录，否则重置后新建第一个人会失败。
- **U7 导入**：单引号规则和每格 2,001 的调整见上；5,000 行导入的浏览器目标从 3 秒改为 4 秒（多了导入前恢复点）。
- **`getRestorePoint`**：返回 `{ summary, tables }` 原样行，不是规格写的 `BackupPayload`；契约已更正。
- **其他接口**：`buildReportFacts` 多了可选的 `trips` 参数，因为快照里没有目的地、目的和备注。`isBackupReminderDue` 多了可选的 `toLocalDate` 参数，网页应用传入设备当地日期的换算。
- **导出选家庭**：`toBackupPayload` 按"被最多人员引用的家庭"选，不依赖主键顺序。这样修掉了一个偶发问题：多出的空家庭的随机 id 排在前面时，所有人员都会被剔除。
- **恢复结果**：恢复成功后应用回到总览，结果显示在总览顶部的提示里，而不是恢复对话框的结果一步。
- **报告的"警告"**：结果里没有单独的警告字段，报告用现有文案列出：需人工确认、不适用、估计区间、边界规则待核对。
- **打印每页的免责声明**：靠浏览器在每页重复布局表格的表头和表尾。Chromium 的端到端只检查 PDF 至少两页，以及打印样式下表头表尾可见、`display` 正确，不解析每页文字。
- **多标签页**：只在恢复和重置前提示关闭其他标签页，不做跨标签页通知。其他标签页刷新前显示旧数据，它们之后的写入可能和恢复后的数据混在一起。
- **`appVersion`**：现在是 `lib/appVersion.ts` 里的常量 `0.1.0`，构建时注入留给 U8。
- **小修正**：复选框标签的触摸目标改为不小于 44 px。

## 未运行的测试
- 浏览器里的性能数值由 U8 实测：导出 2 秒、恢复预览 3 秒、恢复事务 4 秒、带恢复点的 5,000 行导入 4 秒、报告预览 1.5 秒。
- Firefox 和 WebKit 的端到端由每周跨浏览器工作流运行，本地未运行；打印用例在这两种浏览器上跳过。

## 回滚
- U6 把本地数据格式从版本 3 升到 4，只新增两张恢复点表。
- 在 fake-indexeddb 上实测：用版本 3 的定义打开已升级到 4 的库，能打开（`verno` 为 3），13 张表照常读写，两张恢复点表的数据还在，只是旧代码不认识它们。再用版本 4 打开，恢复点完好。
- 真实浏览器需要人工核对。
- 回滚到 U7 的代码后，导入不再建恢复点，也不清理恢复点表；恢复功能不存在，所以不会有旧代码读版本 4 备份的情况。
- 恢复点只在本设备，不进备份文件。

## 留给后续单元
- **U8**：
  - 上面列出的浏览器性能实测。
  - 在 Chromium、Firefox、Safari 各打印一次多页报告，确认每页有免责声明和"未完成"、没有遮挡。
  - 真实浏览器里版本 4 的回滚核对。
  - 构建时注入 `appVersion`。
  - 打包后主入口约 850 kB 的体积警告。
