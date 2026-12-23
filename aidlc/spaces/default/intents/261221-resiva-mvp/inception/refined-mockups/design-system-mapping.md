# Resiva — 设计系统映射（Design System Mapping）

依据：`mockups.md`、`interaction-spec.md`（本目录）、`ideation/rough-mockups/wireframes.md`、`inception/requirements-analysis/requirements.md`、`inception/practices-discovery/team-practices.md`，以及本阶段 Q1、Q2、Q4。

## 1. 基础

- **组件库**：shadcn/ui。它基于 Radix 无样式组件，组件代码直接放在仓库里，配合 Tailwind CSS 使用（Q1，PRD 第 8 节）。选型前要核对许可证和当前版本（可行性 A-04）。
- **主题**：浅色和深色两套，用 CSS 变量定义；默认跟随系统设置，用户可以在设置里改（Q2）。
- **品牌**：第一版用简洁中性的风格，品牌视觉以后再定（草图 Q6）。下面的颜色都是占位值，只要求满足对比度。

## 2. 设计变量（tokens）

### 2.1 颜色

| 变量 | 用途 | 浅色 | 深色 | 要求 |
|---|---|---|---|---|
| `--background` | 页面背景 | 白色 | 接近黑的深灰 | — |
| `--foreground` | 正文 | 接近黑的深灰 | 接近白的浅灰 | 与背景对比度 ≥ 4.5:1 |
| `--primary` | 主按钮、链接 | 深青色 | 浅青色 | 与背景对比度 ≥ 4.5:1 |
| `--muted` | 次要文字 | 中灰 | 中浅灰 | ≥ 4.5:1 |
| `--status-ok` | "已达标" | 深绿 | 浅绿 | 配合"勾"图标，不单靠颜色 |
| `--status-warn` | "需要确认"、"有风险" | 深琥珀 | 浅琥珀 | 配合"感叹号"图标 |
| `--status-below` | "低于目标" | 深红 | 浅红 | 配合"向下箭头"图标 |
| `--status-planned` | "计划中" | 紫色 | 浅紫 | 配合虚线边框和"计"字 |
| `--destructive` | 删除、重置 | 红色 | 浅红 | 按钮上必须有文字 |
| `--focus-ring` | 焦点框 | 蓝色，2 px | 浅蓝，2 px | 与相邻颜色对比度 ≥ 3:1 |

### 2.2 间距、字号、圆角

| 类别 | 取值 |
|---|---|
| 间距 | 4、8、16、24、32、48 px |
| 正文字号 | 16 px（手机和桌面相同），行高 1.5 |
| 标题字号 | h1 24 px、h2 20 px、h3 18 px |
| 数字 | 等宽数字（tabular-nums），方便对齐比较天数 |
| 圆角 | 卡片 12 px，输入框和按钮 8 px |
| 断点 | 1024 px（小于这个宽度用底部导航，达到或超过用侧栏，Q4） |

中文和英文使用系统字体，不加载外部字体（禁止外部脚本和资源，见 `team-practices.md` 和项目规则）。

## 3. 组件对照

| 界面元素 | shadcn/ui 组件 | 说明 |
|---|---|---|
| 主按钮、次按钮、危险按钮 | Button（default / secondary / destructive） | — |
| 结果卡片 | Card | 加状态标签（Badge）和图标 |
| 状态标签 | Badge | 每种状态有固定的图标和文字 |
| 人员切换器 | Select 或 DropdownMenu | 带颜色圆点 |
| 底部导航、侧栏 | 自建 Nav 组件 | shadcn/ui 没有现成的底部导航 |
| 出行标签页 | Tabs | 实际、计划、日历 |
| 出行列表（桌面） | Table | 列头可以排序 |
| 出行列表（手机） | Card 列表 | — |
| 日期输入 | 自建 DateField，内部用 Popover 加 Calendar | 支持直接键入（Q3） |
| 同行人员 | Checkbox 组 | 外层用 fieldset |
| 共享范围选择 | Dialog 加 RadioGroup | — |
| 确认删除、重置 | AlertDialog | 默认焦点在"取消" |
| 说明面板（桌面） | Sheet（右侧） | — |
| 保存提示 | Sonner（Toast） | 带 `aria-live` |
| 折叠分组 | Accordion | 人员详情的六个分组 |
| 开关 | Switch | 备份提醒、外观 |
| 表单 | Form、Label、Input、Textarea | 每个字段都有可见标签 |
| 骨架占位 | Skeleton | 计算中显示 |
| 日历热力图 | 自建 MonthGrid | 图案和缩写见 `mockups.md` 5.4 |

## 4. 图标

- 使用 lucide 图标（shadcn/ui 默认），以文件形式打包进应用，不从外部加载。
- 状态图标对照：已达标对应 CircleCheck，需要确认对应 CircleAlert，低于目标对应 ArrowDownCircle，首五年对应 Clock，暂时无法计算对应 CircleHelp，计划中对应 CalendarClock。
- 只起装饰作用的图标设 `aria-hidden="true"`；需要表达含义的图标旁边一定有文字。

## 5. 自建组件清单

| 组件 | 原因 |
|---|---|
| DateField | 需要同时支持键入和点选，并即时校验（Q3） |
| BottomNav / SideNav | 1024 px 断点切换（Q4） |
| ResultCard | 六种业务状态和"不显示天数"的规则（Q5） |
| ExplanationPanel | 规则说明的固定结构（FR11.1） |
| ScenarioCompare | 计划对比表（FR13.2） |
| MonthGrid | 日历热力图（FR12） |
| EvaluationDateControl | 计算日期（Q6） |
