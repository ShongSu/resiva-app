# Resiva — 交互规格（Interaction Spec）

依据：`mockups.md`（本目录）、`ideation/rough-mockups/wireframes.md`、`ideation/rough-mockups/user-flow.md`、`inception/user-stories/stories.md`、`inception/requirements-analysis/requirements.md`、`inception/practices-discovery/team-practices.md`。组件规格的格式采用设计知识库里的组件规格模板。

## 1. 通用交互规则

| 规则 | 说明 | 来源 |
|---|---|---|
| 校验时机 | 字段在失去焦点时校验；提交时再整体校验一次；错误显示在字段正下方，写明原因和改法；已填的内容保留 | FR5.1、NFR4 |
| 保存反馈 | 保存成功后在操作附近显示"已保存"，5 秒后消失，并通过 `aria-live="polite"` 读出 | NFR4 |
| 危险操作 | 删除、重置、恢复都用确认对话框，写明影响范围，"取消"是默认焦点 | FR2.3、FR16.2、FR18.3 |
| 共享编辑 | 修改或删除共享出行时，先让用户选"只这个人 / 所有同行人"，再显示受影响的人员预览，最后才执行 | FR6.2 |
| 防重复提交 | 提交后按钮变为"保存中…"并禁用，直到结束 | 角落清单 |
| 动画 | 不超过 200 ms；用户开启"减少动态效果"时关闭动画 | NFR4 |
| 离线 | 离线时所有功能照常可用，不显示"无网络"错误；只有"官方资料"链接旁标注"需要联网" | FR20.2 |
| 结果刷新 | 数据保存后，受影响的人员结果立即重新计算；计算中，卡片内显示骨架占位 | FR2.4、FR3.3 |

## 2. 组件规格

### 2.1 日期输入框（DateField）

| 字段 | 值 |
|---|---|
| Component | DateField |
| Description | 可直接键入 YYYY-MM-DD、也可点日历选择的日期输入（Q3） |
| Category | input |

**States**

| State | Description | Trigger |
|---|---|---|
| default | 空白，占位提示 YYYY-MM-DD | 页面加载 |
| focus | 显示焦点框；键入时自动补"-" | Tab 或点击 |
| valid | 键入完整且为真实日期 | 输入 8 位数字 |
| error | 日期不存在（如 2025-02-29）或早于允许范围 | 失去焦点时校验 |
| picker-open | 日历弹层打开 | 点日历按钮，或按 Alt+↓ |
| disabled | 只读 | 例如勾选"仍在境外"后的返回日期 |

**Props / Inputs**

| Prop | Type | Required | Default | Description |
|---|---|---|---|---|
| label | string | yes | — | 可见标签，例如"离开加拿大的日期" |
| value | string（YYYY-MM-DD）\| null | no | null | 当前值，只存日期，不带时间 |
| min / max | string | no | — | 允许的范围 |
| hint | string | no | — | 字段下方的固定提示 |
| required | boolean | no | false | 是否必填 |

**Responsive Behaviour**

| Breakpoint | Behaviour |
|---|---|
| 小于 1024 px | 日历在底部弹出，占满宽度 |
| 1024 px 及以上 | 日历在输入框下方弹出 |

**Accessibility**

| Requirement | Implementation |
|---|---|
| ARIA role | 输入框为 textbox；日历弹层为 dialog，内部是 grid |
| Keyboard interaction | 方向键按天移动，PageUp/PageDown 按月移动，Enter 选中，Esc 关闭并把焦点还给输入框 |
| Label | 可见 label，并用 `aria-describedby` 关联提示和错误 |
| Contrast ratio | WCAG AA（文字 4.5:1，组件 3:1） |
| Screen reader | 选中日期后读出完整日期，例如"2026 年 7 月 1 日 星期三" |
| Focus management | 打开日历时焦点移到当前选中的日期；关闭后回到输入框 |

### 2.2 结果卡片（ResultCard）

| 字段 | 值 |
|---|---|
| Component | ResultCard |
| Description | 显示一个人一条规则的结果（PR 或入籍） |
| Category | display |

**States**：met、met-with-unknown、below、first-period-attainable、first-period-at-risk、needs-review、not-computable、loading（含义见 `mockups.md` 3.2）。

**Props / Inputs**

| Prop | Type | Required | Default | Description |
|---|---|---|---|---|
| rule | 'CA_PR_RESIDENCY' \| 'CA_CITIZENSHIP_PRESENCE' | yes | — | 规则 |
| outcome | 上述状态之一 | yes | — | 结果状态 |
| creditedDays / targetDays / unknownDays | number \| null | no | null | needs-review 时传 null，卡片不显示 |
| missing | 列表 | no | [] | 缺失信息，每项带跳转目标 |
| conditionalCredit | number \| null | no | null | "若例外成立"的估算 |

**Accessibility**：卡片是 `section`，以规则名作为 h2；状态标签读作"状态：需要确认"；"去补充"是链接，跳到人员详情的对应分组。

### 2.3 人员切换器（PersonSwitcher）

- 类别：navigation。下拉按钮显示当前人员的颜色圆点和昵称；列表里列出未归档的人员。
- 键盘：Enter 或空格打开，方向键移动，Enter 选中，Esc 关闭。
- 切换后，整页内容替换为所选人员的数据，并读出"正在查看 Mom"。

### 2.4 同行人员选择（ParticipantPicker）

- 类别：input。由一组复选框组成，默认只勾选当前正在查看的人（FR6.1）。
- 一个都没勾选时提交，在组标题下方提示"至少选一位"。
- 用 fieldset 和 legend 包起来，legend 文字是"谁一起去了"。

### 2.5 共享编辑范围对话框（ShareScopeDialog）

- 类别：feedback。两个单选："只改 Mom" / "所有同行人（Mom、Dad、Me）"；选中后在下方列出受影响的人员。
- 按钮："确认修改"、"取消"（默认焦点）。
- 焦点限制在对话框内，Esc 等同于取消，关闭后焦点回到触发按钮。

### 2.6 计算日期选择（EvaluationDateControl）

- 类别：input。位于总览顶部，默认显示"计算到昨天（今天 YYYY-MM-DD）"；点击后打开 DateField（Q6）。
- 改成其他日期后，显示"恢复为今天"按钮。
- 这一天同时用作 PR 评估日和入籍签字日；两张卡片的说明面板里都写明这一点。

### 2.7 说明面板（ExplanationPanel）

- 类别：display。手机上是全屏页面，桌面上是右侧面板。
- 结果需要确认时显示"未完成，不可作为结论"，同时显示已确认天数和未知天数（Q5）。
- 日期区间列表默认折叠，展开后用表格显示（起、止、类别、天数）。
- 桌面面板打开时焦点移到面板标题；Esc 关闭，焦点回到"这是怎么算的"按钮。

### 2.8 计划对比（ScenarioCompare）

- 类别：display。顶部是评估日期（DateField），默认为计划返回日之后的第一天；下面每人一行。
- 某人的结果需要确认时，这一行只显示"需要确认"和缺失信息，不显示任何天数（Q5）。
- 最早达标日期和最晚返回日期算不出来时，显示"未知"和原因（FR13.3）。

## 3. 关键流程的交互细节

### 3.1 录入共享出行（US3.5）

1. 点"添加实际出行"，打开表单，焦点在"离开加拿大的日期"。
2. 两个日期都填完后，表单底部的"整天在外"即时更新。
3. 勾选同行人员，点"保存"。
4. 保存时先整体校验，重叠的冲突会在对应人员旁说明是与哪一条冲突。
5. 成功后回到列表，新行短暂高亮，屏幕阅读器读出"已为 Mom、Dad 保存出行"。
6. 保存中途失败时，所有人都不保存，显示"保存失败，请重试"，表单内容保留。

### 3.2 从"需要确认"去补充（US4.7）

1. 在卡片上点"去补充：2022-03-01 之前的身份状态"。
2. 跳到人员详情，"身份时间线"分组自动展开，滚动到可见位置，焦点移到该分组的"添加"按钮。
3. 补充保存后，页面顶部出现"返回总览"链接。

### 3.3 恢复备份（US7.2）

1. 选择文件，进入校验中状态，显示进度。
2. 预览页列出人数、出行数、错误和冲突，按钮为"恢复"和"取消"。
3. 点"恢复"后弹出确认对话框："这会替换现有全部数据；恢复前会自动保存一个恢复点"。
4. 恢复中显示进度且不能关闭；完成后显示结果，并提供"撤销到恢复点"。
5. 文件格式不对或版本更新时，直接显示原因，不进入预览。

### 3.4 修改计算日期（US4.1、US4.4，Q6）

1. 点总览顶部的计算日期，打开日期输入。
2. 输入"2027-06-30"并确认，两张卡片按新日期重新计算，顶部显示"计算到 2027-06-30（自定）"和"恢复为今天"。
3. 日期在未来时，加一行提示："未来日期按'计划之外的日子都在加拿大'假设计算"。

## 4. 响应式行为

| 元素 | 小于 1024 px | 1024 px 及以上 |
|---|---|---|
| 导航 | 底部五项，图标加文字 | 左侧栏，图标加文字 |
| 总览结果卡 | 上下排列 | 左右并排 |
| 出行列表 | 卡片 | 表格 |
| 说明面板 | 全屏页面 | 右侧面板，宽 420 px |
| 对话框 | 从底部弹出 | 居中弹出 |
| 日期选择 | 底部弹出 | 下方弹出 |

- 触摸目标不小于 44×44 px；相邻目标间距不少于 8 px（NFR5）。
- 360 px 宽时，日期和数字不截断；长昵称最多显示两行，然后用省略号，完整昵称放在提示里。
