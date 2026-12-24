# U5 u5-planner — 前端组件（Frontend Components）

依据：本单元 `functional-spec.md`（第 4 至 7 节）、`inception/units-generation/unit-of-work.md`（"出行'计划'标签、对比"归 U5）、`inception/contract-design/contract-summary.md`（C1、C4）、`inception/requirements-analysis/requirements.md`（FR7.1、FR7.2、FR13）、U3 已建成的出行表单和列表组件。文案全部放在 `packages/i18n`（中英两份），组件里不写界面文字（NFR11）。

## 1. 组件层次

```
TripsPage（U3，已有）
  +-- PlannedTripsTab（新增，替换"计划"标签的 ComingSoonPanel）
        +-- PlanComparisonPanel（勾选后出现）
        |     +-- EvaluationDatesField（最多三个日期）
        |     +-- PlanAssumptionNotice（计算假设、不代表保证安全、边界规则待核实）
        |     +-- PersonComparison（每位受影响的人一块）
        |           +-- ComparisonTable（行：评估日期 x 规则；列：不出行、出行、差值）
        |           +-- MilestoneRows（最早达标日期、最晚返回日期，PR 和入籍各一行）
        +-- PlannedTripList
        |     +-- PlannedTripRow（勾选框、日期、参与人、目的地、"计划中"标记、重叠提醒、操作）
        |     +-- ConvertedPlansGroup（"已转为实际"，默认折叠）
        +-- PlannedTripFormDialog（复用 U3 TripForm 的"计划"模式）
        +-- PlannedTripDeleteDialog
        +-- ConvertToActualDialog
```

<!-- Text fallback: 出行页的"计划"标签由 PlannedTripsTab 负责。它包含三部分：勾选计划后出现的对比面板（评估日期字段、计算假设提示、每人一块的对比表和最早达标、最晚返回两行），计划列表（每条计划一行，下方是已转为实际的折叠分组），以及三个对话框（添加或编辑计划、删除计划、转为实际）。 -->

## 2. 各组件

| 组件 | 状态和属性 | 交互 | 依据 |
|---|---|---|---|
| `PlannedTripsTab` | 读取当前人员（出行区域的人员切换）；持有勾选的计划 id 集合（不保存）；从规划提供者取得列表 | 加载中、空、出错三种视图分开（空："还没有计划行程"+"添加计划"；当前人员没有："此人没有计划行程"） | 规格第 4 节 |
| `PlannedTripList` / `PlannedTripRow` | 一条计划及其参与记录；勾选状态；重叠提醒 | 勾选框带可读标签（"选择用于对比：日期和参与人"）；编辑、删除、转为实际三个按钮；"计划中"用图标加文字 | FR7.1、FR7.2、规格第 2.2、4 节 |
| `ConvertedPlansGroup` | 已转换的计划 | 展开/折叠按钮带 `aria-expanded`；"查看实际出行"跳到实际标签并定位那条出行；实际出行已删时显示文字不显示链接；"从列表移除"有确认框 | 规格第 4 节 |
| `PlannedTripFormDialog` | 复用 U3 `TripForm`，传 `mode="planned"`：隐藏"还没回来"，日期范围按规格第 2.1 节；已归档的人不在参与人选项里 | 保存失败时字段下方显示错误（包括 `TRIP_OVERLAP` 指出冲突的实际出行），已填内容保留；提交中按钮不可再点 | 规格第 2.1、2.2 节 |
| `PlannedTripDeleteDialog` | 计划的日期和参与人 | 确认框写明删除什么；取消不改数据 | 规格第 4 节 |
| `PlanComparisonPanel` | 勾选的计划、评估日期列表、对比结果（只取最新一次请求的结果） | 没有勾选时不出现，"对比"按钮说明"先勾选一条计划"；结果区域是 `aria-live="polite"`，重算时显示"正在计算"；同时勾选的计划重叠时顶部提示 | 规格第 5 节 |
| `EvaluationDatesField` | 1 至 3 个日期；默认值随勾选更新，用户改过的保留 | 每个日期用 U2 的日期字段；"再加一个日期"在已有三个时不可用；超出范围时字段下方说明 | Q4、规格第 5 节 |
| `PlanAssumptionNotice` | 固定文字 | 不可关闭；放在结果之前，读屏先读到 | FR13.3 |
| `PersonComparison` / `ComparisonTable` | 一人的 `PlanComparison.perPerson` 项 | 真正的 `<table>`，有表头和 `scope`；"需要确认"或"暂时无法计算"的格只显示状态和原因，不显示天数和差值；差值带正负号和"天"，不只靠颜色 | 规格第 5 节、FR10.3 |
| `MilestoneRows` | `SearchOutcome`（最早、最晚各两条规则） | 找到时显示日期和假设；"已达标"；"未知"加原因，`INCOMPLETE_INFO` 带 U4 的"去补充"；勾选多条时显示最晚返回日期的提示 | 规格第 6 节 |
| `ConvertToActualDialog` | 参与人勾选（默认全选未归档的人，至少一人；已归档的人不可勾选并注明原因）；每人的日期（预填计划日期，可改，可选"还没回来"） | 写明"确认后，这些日期会计入实际天数"；提交中按钮不可再点；失败时保持打开并显示 C1 的错误；`CONVERSION_ALREADY_DONE` 提示"这条计划已经转为实际"并刷新列表 | 规格第 7 节、AC5.4.1 |

## 3. 表单校验（界面先校验，存储层再校验）

| 字段 | 规则 | 错误 |
|---|---|---|
| 参与人 | 至少一人；不能选已归档的人 | `PARTICIPANT_REQUIRED` |
| 离开、返回日期 | 都必填；离开不晚于返回；在今天前五年到今天后五年减一天之间 | `REQUIRED`、`INVALID_RANGE`、`OUT_OF_RANGE` |
| 目的地、目的、备注 | 沿用 U3 的长度和国家代码规则 | 沿用 U3 |
| 评估日期 | 今天到今天后五年；不重复；最多三个 | 字段下方说明 |
| 转为实际的日期 | 沿用 C1 `saveTrip` 的规则 | C1 的错误 |

## 4. 接口调用

| 组件 | 调用 | 说明 |
|---|---|---|
| `PlannedTripsTab`、对话框 | C4 `listPlannedTrips`、`savePlannedTrip`、`deletePlannedTrip`、`convertToActual` | 通过规划提供者；监听 `DataChanged` 刷新 |
| `PlanComparisonPanel`、`MilestoneRows` | C4 `comparePlan`、`findEarliestMetDate`、`findLatestReturnDate` | 只能通过规划提供者调用（与 `CalculationProvider` 同样受 ESLint 限制）；提供者传 `projection: true` 和 `knownThrough`（`useToday` 的前一天） |
| 人员详情的删除确认框（U2，已有） | C1 `previewDeletePerson` | 预览多显示"N 条计划参与记录" |

## 5. 无障碍

- 键盘可以完成全部操作：勾选、对比、改评估日期、转为实际。对话框沿用 U3 的焦点管理（打开时聚焦第一个字段，关闭后回到触发按钮）。
- 状态不只靠颜色：计划中、重叠提醒、达标状态、差值都有图标加文字。
- 触摸目标不小于 44 x 44（沿用 U1 的按钮组件）。
