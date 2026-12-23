# U4 u4-citizenship-results — 功能规格（Functional Spec）

依据：
- `inception/units-generation/unit-of-work.md`（U4 的负责范围）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：本单元实现 US4.3、US4.4、US4.5、US4.6、US4.7、US4.8、US4.9、US4.11
- `inception/requirements-analysis/requirements.md`：FR8.4 至 FR8.7、FR9、FR10、FR11、FR14.2
- `inception/domain-design/components.md`（ResidencyEngine、AppSettings）
- `inception/contract-design/contract-summary.md`（C2 `RuleEvaluation`、C3、C5 设置）
- PRD 的黄金场景 T-09 至 T-13、T-18、T-19、T-20（`docs/requirements/resiva-prd-v1.0.md`）
- U1、U2、U3 已建成的代码（`evaluatePrResidency`、`normalizeDays`、`CalculationProvider`、`ResultCard`、人员详情分组锚点、证件、`LocalSettings`）
- 本阶段 `functional-design-questions.md` Q1 至 Q5

U4 是 `ui` 类型的单元，本阶段只产出本文件、`frontend-components.md` 和 `traceability.json`。

## 1. 范围

U4 补全第二条规则（入籍实际居住），把 PR 结果的状态判断改成完整规则，并做所有"结果怎么来的"相关界面：结果卡片、缺失信息清单和"去补充"、"这是怎么算的"面板、总览上的计算日期、证件到期提醒、设置里的两项设置。

不在 U4 的内容：假设性规划和对比（U5）；"日历"标签的每日状态（U7）；报告和导出（U6）；入籍的报税、语言、知识考试等其他条件（系统不评估，FR9.6）。

## 2. 计算日期（总览顶部）

- 总览顶部有一个"计算日期"选择器，默认今天，可以修改。它同时作为 PR 的 **评估日** 和入籍的 **签字日**；两条规则都不把这一天本身计入。说明面板里写明"计算到：计算日期的前一天"（U1 的"计算到"）。
- Q2：可以选将来的日期，最远到今天起 5 年后。今天（含今天）之后的日子没有记录，一律当作"未知"（假设代码 `FUTURE_UNKNOWN`，新增），所以选将来日期时结果通常是"需要确认"或"含未确认日期"；选择器旁提示"这一天在将来：今天之后的日子没有记录，按未知处理"。进行中的出行只算到今天之前（含昨天），今天及以后不再往后延伸。
- **机制（审阅 Critical）**：引擎是纯函数，不读系统日期，所以由调用方告诉它"记录到哪天为止"。`EvaluationInput` 新增可选字段 `knownThrough`（日历日，调用方传入"今天的前一天"）。引擎对大于 `knownThrough` 的每一天：不管有没有开放结束日期的覆盖区间（"至今"）、进行中的出行，一律先裁剪，这些日子归为"未知"，有身份的才算未知天数。没有传 `knownThrough` 时不裁剪（保持 U1 的行为，U1 的测试不用改）；U4 的界面永远传。
- **缓存和跨日**：计算缓存的键由"人员 id、评估日、规则 id、规则版本、`knownThrough`"组成（安全余量不在键里，它只影响界面上的建议天数）。`CalculationProvider` 经注入的 `today()` 重新读取今天：页面可见时每 60 秒一次，以及窗口获得焦点、`pageshow`、`visibilitychange` 时；日期变了就让缓存失效并重新计算，所以应用开着过了午夜，结果不会停在旧的一天（不依赖"到下一个午夜"的定时器，睡眠唤醒和夏令时都不受影响）。
- `FUTURE_UNKNOWN` 和首五年的 `FUTURE_IN_CANADA` 可以同时出现：前者说明窗口里有将来的日子被当作未知，后者说明首五年的"剩余天数"假设今后一直在加拿大（剩余天数是评估日之后的日子，和窗口里评估日之前的将来日子不是同一段）。
- 计算日期是页面状态，不保存：刷新或重新打开应用后回到今天。改变它会重新计算当前家庭里所有人的结果（走 U1 的缓存，键里本来就有评估日）。
- 计算日期早于某人的开始记录日期时，没有特殊处理：该人的窗口里没有覆盖声明，日子都是未知，结果由第 3 节的判断顺序决定（通常是 `needs-review` 或 `not-applicable`）。

## 3. 状态判断（PR 和入籍共用）

EvaluationStatus 的取值沿用契约：`met`（已达标）、`met-with-unconfirmed`（已达标含未确认日期）、`below-target`（低于目标）、`first-five-years-achievable`、`first-five-years-at-risk`、`needs-review`（需要确认）、`not-applicable`（不适用）、`cannot-calculate`（暂时无法计算）。

**三类日子的定义**（沿用 U1 的 `DayClassifier` 和身份区间，对 PR 和入籍相同）：
- **已确认**：在窗口内、状态是"在加拿大"、当天有对应的有效身份（PR 规则只认 PR；入籍还包括临时居民和受保护人）的日子；**入籍规则还要求不在入籍排除期内**，PR 规则不看排除期（AC2.8.2）。
- **未知**：在窗口内、状态是"未知"（没有覆盖声明，或者大于 `knownThrough` 的将来的日子）、当天有对应的有效身份的日子；入籍规则同样要求不在入籍排除期内。这是用户补充覆盖声明或出行记录后可能变成已确认的日子。
- **将来的未知日子**：大于 `knownThrough` 的日子属于未知，但用户无法补充记录；它们不产生 `MissingInfo` 条目（缺失清单里不列），只在说明面板的未知区间里列出并加假设 `FUTURE_UNKNOWN`。这类结果如果最好情况 ≥ 目标，状态是 `needs-review`，卡片的清单只有一行说明"计算日期在将来，今天之后的日子没有记录"，没有"去补充"按钮。`FUTURE_UNKNOWN` 的触发条件：窗口末端晚于 `knownThrough`（即计算日期晚于今天）。
- **身份空档**：当天没有任何有效身份的日子（不论在不在加拿大）。这些日子既不是已确认也不是未知，不计入，也不触发"需要确认"（FR3.2、AC2.5.1；U1 黄金测试 G11 的 30 天空档保持"已达标"）。它们在说明面板里作为"排除的区间"列出，原因写"身份空档"，并提示"如果这段时间你有身份记录，请补充身份区间"；`MissingInfo` 里不产生条目。
- **最好情况**：已确认，加上"所有未知日子都变成已确认"后的数。PR 里每个未知日子加 1 天；入籍里的公式见第 4 节。

**判断顺序**（每条规则单独走一遍，上面的步骤先到先得）：
1. 缺少必需信息：这个人没有任何 PR 身份区间 → `cannot-calculate`，缺失清单是 `PR_START_DATE_MISSING`，指向 `status` 分组（FR10.6、AC4.7.3；U1 的 G16）。
2. 不适用：这个人有 PR 身份区间，但计算日期不晚于 PR 获批日期 → `not-applicable`（U1 的 G17；入籍对同一条件同样不适用）。
3. 复杂情况（Q4，B；只用于入籍）：这个人有类别为"其他"的入籍排除期 → 状态 `needs-review`，`missingInfo` 里只有一条 `COMPLEX_CASE`（"需要人工确认"，不能靠补充记录消除），不给结论；这种情况下仍然完整计算 `counts` 并放进结果里，卡片隐藏它们，说明面板显示并标"未完成"。判断"需要人工确认"的办法：`status === 'needs-review'` 且 `missingInfo` 非空且全是 `COMPLEX_CASE`（`isManualReview` 辅助函数）。Q4 选 B 窄于故事 AC4.4.4 的字面（"涉及公职人员条款等复杂情况"）：公职人员条款没有字段、不触发，只在说明面板里提示；这一点写进验证清单。PR 结果不受影响；受保护人身份按普通的有效临时身份计算。
4. 已确认 ≥ 目标：未知为 0 时 `met`，否则 `met-with-unconfirmed`，显示天数和未知天数（FR10.2、AC4.8.1）。
5. 已确认 < 目标：
   - 入籍和 PR 满五年的人：最好情况 ≥ 目标 → `needs-review`，缺失清单为每段未知日子一条 `COVERAGE_GAP`（带区间，指向 `coverage`）；最好情况 < 目标 → `below-target`。
   - PR 首五年内（评估日不晚于首五年截止日）：令"剩余天数" = 评估日到首五年截止日的天数（首尾都计入，假设今后一直在加拿大，假设代码 `FUTURE_IN_CANADA`）。已确认 + 剩余 ≥ 目标 → `first-five-years-achievable`（未知日子只会增加，不改变这个结论）；否则已确认 + 未知 + 剩余 ≥ 目标 → `needs-review`（未知日子可能改变结论，清单同上）；否则 → `first-five-years-at-risk`。例如已确认 500、未知 100、剩余 150：650 < 730，750 ≥ 730，状态是 `needs-review`。

`ONGOING_TRIP_UNRESOLVED` 在 U4 不产生：进行中的出行把离开之后到 `knownThrough` 的日子都算作整天在外，不会留下未知日子；这个枚举值保留给 U5、U7。`STATUS_GAP` 同样不进入 `missingInfo`（见上面"身份空档"）。

说明：U1 的简化规则"只要有未知日子就是 `needs-review`"被这套完整规则取代；U1 黄金测试里"有未知日子但已确认已达标"的场景期望值要从 `needs-review` 改成 `met-with-unconfirmed`（已知 G11 不变，G14、G15 在新规则下仍是 `needs-review`，以代码生成时实际运行为准），逐条列在 `code-summary.md` 里。

**可信度（Q3）**：状态区间的可信度是"估计"时，计算与"已确认"完全相同；只要结果用到了"估计"的区间，结果卡片多一行"含估计日期"（图标加文字），说明面板里列出这些区间。不改变状态。数据来源：`EvaluationExplanation` 新增可选字段 `estimatedRanges: DateRange[]`，由引擎填写——把"已确认"的日子与可信度为"估计"的身份区间求交集得到的区间；非空就显示"含估计日期"。卡片组件只读这个字段，不需要快照。

## 4. 入籍实际居住计算（规则 `CA_CITIZENSHIP_PRESENCE`，版本 0.1.0）

1. **窗口**：从签字日往前五个日历年（"五年前同一天"，2 月 29 日按 U1 的规则，待核实，Q1）到签字日前一天，首尾都计入；签字日当天不计入（T-11）。
2. **每日分类**（沿用 `normalizeDays` 的状态和 `qualifyingStatus`）：
   - 在加拿大且当天身份是 PR：**PR 池** +2 个半天；
   - 在加拿大且当天是临时居民或受保护人：**PR 之前池** +1 个半天；
   - 整天在外：不计；
   - 状态未知且有身份：按身份计入"未知"（PR 的未知日子可能带来 2 个半天，临时身份的未知日子可能带来 1 个半天）；
   - 没有身份：身份空档，不计也不算未知（第 3 节）。
   出入境当天算在加拿大，但前提是这一天持有有效身份（FR9.4）。
3. **排除期**：入籍排除期内的日子先从上面所有分类里去掉（不论已确认、未知还是整天在外），不再参与后面的任何计数；排除期不影响 PR 结果（AC2.8.1、AC2.8.2）。同一天只计一次。
4. **封顶**：PR 之前池（已确认部分）合计最多 730 个半天（365 天）。
5. **合计与最好情况**（单位：半天）：
   - 已确认 = PR 池 + min(PR 之前池, 730)；
   - 最好情况 = PR 池 + 2 × PR 未知日数 + min(PR 之前池 + PR 之前未知日数, 730)；
   - 目标 = 2,190 个半天（1,095 天）。
   数值检验：T1：PR 池 730 天 = 1,460 半天，PR 之前池 730 半天，封顶后 730，合计 2,190 = 1,095 天，已达标。T2：PR 之前池 1,000 半天封顶成 730，PR 池 729 天 = 1,458，合计 2,188 = 1,094 天，低于目标。T3：签字日当天不计入，第 1,095 个计入日如果落在签字日，窗口内合计 1,094 天，低于目标。
6. **输出**：`counts.confirmedDays` = 已确认半天数 ÷ 2（可以是 .5）；`counts.unknownDays` = 未知日子的天数；`counts.targetDays` = 1,095；另新增可选字段 `counts.citizenship`：`prHalfDays`、`preprHalfDays`（封顶后）、`preprRawHalfDays`（封顶前）、`bestCaseHalfDays`、`excludedDays`（排除期扣除的天数）。界面分开显示 PR 期间和 PR 之前两部分（FR9.3、AC4.4.1：730 + 365 = 1,095）。
7. **显示**（序号接上一条）：内部全是整数半天；界面把半天换算成天，整数不带小数，有半天时显示一位小数（例如 1,094.5）；换算和格式化用 `packages/domain` 里的 `formatHalfDays` 辅助函数，由 `packages/i18n` 按语言加千位分隔符。
7. **安全余量**（AC4.5.1、AC4.5.2）：设置里的 `citizenshipSafetyMarginDays`（默认 30，0 至 365 的整数）。结果下方显示"法定门槛 1,095 天；按你的安全余量（30 天），建议达到 1,125 天后再申请"；余量是 0 时显示"建议天数 1,095"。余量只影响这句建议，不影响状态。
8. **不评估的内容**：报税、语言、知识考试、公职人员条款等其他入籍条件；说明面板里一句话列出。

## 5. PR 居住义务的改动（规则 `CA_PR_RESIDENCY`，版本升到 0.2.0）

- 状态判断按第 3 节（取代 U1 的简化规则）。
- **"若例外成立"**（US4.6）：把这个人所有 PR 境外例外的区间合并、与计算窗口求交集，只取身份是 PR 的日子，再减去已经计入的日子（状态为"在加拿大"的日子），得到 `conditionalWithExceptions.creditedDays`；例外区间里的整天在外的日子和未知的日子都算可加的日子，同一天只加一次，所以与实际在加拿大的日子重叠的部分不重复计入（PRD T-13）。主结果天数不变；另起一行显示"若例外成立：{已确认 + creditedDays} 天"，并注明"需要自行核实，系统不判断例外是否成立"（AC4.6.1：600 + 200 = 800）。没有例外时不显示这一行；例外区间在窗口内没有可加的日子时也不显示；结果为 `needs-review`（卡片不显示任何天数）或 `cannot-calculate`、`not-applicable` 时不显示这一行，说明面板里仍列出例外区间和可加的天数。
- 低于目标时显示"这不代表已失去 PR 身份"和官方资料链接（AC4.3.1）；PR 卡到期日和居住义务结果在总览上分开显示（AC4.3.2、AC4.11.2）。

## 6. 缺失信息清单和"去补充"

`MissingInfo` 的每一项带 `section` 和（可选）日期区间。"去补充"跳转的位置：

| `section` | 跳到 |
|---|---|
| `status`（缺 PR 获批日期，`PR_START_DATE_MISSING`） | 人员详情 `#section-status` |
| `coverage`（未知日子，`COVERAGE_GAP`） | 人员详情 `#section-coverage` |
| `special`（复杂情况，`COMPLEX_CASE`） | 人员详情 `#section-special`（只提示，不要求补充） |
| `trips` | U4 不产生（`ONGOING_TRIP_UNRESOLVED` 保留给 U5、U7）；出行页的跳转目标先不实现 |

清单每一项用整句：缺失类型、日期区间（用 U2 的 `formatPeriod`）、"去补充"按钮。结果为 `needs-review` 时，卡片只显示"需要确认"标签（图标加文字）、清单和按钮，不显示任何天数（FR10.3）。结果为 `cannot-calculate` 时显示"暂时无法计算"和要补充的字段。

## 7. "这是怎么算的"面板（US4.9）

每张结果卡片都有"这是怎么算的"，展开后依次是：
1. 结果和天数：已确认天数、未知天数、目标天数；入籍分开写"PR 期间"和"PR 之前（封顶后）"；`needs-review` 时这里也显示天数，并标"未完成"（FR11.1）。
2. 窗口：计算日期、计算到、窗口起止。
3. 计入的区间、排除的区间（含原因：排除期、封顶、身份空档）、未知区间，每个都用 `formatPeriod`；区间很多时默认显示前 10 条，提供"显示全部"。
4. 规则：名称、版本、官方来源链接、核对日期、边界状态（`pending` 时写"边界规则待核实"，Q1）。规则定义内置在应用中，离线可看（FR11.2、AC4.9.2）。
5. 假设：`BOUNDARY_RULE_PENDING`、`FUTURE_UNKNOWN`、首五年的"今后一直在加拿大"等，每条一句话。
6. 估计的区间（Q3）和不评估的内容。
7. 结果和说明里不出现"合格"或"不合格"这类笼统结论（AC4.9.3）。检查范围限定在 U4 新增的文案命名空间（`result.*`、`explanation.*`、`reminders.*`，以及设置里与入籍余量和提醒范围相关的键）：中文文案里不得含"合格"二字，英文文案里不得含 `eligible`、`qualified`、`not eligible`（不分大小写）；描述性的写法用"有效身份""计入的天数"。U2 里已有的"合格天数"一类词（例如 `zh-Hans.json` 的 U1 和 U2 字符串）不在检查范围，但在 U4 里顺手改成"计入的天数"，改了就并入检查范围。

## 8. 证件到期提醒（US4.11，Q5 选 B）

- 设置里新增"证件到期提醒范围"：90、180、365 天三档，默认 180（`documentReminderDays`）。
- 总览有一个独立的"证件"区域（在结果卡片之外）：列出所有未归档的人的证件，按到期日升序。分成"已到期"（到期日早于计算日期用的"今天"，不是计算日期；证件提醒永远按真实今天算）和"即将到期"（今天起到提醒范围内到期）；每项显示人员昵称、类型、昵称（如有）、到期日和剩余天数（已到期显示"已到期 N 天"），图标加文字。
- 没有需要提醒的证件时，这个区域不显示（不是空表）。
- PR 卡的到期只在证件区域显示，不进入居住义务结果卡片，两者之间也不互相影响（AC4.3.2、AC4.11.2；PRD T-18）。

## 9. 设置页的改动

- "入籍安全余量"：0 至 365 的整数输入，默认 30，保存前校验，错误提示在字段下方；说明文字写明"只影响建议天数，不改变法定门槛"。
- "证件到期提醒范围"：三档单选。
- 两项都通过 `SettingsRepository.update` 保存。`LocalSettings` 的 zod 结构改动：`citizenshipSafetyMarginDays` 加上 `.max(365)`（目前只有 `.min(0)`）；新增可选字段 `documentReminderDays`（`z.union` 取值 90、180、365）。仓储的 `get()` 在读出时把缺省的 `documentReminderDays` 补成 180（并对 `citizenshipSafetyMarginDays` 保持原有的默认 30）；`update()` 写入前用同一套结构校验，超出范围返回 `VALIDATION_FAILED`。`settings` 表没有按这些字段建索引，不需要升级数据格式，`schemaVersion` 不变；旧数据读出时没有 `documentReminderDays` 就用默认值。

## 10. 契约和接口的改动

| 项 | 内容 |
|---|---|
| `evaluateCitizenshipResidency(input)` | 新增，`packages/domain`；契约 C2 里这个函数写作 `evaluateCitizenshipPresence`，U4 改名为 `evaluateCitizenshipResidency`（与 `evaluatePrResidency` 对称），并在契约文档写回这个改名；ESLint 的导入限制用这个名字，并带一条测试断言契约和代码里的名字一致；签名同 `evaluatePrResidency`；不抛异常，输入无效返回 `VALIDATION_FAILED`；`options.citizenshipSafetyMarginDays` 只用于结果里的建议天数 |
| `evaluatePrResidency` | 状态判断按第 3 节；`conditionalWithExceptions` 按第 5 节；规则版本 0.2.0 |
| `EvaluationInput` | 新增可选 `knownThrough`（第 2 节）；`ruleVersion` 的校验改为按规则 id 分别比较（PR 0.2.0、入籍 0.1.0），不再用一个全局版本 |
| `EvaluationCounts` | 新增可选 `citizenship`：`prHalfDays`、`preprHalfDays`、`preprRawHalfDays`、`bestCaseHalfDays`、`excludedDays`（第 4 节）；PR 的 `counts` 不变 |
| `listRuleDefinitions` | 返回两条规则的定义：版本、来源链接、核对日期、`boundaryStatus`。入籍规则的来源链接取自 PRD 第 15 节已列出的 S4（入籍资格页）、S5（IRCC 计算器 FAQ）、S6（CIT 0407），核对日期是代码生成当天，`boundaryStatus: 'pending'`；`sourceRefs()` 按规则 id 取对应的定义，不再固定取第一条 |
| `AssumptionCode` | 新增 `FUTURE_UNKNOWN` |
| `MissingInfoCode` | 沿用；`COMPLEX_CASE` 只出现在入籍结果中；`STATUS_GAP`、`ONGOING_TRIP_UNRESOLVED` 在 U4 不产生 |
| `isManualReview(evaluation)` | 新增辅助函数（第 3 节第 3 步）；入籍的"类别为其他的排除期"只要与窗口相交就触发 |
| `EvaluationExplanation` | 新增可选 `estimatedRanges`（第 3 节"可信度"） |
| 结果里的建议天数 | 结果对象不带建议天数；界面用 `counts.targetDays` 加设置里的安全余量自己算（`options.citizenshipSafetyMarginDays` 只用于校验输入，不影响结果），说明面板里也写这两个数 |
| 旧的版本号测试 | `engine.test.ts`、`result-card.test.tsx` 等写死 `0.1.0` 的测试，随 PR 规则升到 0.2.0 一起更新，列入 `code-summary.md` |
| 旧的安全余量 | 读出时大于 365 的旧值按 365 处理（不报错），保存时按 0 至 365 校验 |
| `LocalSettings` | 新增可选 `documentReminderDays`，`citizenshipSafetyMarginDays` 加 `.max(365)`；读出前先规范化（不是数字或不是整数按 30，小于 0 按 0，大于 365 按 365；提醒范围缺省或不合法按 180），写入严格校验（NFR2.13） |
| `HouseholdFactsRepository.listDocumentsForProfiles(profileIds)` | 新增只读方法：用 `documents` 表的 `profileId` 索引批量取证件，供总览的证件区域使用 |
| 计算缓存 | 键为"人员 id、评估日、规则 id、规则版本、`knownThrough`"；改变其中任何一项都重新计算；安全余量不在键里（它只影响界面上的建议天数）；跨日处理见第 2 节 |
| `rules-verification.md`（Q1，A） | 新增在 `docs/rules/rules-verification.md`：逐条列出待对照官方资料的边界规则、对应的测试编号、核对结果一栏留空 |

契约文档要写回：`FUTURE_UNKNOWN`、`documentReminderDays`、规则版本变化和 U1 简化规则的取代。

## 11. 规则摘要

| 编号 | 规则 | 来源 |
|---|---|---|
| R1 | 计算日期默认今天，可选将来（最远 5 年后），将来的日子按未知 | Q2、FR10 |
| R2 | 已确认 ≥ 目标则达标（有未知时标"含未确认日期"）；否则最好情况 ≥ 目标则需要确认；否则低于目标 | FR10.2 |
| R3 | 入籍：PR 每天 2 个半天，PR 之前 1 个半天并封顶 730 个半天，排除期先扣除，签字日不计入 | FR9 |
| R4 | 入籍复杂情况只有一种触发：类别为"其他"的排除期，标"需要人工确认" | Q4 |
| R5 | "估计"的区间照常计算，只加"含估计日期"标注 | Q3 |
| R6 | 边界规则沿用 U1 的保守口径，全部标"边界规则待核实"，另有核实清单 | Q1 |
| R7 | "若例外成立"另起一行显示，主结果不变 | FR8.4 |
| R8 | 证件提醒默认 180 天，可选 90、180、365，和居住义务分开显示 | Q5 |
| R9 | `needs-review` 时卡片不显示天数，说明面板显示并标"未完成" | FR10.3、FR11.1 |
| R10 | 结果和文案里没有"合格 / 不合格"和 `isEligible` 之类的字段 | FR10.5 |

## 12. 黄金和关键测试场景

只用虚构人物，日期写死，不依赖系统日期。

| 编号 | 场景 | 期望 | 来源 |
|---|---|---|---|
| T1 | 入籍：PR 期间在加拿大 730 天，PR 之前合格临时身份 730 天 | 730 + 365 = 1,095，`met`，PR 期间和 PR 之前分开显示 | AC4.4.1、PRD T-09 |
| T2 | 入籍：PR 之前 1,000 天，PR 期间 729 天 | PR 之前封顶 365，合计 1,094，`below-target` | AC4.4.2、PRD T-10 |
| T3 | 签字日恰好是第 1,095 个计入日 | 签字日不计入，`below-target` | AC4.4.3、PRD T-11 |
| T4 | 入籍：有类别为"其他"的排除期 | `needs-review`，只有 `COMPLEX_CASE`，不给结论 | AC4.4.4、Q4 |
| T5 | 入籍：一段 40 天的排除期落在 PR 期间 | 入籍天数扣除 40，PR 结果不变 | AC2.8.1、AC2.8.2 |
| T6 | 安全余量默认 30，改为 0 | 建议天数 1,125 变成 1,095，法定门槛不变，状态不变 | AC4.5.1、AC4.5.2 |
| T7 | 例外：主结果 600，一段例外 200 天 | 主结果 600，另一行"若例外成立：800 天" | AC4.6.1、PRD T-13 |
| T8 | 例外与实际在加拿大的日子重叠 | 重叠的日子不重复计入，`creditedDays` 只含未计入的 | PRD T-13 |
| T9 | 已确认 700 天、未知 60 天、目标 730 | `needs-review`，卡片不显示天数，清单列出未知区间 | AC4.7.1、PRD T-12 |
| T10 | 已确认 900 天、未知 60 天、目标 730 | `met-with-unconfirmed`，显示天数和未知天数 | AC4.8.1 |
| T11 | 已确认 600 天、未知 60 天、目标 730 | 最好情况 660 < 730，`below-target` | FR10.2 |
| T12 | "去补充"按钮 | 跳到对应分组（status、coverage、trips、special） | AC4.7.2 |
| T13 | 缺少 PR 获批日期 | `cannot-calculate`，列出要补充的字段 | AC4.7.3 |
| T14 | 展开"这是怎么算的" | 区间、规则名称和版本、来源、核对日期、计算日期、假设都在；断网也能显示 | AC4.9.1、AC4.9.2 |
| T15 | U4 的文案命名空间（第 7 节第 7 点）和结果对象 | 中文不含"合格"，英文不含 `eligible`、`qualified`；结果对象没有 `isEligible` 之类的字段 | AC4.9.3 |
| T16 | 入籍：30 天身份空档、重叠身份、排除期跨出窗口边界 | 空档不计入也不算未知，状态不变，说明面板里列为"身份空档"；排除期按窗口裁剪；重叠身份在保存时已被拒绝 | PRD T-19 |
| T17 | 五年前同一天遇到 2 月 29 日 | 按 U1 的保守口径，说明里标"边界规则待核实" | PRD T-20、Q1 |
| T18 | PR 卡已到期但居住天数达标 | 总览证件区域显示"已到期"，居住义务卡片显示"已达标"，两者分开 | AC4.3.2、PRD T-18 |
| T19 | PR 结果低于目标 | 显示"这不代表已失去 PR 身份"和官方资料链接 | AC4.3.1 |
| T20 | 一张即将到期的 PR 卡（提醒范围内） | 总览显示该证件和剩余天数 | AC4.11.1 |
| T21 | 一本已到期的护照 | 总览显示"已到期"，与 PR 结果分开 | AC4.11.2 |
| T22 | 提醒范围改为 90、365 | 总览区域按新范围变化；设置保存后重新打开仍在 | Q5 |
| T23 | 计算日期选将来的日期 | 今天之后的日子为未知，结果变为"需要确认"或"含未确认日期"，提示文字出现 | Q2 |
| T24 | "估计"的身份区间被用到 | 结果卡片多一行"含估计日期"，状态不变 | Q3 |
| T25 | 受保护人身份区间 | 按普通的合格临时身份计半天，不触发人工确认 | Q4 |
| T26 | 内部半天 | 1,094.5 天这样的结果显示一位小数，整数不带小数 | 第 4 节 |
| T27 | U1 的黄金测试 G1 至 G19 | G11、G16、G17 不变；G14、G15 在新规则下预期仍是 `needs-review`；凡是"有未知日子但已确认已达标"的场景，期望值改为 `met-with-unconfirmed`；代码生成时运行并逐条列出改变的 G 编号，写进 `code-summary.md` | 第 3 节 |
| T28 | 将来的计算日期，调用方传 `knownThrough = 今天前一天` | 开放结束日期的覆盖区间和进行中的出行在 `knownThrough` 之后被裁剪为未知；没有传 `knownThrough` 时行为与 U1 完全相同 | 第 2 节 |
| T29 | 过了本地午夜、窗口重新获得焦点 | `CalculationProvider` 重新读取今天，缓存按新的 `knownThrough` 重新计算 | 第 2 节 |
| T30 | PR 首五年：已确认 500、未知 100、剩余 150 | `needs-review`；已确认 500、未知 0、剩余 150 是 `first-five-years-at-risk`；已确认 600、剩余 150 是 `first-five-years-achievable` | 第 3 节第 5 步 |
| T31 | 入籍 `isManualReview`：有类别为"其他"的排除期；同时有未知日子 | `needs-review`，`missingInfo` 只有 `COMPLEX_CASE`；`isManualReview` 为真；`counts` 仍有值，卡片隐藏、说明面板显示并标"未完成" | 第 3 节第 3 步 |
| T32 | 安全余量输入 -1、366、1.5 | 保存被拒绝，字段下方显示原因；设置读出时缺省 `documentReminderDays` 为 180 | 第 9 节 |

## Sources

- Workflow-selected scope: mvp
- [desc] 本地、无后端、双语的加拿大 PR 居住义务和入籍实际居住追踪
- `inception/units-generation/unit-of-work.md`（U4）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：US4.3 至 US4.9、US4.11 及其验收标准
- `inception/requirements-analysis/requirements.md`：FR8.4 至 FR8.7、FR9、FR10、FR11、FR14.2
- `docs/requirements/resiva-prd-v1.0.md`：T-09 至 T-13、T-18、T-19、T-20
- [Q1] 边界规则沿用 U1 的保守口径，另写核实清单；[Q2] 计算日期可选将来，将来的日子按未知；[Q3] "估计"不影响计算，只加标注；[Q4] 只有类别为"其他"的排除期触发人工确认；[Q5] 证件提醒默认 180 天，设置里可选 90、180、365

## Assumptions & Open Questions

None.
