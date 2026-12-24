# U7 u7-import-calendar — 代码总结

## 做了什么
- **CSV 导入（US3.9）**：出行区域"实际"标签上的"导入 CSV"。下载模板（UTF-8 带 BOM、七个固定英文列名）；选文件后先查大小（1 MB），用 `arrayBuffer` 加严格 UTF-8 解码读取；单遍状态机解析（第 5,001 行立即停止）；五步检查每 500 行让出一次，可取消；四块预览（有效、错误、重复、冲突，各先显示 50 行）；确认后 `importTrips` 在一个事务里只读地重新检查、生成记录、每表一次 `bulkAdd`，失败整体回滚，数据变化时返回 `STALE` 并重新预览。参与记录的 `source` 为 `import:` 加 12 位十六进制。
- **日历（US4.10）**：出行区域的"日历"标签，一次看当前人员。按月显示四种状态（图案加缩写）、无身份标记、今天边框、开始记录之前灰色；月汇总只统计到 `knownThrough`；点一天看详情并可跳到出行；方向键、Home/End、PageUp/PageDown；按 `DataChanged` 的 kind 重读快照或计划。

## 如何运行
- 全部检查：`npm run verify`
- 只运行本单元：见 `unit-test-instructions.md`

## 验证结果（`npm run verify`，Step 14）
| 检查 | 结果 |
|---|---|
| 格式、lint、类型检查 | 通过 |
| 单元、规则和组件测试 | 67 个文件、1,078 个测试通过（U7 新增约 245 个） |
| 覆盖率 | 行 96.42%（门槛 80%）；`packages/domain/src` 99.24%（门槛 95%） |
| 依赖审计、构建、`check:dist` | 通过 |
| 端到端（两个 Chromium 视口） | 48 次运行全部通过（U7 新增 4 个用例，共 8 次） |

## 新增和修改的文件
- 计算层：`packages/domain/src/contracts/importCalendar.ts`（新）、`contracts/index.ts`、`engine/calendar.ts`（新）、`engine/days.ts`（`normalizeDays` 第四个参数）、`engine/index.ts`、`import/`（`csvParser.ts`、`overlapIndex.ts`、`validateImport.ts`、`template.ts`、`index.ts`，均为新）、`src/index.ts`
- 存储层：`packages/persistence/src/tripWrite.ts`（`buildTripRecords`）、`dataTransaction.ts`（新）、`index.ts`（`StorageServices.dataTransaction`）
- 文案：`packages/i18n/src/en-CA.json`、`zh-Hans.json`（`import.*`、`calendar.*`；删除 `trips.comingSoon*` 三个键）
- 测试数据：`packages/test-fixtures/src/importCsv.ts`（新）、`index.ts`
- 网页应用：`apps/web/src/features/import/*`（新）、`features/calendar/*`（新）、`features/trips/ActualTripsTab.tsx`、`TripsPage.tsx`、`lib/logErrorCode.ts`、`test/appHarness.tsx`（可选的 `today` 参数）；删除 `features/trips/ComingSoonPanel.tsx`
- 测试：`packages/domain/test/import/*`、`calendar-u7.test.ts`、`fixtures-u7.test.ts`、`packages/persistence/test/import-u7.test.ts`、`packages/i18n/test/i18n.test.ts`、`apps/web/src/features/{import,calendar}/*.test.*`、`features/trips/TripsFlows.test.tsx`（"日历"占位断言改为断言日历网格）、`apps/web/e2e/import-calendar.spec.ts`、`e2e/data/import-t2.csv`、`e2e/fixtures.ts`
- 契约：`inception/contract-design/contract-summary.md`（C1、C2、C3、C6、C8 写回）

## 偏离
- `ImportBatch` 不存储，也没有导入前的恢复点（功能规格第 5 节，留给 U6）。
- `importTrips(groups, options?: { markerFactory? })`：功能规格写的 `importTrips(groups, batchMarker)` 以 NFR 设计为准。`markerFactory` 返回 12 位短码，`importTrips` 自己加 `import:`；默认取注入的 `newId()` 去掉连字符后的前 12 位；碰撞时最多再试 5 次。
- `purpose` 是自由文字，最长 200 字符，C8 原来的五个枚举值作废。
- NFR2.20 原文的"簇规则"改为与 `tripsOverlap` 等价的按行索引查询（NFR 设计第 2 节）。
- `writeTripInTx` 不加可选 `source`；`source` 由 `buildTripRecords` 承担。
- `ImportContext` 和 `ImportRecheckResult` 的形状由实现确定，已写进 C6。
- 进度只来自检查阶段（解析阶段整体完成后再分批检查），读屏的百分比只在 0、25、50、75、100 变化。
- 日历格的状态缩写用 CSS 生成内容（`data-short` 属性），让可见文字与可读名称一致（axe 的 `label-content-name-mismatch`）。
- 备注开头的一个单引号无条件去掉（按规格 3.4 字面）。
- 中文月份标题沿用已有的 `formatMonthName`，显示为"2026年六月"（与日期选择器一致）。
- 计划之外新增 `calendarHelpers.ts`、`useCalendarData.ts` 两个辅助文件，都有测试。
- 生成过程中有一次用 `sed -i` 改测试断言文字（已验证结果，之后不再使用）。

## 未运行的测试
- 浏览器里的性能数值（预览 2 秒、导入事务 3 秒、换月 200 ms、展开 500 ms、`finish()` 长任务）不在 CI 里测，由 U8 实测。
- Firefox 和 WebKit 的端到端由每周跨浏览器工作流运行，本地未运行。

## 回滚
U7 不改数据格式（数据库版本仍为 3，13 张表），可以直接 `git revert`。已经导入的出行在旧代码里是普通出行，`source` 字段旧代码只读不写。

## 留给后续单元
- **U6**：导入前的恢复点；按批次删除（按 `source` 等于批次标记查参与记录）；导出 `purpose` 按自由文字写出；备份和恢复原样保留 `source`。
- **U8**：上面列出的浏览器性能实测，追加到 `unit-of-work.md` 的 U8 实测清单。
