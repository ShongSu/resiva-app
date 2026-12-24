# U7 u7-import-calendar — 前端组件（Frontend Components）

依据：本单元 `functional-spec.md`（第 2 至 6 节）、`inception/units-generation/unit-of-work.md`（"出行'日历'标签"和"CSV 导入入口"归 U7）、`inception/contract-design/contract-summary.md`（C2、C6、C8）、`inception/requirements-analysis/requirements.md`（FR12、FR17）、U3 和 U5 已建成的出行组件。文案全部放在 `packages/i18n`（中英两份），组件里不写界面文字（NFR11）。

## 1. 组件层次

```
TripsPage（U3，已有）
  +-- ActualTripsTab（U3，已有）
  |     +-- ImportCsvButton（新增）
  |           +-- ImportCsvDialog
  |                 +-- ImportFilePicker（选文件、下载模板）
  |                 +-- ImportPreview（有效、错误、重复、冲突四块）
  |                 +-- ImportResult（已导入、跳过、恢复点提示）
  +-- CalendarTab（新增，替换"日历"标签的占位）
        +-- MonthNavigator（上一月、下一月、回到本月）
        +-- MonthGrid（表格：星期为列，日子为格）
        |     +-- DayCell（状态图案、文字缩写、无身份标记、今天边框）
        +-- DayDetail（点一天后显示）
        +-- MonthSummary（月汇总文字和范围说明）
        +-- CalendarLegend（四种状态和无身份标记的图例）
```

<!-- Text fallback: 出行页的"实际"标签多一个"导入 CSV"按钮，打开导入对话框；对话框依次是选文件（可下载模板）、预览（有效、错误、重复、冲突四块）、结果。"日历"标签由 CalendarTab 负责：月份导航、月网格（每天一格，显示状态图案、文字缩写、无身份标记）、点一天显示的详情、月汇总和图例。 -->

## 2. 各组件

| 组件 | 状态和属性 | 交互 | 依据 |
|---|---|---|---|
| `ImportCsvDialog` | 步骤（选文件、检查中、预览、写入中、结果）；预览数据；错误 | 关闭和"取消"在写入前任何时候都不写数据；写入中不可关闭、确认按钮不可再点；写入失败时回到预览并显示原因 | 规格第 4、5 节 |
| `ImportFilePicker` | 选中的文件 | 原生文件输入（`accept=".csv"`），带可读标签；"下载模板"按钮生成并下载模板；文件过大、行数过多、缺列、编码错误时显示原因，不进入预览 | 规格第 2、3.1、3.2 节 |
| `ImportPreview` | 四块各自的行和数量；每块超过 50 行时折叠 | 每块用标题加数量；错误行显示行号、列名和原因的整句；确认按钮写明"导入 N 条有效行"，没有有效行时不可用并说明；数据已变化时显示提示并重新检查 | 规格第 3.3 至 4 节、AC3.9.2 |
| `ImportResult` | 导入的出行数和跳过的行数 | 显示结果和"导入前没有自动建恢复点"的提示；"完成"关闭对话框，焦点回到"导入 CSV" | 规格第 5 节 |
| `CalendarTab` | 当前人员（出行区域的人员切换）、当前月份；选"全部"时显示提示 | 加载中、出错、选人提示三种视图分开 | 规格第 6.1 节 |
| `MonthNavigator` | 当前月份、范围的首末月 | 首月时"上一月"不可用，末月时"下一月"不可用；"回到本月" | 规格第 6.1 节 |
| `MonthGrid` / `DayCell` | 当月每一天的 `DailyStatus`、是否今天、是否在开始记录之前 | 原生 `<table>`，表头是星期；每格的可读名称为"日期，状态全称"（无身份时加"无身份记录"）；方向键移动焦点（roving tabindex），回车或空格打开详情；状态用图案加文字缩写，不只靠颜色 | 规格第 6.1、6.3 节、AC4.10.1 |
| `DayDetail` | 选中的一天 | 显示日期、状态全称、身份类型、所在出行或计划；"查看出行"跳到实际标签并定位那条出行；Esc 关闭，焦点回到那一天 | 规格第 6.3 节 |
| `MonthSummary` | `summarizeMonth` 的结果 | 整句插值；本月未过完时写明"统计到"；附范围说明 | 规格第 6.2 节、AC4.10.2 |
| `CalendarLegend` | 固定 | 四种状态和无身份标记，各有图案和文字 | FR12.1 |

## 3. 接口调用

| 组件 | 调用 | 说明 |
|---|---|---|
| `ImportCsvDialog` | `parseTripCsv`、`validateImportRows`（`packages/domain` 纯函数）；C1 读取人员和已有出行；C6 `importTrips` | 读文件用 `File.text()`，先检查 `File.size`；检查在主线程分段做（每 500 行让出一次），5,000 行以内 |
| `CalendarTab` | C1 `getPersonSnapshot`；U5 `listPlannedTrips`（只取 `planned`）；C2 `normalizeDays`（带 `knownThrough` 和计划）；`summarizeMonth` | 只算当前月份（约 31 天），换月时重算；监听 `DataChanged` |

`normalizeDays` 和 `summarizeMonth` 不是规则判断函数，不受 `CalculationProvider` 的 ESLint 限制；日历里没有规则判断的分支，只按状态选图案和文案。

## 4. 无障碍

- 导入对话框和日期详情沿用 U3 的对话框焦点管理。
- 预览的四块各有标题，数量变化通过 `aria-live="polite"` 读出。
- 日历网格可以全程用键盘操作，状态不只靠颜色，触摸目标不小于 44 × 44（窄屏下每格至少 44 px，月网格可以横向滚动的只有网格本身，页面不横向滚动）。
