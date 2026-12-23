# U1 u1-walking-skeleton — 前端组件（Frontend Components）

依据：`functional-spec.md`（本目录）、`inception/refined-mockups/mockups.md`、`interaction-spec.md`、`design-system-mapping.md`、`accessibility-checklist.md`、`inception/contract-design/contract-summary.md`（C1、C2、C3、C5）、本阶段 Q1 至 Q6。

组件库用 shadcn/ui（界面设计 Q1）。所有可见文字来自 `packages/i18n`，不在组件里写死，也不拼接文字片段（NFR11）。状态都用图标加文字表示，不只靠颜色（NFR4）。

## 1. 组件层级

```mermaid
flowchart TD
  App --> AppShell
  App --> OnboardingFlow
  App --> StorageErrorPage
  AppShell --> SkipLink
  AppShell --> NavBar
  AppShell --> OverviewPage
  AppShell --> FamilyPage
  AppShell --> TripsPage
  AppShell --> ReportsPlaceholder
  AppShell --> SettingsPage
  OnboardingFlow --> LanguageStep
  OnboardingFlow --> PrivacyStep
  OnboardingFlow --> FirstPersonStep
  OverviewPage --> PersonSwitcher
  OverviewPage --> CalcToDateControl
  OverviewPage --> PrResultCard
  OverviewPage --> QuickAddTripButton
  FamilyPage --> PersonList
  FamilyPage --> PersonForm
  PersonForm --> CoverageSection
  TripsPage --> ActualTripList
  TripsPage --> TripForm
  SettingsPage --> LanguageSetting
  SettingsPage --> ThemeSetting
```

<!-- Text fallback: App 下面有三种根视图：应用外壳 AppShell、首次引导 OnboardingFlow、本地存储错误页 StorageErrorPage。AppShell 包含跳到主要内容链接、导航栏和五个区域：总览、家庭、出行、报告（U1 只有占位）、设置。引导有三步：语言、隐私说明、建第一个人。总览包含人员切换器、"计算到"日期控件、PR 结果卡片和快速添加出行按钮。家庭区域包含人员列表和人员表单，人员表单里有记录覆盖分组。出行区域包含实际出行列表和出行表单。设置包含语言和外观。 -->

## 2. 组件说明

| 组件 | 职责 | 主要状态和属性 | 调用的接口 |
|---|---|---|---|
| App | 启动时打开本地数据库、读取设置，决定显示引导、外壳还是错误页 | `loading`、`storageError`、`onboardingCompleted`、`hasPeople` | C5 `get`、C1 `listPeople` |
| StorageErrorPage | 显示"无法读取本地数据"和"重试" | — | 重新打开数据库 |
| AppShell | 小于 1024 px 用底部导航，达到或超过 1024 px 用侧栏；浅色、深色主题 | `currentPersonId`（各区域共享） | — |
| SkipLink | 每页第一个可聚焦元素"跳到主要内容" | — | — |
| LanguageStep | 只显示 English 和简体中文两个按钮；选择后立即切换界面语言 | — | C5 `update({language})` |
| PrivacyStep | 三点隐私说明和免责说明；"继续"和"返回" | — | — |
| FirstPersonStep | 昵称、基本国家、开始记录日期（必填）；PR 获批日期、"出行都会录全"勾选框（选填） | 表单值、字段错误 | C1 `createPersonWithInitialFacts`，成功后 C5 `update({onboardingCompleted: true})` 并申请持久存储 |
| PersonSwitcher | 下拉列出全部人员（显示颜色圆点和昵称）；切换后整页换成所选人员，并读出"正在查看 某某" | `currentPersonId` | C1 `listPeople` |
| CalcToDateControl | 显示"计算到 {日期}（今天 {日期}）"，日期按所选语言的显示格式；点击打开 DateField，最晚只能选昨天；改过后显示"恢复为昨天"。U4 扩充未来日期和入籍签字日 | `calcTo`（默认设备当地日期的昨天） | — |
| PrResultCard | 按 `functional-spec.md` 4.2 显示状态标签、数字、窗口、附加内容；底部固定"边界规则待核实"；"信息不完整"和"暂时无法计算"时显示缺失清单和"编辑"入口 | `evaluation: RuleEvaluation`、`computing` | C2 `evaluatePrResidency`（经计算缓存） |
| QuickAddTripButton | 打开 TripForm，默认人员为当前人员 | — | — |
| PersonList | 每人一行：颜色圆点、昵称、PR 获批日期；"添加人员" | — | C1 `listPeople` |
| PersonForm | 新建或编辑人员；字段与 FirstPersonStep 相同（PR 获批日期在这里可以补填、修改或清空） | 表单值、字段错误 | C1 `createPerson` / `updatePerson`、`saveStatusPeriod`、`deleteStatusPeriod` |
| CoverageSection | 列出覆盖区间；新增、编辑、删除；结束日期可以留空，显示"至今"；完整性声明勾选框 | 区间列表、编辑中的区间 | C1 `saveCoveragePeriod`、`deleteCoveragePeriod` |
| ActualTripList | 当前人员的实际出行，按离开日期倒序；桌面是表格，手机是卡片；编辑和删除（删除前确认） | — | C1 `listTrips`、`applyTripChange` |
| TripForm | 离开日期、返回日期；底部实时显示"整天在外 N 天（起止日期）"；提示"按加拿大当地日期填写" | 表单值、字段错误、冲突的出行 | C2 `countFullDaysAbroad`（只看两个日期，计算整天在外天数）、C1 `saveTrip`；编辑时 C1 `applyTripChange` |
| ReportsPlaceholder | 报告区域在 U1 只显示"这个功能还在开发中" | — | — |
| LanguageSetting | English / 简体中文切换，立即生效，`<html lang>` 跟着变 | — | C5 `update({language})` |
| ThemeSetting | 跟随系统、浅色、深色 | — | C5 `update({theme})` |
| DateField | 共用日期输入：可以直接输入 YYYY-MM-DD，也可以点日历按钮选择（界面设计 Q3） | `value`、`error` | — |

## 3. 交互流程

### 3.1 引导第 3 步提交

1. 用户点"开始使用"。
2. 前端先按 `functional-spec.md` 第 6 节检查，有错误就在字段下方显示，焦点移到第一个出错的字段，已填内容保留。
3. 检查通过后调用 `createPersonWithInitialFacts`。按钮显示"保存中"并禁用，防止重复提交。
4. 返回错误时，按错误代码和出错字段显示在对应字段旁；抛出 `StorageFailure` 时，显示"保存失败，数据没有改动"。
5. 成功后写入引导完成标记、申请持久存储，进入总览。

### 3.2 录入出行

1. TripForm 打开时焦点在"离开加拿大的日期"。
2. 两个日期都有效时，底部的"整天在外"实时更新；返回日期早于离开日期时，在返回日期下方提示，不显示天数。
3. 保存返回 `TRIP_OVERLAP` 时，在表单顶部显示"与 YYYY-MM-DD 至 YYYY-MM-DD 的出行重叠"，并提供"查看那次出行"链接。
4. 保存成功后关闭表单，焦点回到打开表单的按钮，列表和总览更新。

### 3.3 结果刷新

1. 存储层在写入成功后发出 `DataChanged`（C3），带受影响的人员。
2. 计算缓存让这个人的结果失效；如果总览正在显示这个人，PrResultCard 显示骨架占位，然后显示新结果。
3. 改"计算到"日期时，用新的评估日重新计算当前人员的结果。

## 4. 表单校验

字段规则见 `functional-spec.md` 第 6 节。前端提前检查只为及时提示；存储接口会再检查一次，以存储接口的结果为准（契约 C1）。

- 每个字段有可见标签，错误提示与字段关联（`aria-describedby`），并用文字说明怎么改。
- 提交失败时不清空用户已填的内容。

## 5. 无障碍要点

- 每页一个 h1；PR 卡片是 `section`，以规则名作为 h2；状态标签读作"状态：已达标"之类。
- 导航、人员切换器、日期控件都能只用键盘操作，焦点清晰可见。
- 结果更新时，用 `aria-live="polite"` 读出新的状态。
- 触摸目标不小于 44×44 px（NFR5）。

## Sources

- `functional-spec.md`
- `inception/refined-mockups/mockups.md`、`interaction-spec.md`、`design-system-mapping.md`、`accessibility-checklist.md`
- `inception/contract-design/contract-summary.md`
- [Q1] "计算到"日期；[Q3] 简化判断；[Q4] 引导第 3 步选填项；[Q5] 覆盖结束日期可以留空；[Q6] 出行重叠检查

## Assumptions & Open Questions

None.
