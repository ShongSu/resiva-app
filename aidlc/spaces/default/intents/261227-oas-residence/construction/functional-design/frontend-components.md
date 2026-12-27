# 前端组件：OAS 居住年限参考统计

来源：`requirements.md`（FR1、FR4、FR5、NFR5、NFR6）、`components.md`（OasResultCard、PersonForm、CalculationProvider）、`rules.md`（BR1.x、BR4.x、BR5.1）、`functional-design-questions.md`（Q3、Q4）。

## 1. 组件层级

```text
OverviewPage（现有）
└─ PersonResultSection（现有，要改布局）
   ├─ PrResultCard（现有，不动）
   ├─ CitizenshipResultCard（现有，不动）
   └─ OasResultCard（新增）
      └─ 基础 Card（@resiva/ui）

PersonFormPage（现有，新建人员）
└─ PersonFields（现有，加出生日期栏，可开关）

OnboardingPage（现有）
└─ PersonFields（出生日期栏关闭）

ProfileSection（现有，编辑页，出生日期栏已有，不动提交方式）
```

## 2. OasResultCard

- **Props**：`person`（人员资料）、`evaluationDate`、`knownThrough`，与另外两张卡片一致。
- **数据**：通过 CalculationProvider 新增的取 OAS 结果的 hook 拿结果（BR5.1），不直接调用计算模块（NFR7）。
- **状态显示**（BR4.6）：
  - 加载中：和现有卡片一样的加载状态。
  - 无法计算：和现有卡片一样的"暂时无法计算"状态。
  - missing-birth-date：一行"填写出生日期后可以计算"，一个链接打开这个人的编辑页（与人员详情的现有路由一致）。
  - under-eighteen："满 18 岁后开始计算"，加 18 岁生日日期。
  - computed：
    - 主数字：已计入 N 年；
    - 三行差距：距 10 年 / 20 年 / 40 年还差 x 年，差距为 0 时显示"已达到"；
    - 参考比例：约为全额的 n/40（仅供参考），任何年数都显示（Q3 B）；
    - 当前生日年已确认 d 天；
    - M > 0 时："有 M 个生日年因记录不全未计入"，并说明补上记录覆盖后可能变多；
    - L > 0 时："有 L 个生日年因长时间离境未计入"。
- **固定说明**（BR4.5）：仅供参考，不是官方结论；居住和在场的区别；社会保障协定；门槛说明。可以折叠为"说明"区，默认展开，与现有卡片的说明样式一致。
- **标题**：卡片标题用新的文案键，中英文都有；中文标题如含 "OAS"，按现有完整性检查的豁免方式处理（代码知识库提到的 `i18nCompleteness` 测试）。
- **无障碍**（NFR6）：标题是卡片的可访问名称；数字和单位在一起朗读；链接有明确文字；过 axe 检查。
- **测试 id**：沿用现有卡片的命名方式，例如 `oas-card-<personId>`。

## 3. PersonResultSection 布局（BR4.7、Q4 A）

- 现有的两列网格保留给 PR 和入籍两张卡片。
- OAS 卡片放在网格下方，宽屏时占满一行；窄屏时三张卡片上下排。
- 360 像素宽时不产生横向滚动；卡片内长文字换行（与之前修过的人员详情标题换行一致）。

## 4. PersonFields 出生日期栏（BR1.1、BR1.3）

- 新增一个开关参数，默认关闭；新建人员页打开，引导页保持关闭。
- 栏位使用现有日期输入组件和现有的"出生日期（选填）"文案键 `family.birthDate`，校验和编辑页相同（不能晚于今天）。
- 新建时提交：有值就带上，为空就不带。

## 5. ProfileSection（BR1.2）

- 提交方式不变：每次提交完整资料，出生日期栏有值就带上，为空就不带。
- 只补测试：只改名字时出生日期不变；清空出生日期后保存，出生日期被删除。

## 6. 文案键

新增的键都放在 `en-CA.json` 和 `zh-Hans.json`，英文按现有规则带 `_one/_other` 复数后缀（年、天）。键名在代码生成时确定，覆盖第 2 节列出的每一条文字。两种语言都不用"eligible/qualified/有资格/合格/保证"（BR4.5、NFR5）。
