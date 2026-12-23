# U4 u4-citizenship-results — 前端组件（Frontend Components）

依据：本阶段 `functional-spec.md`（第 2 至 9 节、T1 至 T32）；U1 已有的 `apps/web/src/features/overview/OverviewPage.tsx`、`apps/web/src/app/CalculationProvider.tsx`、`packages/ui` 的 `ResultCard`、`DateField`；U2 的人员详情分组锚点（`section-status`、`section-coverage`、`section-special`）和 `formatPeriod`；U3 的出行页（筛选状态来自 URL 以外的页面状态）。

## 1. 组件层次

```
OverviewPage
├─ CalculationDateBar            计算日期选择器和将来日期提示
├─ PersonResultSection × N       每个未归档的人一组
│  ├─ PrResultCard               PR 居住义务
│  │  ├─ MissingInfoList         缺失清单和"去补充"
│  │  ├─ ConditionalLine         "若例外成立：N 天"
│  │  ├─ EstimatedNote           "含估计日期"
│  │  └─ ExplanationPanel        "这是怎么算的"
│  └─ CitizenshipResultCard      入籍实际居住
│     ├─ SafetyMarginLine        "法定门槛 1,095 天；建议达到 1,125 天"
│     ├─ MissingInfoList / ManualReviewNote
│     ├─ EstimatedNote
│     └─ ExplanationPanel
└─ DocumentReminders             证件区域（与结果卡片分开）
SettingsPage
├─ CitizenshipMarginField        入籍安全余量
└─ DocumentReminderRange         证件提醒范围（90 / 180 / 365）
```

## 2. 组件说明

| 组件 | 属性和状态 | 交互 |
|---|---|---|
| `CalculationDateBar` | `calculationDate`（页面状态，默认今天，不保存）；范围：不晚于今天起 5 年后；在将来时显示提示"这一天在将来：今天之后的日子没有记录，按未知处理" | 改变后重新计算全部人的结果；清除按钮回到今天；纯键盘可操作 |
| `PrResultCard` / `CitizenshipResultCard` | `evaluation: RuleEvaluation`、`person`、`settings`；状态到文案的映射：已达标、已达标（含未确认日期）、低于目标、首五年内仍可达到、首五年内有风险、需要确认、需要人工确认、暂时无法计算、不适用 | 状态用图标加文字；`needs-review` 只显示标签、缺失清单和"去补充"，不显示天数；`cannot-calculate` 显示"暂时无法计算"和字段清单；否则显示天数、未知天数（如有）、PR 期间和 PR 之前（入籍）、窗口 |
| `MissingInfoList` | `missingInfo`；每项：类型、区间、"去补充"按钮 | 按钮用路由跳到人员详情分组（`#section-status`、`#section-coverage`）；U4 不产生指向出行页的条目；复杂情况（`COMPLEX_CASE`，用 `isManualReview` 判断）只显示"需要人工确认"、原因和官方资料链接，没有"去补充"；`counts` 仍有值，卡片隐藏，说明面板里显示并标"未完成" |
| `ConditionalLine` | `conditionalWithExceptions` | 只在有可加的日子时显示"若例外成立：N 天"，并注明需要自行核实 |
| `EstimatedNote` | 结果用到的"估计"区间 | 图标加文字"含估计日期"；点开列出这些区间 |
| `SafetyMarginLine` | `citizenshipSafetyMarginDays` | "法定门槛 1,095 天；按你的安全余量（N 天），建议达到 M 天后再申请"；N 为 0 时显示"建议 1,095 天" |
| `ExplanationPanel` | `RuleEvaluation` 加规则定义；折叠面板，默认收起，用原生 `details` | 展开后依次显示：天数、窗口、计入和排除和未知区间（默认前 10 条，"显示全部"）、规则（名称、版本、来源链接、核对日期、边界状态）、假设、估计的区间、不评估的内容；`needs-review` 时天数标"未完成"；离线可看 |
| `DocumentReminders` | 所有未归档的人的证件、真实今天、`documentReminderDays` | 分"已到期"和"即将到期"，按到期日升序；每项：人员昵称、类型、昵称（如有）、到期日、剩余或已过天数；没有需要提醒的证件时整个区域不显示 |
| `CitizenshipMarginField` | 0 至 365 的整数，默认 30 | 保存前校验；错误提示在字段下方；说明"只影响建议天数，不改变法定门槛" |
| `DocumentReminderRange` | 单选 90、180、365 | 保存后总览区域按新范围更新 |

## 3. 交互流程

- 打开总览：读取各人的快照，用 `CalculationProvider` 按计算日期算两条规则的结果（缓存键含人员 id、评估日、规则 id、版本、安全余量、`knownThrough`；窗口重新获得焦点和过本地午夜时重新读取今天）；证件区域按真实今天独立计算。
- 点"去补充"：跳到对应位置并展开、聚焦（U2 已有的锚点行为）。
- 改计算日期、设置里的安全余量或提醒范围：结果和证件区域立即更新。
- 读取或计算失败：卡片显示"暂时无法计算"和错误代码（沿用 U1），不影响其他人的卡片和证件区域。

## 4. 文案和可访问性

- 所有状态、清单、说明和提醒都在两种语言下用整句插值；日期区间用 `formatPeriod`；数量用 `_one` / `_other`。
- 状态、"含估计日期"、"边界规则待核实"、"已到期"、"即将到期"都是图标加文字，不只靠颜色。
- 360 px 宽度下不横向滚动；触摸目标不小于 44×44 px；`details` 展开状态对读屏可见；"去补充"按钮的无障碍名称包含人员和缺失类型。
- U4 文案命名空间（`result.*`、`explanation.*`、`reminders.*` 及设置里入籍余量和提醒范围的键）里不出现"合格"或"不合格"，英文里不出现 `eligible`、`qualified`（测试遍历检查，范围见功能规格第 7 节第 7 点）。

## Sources

- `functional-spec.md`（本阶段）和 `functional-design-questions.md` Q1 至 Q5
- U1 `apps/web/src/features/overview/`、`apps/web/src/app/CalculationProvider.tsx`，U2 的人员详情分组锚点
- `inception/refined-mockups/mockups.md` 的总览页

## Assumptions & Open Questions

None.
