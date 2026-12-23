# U2 u2-household-profiles — 前端组件（Frontend Components）

依据：`functional-spec.md`（本目录）、`inception/refined-mockups/mockups.md` 4.1、4.2、`interaction-spec.md`、`accessibility-checklist.md`、`inception/contract-design/contract-summary.md`（C1、C3），以及 U1 已建的组件（`FamilyPage`、`PersonFormPage`、`CoverageSection`、`PersonSwitcher`、`packages/ui`）。

所有可见文字来自 `packages/i18n`，两种语言同时提供；状态用图标加文字表示；交互元素加 `data-testid`。

## 1. 组件层级

```mermaid
flowchart TD
  FamilyPage --> PersonList
  PersonList --> ShowArchivedToggle
  FamilyPage --> PersonDetailPage
  PersonDetailPage --> ProfileSection
  PersonDetailPage --> StatusTimelineSection
  PersonDetailPage --> CoverageSection
  PersonDetailPage --> SpecialCasesSection
  PersonDetailPage --> DocumentsSection
  PersonDetailPage --> ManageSection
  StatusTimelineSection --> StatusPeriodForm
  SpecialCasesSection --> RuleExceptionForm
  SpecialCasesSection --> ExclusionPeriodForm
  DocumentsSection --> DocumentForm
  ManageSection --> ArchiveDialog
  ManageSection --> DeletePersonDialog
```

<!-- Text fallback: 家庭区域包含人员列表（带"显示已归档"开关）和人员详情页。人员详情页有六个分组：档案、身份时间线、记录覆盖、特殊情况、证件、管理。身份时间线有身份区间表单；特殊情况有 PR 境外例外表单和入籍排除期表单；证件有证件表单；管理有归档确认框和永久删除确认框。 -->

## 2. 组件说明

| 组件 | 职责 | 主要状态和属性 | 调用的接口 |
|---|---|---|---|
| PersonList（扩充 U1） | 每行：颜色圆点、昵称、最早 PR 开始日期、"记录覆盖：完整 / 有空缺"；已归档的标"已归档" | `showArchived` | C1 `listPeople({ includeArchived })`、`getPersonSnapshot`（算覆盖空缺） |
| ShowArchivedToggle | "显示已归档（N）"开关；N 为 0 时不显示开关 | `checked` | — |
| PersonDetailPage（扩充 U1 的 PersonFormPage） | 六个可折叠分组（用原生 `details`/`summary` 或 shadcn Collapsible，键盘可操作），id 为 `section-profile` 等（functional-spec 第 5 节）；地址带 `#section-...` 时滚动到该分组、展开并把焦点移到标题；新建人员时只显示档案和记录覆盖 | `personId`、`isNew` | C1 `getPersonSnapshot` |
| ProfileSection | 档案字段；去掉 U1 的"PR 获批日期"字段（Q1） | 表单值、字段错误 | C1 `updatePerson` |
| StatusTimelineSection | 身份区间按开始日期升序列出；空档行；"估计"标记；添加、编辑、删除 | 区间列表、空档列表、编辑中的区间 | C1 `saveStatusPeriod`、`deleteStatusPeriod` |
| StatusPeriodForm | 类型、开始、结束（可留空）、可信度、备注；在对话框中打开 | 表单值、字段错误、冲突区间 | — |
| SpecialCasesSection | 两个子列表和各自的"添加" | — | C1 `deleteSpecialRecord` |
| RuleExceptionForm | 类别、开始、结束、证据备注；顶部说明文字 | 表单值、字段错误 | C1 `saveRuleException` |
| ExclusionPeriodForm | 类别、开始、结束、备注；顶部说明文字 | 表单值、字段错误 | C1 `saveExclusionPeriod` |
| DocumentsSection | 证件列表，"已到期"标记；添加、编辑、删除 | 证件列表、今天 | C1 `saveDocument`、`deleteSpecialRecord('document')` |
| DocumentForm | 类型、到期日、昵称 | 表单值、字段错误 | — |
| ManageSection | "归档"或"恢复"；"永久删除"（危险样式） | `archived` | C1 `setArchived` |
| ArchiveDialog | 说明"记录全部保留，可以随时恢复"；"取消"、"归档" | — | — |
| DeletePersonDialog | 打开时调用预览，列出各类数量和"其中 M 次出行会被整条删除"；"删除后无法恢复，建议先备份"；"取消"（默认焦点）和"永久删除"；预览失败时显示"无法统计要删除的数据"并禁用"永久删除" | `summary`、`loading`、`error` | C1 `previewDeletePerson`、`deletePerson` |
| PersonSwitcher（扩充 U1） | 只列未归档的人；当前人员被归档或删除时切到第一个未归档的人 | — | C1 `listPeople({ includeArchived: false })` |
| ActualTripList（扩充 U1） | 参与人已归档时名字旁标"已归档" | — | — |

## 3. 交互流程

### 3.1 添加身份区间

1. 点"添加身份"，对话框打开，焦点在"身份类型"。
2. 填写后点"保存"。前端先检查 V1、V3；通过后调用 `saveStatusPeriod`。
3. 返回 `STATUS_OVERLAP` 时，在对话框顶部显示"与 {冲突区间的描述} 重叠"，已填内容保留。
4. 成功后关闭对话框，焦点回到"添加身份"按钮，列表和空档行更新，`aria-live` 读出"已保存"。

### 3.2 永久删除

1. 点"永久删除"，对话框打开并显示"正在统计…"，然后显示数量。
2. 焦点默认在"取消"；Esc 等同于取消。
3. 点"永久删除"后按钮显示"删除中"并禁用，防止重复提交。
4. 成功后跳转到家庭列表，显示"已删除 {昵称}"；失败时对话框内显示"删除失败，数据没有改动"。

### 3.3 归档当前查看的人

1. 在人员详情归档后，返回家庭列表。
2. 如果总览当前查看的就是这个人，总览上下文切到第一个未归档的人；没有就显示"先添加一位家庭成员"。

## 4. 无障碍要点

- 每个分组的标题是 h2，折叠控件可以用键盘操作，并读出"已展开 / 已折叠"。
- "估计"、"已到期"、"已归档"、"未核实"都是图标加文字，不只靠颜色。
- 危险按钮除了红色外，还有"永久删除"文字和警告图标。
- 对话框焦点限制在框内，关闭后焦点回到触发按钮。

## Sources

- `functional-spec.md`
- `inception/refined-mockups/mockups.md`、`interaction-spec.md`、`accessibility-checklist.md`
- `inception/contract-design/contract-summary.md`
- [Q1] 去掉 PR 获批日期字段；[Q3] 归档的人的显示；[Q4] 删除确认不输入昵称；[Q5] "估计"标记

## Assumptions & Open Questions

None.
