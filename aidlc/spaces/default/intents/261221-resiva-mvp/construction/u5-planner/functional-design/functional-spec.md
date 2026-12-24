# U5 u5-planner — 功能规格（Functional Spec）

依据：
- `inception/units-generation/unit-of-work.md`（U5 的负责范围）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：本单元实现 US5.1、US5.2、US5.3、US5.4
- `inception/requirements-analysis/requirements.md`：FR7.3、FR13.1 至 FR13.4
- `inception/domain-design/components.md`（ResidencyEngine 的规划职责，实体 PlannedParticipation、Scenario）
- `inception/contract-design/contract-summary.md`（C1 `saveTrip` 和 `deletePerson`、C2 `EvaluationInput.options.planned` 和 `DailyStatus.state = planned`、C3 `planned` 通知、C4 计划存储接口和规划计算）
- PRD 的黄金场景 T-16 和 FR-013 至 FR-015（`docs/requirements/resiva-prd-v1.0.md`）
- U1 至 U4 已建成的代码（`scanWindow`、`decide`、`evaluatePrResidency`、`evaluateCitizenshipResidency`、`normalizeDays`、`CalculationProvider`、`useToday`、U3 的出行表单和重叠检查、出行区域的"计划"标签占位）
- 本阶段 `functional-design-questions.md` Q1 至 Q6

U5 是 `ui` 类型的单元，本阶段只产出本文件、`frontend-components.md` 和 `traceability.json`。

## 1. 范围

U5 做出行区域的"计划"标签：录入计划行程、对比"不出行"和"出行"的结果、最早达标日期和最晚返回日期、把计划转为实际出行，以及删除人员时清理计划。

不在 U5 的内容：日历标签上"计划中"的显示（U7，本单元只让 `normalizeDays` 能接收计划）；备份和恢复里的计划数据（U6，使用本单元的 C4 接口）；性能实测（U8）。

**硬约束（FR7.3、FR13.4，AC5.1.2、AC5.2.3）**：计划永远不进入总览和实际结果。`CalculationProvider` 从不传 `planned`，也不读计划表；规划的所有计算都在内存里完成，不写入任何事实表。只有"转为实际"（第 7 节）会写实际出行。

## 2. 数据模型

### 2.1 计划行程和情景（Q1 选 A）

用户只看到"计划行程"，不看到"情景"。计划行程的形状和实际出行一样，分两层（与 U3 的 `Trip` / `TripParticipation` 对称）：

| 实体 | 字段 | 说明 |
|---|---|---|
| `Scenario` | `id`、`name`、`evaluationDates`、`assumptions`、`createdAt`、`updatedAt` | 契约 C4 已有。MVP 只有一个默认情景，第一次保存计划时自动建立，`name` 为空，`evaluationDates` 为空数组，`assumptions` 为 `['OUTSIDE_PLAN_IN_CANADA']`。界面不显示 |
| `PlannedTrip`（新增） | `id`、`scenarioId`、`purpose?`、`destinations?`、`notes?`、`status`（`planned` 或 `converted`）、`convertedTripId?`、`convertedAt?`、`createdAt`、`updatedAt` | 一条计划行程。目的地沿用 U3 的国家代码 |
| `PlannedParticipation` | `id`、`plannedTripId`（新增）、`scenarioId`、`profileId`、`plannedDepartureDate`、`plannedReturnDate` | 一个人在一条计划里的日期。`destinations`、`purpose`、`notes` 从这一层移到 `PlannedTrip`，与实际出行一致 |

- 计划的返回日期必填：计划没有"进行中"。离开日期不晚于返回日期。
- 计划日期的范围：离开日期不早于今天前五年，返回日期不晚于今天后五年减一天（与 U4 计算日期最多选到五年后一致）。超出返回 `VALIDATION_FAILED`。
- 与 U3 一样，多人计划用共用日期，可以展开为某个人单独设日期。
- 至少一名参与人，否则 `PARTICIPANT_REQUIRED`。
- 已归档的人不能被选为新的参与人；已有计划里的已归档参与人保留并照常显示。

### 2.2 重叠（Q2 选 A）

- **和本人的实际出行重叠**：保存被拒绝，返回 `TRIP_OVERLAP`，`conflictingId` 是冲突的那条实际参与记录，界面指出它（文字沿用 U3）。重叠的判断与 U3 相同：只有"整天在外"的日子相交才算重叠，一方的返回日等于另一方的离开日不算重叠。
- **和本人的另一条计划重叠**：允许保存。计划行上显示"与另一条计划日期重叠"（图标加文字）。
- **保存之后新增的实际出行与计划重叠**（实际出行的保存不检查计划）：计划行上显示"与实际出行重叠"，不阻止任何操作。对比时重叠的日子本来就在外，只算一次。
- **对比时同时勾选了两条重叠的计划**：对比照常进行，重叠的日子只算一次；结果上方提示"所选计划日期重叠，重叠的日子只算一次"（`PlanComparison.warnings` 含 `SELECTED_PLANS_OVERLAP`）。

### 2.3 删除人员时的清理（C1、C4）

`deletePerson` 的同一个事务里：删除此人的所有 `PlannedParticipation`；因此没有参与人的 `PlannedTrip` 一并删除；默认情景保留。`DeletePersonSummary` 新增 `plannedParticipations` 和 `plannedTripsRemoved` 两个数量，确认框的预览列出"N 条计划参与记录"。已转换的计划同样按这个规则清理（它只是历史行）。

## 3. 规划的计算口径（Q3 选 A）

规划的两列结果都用同一个"投影"口径：

1. 今天以前（不晚于 `knownThrough`，即今天的前一天，沿用 U4）的日子，照实际记录计算，规则与总览完全相同，缺记录的日子仍是未知。
2. 晚于 `knownThrough` 的日子（今天及以后）：
   - 在某条实际出行的"整天在外"范围内：整天在外。
   - 在所选计划的"整天在外"范围内（只在"出行"一列）：整天在外，每日状态为 `planned`。计划的离开日和返回日按 FR10.1 算在加拿大。
   - 其余日子：**按在加拿大计算**，不管覆盖区间是否延续到那一天。结果的 `assumptions` 含 `OUTSIDE_PLAN_IN_CANADA`，界面写"计划之外的日子按在加拿大计算"。
   - 例外：此人有进行中的实际出行（没有返回日期）时，晚于 `knownThrough` 的日子仍按未知计算（不知道哪天回来），结果多半为"需要确认"，第 6 节的搜索返回"未知"，原因写"有进行中的出行，请先填写返回日期"（`INCOMPLETE_INFO`）。
3. 身份不受投影影响：将来的日子是否有合格身份，仍按身份区间计算（开放结束的 PR 区间延续）；没有身份的日子按 U4 规则既不计入也不算未知。
4. 今天以前的计划日子（计划日期在过去、还没转换）：在"出行"一列也按整天在外计算，不论实际记录是在加拿大还是未知。这表示"假如当时去了"。
5. 两条规则（PR、入籍）都按各自已有的规则和判断顺序计算（U1、U4），只是输入的每日状态换成上面的投影。总览不使用投影（U4 Q2 不变）。

**每日状态的判断顺序**（投影口径，从上往下，先命中的为准）：
1. 实际出行的整天在外日子：整天在外。
2. 所选计划的整天在外日子（只在"出行"一列）：整天在外，状态 `planned`。
3. 不晚于 `knownThrough` 的日子：照现有规则（覆盖区间、未知）。
4. 晚于 `knownThrough`，且此人有进行中的实际出行：未知。
5. 其余晚于 `knownThrough` 的日子：在加拿大。

**引擎接口（契约 C2 的扩充）**：`EvaluationInput.options` 新增 `projection?: true`，表示"晚于 `knownThrough` 的日子按上面的第 4、5 步"。传 `projection` 时必须同时传 `knownThrough`，否则返回 `VALIDATION_FAILED`；投影的分界只有 `knownThrough` 一个，不另设日期，两者不会不一致。并实现已有的 `planned?: PlannedParticipationInput[]`（`{ profileId, plannedDepartureDate, plannedReturnDate }`，只取 `profileId` 等于快照主人的那些）。两者都不传时，结果与现在完全相同（U1 至 U4 的黄金测试不改）。`normalizeDays` 的第三个参数 `planned` 按契约实现：计划的整天在外日子标 `planned`（U7 使用）。

## 4. "计划"标签（US5.1）

- 列表：每条计划一行，按离开日期从近到远倒序（FR7.2），同一天按创建时间、再按 id。每行显示：离开和返回日期、参与人、目的地、"计划中"标记（图标加文字，不只靠颜色，FR7.1）、重叠提醒（第 2.2 节），以及勾选框（用于对比）、编辑、删除、转为实际。
- 上方的人员切换沿用出行区域的：选某个人时只列有此人参与的计划，选"全部"时列全部。筛选不保存（与 U3 一致）。
- 空列表：写"还没有计划行程"和"添加计划"按钮；有计划但当前人员没有时写"此人没有计划行程"。
- 已转换的计划放在列表下方的"已转为实际"分组，默认折叠；每行显示日期、参与人和"查看实际出行"链接；对应的实际出行已被删除时显示"对应的实际出行已删除"，没有链接。已转换的行只能"从列表移除"（删除计划记录，不影响实际出行，有确认框）。
- 添加和编辑计划：复用 U3 的出行表单（"计划"模式），字段为参与人、共用日期（可展开单独日期）、目的地、目的、备注；没有"还没回来"。保存成功后发一条 `DataChanged`（kind `planned`，`profileIds` 为改动前后参与人的并集）。
- 删除计划：确认框写明计划的日期和参与人，确认后删除这条计划和它的全部参与记录。
- 存储失败（`QUOTA_EXCEEDED` 等）沿用 U2、U3 的保存失败提示，表单里已填的内容保留。

## 5. 对比（US5.2，Q4 选 A）

1. 用户在列表里勾选一条或几条计划（状态为 `planned` 的），点"对比"，对比面板出现在列表上方。没有勾选时"对比"按钮不可用，并说明"先勾选一条计划"。
2. **评估日期**：默认一个，取"所选计划里最晚的返回日期的后一天"和"今天"中较晚的那个；整条计划都在过去时（例如出行结束后准备转为实际，US5.4），默认就是今天，并在日期旁注明"计划已结束，按今天对比"。用户可以修改，也可以再加最多两个（共三个），可以删掉多加的。每个日期必须在今天到今天后五年之间；超出时字段下方说明范围。日期重复时不再添加。勾选的计划改变时，默认日期跟着更新；用户改过或加过的日期保留。
3. **受影响的人**：所选计划的全部参与人（去重），按家庭列表的顺序。
4. **每个人、每个评估日期、每条规则**显示两列和差值：
   - "不出行"：投影口径，不带计划。
   - "出行"：投影口径，带上所选计划里此人的参与记录。
   - 差值 = "出行"的已计入天数减"不出行"的已计入天数（入籍可以是 .5 天）。
   - 任一列是 `needs-review` 或 `cannot-calculate` 时，这一格只显示"需要确认"或"暂时无法计算"和原因，不显示天数和差值（`deltaDays` 为 `null`，FR10.3，unit-of-work"需要确认的人不显示天数"）。
   - 每列显示状态标签（沿用 U4 的状态文字和图标）和"已计入 N / 目标"。
5. 每个评估日期都单独重新计算滚动窗口，不用"现在的总数减去行程天数"（FR13.2，T-16）。"不出行"一列与计划无关：勾选不同的计划，它的数字不变。
6. 评估日期早于某人在所选计划里的离开日期时，这一格照常计算，并注明"这个日期在计划开始之前，计划不影响结果"（两列相同，差值为 0）。
7. 面板顶部固定显示：计算假设"计划之外的日子按在加拿大计算"、"这只是估算，不代表保证安全"（FR13.3）、边界规则待核实（沿用 U4）。
8. 数据变化（任何 `DataChanged`）后对比自动重算；正在算的旧结果到达时不显示，只显示最新一次的结果。

## 6. 最早达标日期和最晚返回日期（US5.3，Q5 选 A）

只对第 5 节对比里的人显示，放在每个人的对比结果下方，PR 和入籍各一行。两者都用投影口径，搜索最多五年（`searchLimitYears: 5`）。

### 6.1 最早达标日期（`findEarliestMetDate`）

- 带上所选计划，从明天起逐日计算，最晚搜到今天后五年（含）。每一天按这一天的状态决定（状态取值和判断顺序沿用 U4 第 3 节；首五年内已计入天数达到 730 时引擎返回 `met`）：
  | 这一天的状态 | 处理 |
  |---|---|
  | `met`、`met-with-unconfirmed` | 停止，找到这一天 |
  | `needs-review`、`cannot-calculate` | 停止，`INCOMPLETE_INFO`（这一天之前都没达标，这一天又无法判断，再往后算也不可信） |
  | `not-applicable`（入籍在 PR 开始之前） | 继续往后找 |
  | `below-target`、`first-five-years-achievable`、`first-five-years-at-risk` | 继续往后找（还没达标，但能计算） |
- 明天就已达标：显示"已达标"，不显示日期（`SearchOutcome.alreadyMet: true`）。
- 找到：显示日期，旁边写"计划之外的日子按在加拿大计算"和"不代表保证安全"。
- 找不到（`found: false`）时显示"未知"和原因，不显示日期（AC5.3.2）：
  - `INCOMPLETE_INFO`：停在的那一天和它的缺失信息（`SearchOutcome.blockingDate`、`missingInfo`，沿用 U4 的 `MissingInfo`）。原因文字列出缺什么，并提供 U4 的"去补充"。有进行中的出行时，缺失信息为"有进行中的出行，请先填写返回日期"。
  - `NOT_REACHABLE_WITHIN_5_YEARS`：搜到最后一天都能计算，但都没有达标。

### 6.2 最晚返回日期（`findLatestReturnDate`）

- 只在**正好勾选了一条计划**时计算；勾选了多条时，这一行写"只勾选一条计划时才能计算最晚返回日期"（`NOT_APPLICABLE`）。
- 对计划里的每一位参与人、每条规则：离开日期不变，返回日期从离开日期起往后试，每次在**第一个评估日期**上计算"出行"一列；找出结果仍"可接受"的最晚返回日期。"可接受"的状态是 `met`、`met-with-unconfirmed` 和 `first-five-years-achievable`（首五年内的新 PR 持有人，到首五年结束时仍能达到 730 天）。返回日期最晚试到第一个评估日期的前一天，并且不超过离开日期后五年。在外天数越多结果只会越差，所以从最晚往前找、或用二分查找，结果相同。
- 结果：
  - 找到：显示日期，写"在 [评估日期] 仍可接受的最晚返回日期"（`met` 类写"仍达标"，`first-five-years-achievable` 写"首五年内仍可达到"），加上计算假设和"不代表保证安全"。最晚可以到评估日期前一天时，写"在评估日期前回来都仍可接受"。
  - 即使离开当天就回来，结果也是 `below-target` 或 `first-five-years-at-risk`：`NOT_REACHABLE_WITHIN_5_YEARS`，界面写"按这个评估日期，这次出行无论多短都无法达标"。
  - 评估日期本身是 `needs-review` 或 `cannot-calculate`：`INCOMPLETE_INFO`，显示"未知"和原因。
  - 第一个评估日期早于计划的离开日期：`NOT_APPLICABLE`，写"评估日期在计划开始之前"。
- 不显示"安全"之类的字眼；结果和文案里不出现"合格 / 不合格"（沿用 U4 第 7 节的检查）。

## 7. 计划转为实际（US5.4，Q6 选 A）

1. 只有状态为 `planned` 的计划有"转为实际"按钮。点开后是一个确认对话框：
   - 列出全部参与人，默认都勾选，标题为"实际去了的人"。至少要勾一人。已归档的参与人不能勾选（C1 `saveTrip` 会以 `PERSON_ARCHIVED` 拒绝），显示为未勾选、不可用，旁边写"已归档，不能计入实际出行"；参与人全部已归档时，确认按钮不可用，并说明先在家庭里恢复此人。
   - 每个勾选的人的离开和返回日期，预填计划日期（共用日期加单独日期，与表单一致），可以修改；可以选"还没回来"（返回日期为空，成为进行中的出行）。
   - 写明"确认后，这些日期会计入实际天数"（AC5.4.1）。
2. 确认后调用 `convertToActual`。日期规则和重叠检查完全沿用 C1 `saveTrip`（离开日期不能晚于今天等由 C1 校验）；失败时对话框保持打开，显示 C1 的错误，用户填的内容保留，计划不变。
3. 成功时，在**一个事务**里：新建实际出行（目的地、目的、备注从计划复制）；把计划标为 `converted`，记下 `convertedTripId` 和 `convertedAt`；删除没勾选的人在这条计划里的参与记录。然后发 `DataChanged`：`trip`（勾选的人）和 `planned`（全部原参与人）。总览和实际结果随之更新。
4. **重复转换**：事务开始时检查计划状态，已是 `converted` 就返回 `CONVERSION_ALREADY_DONE`，不新建出行（FR7.3）。确认按钮在提交期间不可再点；在另一个标签页已经转换过时，这里提示"这条计划已经转为实际"并刷新列表。
5. 计划在提交前被删除：返回 `NOT_FOUND`，提示"这条计划已不存在"。

## 8. 契约和接口的改动

| 项 | 内容 |
|---|---|
| C4 实体 | 新增 `PlannedTrip`；`PlannedParticipation` 新增 `plannedTripId`，`destinations`、`purpose`、`notes` 移到 `PlannedTrip` |
| C4 `PlannerRepository` | 改为 `savePlannedTrip(input: PlannedTripInput): Promise<Result<PlannedTripWithParticipations>>`（新建或更新，内部取得默认情景）、`deletePlannedTrip(id)`、`listPlannedTrips(): Promise<PlannedTripWithParticipations[]>`、`convertToActual(plannedTripId, participants: TripParticipantInput[]): Promise<Result<TripWithParticipations>>`；保留 `listScenarios()` 和 `deleteScenario(id)` 给 U6 备份使用 |
| C4 `PlanComparison` | `deltaDays` 改为 number（入籍可以是 .5）；新增 `warnings: ('SELECTED_PLANS_OVERLAP')[]` |
| C4 `SearchOutcome` | 按规则分别给出：`{ ruleId, found: true, date, alreadyMet: boolean, acceptedStatus, assumptions: ['OUTSIDE_PLAN_IN_CANADA'] }` 或 `{ ruleId, found: false, reason, blockingDate?, missingInfo?: MissingInfo[] }`；`reason` 取值不变；`findLatestReturnDate` 的输入带 `plannedTripId` 和第一个评估日期 |
| C4 `listScenarios` | 返回 `ScenarioWithPlannedTrips[]`：`{ scenario, plannedTrips: PlannedTripWithParticipations[] }`；`PlannedTripWithParticipations` 为 `{ plannedTrip, participations: PlannedParticipation[] }` |
| C7 备份格式 | 新增 `plannedTrips: PlannedTrip[]`（与 `scenarios`、`plannedParticipations` 并列）；U6 恢复时三者一起写入，`plannedTripId` 指向不存在的计划视为格式错误 |
| C2 `EvaluationInput.options` | 新增 `projection?: true`（必须同时传 `knownThrough`）；实现 `planned` |
| C2 `AssumptionCode` | 新增 `OUTSIDE_PLAN_IN_CANADA` |
| C1 `DeletePersonSummary` | 新增 `plannedParticipations`、`plannedTripsRemoved` |
| C3 `DataChanged` | 使用已有的 `planned` 类别 |
| 存储 | 新增 `scenarios`、`plannedTrips`、`plannedParticipations` 三张表，数据格式版本加一（升级只建表，不改已有数据） |

契约文档要写回以上各项。规划计算只能从一个专门的界面提供者调用（与 `CalculationProvider` 同样受 ESLint 限制），具体做法在 NFR 设计里定。

## 9. 状态

`PlannedTrip.status`：

```mermaid
stateDiagram-v2
  [*] --> planned: 保存计划
  planned --> planned: 编辑
  planned --> converted: 转为实际（事务成功）
  planned --> [*]: 删除，或删除人员后没有参与人
  converted --> [*]: 从列表移除，或删除人员后没有参与人
```

<!-- Text fallback: 计划保存后为"计划中"，可以反复编辑；转为实际成功后变为"已转换"，不能再编辑或再转换。计划中的计划可以删除；已转换的计划可以从列表移除。删除人员后计划没有参与人时，两种状态的计划都会被删除。 -->

## 10. 规则摘要

| 编号 | 规则 | 来源 |
|---|---|---|
| R1 | 计划永远不进入总览和实际结果；只有转为实际会写实际出行 | FR7.3、FR13.4 |
| R2 | 计划和本人实际出行重叠时拒绝保存；计划之间允许重叠，对比时只算一次并提示 | Q2 |
| R3 | 规划用投影口径：今天以前照实际记录，今天及以后计划之外按在加拿大；有进行中的出行时将来按未知 | Q3、FR13.3 |
| R4 | 每个评估日期都重新计算滚动窗口；"不出行"与所选计划无关 | FR13.2、T-16 |
| R5 | 默认评估日期为最晚返回日的后一天和今天中较晚者，最多三个，限今天到五年后 | Q4、FR13.2 |
| R6 | 任一列需要确认或无法计算时不显示天数和差值 | FR10.3 |
| R7 | 最早达标日期从明天起找，遇到需要确认或无法计算就停并返回"未知"；最晚返回日期只在勾选一条计划时、按第一个评估日期找，首五年内"仍可达到"也算可接受；都最多五年；找不到时显示"未知"和原因 | Q5、FR13.3 |
| R8 | 转为实际：确认日期和实际去的人，一个事务完成；已转换的再转换返回 `CONVERSION_ALREADY_DONE` | Q6、FR7.3 |
| R9 | 删除人员时在同一事务里清除计划参与记录，空计划一并删除 | C1、C4 |
| R10 | 规划结果注明计算假设和"不代表保证安全"，不出现"合格 / 不合格" | FR13.3、FR10.5 |

## 11. 黄金和关键测试场景

只用虚构人物，日期写死，不依赖系统日期。共同前提：今天 2026-06-01，`knownThrough` 2026-05-31。人物 A：PR 自 2018-01-01，覆盖区间自 2018-01-01 起开放结束并声明完整，实际出行 2021-01-01 离开、2023-01-01 返回（整天在外 2021-01-02 至 2022-12-31）。

| # | 场景 | 期望 | 依据 |
|---|---|---|---|
| T1（PRD T-16） | 人物 A，计划 2026-07-01 至 2026-09-01（整天在外 61 天）；评估日期 2026-09-02 和 2027-09-02 | PR：2026-09-02 窗口 2021-09-02 至 2026-09-01，"不出行" 1,340 天、"出行" 1,279 天，差值 -61；2027-09-02 窗口 2022-09-02 至 2027-09-01，"不出行" 1,705 天、"出行" 1,644 天。两个日期的"不出行"不随勾选哪条计划而变；结果不等于"现在的总数减 61" | R4 |
| T2 | 同 T1，不传 `projection` | 2026-06-01 之后的日子为未知，结果与 U4 总览一致；U1 至 U4 黄金测试不改 | 第 3 节 |
| T3 | 人物 A 有一条进行中的实际出行 | 将来的日子按未知；最早达标日期为"未知"，原因"有进行中的出行" | R3 |
| T4 | 新建计划与本人实际出行的整天在外日子相交 | `TRIP_OVERLAP`，`conflictingId` 为那条实际参与记录；返回日等于离开日时允许 | R2 |
| T5 | 两条计划重叠且同时勾选 | 重叠日子只算一次，`warnings` 含 `SELECTED_PLANS_OVERLAP` | R2 |
| T6 | 保存、编辑、删除计划后读取总览和实际结果 | 与没有计划时完全相同（AC5.1.2、AC5.2.3） | R1 |
| T7 | 一人"需要确认" | 对比格只显示"需要确认"，不显示天数，`deltaDays` 为 null | R6 |
| T8 | 新 PR 人物，五年内达不到 | 最早达标日期 `NOT_REACHABLE_WITHIN_5_YEARS`，显示"未知" | R7 |
| T9 | 勾选两条计划 | 最晚返回日期为 `NOT_APPLICABLE`，显示提示 | R7 |
| T10 | 最晚返回日期的边界 | 返回日为结果日期时第一个评估日期达标，晚一天就不达标 | R7 |
| T11 | 转为实际两次（包括两个标签页） | 第二次 `CONVERSION_ALREADY_DONE`，只有一条实际出行 | R8 |
| T12 | 转为实际时与已有实际出行重叠 | 返回 `TRIP_OVERLAP`，计划仍为 `planned`，没有新出行 | R8 |
| T13 | 转为实际时只勾选一人 | 实际出行只有此人；另一人的计划参与记录被删除；计划为 `converted` | R8 |
| T14 | 删除计划的唯一参与人 | 同一事务里删除其计划参与记录和空计划；预览显示数量 | R9 |
| T16 | 整条计划都在过去（2026-03-01 至 2026-03-10） | 默认评估日期为今天 2026-06-01，并注明"计划已结束，按今天对比" | R5 |
| T17 | 最早达标搜索中，第一个 `met` 之前先出现 `needs-review` | 返回 `INCOMPLETE_INFO`，带 `blockingDate` 和 `missingInfo`，不显示日期 | R7 |
| T18 | 首五年内的新 PR 持有人（PR 自 2025-01-01），计划 30 天 | 最晚返回日期按 `first-five-years-achievable` 计算，显示"首五年内仍可达到"，不显示"无法达标" | R7 |
| T19 | 传 `projection` 但不传 `knownThrough` | `VALIDATION_FAILED` | 第 3 节 |
| T20 | 转为实际时一名参与人已归档 | 此人不可勾选；只有已归档的人时确认按钮不可用 | R8 |
| T15 | 规划的中英文文案 | 不含"合格"、`eligible`、`qualified`；含计算假设和"不代表保证安全" | R10 |

## Sources

- Workflow-selected scope: mvp
- [desc] 本地、无后端、双语的加拿大 PR 居住义务和入籍实际居住追踪
- `inception/units-generation/unit-of-work.md`（U5）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：US5.1 至 US5.4 及其验收标准
- `inception/requirements-analysis/requirements.md`：FR7.3、FR13
- `inception/domain-design/components.md`：ResidencyEngine
- `inception/contract-design/contract-summary.md`：C1、C2、C3、C4
- `docs/requirements/resiva-prd-v1.0.md`：FR-013 至 FR-015、T-16
- [Q1] 不显示情景，只有计划行程；[Q2] 与实际出行重叠拒绝，计划之间允许重叠；[Q3] 今天及以后计划之外按在加拿大；[Q4] 默认一个评估日期，最多三个；[Q5] 最早达标从明天起找，最晚返回按评估日期；[Q6] 整条计划一起转，勾选实际去的人

## Assumptions & Open Questions

None.
