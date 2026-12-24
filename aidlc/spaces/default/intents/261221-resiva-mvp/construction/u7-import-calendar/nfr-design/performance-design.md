# U7 u7-import-calendar — 性能设计（Performance Design）

依据：本单元 `nfr-requirements/performance-requirements.md`（NFR5.6、NFR6.23 至 NFR6.26、NFR7.6）、`nfr-requirements/security-requirements.md`（NFR2.18 至 NFR2.20、NFR8.13）、`nfr-requirements/tech-stack-decisions.md`、`functional-design/functional-spec.md`（第 3 至 6 节）、`inception/contract-design/contract-summary.md`（C2、C6、C8）。现有代码：`packages/persistence/src/tripWrite.ts` 的 `createTripWriteCore`（`loadPlanContext` 用一次 `bulkGet` 和一次 `anyOf` 查询）。

## 1. 读取和解析（NFR6.23、NFR2.18、NFR2.19）

1. `apps/web` 先看 `File.size`，超过 1,048,576 字节直接拒绝，不读取。
2. 用 `File.arrayBuffer()` 读字节，`new TextDecoder('utf-8', { fatal: true })` 解码（默认去掉开头的一个 BOM；第二个 BOM 留在第一列名里，表头检查会报缺列）。解码失败报 `INVALID_FILE`。技术栈文件里写的 `File.text()` 作废，以这里为准。
3. `packages/domain/src/import/csvParser.ts`：
   - 逐字符的状态机，有四个状态：单元格开始、无引号单元格、引号内、引号后。
   - 一次扫描产出行。不用正则表达式匹配内容。
   - 遇到 NUL 立即报 `INVALID_FILE`。
   - 第 51 个单元格出现时立即报 `INVALID_FILE`。
   - 第 5,001 个非空数据行出现时立即停止，报 `FILE_TOO_LARGE`。
   - 单元格超过 2,000 字符时，这一行记 `TOO_LONG`，继续扫描。
   - 解析器以生成器的形式提供（`parseTripCsvRows(text)` 每次产出一行），`apps/web` 可以每取 500 行让出一次。
   - `parseTripCsv(text)` 是一次取完全部行的便捷形式。

## 2. 检查（NFR6.23、NFR2.20）

`packages/domain/src/import/validateImport.ts` 分两段：

1. **逐行段**（第 1、2 步：字段检查、人员解析）：`createImportValidator(context)` 返回一个对象，`addRows(rows)` 每次接收一批行，`finish()` 结束。`apps/web` 每 500 行调用一次 `addRows`，之间 `setTimeout(0)` 让出。人员按昵称预先建成 `Map`，查找为 O(1)。
   - **取消**：每次检查有一个 `AbortController`。关闭对话框、取消、重新选文件时调用 `abort()`；循环在每次让出之后先看 `signal.aborted`，已取消就停止，不调用 `finish()`，也不写组件状态。写状态前再核对这次检查是不是当前这一次（检查序号），旧检查的结果一律丢弃。
   - **进度**：每次让出后更新"已检查 N / 总行数"，见 security-design 第 7 节的读屏处理。
2. **汇总段**（第 3 至 5 步）：`finish()` 里一次完成，用排序扫描，不做两两比较：
   - 合并：按合并键建 `Map`，O(n)。
   - 重叠的定义只有一个，就是现有的 `tripsOverlap`：A、B 重叠当且仅当"A.离开 < B.返回 且 B.离开 < A.返回"，或者离开和返回都相同；进行中的返回当作无穷远。这个关系不可传递（当天往返 B=d 到 d 与 X=d 到 d+5 不重叠），所以不用"簇"，而是对每一行单独回答"有没有别的行和它重叠"。NFR2.20 原文写的"维护当前簇的最晚返回日"以这里为准，验证方式（与两两比较结果相同）不变。
   - **索引** `buildOverlapIndex(trips)`：把一个人的一组出行按离开日排成"离开日分组"的有序数组，每组记下这一组的返回日集合，并预先算出"离开日严格更早的所有出行的最晚返回日"（前缀最大值）。O(m log m)。
   - **查询** 行 i（离开 d，返回 r）与索引里的出行重叠，当且仅当下面三条有一条成立（每条都直接由 `tripsOverlap` 的定义推出）：
     1. 离开日早于 d 的出行里，最晚返回日 > d（二分找到 d 的位置，取前缀最大值）；
     2. 离开日等于 d 的出行里（不算行 i 自己），有返回日与 r 相同的（重复），或者 r > d 且有返回日 > d 的；
     3. 离开日晚于 d 的第一个离开日 < r（二分找下一个离开日）。
     每行 O(log m)。结果只取决于数据本身，与行的顺序和排序时相同离开日的先后无关。
   - 与已有出行比较：此人已有出行建一个索引，每一行查一次，O(m log m + n log m)。现有的 `findTripParticipantIssues` 对每个参与人线性扫描，导入不用它（5,000 行乘 1,000 条已有出行约 500 万次比较），只用于 U3 的单条保存，不改。
   - 文件内比较：此人在文件里的全部有效组建一个索引，每一组查一次（第 2 条排除自身），重叠的全部标 `ROW_OVERLAP`，O(n log n)。
   - 参考实现：测试里保留一个两两比较、调用 `tripsOverlap` 的慢版本。固定用例必须覆盖：当天往返、离开日相同而返回日不同、返回日等于另一条的离开日、离开和返回都相同、进行中与进行中、进行中与已结束；再加 200 组随机数据，随机日期只在 10 天内取值（让相同日期和当天往返经常出现），逐行比较快慢两个版本的结果；再把每组数据打乱顺序比较一次。
3. 5,000 行同一人时，`finish()` 是一次不可分的同步调用。它的复杂度是 O(n log n)，在 4 倍降速下估计不超过 50 ms。U8 用长任务观测实测；超过时再拆成按人分段。

## 3. 写入（NFR6.24、NFR8.13）

`packages/persistence/src/dataTransaction.ts` 的 `importTrips(groups, markerFactory)`，一个读写事务覆盖 `people`、`trips`、`tripParticipations`：

检查和写入分开，各由一个函数负责，写入只发生在第 5 步：

1. **读上下文**：调用一次 `core.loadPlanContext(全部涉及的人)`（一次 `bulkGet`、一次 `anyOf`）。
2. **标记**：一次整表扫描 `tripParticipations`（`each`），收集已用的 `import:` 标记，生成不碰撞的标记。最多约 20,000 行。
3. **重新检查**（只读，不写）：调用 `checkGroupsAgainstContext(groups, context)`，用第 1 步的上下文把预览确认的组再检查一遍：人员仍存在且未归档、与已有出行不重叠。它和预览的检查器 `createImportValidator` 共用同一批函数（包括第 2 节的索引查询）。任何一组不再通过就抛出内部的 `StaleImportError`。组之间的重叠在预览时已经排除（文件内比较），所以重新检查只需要和已有出行比较，不用把本次的组逐个加进上下文。
4. **生成记录**（不检查、不写）：对每一组调用写入核心的新函数 `core.buildTripRecords(tripInput, { source })`，它只生成 `Trip` 和 `TripParticipation` 记录（新 id、时间戳、`ongoing`、`source`），是同步函数。
5. **写入**：对 `trips`、`tripParticipations` 各调用一次 `bulkAdd`，写入第 4 步生成的全部记录。
6. 事务提交后发一条 `DataChanged`。

现有的 `writeTripInTx` 改为"`loadPlanContext`、`findTripParticipantIssues`、`buildTripRecords`、`add` 和 `bulkAdd`"，检查和写入的行为不变（U3、U5 的测试不改）；功能规格里"`writeTripInTx` 增加可选 `source`"改由 `buildTripRecords` 的 `source` 选项承担，`writeTripInTx` 的签名不变，只有导入的记录带 `source`。

**耗时估计**（5,000 组、同一人已有 1,000 次出行、20 人共 20,000 条参与记录）：

| 步骤 | 工作量 | 估计 |
|---|---|---|
| 1 | 两次索引查询，约 1,000 行 | < 50 ms |
| 2 | 整表游标 20,000 行 | 约 200 至 400 ms |
| 3 | 建索引 O(m log m)，5,000 次 O(log m) 查询 | < 50 ms |
| 4 | 生成 10,000 条记录 | < 50 ms |
| 5 | 两次 `bulkAdd`，共 10,000 条 | 约 500 ms 至 1.5 s |

合计在桌面浏览器约 2 秒以内，NFR6.24 的 3 秒目标（4 倍降速）以 U8 实测为准；估计依据是 IndexedDB 批量写入每千条约 50 至 150 ms 的一般表现，属于假设。实测超过时按步骤找出超出的部分再调整；不改成分批事务，因为那样会失去整体回滚，必须重新评审。

测试：用注入的包装统计 `loadPlanContext` 的调用次数（5 组和 500 组都是 1 次）、`bulkAdd` 的调用次数（每张表 1 次）、`add` 和 `put` 的调用次数（0 次）；fake-indexeddb 里的规模测试用"5,000 组同一人，此人已有 1,000 次出行"，断言调用次数和结果（全部写入、已有记录不变），不断言耗时；同一数据在 Node 里对第 3 步单独计时，少于 1 秒。

## 4. 日历（NFR6.25）

- `CalendarTab` 只请求当前月份：`normalizeDays(snapshot, { from: 月初, to: 月末 }, clippedPlanned, { knownThrough })`，约 31 天。
- 快照：日历在出行页，不用 `CalculationProvider` 的快照缓存，自己调用一次 C1 `getPersonSnapshot(当前人员)`，按人缓存在组件状态里。
- 计划：调用一次 U5 的 `listPlannedTrips()`，只取状态为 `planned`、参与人含当前人员的参与记录，经 `clipPlannedToFuture(planned, knownThrough)` 裁剪后传给 `normalizeDays`。
- 重读：订阅 `DataChanged`。`profileIds` 含当前人员、且 kind 为 `person`、`status`、`coverage`、`trip`、`special` 时重读快照；kind 为 `planned` 时重读计划（计划转为实际出行时会同时收到 `trip` 和 `planned`，两样都重读）；`document` 和 `settings` 不影响日历，不重读。换月只重算、不重读；换人时读新人员的快照，计划已在内存里，只重新筛选。
- 读取失败时显示错误状态，记 `CALENDAR_FAILED`。
- `summarizeDays` 对 31 天做一次遍历。

## 5. 预览渲染（NFR6.26、NFR5.6）

- 四块各自先渲染前 50 行，"显示全部"后才挂载其余的行；5,000 行错误时首屏的行元素不超过 200 个。
- 月网格在窄屏下每格至少 44 px，网格容器自己可以横向滚动（`overflow-x: auto`），页面不横向滚动。

## Sources

- `construction/u7-import-calendar/nfr-requirements/performance-requirements.md`、`security-requirements.md`、`tech-stack-decisions.md`
- `construction/u7-import-calendar/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C2、C6、C8
- `packages/persistence/src/tripWrite.ts`（现有写入核心）

## Assumptions & Open Questions

None.
