# U7 u7-import-calendar — 功能规格（Functional Spec）

依据：
- `inception/units-generation/unit-of-work.md`（U7 的负责范围）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：本单元实现 US3.9、US4.10
- `inception/requirements-analysis/requirements.md`：FR12、FR17、NFR2（导入限制大小、不执行内容）、NFR8（导入是原子操作）
- `inception/domain-design/components.md`（DataPortability 的导入、ResidencyEngine 的每日状态、ImportBatch 实体）
- `inception/contract-design/contract-summary.md`（C1 重叠检查、C2 `normalizeDays`、C6 `DataTransaction.importTrips`、C8 CSV 列定义）
- PRD 黄金场景 T-14（导入部分）
- U1 至 U5 已建成的代码（`normalizeDays` 的 `planned` 参数、U3 的重叠检查和共享保存、U5 的 `writeTripInTx`、出行区域的"日历"标签占位、`TripParticipation.source` 字段）
- 本阶段 `functional-design-questions.md` Q1 至 Q5

U7 是 `ui` 类型的单元，本阶段只产出本文件、`frontend-components.md` 和 `traceability.json`。

## 1. 范围

U7 做两项 Should 功能：CSV 导入出行（US3.9），以及出行区域的"日历"标签（US4.10）。

不在 U7 的内容：CSV 导出（U6，同一份 C8 列定义）；导入前自动建恢复点（U6，Q4）；性能实测（U8）。

## 2. CSV 模板（AC3.9.1）

- 出行区域"实际"标签上方有"导入 CSV"，打开导入对话框。对话框里有"下载模板"。
- 模板文件名 `resiva-trips-template.csv`，UTF-8 带 BOM，逗号分隔。第一行是 C8 的固定英文列名：`person,departure_date,return_date,destinations,purpose,notes,status`。第二行是一行示例，用虚构昵称 `Example`、虚构日期，`destinations` 写 `CN;JP`，`status` 写 `actual`。
- 模板在应用内生成，不联网，生成后由浏览器下载。

## 3. 读取和检查（FR17.2）

### 3.1 文件限制（Q1 选 A）

- 只接受扩展名为 `.csv` 的文件（不区分大小写）。
- 大于 1 MB（1,048,576 字节）时，不读取内容，直接拒绝，错误代码 `FILE_TOO_LARGE`，说明上限。
- 读取后，数据行（不含表头）超过 5,000 行时拒绝，错误代码 `FILE_TOO_LARGE`，说明行数上限。
- 文件不是有效的 UTF-8 时拒绝，错误代码 `INVALID_FILE`。开头的 BOM 去掉。
- 文件内容只作为文本解析，不执行任何内容（NFR2）。解析按 RFC 4180：引号、逗号、换行都可以出现在带引号的单元格里；行尾接受 CRLF 和 LF。
- 原始文件和它的文本只在内存里，导入完成或取消后丢弃，不写入存储（FR17.3）。

### 3.2 表头

- 表头必须包含 C8 的七个列名（不区分大小写，去掉首尾空格），顺序可以不同，可以多出别的列（忽略）。缺少任何一列时整个文件拒绝，错误代码 `INVALID_FILE`，说明缺哪些列。
- 空行跳过，不计入行数，也不报错。

### 3.3 判断顺序

每一行按下面五步依次处理。一行在某一步被跳过后，不再参加后面的步骤，也不参加别的行的比较。行号按文件里的实际行号（表头是第 1 行）。

1. **字段检查**（第 3.4 节）。一行可以有多个字段错误，全部列出。
2. **人员解析**：把 `person` 对应到人员。
3. **规范化和合并**（第 3.5 节）：把字段规范化，按合并键分组；同一组里同一个人的第二行起是 `DUPLICATE_ROW`。
4. **与已有出行比较**（第 3.6 节）：先判重复（`DUPLICATE_EXISTING`），再判冲突（`TRIP_OVERLAP`）。
5. **文件内比较**（第 3.6 节）：通过前四步的行之间两两比较；同一个人在不同组里的两行重叠时，两行都是 `ROW_OVERLAP`。一行只要与通过第 4 步的任何一行重叠，就被跳过（A 与 B 重叠、B 与 C 重叠时，A、B、C 都跳过），结果与行的顺序无关。

### 3.4 字段检查

字段规则与 U3 手动录入出行相同，复用同一套校验（`validateTripInput` 和日期检查），原因代码就是现有的 `IssueCode`；下表只是把它们对应到 CSV 列。

| 列 | 规则 | 原因代码 |
|---|---|---|
| `person` | 去掉首尾空格后，与一个人员的昵称完全相同（区分大小写） | 找不到：`PERSON_NOT_FOUND`；属于已归档的人：`PERSON_ARCHIVED`；两个人用同一个昵称：`PERSON_AMBIGUOUS` |
| `departure_date` | `YYYY-MM-DD` 的有效日期，不晚于今天 | `REQUIRED`、`INVALID_DATE`、`FUTURE_DATE` |
| `return_date` | `status` 为 `actual` 时必填，为有效日期，不早于离开日期，不晚于今天；为 `ongoing` 时必须留空 | `REQUIRED`、`INVALID_DATE`、`RETURN_BEFORE_DEPARTURE`、`FUTURE_DATE`、`MUST_BE_EMPTY` |
| `destinations` | 可以留空；否则按 `;` 分开，每个是有效的 ISO 3166-1 两位代码（不区分大小写），不重复；数量和其他规则与 U3 的目的地校验相同 | `INVALID`、`DUPLICATE`（与 U3 相同的代码） |
| `purpose` | 可以留空；自由文字，最长 200 字符，与 U3 表单相同 | `TOO_LONG` |
| `notes` | 可以留空；最长 2,000 字符；开头若有导出时为防公式加的一个单引号，去掉这一个 | `TOO_LONG` |
| `status` | `actual` 或 `ongoing`（不区分大小写） | `INVALID` |

- 与 U3 一样，不检查"离开日期不早于开始记录日期"（手动录入也允许开始记录之前的出行）。
- C8 原来把 `purpose` 写成五个英文枚举值；U3 实际存的是自由文字（表单只提供建议选项）。U7 按 U3 的现状接受自由文字，原样保存，界面照常显示；C8 的写回改为"自由文字，最长 200 字符"，U6 的导出也按此写出。
- 单元格内容一律当作文字，以 `=`、`+`、`-`、`@` 开头也不执行（NFR2）。
- U7 新增、现有 `IssueCode` 里没有的原因代码：`PERSON_NOT_FOUND`、`PERSON_AMBIGUOUS`、`MUST_BE_EMPTY`、`DUPLICATE_ROW`、`DUPLICATE_EXISTING`、`ROW_OVERLAP`。它们只用在导入预览里（第 7 节），`PERSON_ARCHIVED` 和 `TRIP_OVERLAP` 沿用现有代码。

### 3.5 规范化和合并（Q2 选 A）

- 规范化：`person`、`purpose`、`notes` 去掉首尾空格；目的地转为大写并按字母排序；`status` 转为小写。**存储的是规范化后的值**。
- 合并键：离开日期、返回日期（含"空"）、规范化后的目的地列表、`purpose`、`notes`、`status`。合并键完全相同的行合并为一条共享出行，每行成为一位参与人。
- 同一组里同一个人出现两次：第二行起是 `DUPLICATE_ROW`，跳过。
- 预览显示"将导入 N 条出行（其中 M 条是共享出行）"。

### 3.6 重复和冲突（Q3 选 A）

重叠的判断**直接使用 U3 的 `tripsOverlap`**：A 与 B 重叠，当且仅当 A.离开 < B.返回且 B.离开 < A.返回，或两者离开和返回都相同；进行中的返回日看作无穷远；一方的返回日等于另一方的离开日不算重叠。这与确认时 `writeTripInTx` 的检查完全一致。

| 步骤 | 情况 | 处理 |
|---|---|---|
| 4 | 此人已有一条实际出行，离开日期和返回日期都相同（含都进行中） | 跳过，原因 `DUPLICATE_EXISTING`，列出已有那条的日期 |
| 4 | 与此人已有的某条实际出行 `tripsOverlap`（含已有一条进行中的出行） | 跳过，原因 `TRIP_OVERLAP`，列出冲突的那条 |
| 5 | 同一个人在文件里不同组的两行 `tripsOverlap`（含两行都进行中、日期相同但目的或备注不同） | 两行都跳过，原因 `ROW_OVERLAP`，互相指出对方的行号 |

- 跳过的只是那一位参与人的那一行；同一组的其他人照常导入（共享出行的参与人少一位）。一组的所有参与人都被跳过时，这一组不生成出行。

## 4. 预览和确认（AC3.9.2）

- 预览分四块，各有数量：
  - 有效行（将导入，并显示合并后的出行数）。
  - 错误行（行号、列、原因）。
  - 重复行（行号、原因）。
  - 冲突行（行号、冲突的出行或行）。
- 每块超过 50 行时先显示前 50 行，有"显示全部"。
- 没有有效行时，确认按钮不可用，并说明"没有可以导入的行"。
- 确认按钮写明"导入 N 条有效行"。"取消"关闭对话框，什么都不写（数据不变）。
- 预览之后、确认之前，数据可能已被别处改动（另一个标签页）。确认时在事务里重新检查（第 5 节）。只要有任何一组的任何一位参与人在重新检查时出现 `TRIP_OVERLAP`、`DUPLICATE_EXISTING`、`PERSON_ARCHIVED` 或 `NOT_FOUND`（人员已删除），就是 `STALE`：什么都不写，提示"数据已变化，请重新检查"，并用最新数据重新生成预览。

## 5. 写入（AC3.9.3、FR17.2、NFR8；Q4 选 A）

- 确认后调用 `importTrips(groups, batchMarker)`。它是 C6 `DataTransaction` 的第一个方法，由 U7 在 `packages/persistence` 新建（`dataTransaction.ts`，`StorageServices.dataTransaction`）；`replaceAll`、`resetAll`、`createRestorePoint` 由 U6 加。参数类型：
  - `ValidatedImportGroup`：`{ departureDate, returnDate: IsoDate | null, destinations: string[], purpose?, notes?, participants: { profileId, rowNumber }[] }`（规范化后的值）。
  - 返回 `Result<ImportSummary>`：`{ batchMarker, trips, participations, profileIds }`；失败为 `VALIDATION_FAILED`（`issues` 为 `[{ path: ['import'], code: 'STALE' }]`）或 `StorageFailure`。
- 一个 IndexedDB 读写事务覆盖 `trips`、`tripParticipations`、`people`：
  - 先用一次 `loadPlanContext` 读出所有涉及的人和他们的已有出行。
  - 逐组按第 4 节重新检查，并把本次已写入的出行加进内存里的"已有出行"，后面的组也和它们比较。
  - 通过后用 U5 的 `writeTripInTx` 写入。
  - 任何一组不通过，或任何写入失败，就**抛出**一个内部错误，让 Dexie 回滚整个事务（`writeTripInTx` 返回 `err` 时也转为抛出），然后在事务外返回 `STALE` 或存储错误。数据回到导入前（PRD T-14、AC3.9.3）。
- `writeTripInTx` 增加一个可选参数 `options?: { source?: string }`，写入参与记录的 `source`。U3、U5 现有的调用不传它，行为不变。
- **批次标记**：`import:` 加 12 位小写十六进制短码（取新生成 UUID 去掉连字符后的前 12 位），共 19 个字符，在 `source` 的 32 字符上限之内。事务里先查有没有参与记录已经用了这个标记，有就重新生成（12 位十六进制约有 2.8 × 10¹⁴ 种，重复的概率可以忽略，但仍然检查）。同一次导入的所有参与记录用同一个标记。不新增数据字段，也不新建表。
- 写入耗时：5,000 行以内，事务在 3 秒内完成（4 倍降速，U8 实测）；数值目标在 NFR 需求里细化。
- 事务提交后发一条 `DataChanged`（kind `trip`，`profileIds` 为所有导入的人）。总览和列表随之更新。
- 写入成功后，对话框显示"已导入 N 条出行，跳过 M 行"，并提示"导入前没有自动建恢复点（备份和恢复功能上线后会补上）；如果导错了，需要逐条删除"。
- 存储失败（`QUOTA_EXCEEDED` 等）时显示保存失败，数据不变。
- **与上游设计的有意偏离（Q4）**：`components.md` 的 DataPortability 写着保存恢复点和导入记录，C6 草案有 `createRestorePoint('before-import')`。U7 不建恢复点，`ImportBatch` 也只作为界面上的摘要（行数、有效行数、跳过原因的统计），不存储。原因是恢复点和恢复在 U6 才建，U7 排在它前面。
  - 一次导入的记录事后可以按 `source` 等于那个批次标记的参与记录全部找出来。U6 可以据此做"导入前的恢复点"或"按批次删除"。
  - 这一点写进 C6 的契约写回和 U7 的 `code-summary.md` 的"留给 U6"。

## 6. 日历标签（US4.10，Q5 选 A）

### 6.1 显示什么

- 出行区域的"日历"标签替换现在的占位。一次看一个人（出行区域的人员切换；选"全部"时提示"选一个人查看日历"）。
- 按月显示，有上一月、下一月和"回到本月"。范围从此人的开始记录日期所在的月，到今天后五年所在的月。默认是本月。
- 每天是四种状态之一（AC4.10.1，FR12.1），每种都有图案和文字缩写，不只靠颜色：

  | 状态 | 文字缩写（中文 / 英文） | 图案 |
  |---|---|---|
  | 在加拿大 | 在 / In | 实心 |
  | 整天在外 | 外 / Out | 斜线 |
  | 未知 | ? / ? | 点 |
  | 计划中 | 计 / Plan | 虚线框 |

- 每一天的状态来自 C2 的 `normalizeDays`，传入 `knownThrough`（今天的前一天，不传 `projection`）和此人所有状态为 `planned` 的计划参与记录：
  - 不晚于 `knownThrough` 的日子照实际记录（与总览一致）。
  - 晚于 `knownThrough` 的日子：在计划整天在外范围内的是"计划中"，其余是"未知"（不使用 U5 的投影，所以不会显示"在加拿大"）。
  - **过期的计划**：还没转为实际、但日期已经在过去的计划，不能改变过去日子的状态。日历在传给 `normalizeDays` 之前先裁剪计划：离开日期改为"原离开日期和 `knownThrough` 中较晚者"。计划的整天在外从离开日的后一天算，所以裁剪后的计划只影响 `knownThrough` 之后的日子；整条计划都在过去时裁剪后为空，不传。`DayClassifier` 不改，U5 的行为不受影响。
  - `normalizeDays` 增加可选的第四个参数 `options?: { knownThrough?: IsoDate }`，第三个参数 `planned` 不变。不传 `options` 时行为与 U4、U5 完全相同。
- 没有有效身份的日子（`qualifyingStatus` 为 `none`）照常显示状态，另加一个小标记"无身份记录"（图标加文字），不计入任何规则天数。
- 开始记录日期之前的日子不显示状态，只显示日期（灰色，写明"开始记录之前"）。
- 今天有边框标出。

### 6.2 月汇总（AC4.10.2，FR12.2）

- 汇总由纯函数 `summarizeDays(days, range)` 计算：`range` 是任意日期范围，返回按状态（在加拿大、整天在外、未知）和身份（`permanent-resident`、`temporary`、`protected-person`、`none`）交叉统计的天数。
- 月汇总：`range` = 这个月 ∩ [开始记录日期, `knownThrough`]。界面显示一段文字："本月在加拿大 X 天、整天在外 Y 天、未知 Z 天；其中无身份记录 W 天。""计划中"的日子在 `knownThrough` 之后，不在范围内。
  - 本月还没过完时写明"统计到 [knownThrough]"。
  - 范围为空（这个月全在 `knownThrough` 之后，或在开始记录之前）时显示"本月尚无已记录的日子"。
- **一致性（可测的定义）**：设评估日期 E 满足 E 不晚于 `knownThrough` 的后一天（这样 PR 窗口的最后一天 E − 1 不晚于 `knownThrough`），且此人已满五年 PR（窗口是"五年前同一天"到 E − 1）。取 `range` = PR 窗口 ∩ [开始记录日期, `knownThrough`]，则：
  - `summarizeDays` 里"在加拿大且身份为 `permanent-resident`"的天数 = `evaluatePrResidency` 的已计入天数。
  - "未知且身份为 `permanent-resident`"的天数 = 未知天数。
  - 身份空档的日子在两边都不计入。
  - 开始记录日期在窗口起点之后时，规则把起点到开始记录之间算未知，汇总不统计这段。所以一致性只在开始记录不晚于窗口起点时成立；测试按这个前提构造（T10）。
  - 界面上说明"月汇总按日历月统计；规则结果按五年窗口统计，两者范围不同"。
- 结果和文案里不出现"合格 / 不合格"。

### 6.3 交互

- 点某一天，显示这一天的详情：日期、状态全称、身份类型、所在的出行或计划（有就列出，可以跳到那条出行）。
- 键盘：方向键在日子之间移动，回车打开详情。网格用表格结构，屏幕阅读器读出"日期，状态"。

## 7. 契约和接口的改动

| 项 | 内容 |
|---|---|
| C2 `normalizeDays` | 增加可选的第四个参数 `options?: { knownThrough?: IsoDate }`（第三个参数 `planned` 不变）；传了 `knownThrough`、不用投影时，晚于它的日子只有"计划中"或"未知"；不传时行为不变 |
| C6 `DataTransaction` | U7 新建，只有 `importTrips(groups: ValidatedImportGroup[], batchMarker: string): Promise<Result<ImportSummary>>`（第 5 节）；其余方法由 U6 加。偏离：不建 `before-import` 恢复点（第 5 节） |
| C1 内部 | `writeTripInTx` 增加可选的 `options?: { source?: string }`；现有调用不变 |
| 新增纯函数（`packages/domain`） | `parseTripCsv(text)`（解析和表头检查）、`validateImportRows(rows, context)`（第 3.3 节五步，返回预览和 `ValidatedImportGroup[]`）、`buildTripCsvTemplate()`、`summarizeDays(days, range)`、`clipPlannedToFuture(planned, knownThrough)` |
| 原因代码 | 文件级用已有的 `FILE_TOO_LARGE`、`INVALID_FILE`；行级沿用现有 `IssueCode`（`REQUIRED`、`INVALID`、`INVALID_DATE`、`FUTURE_DATE`、`TOO_LONG`、`RETURN_BEFORE_DEPARTURE`、`DUPLICATE`、`TRIP_OVERLAP`、`STALE`）和错误代码 `PERSON_ARCHIVED`；新增的只用在导入预览里：`PERSON_NOT_FOUND`、`PERSON_AMBIGUOUS`、`MUST_BE_EMPTY`、`DUPLICATE_ROW`、`DUPLICATE_EXISTING`、`ROW_OVERLAP`（不进 `DOMAIN_ERROR_CODES`） |
| C8 | 不改列；`purpose` 改为"自由文字，最长 200 字符"（与 U3 一致，原来的五个枚举值作废）；写明导入的合并键、规范化规则、表头不区分大小写、可多列 |
| C3 | 导入成功后发一条 `trip` |

契约文档要写回以上各项。CSV 解析和检查都是纯函数，放在 `packages/domain`，不依赖浏览器接口；读取文件（`File.text()`）和下载模板在 `apps/web`。

## 8. 规则摘要

| 编号 | 规则 | 来源 |
|---|---|---|
| R1 | 文件最大 1 MB、最多 5,000 行，超出拒绝；只作为文本解析，不执行内容；不保存原始文件 | Q1、NFR2、FR17.3 |
| R2 | 表头必须有 C8 的七列，顺序和大小写不限 | C8 |
| R3 | 按固定的五步顺序检查；字段规则与手动录入相同，重叠用 U3 的 `tripsOverlap`；列出全部错误和行号 | FR17.2、C1 |
| R4 | 合并键相同的行合并为一条共享出行 | Q2 |
| R5 | 只导入有效行；错误、重复、冲突的行跳过并在预览里列出原因 | Q3、AC3.9.2 |
| R6 | 取消不写任何数据；确认时在事务里重新检查，与预览不同就不写入 | FR17.2 |
| R7 | 导入是一个整体事务，失败时整体回滚；导入的记录带批次标记；恢复点留给 U6 | Q4、AC3.9.3、NFR8 |
| R8 | 日历每天四种状态之一，图案加文字；今天以后是计划中或未知；无身份另加标记 | Q5、FR12.1 |
| R9 | 月汇总只统计今天之前、开始记录之后的日子；在同一组日子上与 PR 规则结果一致 | FR12.2 |
| R10 | 文案不出现"合格 / 不合格" | FR10.5 |

## 9. 黄金和关键测试场景

只用虚构人物，日期写死。共同前提：今天 2026-06-01，`knownThrough` 2026-05-31。人员 Test Mom（开始记录 2020-01-01，PR 自 2020-01-01）和 Test Dad（开始记录 2021-01-01）。

| # | 场景 | 期望 | 依据 |
|---|---|---|---|
| T1 | 下载模板 | 七个列名和一行示例，UTF-8 带 BOM | AC3.9.1 |
| T2（PRD T-14） | 文件有 10 行：6 行有效（其中 2 行是 Mom 和 Dad 的同一次出行）、2 行错误（日期格式错、昵称找不到）、1 行与 Mom 已有出行重复、1 行与 Dad 已有出行重叠 | 预览：有效 6 行、合并后 5 条出行（1 条共享）；错误 2 行带行号和原因；重复 1 行；冲突 1 行。取消后数据不变 | AC3.9.2、R4、R5 |
| T3 | 确认 T2 | 写入 5 条出行、6 条参与记录；`source` 都是同一个 `import:` 加 12 位十六进制的标记（19 个字符），读出时能通过 `TripParticipationSchema` 解析；发一条 `trip` 通知 | R7 |
| T4 | 写入第 3 条时注入失败 | 整体回滚，出行数与导入前相同 | AC3.9.3、R7 |
| T5 | 预览后，在另一处新建了一条与有效行重叠的出行，再确认 | 不写入，提示数据已变化并重新预览 | R6 |
| T6 | 1 MB 加 1 字节；5,001 行；缺 `status` 列；非 UTF-8 | 分别为 `FILE_TOO_LARGE`（不读内容）、`FILE_TOO_LARGE`、`INVALID_FILE`（列出缺的列）、`INVALID_FILE` | R1、R2 |
| T7 | 单元格含引号、逗号、换行、中文，以 `=` 开头，开头有导出加的单引号 | 正确解析，备注原样保存（去掉一个开头的单引号），不执行 | R1、C8 |
| T8 | 同一人在文件里两行重叠；同一组里同一人两行 | 两行 `ROW_OVERLAP`；第二行 `DUPLICATE_ROW` | R4、R5 |
| T9 | 日历：Mom 有一段自 2020-01-01 起、开放结束、声明完整的覆盖区间；2026 年 5 月有一次出行 5 月 10 日至 5 月 20 日；6 月有一条计划 6 月 10 日至 6 月 20 日 | 5 月：11 日至 19 日"外"，其余"在"；汇总：在 22 天、外 9 天、未知 0 天。6 月：11 日至 19 日"计"，其余"?"；汇总显示"本月尚无已记录的日子" | R8、R9 |
| T10 | 日历与规则一致（同 T9 的 Mom） | 评估日期 2026-06-01：窗口 2021-06-01 至 2026-05-31，`summarizeDays` 里"在加拿大且为 PR"1,817 天、"未知且为 PR"0 天，与 `evaluatePrResidency` 的已计入 1,817 天、未知 0 天相同。评估日期 2026-05-16（窗口起点在月中）：窗口 2021-05-16 至 2026-05-15，两边都是 1,821 天、未知 0 天。再加一个有身份空档的人和一个有进行中出行的人，两边逐项相等 | R9 |
| T14 | 文件里一行 5/10 至 5/11（整天在外 0 天），已有出行 5/10 至 5/20 | 按 `tripsOverlap` 是 `TRIP_OVERLAP`，预览和确认结果一致 | R3 |
| T15 | 同一个人三行 A、B、C：A 与 B 重叠，B 与 C 重叠，A 与 C 不重叠；把三行的顺序打乱再试 | A、B、C 都是 `ROW_OVERLAP`，与顺序无关；在第 1 至 4 步已被跳过的行不参与比较 | R3、第 3.3 节 |
| T16 | Mom 有一条日期在过去（2026-03-01 至 2026-03-10）、还没转换的计划 | 日历上 3 月的日子照实际记录显示，不显示"计划中"；月汇总不受影响 | 第 6.1 节 |
| T17 | 确认前，文件里的某个人被归档，或另一处新建了重叠的出行 | `STALE`，什么都不写，用最新数据重新预览 | R6 |
| T11 | 有一段没有身份的日子 | 显示状态并加"无身份记录"标记；汇总里单独列出 | R8 |
| T12 | `normalizeDays` 不传第四个参数；只传 `knownThrough` | 不传时与 U4、U5 的结果逐项相同；只传 `knownThrough` 时，晚于它的日子只有"计划中"或"未知" | 第 7 节 |
| T13 | 日历和导入的中英文文案 | 不含"合格"、`eligible`、`qualified` | R10 |

## Sources

- Workflow-selected scope: mvp
- [desc] 本地、无后端、双语的加拿大 PR 居住义务和入籍实际居住追踪
- `inception/units-generation/unit-of-work.md`（U7）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：US3.9、US4.10 及其验收标准
- `inception/requirements-analysis/requirements.md`：FR12、FR17、NFR2、NFR8
- `inception/domain-design/components.md`：DataPortability、ResidencyEngine
- `inception/contract-design/contract-summary.md`：C1、C2、C3、C6、C8
- `docs/requirements/resiva-prd-v1.0.md`：T-14
- [Q1] 最大 1 MB、5,000 行；[Q2] 合并键相同的行合并为共享出行；[Q3] 只导入有效行，其余跳过并列出；[Q4] 整体事务加批次标记，恢复点留给 U6；[Q5] 日历一次看一个人，将来显示计划中或未知，无身份另加标记，汇总只统计到今天之前

## Assumptions & Open Questions

None.
