# 交互说明：申请进度卡片和时间线

依据：`requirements.md`（FR1–FR6）、`mockups.md`、`refined-mockups-questions.md`。组件说明的格式按 `.kiro/knowledge/aidlc-design-agent/component-spec-template.md` 的要点（用途、状态、交互、无障碍、测试 id）。

## 1. 组件：ApplicationProgressCard（总览）

- **用途**：总览上提醒某人正在办的申请（FR3）。
- **输入**：人员、这个人的进行中申请及其步骤、今天日期。
- **状态**：
  - 加载中：与现有卡片相同的加载样式；
  - 没有进行中申请：整张卡片不渲染；
  - 有申请：每个申请一行（类型、天数、最近一步）。
- **交互**："查看全部申请"链接跳到详情页 `#section-applications`，分组展开并聚焦标题（沿用现有的 `#section-...` 跳转）。
- **测试 id**：`application-card-<personId>`、行 `application-card-row`、链接 `application-card-link`。

## 2. 组件：ApplicationsSection（人员详情）

- **用途**：列出、添加、编辑、结束、删除申请（FR4、FR1）。
- **状态**：没有申请（"还没有申请"）、只有进行中、只有已结束、两者都有（分"进行中""已结束"两个小标题）。
- **交互**：
  - "添加申请"打开申请弹窗（空白）；
  - "编辑申请"打开申请弹窗（带现有内容）；
  - "标记为已结束"打开结束日期弹窗；
  - "改回进行中"直接执行，如与另一个进行中的同类申请冲突，显示冲突提示，不改（需求审阅 R-01）；
  - "删除"打开确认弹窗。
  - 每次保存后，分组上方的状态行读出结果（"已保存""已删除"），与"证件"分组一致。
- **测试 id**：`applications-section`、`application-add-button`、`application-list-item`、`application-edit-button`、`application-end-button`、`application-reopen-button`、`application-delete-button`、`application-empty`。

## 3. 组件：ApplicationFormDialog（申请弹窗，Q1 B）

- **栏位**：
  - 申请类型（下拉：PR 申请、入籍申请、其他），编辑已有申请时也可改；
  - 名称（只在"其他"时出现，必填，1–60 字）；
  - 时间线编辑区：已加步骤的列表（按日期排序，每条"改""删"），下方"添加一步"一栏：步骤下拉、自定义名称（选"自定义"时出现）、日期、"添加"按钮；
  - 备注（选填，最多 500 字）。
- **步骤下拉**（Q4 B）：全部预设步骤，弹窗里已有的显示为灰色且 `aria-disabled`；最后一项"自定义"。改了申请类型时，不属于新类型的预设步骤变成自定义步骤（保留名称和日期），并在时间线上方提示一次"已把 N 个步骤改为自定义"。
- **校验**（保存时，错误显示在栏位下方，焦点移到第一个错误）：
  - 名称为空（"其他"）；
  - 步骤日期晚于今天（FR2.3）；
  - 自定义步骤名称为空；
  - 同一个人同类型（"其他"按名称）已有另一个进行中的申请（FR1.3，含编辑时改类型或改名称，需求审阅 R-01）；
  - 已结束的申请：结束日期早于最晚的步骤日期（需求审阅 R-04）。
- **"添加"按钮**：校验这一步的名称和日期，通过后加入列表；不立即写入数据库。
- **保存**：一次写入申请和全部步骤；成功后关闭弹窗。若这次保存新增了"登陆"步骤或改了它的日期，接着打开登陆询问弹窗（FR5.1）。
- **取消**：有未保存的改动时，先问"放弃这些改动？"。
- **测试 id**：`application-form-dialog`、`application-form-type-select`、`application-form-name-input`、`application-form-step-select`、`application-form-step-custom-input`、`application-form-step-date`、`application-form-step-add-button`、`application-form-step-item`、`application-form-notes-input`、`application-form-save-button`、`application-form-cancel-button`，错误 `application-form-<field>-error`。

## 4. 组件：ApplicationEndDialog

- 栏位：结束日期（必填，不晚于今天，不早于最晚步骤日期）。
- 确定后状态改为"已结束"；改回进行中时清掉结束日期（FR1.2）。
- 测试 id：`application-end-dialog`、`application-end-date`、`application-end-confirm-button`。

## 5. 组件：LandingStatusPrompt（FR5）

- 触发：保存 PR 申请后，"登陆"步骤是新增的或日期变了，且这个人没有从同一天开始的 PR 身份。
- "新增 PR 身份"：按现有身份时间线的规则新增一段从这一天开始、没有结束日期的 PR 身份；成功或冲突都用分组状态行告知。
- "不用"或按 Esc：关闭，什么都不改。
- 测试 id：`landing-prompt-dialog`、`landing-prompt-add-button`、`landing-prompt-skip-button`。

## 6. 文案（中 / 英）

| 用处 | zh-Hans | en-CA |
|---|---|---|
| 卡片和分组标题 | 申请进度 / 申请 | Application progress / Applications |
| 参考说明 | 你自己记录的进度，仅供参考 | Progress you recorded yourself, for reference only |
| 不收号码 | 只记录你自己的进度，不记录申请号或 UCI。 | Only your own progress. Do not enter application numbers or UCI. |
| 类型 | PR 申请 / 入籍申请 / 其他 | PR application / Citizenship application / Other |
| 状态 | 进行中 / 已结束 | In progress / Ended |
| 天数 | 已等待 {{count}} 天 / 共 {{count}} 天 | Waiting {{count}} day(s) / {{count}} day(s) in total |
| 没有提交 | 还没有记录提交日期 | No submission date recorded yet |
| 最近一步 | 最近一步：{{step}}，{{date}} | Latest step: {{step}}, {{date}} |
| 没有步骤 | 还没有记录步骤 | No steps recorded yet |
| PR 预设 | 提交（AOR）、生物信息、体检、背景调查、PPR（护照请求）、COPR、登陆 | Submitted (AOR), Biometrics, Medical exam, Background check, PPR (passport request), COPR, Landing |
| 入籍预设 | 提交（AOR）、考试、面试、宣誓 | Submitted (AOR), Test, Interview, Oath ceremony |
| 自定义 | 自定义 | Custom |
| 冲突 | 这个人已经有一个进行中的{{type}} | This person already has an {{type}} in progress |
| 登陆询问 | 要不要从这一天起，在身份时间线里新增一段 PR 身份？ | Add a PR status period starting on this date? |

两种语言都不用"批准、合格、保证、有资格、approved、eligible、qualified、guarantee"。英文复数用现有的 `_one/_other`。

## 7. 识别"提交"步骤（需求审阅 R-03）

- "已等待天数"的起点是预设步骤"提交（AOR）"，按预设标识识别，不看显示文字；自己填名称、哪怕写成"提交"，也不算。
- "其他"类型没有预设，所以不显示天数，显示"还没有记录提交日期"。（这是需求 FR3.2 的原样结果；以后要改再加。）

## 8. 键盘和焦点

- 所有按钮和下拉都能用 Tab 到达；弹窗打开时焦点进入第一个栏位，关闭后回到打开它的按钮。
- 灰色的预设步骤用 `aria-disabled`，屏幕阅读器读出"已记录"。
- 时间线是有序列表（`ol`），每项读作"日期，步骤名称"。

## 9. 响应式

- 360 像素：卡片和弹窗内全部竖排；"添加一步"的步骤、日期、按钮各占一行；不横向滚动（NFR6）。
- 宽屏：总览卡片占满一行；弹窗最大宽度与现有表单弹窗相同。
