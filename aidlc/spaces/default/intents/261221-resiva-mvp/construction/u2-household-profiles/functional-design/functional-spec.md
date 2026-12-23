# U2 u2-household-profiles — 功能规格（Functional Spec）

依据：
- `inception/units-generation/unit-of-work.md`（U2 的负责范围）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：本单元实现 US2.2、US2.3、US2.4、US2.7、US2.8、US2.9
- `inception/requirements-analysis/requirements.md`：FR2.2、FR2.3、FR3.1、FR3.2、FR3.3、FR8.4、FR9.5、FR14.1
- `inception/domain-design/components.md`（HouseholdFacts 的 StatusPeriod、RuleException、ExclusionPeriod、DocumentMetadata、PersonProfile.archived）
- `inception/contract-design/contract-summary.md`（C1、C3）
- `inception/refined-mockups/mockups.md` 4.1、4.2
- U1 已建成的代码（人员表单、覆盖区间、PR 计算、存储接口）
- 本阶段 `functional-design-questions.md` Q1 至 Q5

U2 是 `ui` 类型的单元，本阶段只产出本文件、`frontend-components.md` 和 `traceability.json`。

## 1. 范围

U2 把"人员详情"做完整：归档、永久删除、完整的身份时间线、PR 境外例外、入籍排除期和证件。

不在 U2 的内容：例外的"若例外成立"估算、排除期的扣除、可信度对结果的影响、证件到期提醒（都在 U4）；共享出行（U3）；删除人员时清理计划参与记录（U5 在同一个事务里补上，契约 C4）；备份（U6）。

## 2. 实体和取值

字段按 `components.md`；下面只写 U2 用到的取值和规则。

| 实体 | 字段 | 取值和规则 | 来源 |
|---|---|---|---|
| PersonProfile | archived | 是 / 否，默认否 | FR2.2 |
| StatusPeriod | statusType | `permanent-resident`（PR）、`temporary-visitor`（访问）、`temporary-student`（学习）、`temporary-worker`（工作）、`protected-person`（受保护人） | FR3.1、契约 C1 |
| StatusPeriod | country | 固定为加拿大（第一版只支持加拿大规则） | FR2.1 |
| StatusPeriod | startDate / endDate | 开始日期必填；结束日期可以留空，表示"至今"；首尾都计入 | FR3.1 |
| StatusPeriod | certainty | `confirmed`（已确认，默认）、`estimated`（估计） | Q5 |
| StatusPeriod | notes | 选填，最多 500 个字符 | — |
| RuleException | ruleId | 固定为 `CA_PR_RESIDENCY` | FR8.4、components.md |
| RuleException | category | `accompanying-citizen`（陪同加拿大公民配偶或父母）、`full-time-canadian-business`（为加拿大企业在境外全职工作）、`accompanying-pr-employee`（陪同从事上述工作的 PR） | FR8.4、契约 C1 |
| RuleException | startDate / endDate | 开始日期必填，不晚于今天；结束日期可以留空，表示"仍在持续"（计算时到评估日为止），也可以填将来的已知结束日期；结束日期不早于开始日期 | AC2.7.2、审阅 R-01 |
| RuleException | reviewState | 固定为 `unverified`（系统不判断例外是否成立，FR8.4） | FR8.4 |
| RuleException | evidenceNote | 选填，最多 500 个字符 | AC2.7.1 |
| ExclusionPeriod | ruleId | 固定为 `CA_CITIZENSHIP_PRESENCE` | FR9.5 |
| ExclusionPeriod | exclusionType | `incarceration`（服刑）、`parole`（假释）、`probation`（缓刑）、`other`（其他） | FR9.5、契约 C1 |
| ExclusionPeriod | startDate / endDate | 同 RuleException：结束日期可以留空（仍在持续）或填将来的已知结束日期，例如"缓刑到 2027-06-30"；U5 规划未来日期时按这个结束日期扣除，不会多算 | FR9.5、审阅 R-01 |
| ExclusionPeriod | reviewState | 固定为 `unverified` | — |
| DocumentMetadata | documentType | `pr-card`（PR 卡）、`passport`（护照）、`other`（其他） | FR14.1 |
| DocumentMetadata | expiryDate | 必填 | AC2.9.1 |
| DocumentMetadata | nickname | 选填，最多 40 个字符，例如"Mom 的中国护照" | FR14.1 |

没有证件号、真实姓名或照片字段（FR2.1、FR14.1）。所有实体和字段都来自 `components.md`，U1 的契约结构中已经定义；U2 不新增实体或字段。但 U1 的本地数据库只建了 U1 用到的表，RuleException、ExclusionPeriod、DocumentMetadata 三个实体的存储表要在 U2 建立（见第 5 节）。

## 3. 校验规则

| 编号 | 对象 | 规则 | 违反时 | 来源 |
|---|---|---|---|---|
| V1 | 身份区间 | 结束日期留空，或不早于开始日期 | 拒绝，`VALIDATION_FAILED`，`END_BEFORE_START`，"结束日期不能早于开始日期" | AC2.4.3 |
| V2 | 身份区间 | 同一个人的任意两段身份区间不能重叠（不论类型）。区间首尾都计入；留空的结束日期视为无限远。两段只有在一段的结束日期早于另一段的开始日期时才不重叠，所以新身份最早从上一段结束的次日开始 | 拒绝，`STATUS_OVERLAP`，`conflictingId` 指向冲突的那一段，提示"与 PR，2021-03-01 起，至今 重叠" | AC2.4.2、FR3.1 |
| V3 | 身份区间 | 开始日期和结束日期都不晚于今天；结束日期留空不受此限 | 拒绝，"不能是将来的日期" | U1 functional-spec 第 6 节 |
| V4 | PR 境外例外 | 类别和开始日期必填；开始日期不晚于今天；结束日期留空或不早于开始日期（可以是将来的日期） | 拒绝，`VALIDATION_FAILED`；细分代码 `REQUIRED`（指出字段）、`FUTURE_DATE`（开始日期）、`END_BEFORE_START`（结束日期） | AC2.7.2 |
| V5 | PR 境外例外 | 同一个人的两段例外不能重叠（规则同 V2，留空的结束日期视为无限远） | 拒绝，`SPECIAL_OVERLAP`，`conflictingId` 指向冲突的一段，提示"与 {类别}，{起止} 重叠" | Q2 |
| V6 | 入籍排除期 | 同 V4 | 同 V4 | FR9.5 |
| V7 | 入籍排除期 | 同一个人的两段排除期不能重叠（规则同 V5） | 同 V5 | Q2 |
| V8 | 证件 | 类型和到期日必填；到期日可以是将来的日期；昵称最多 40 个字符 | 拒绝，`VALIDATION_FAILED`；细分代码 `REQUIRED`、`TOO_LONG` | AC2.9.1 |
| V9 | 编辑 | 编辑一段已有区间时，重叠检查不和它自己比较 | — | 本设计 |
| V10 | 出行参与人 | 新建出行或给出行加参与人时，参与人不能是已归档的人；已有出行里的归档参与人保留，也可以编辑或删除他的这条参与记录 | 拒绝，`PERSON_ARCHIVED`，指出是哪个人 | Q3、审阅 R-03 |

"今天"：存储接口不读系统时间。`apps/web` 在创建仓储时传入一个 `today()` 函数（与 U1 的"今天"来源相同：设备当地日期），V3、V4、V6 用它判断"不晚于今天"；测试中传入固定日期。

细分代码和 `conflictingId` 放在 `DomainError.issues` 中（契约第 3 节）。`SPECIAL_OVERLAP`、`PERSON_ARCHIVED` 是对契约 C1 错误代码的新增值，`FUTURE_DATE`、`TOO_LONG` 是新增细分代码，都属于契约允许的新增改动（contract-summary 第 5 节）。这些新增会在 U2 的代码总结里列出，契约文档在 U6 统一更新备份格式时一并补写。

已归档的人自己的档案、身份、覆盖、特殊情况、证件和已有出行都可以照常编辑；归档只影响"列出谁"和"谁能参加新出行"。

例外和排除期之间、它们与身份区间之间不检查重叠：它们是不同性质的事实。

所有校验都在存储接口里执行，界面上的提示只是提前告知（契约 C1）。

## 4. 工作流程

### WF1 人员列表和归档（US2.2）

1. 家庭区域的人员列表每行显示：颜色圆点和昵称、最早的 PR 区间开始日期（没有则显示"未填 PR 日期"）、"记录覆盖：完整 / 有空缺"（有空缺指从开始记录日期到昨天之间有不在任何有效覆盖区间里的日子）。
2. 列表默认只显示未归档的人。有归档的人时（N 大于 0），底部显示开关"显示已归档（N）"；N 为 0 时不显示开关。打开后归档的人出现，名字旁标"已归档"（AC2.2.2）。所有人都已归档时，列表显示"所有人都已归档"和"显示已归档"开关。
3. 在人员详情的"管理"分组点"归档"：确认框说明"归档后他的记录全部保留，可以随时恢复"，确认后 `setArchived(id, true)`。已归档的人在"管理"分组显示"恢复"，点后 `setArchived(id, false)`。
4. 归档的人（Q3）：
   - 人员列表和人员切换器默认不显示（AC2.2.1）；
   - 他的出行记录保留不变，在出行列表中仍显示他的名字并标"已归档"；
   - 如果总览当前查看的人被归档，总览自动切到第一个未归档的人（按昵称排序）；一个人都没有时显示"先添加一位家庭成员"，所有人都已归档时显示"所有人都已归档"和"去家庭页面"按钮；
   - 不能被选为新出行的参与人：界面上 U1 的单人出行表单只能为当前人员录入，U3 的同行人员选择器只列未归档的人；存储接口另外用 V10 拒绝，这样 U5 的计划转实际和 U7 的 CSV 导入也不能绕过。
5. 归档和恢复都发出 `DataChanged`（kind `person`），结果按需重新计算。

### WF2 永久删除（US2.3）

1. 在"管理"分组点"永久删除"（危险样式按钮）。
2. 先调用只读的 `previewDeletePerson(id)`（预览失败时确认框显示"无法统计要删除的数据"，"永久删除"按钮禁用，只能取消），在确认框里列出将删除的数量（AC2.3.1）：身份区间 N 段、记录覆盖区间 N 段、PR 境外例外 N 段、入籍排除期 N 段、证件 N 个、出行参与记录 N 条，以及"其中 M 次出行只有他一人，会被整条删除"。
3. 确认框写明："删除后无法恢复，建议先备份。"（备份功能在 U6 加入前，这句话照常显示。）不需要输入昵称（Q4）。按钮："取消"（默认焦点）和"永久删除"。
4. 点"取消"：关闭确认框，任何数据都不变（AC2.3.3）。
5. 点"永久删除"：调用 `deletePerson(id)`。在一个事务里删除：这个人的档案、全部身份区间、覆盖区间、例外、排除期、证件、他在所有出行中的参与记录；删除后没有参与人的出行整条删除。其他人的参与记录不变（AC2.3.2、FR2.3）。
6. 成功后发出 `DataChanged`（kind `person`，profileIds 为被删除的人和同一出行中的其他人，以便他们的结果按需刷新，实际结果不变），返回家庭列表，显示"已删除 某某"。总览按 WF1 第 4 步的规则切换人员。
7. 失败：整笔不生效，显示"删除失败，数据没有改动"。

### WF3 身份时间线（US2.4）

1. 人员详情的"身份时间线"分组按开始日期升序列出全部身份区间，每段一行，例如"PR，2021-03-01 起，至今"、"工作签证，2018-06-01 至 2021-02-28"（AC2.4.1）。可信度为"估计"的区间旁显示图标加文字"估计"（Q5）。
2. 相邻两段之间如果有空档，用虚线行标出"2021-01-01 至 2021-02-28 无身份记录（不计入任何合格天数）"（FR3.2）。
3. "添加身份"打开表单：身份类型、开始日期、结束日期（可留空，显示"至今"）、可信度（默认"已确认"）、备注。每行有"编辑"和"删除"。
4. 保存时执行 V1 至 V3、V9；成功后发出 `DataChanged`（kind `status`），结果立即重新计算（AC2.4.1、FR3.3）。删除前确认。
5. 编辑页不再有单独的"PR 获批日期"字段（Q1）：PR 区间和其他身份区间一样在这里维护。引导第 3 步的"PR 获批日期"选填项保留，它只是建立第一段 PR 区间的快捷方式。
6. U1 的 PR 计算已经按"身份为 PR 的日子"计算，支持多段 PR 区间；U2 不改计算。

### WF4 特殊情况（US2.7、US2.8）

1. "特殊情况"分组下有两个子列表："PR 境外例外"和"入籍排除期"，各自有"添加"按钮。
2. PR 境外例外表单：类别（三选一）、开始日期、结束日期（可留空，显示"仍在持续"；也可以填将来的日期）、证据备注（选填）。表单顶部说明"系统不判断例外是否成立，只用于估算'若例外成立'的天数（在结果说明中显示）"。保存执行 V4、V5、V9（AC2.7.1、AC2.7.2）。
3. 入籍排除期表单：类别（四选一）、开始日期、结束日期、备注。表单顶部说明"这段时间会从入籍天数中扣除，不影响 PR 居住义务"。保存执行 V6、V7、V9。
4. 每行显示类别、起止日期和"未核实"标记；有"编辑"和"删除"（删除前确认）。
5. 成功后发出 `DataChanged`（kind `special`）。U2 里 PR 结果不受例外或排除期影响（AC2.8.2：排除期不影响 PR；例外只在 U4 作为有条件估算单独显示）。AC2.8.1 的扣除由 U4 的入籍计算实现。

### WF5 证件（US2.9）

1. "证件"分组列出这个人的证件：类型、昵称（如有）、到期日。到期日早于今天的显示图标加文字"已到期"。
2. "添加证件"表单：类型、到期日、昵称（选填）。只填类型和到期日即可保存（AC2.9.1）。保存执行 V8。
3. 每行有"编辑"和"删除"（删除前确认）。成功后发出 `DataChanged`（kind `document`）。
4. 总览上的证件到期提醒在 U4。

### WF6 人员详情页结构

1. 人员详情（编辑人员页）分六个可以折叠的分组：档案、身份时间线、记录覆盖、特殊情况、证件、管理（mockups 4.2）。默认全部展开。
2. "档案"分组：昵称、基本国家、开始记录日期、出生日期（选填）、显示颜色（选填，从 8 种对比度合格的颜色中选）、国籍（选填）、备注（选填）。U1 已建的覆盖区间分组原样保留。
3. 每个分组的保存相互独立，一个分组保存失败不影响其他分组已保存的内容。
4. 新建人员时只显示"档案"和"记录覆盖"两个分组（与 U1 相同）；保存后进入完整的人员详情。

## 5. 存储接口（契约 C1）

U2 用到并实现契约 C1 中的以下方法：

| 方法 | 用途 | 事务和通知 |
|---|---|---|
| `setArchived(id, archived)` | 归档、恢复 | 一个事务；`DataChanged`（person） |
| `previewDeletePerson(id)` | 只读，返回各类数量，供确认框显示 | 不写入、不发通知 |
| `deletePerson(id)` | 永久删除 | 一个事务覆盖全部相关表；`DataChanged`（person） |
| `saveStatusPeriod(input)` / `deleteStatusPeriod(id)` | 身份时间线（U1 只支持 PR，U2 放开全部类型和可信度） | 一个事务；`DataChanged`（status） |
| `saveRuleException(input)` | PR 境外例外 | 一个事务；`DataChanged`（special） |
| `saveExclusionPeriod(input)` | 入籍排除期 | 一个事务；`DataChanged`（special） |
| `saveDocument(input)` | 证件 | 一个事务；`DataChanged`（document） |
| `deleteSpecialRecord(kind, id)` | 删除例外、排除期或证件 | 一个事务；`DataChanged`（special 或 document） |
| `listPeople({ includeArchived })` | 人员列表、切换器 | 只读 |
| `getPersonSnapshot(id)` | 计算输入；U2 起包含全部身份区间、例外、排除期和证件 | 只读 |

`previewDeletePerson` 是对契约 C1 的新增只读方法，属于契约允许的新增改动。`DeletePersonSummary` 的字段：`statusPeriods`、`coveragePeriods`、`ruleExceptions`、`exclusionPeriods`、`documents`、`participations`、`tripsRemoved`，都是整数。

**本地数据格式升级。** U1 的数据库（版本 1）只有 households、people、statusPeriods、coveragePeriods、trips、tripParticipations、settings 七张表。U2 新建 `ruleExceptions`、`exclusionPeriods`、`documents` 三张表，每张都有 `profileId` 索引（按人员查询和删除人员时要用）。因此本地数据格式版本从 1 升到 2：在 U1 建好的 `migrations` 框架里加一个版本 2 的步骤，只新建这三张表和索引，不改任何已有数据；升级失败时整体回滚（U1 performance-design 6）。Household 和 LocalSettings 的 `schemaVersion` 随之写为 2。

**与备份格式版本的关系。** 契约 C7 规定本地数据和备份文件使用同一个格式版本号。备份功能在 U6 才建，在那之前没有任何备份文件存在，所以不会有版本 1 的备份需要兼容。U6 建立备份时，备份的 `schemaVersion` 取当时的本地数据版本（至少为 2），并在契约 C7 中把"第一版为 1"改为"第一版与当时的本地数据版本相同"。

**给 U4 的跳转锚点。** 人员详情的六个分组各有固定的 id：`section-profile`、`section-status`、`section-coverage`、`section-special`、`section-documents`、`section-manage`，路由支持 `/family/{personId}#section-status` 这样的地址。U4 的"去补充"按钮用它们跳到对应分组（mockups 4.2 最后一条）。

**人员列表上的"需要确认的数量"。** mockups 4.1 中的这一列依赖 U4 的完整"需要确认"判断，U2 不显示这一列，由 U4 加上。

## 6. 规则摘要

| 编号 | 规则 | 来源 |
|---|---|---|
| R1 | 身份区间不能重叠，不论类型；首尾都计入 | FR3.1、V2 |
| R2 | 身份区间之间的空档不计入任何合格天数，界面上标出 | FR3.2 |
| R3 | 同一个人的例外之间、排除期之间都不能重叠 | Q2 |
| R4 | 归档只隐藏，不删除任何记录；归档的人不能参加新出行 | FR2.2、Q3 |
| R5 | 永久删除前列出数量并提示备份，取消时不改任何数据 | FR2.3、Q4 |
| R6 | 删除一个人不影响其他人的参与记录；没有参与人的出行一并删除 | FR2.3 |
| R7 | 可信度只录入和显示，U2 不影响计算 | Q5 |
| R8 | 证件只存类型、到期日和昵称 | FR14.1 |

## 7. 黄金和关键测试场景

只用虚构人物，日期写死。

| # | 场景 | 期望 | 来源 |
|---|---|---|---|
| T1 | 已有 PR 2021-03-01 起，再录入工作签证 2020-01-01 至 2021-03-01 | 拒绝，`STATUS_OVERLAP`（3 月 1 日重叠） | AC2.4.2、V2 |
| T2 | 同上，但工作签证到 2021-02-28 | 可以保存 | V2 |
| T3 | 身份区间结束日期早于开始日期 | 拒绝，`END_BEFORE_START` | AC2.4.3 |
| T4 | 录入 PR 2021-03-01 起、结束留空 | 列表显示"PR，2021-03-01 起，至今"，PR 结果重新计算 | AC2.4.1 |
| T5 | 工作签证 2018-01-01 至 2019-12-31，PR 2020-01-31 起，覆盖从 2018-01-01 起，计算到 2025-12-31 | PR 结果与只有 PR 区间时相同；2020-01-01 至 2020-01-30 标为"无身份记录" | AC2.5.1、R2 |
| T6 | 录入一段 40 天的排除期 | PR 结果不变 | AC2.8.2 |
| T7 | 两段 PR 境外例外 2022-01-01 至 2022-06-30 和 2022-06-30 至 2022-12-31 | 第二段被拒绝，`SPECIAL_OVERLAP` | Q2 |
| T8 | 只填证件类型和到期日 | 可以保存 | AC2.9.1 |
| T9 | 归档 Dad | 人员列表和切换器默认没有 Dad；打开"显示已归档"后出现 | AC2.2.1、AC2.2.2 |
| T10 | Mom、Dad、Me 共享一次出行（测试数据直接写入），删除 Dad | Mom 和 Me 的参与记录和结果不变，出行保留 | AC2.3.2 |
| T11 | 只有 Dad 一人的出行，删除 Dad | 这次出行整条删除 | R6 |
| T12 | 在删除确认框点"取消" | 所有表的数据都不变 | AC2.3.3 |
| T13 | 删除确认框 | 显示各类数量和"建议先备份" | AC2.3.1 |
| T14 | 删除事务中途失败 | 所有数据不变，不发通知 | FR2.3、契约 C1 |
| T15 | PR 境外例外结束日期早于开始日期；开始日期是将来 | 分别拒绝，`END_BEFORE_START`、`FUTURE_DATE` | AC2.7.2、V4 |
| T16 | 入籍排除期 2025-01-01 起、结束留空；另一段 2026-01-01 至 2026-02-01 | 第二段被拒绝，`SPECIAL_OVERLAP`（第一段仍在持续） | V7、审阅 R-01 |
| T17 | 入籍排除期结束日期 2027-06-30（将来） | 可以保存 | 审阅 R-01 |
| T18 | 身份区间开始日期是将来 | 拒绝，`FUTURE_DATE` | V3 |
| T19 | 证件缺到期日；昵称 41 个字符 | 分别拒绝，`REQUIRED`、`TOO_LONG` | V8 |
| T20 | 直接调用存储接口为已归档的 Dad 新建出行 | 拒绝，`PERSON_ARCHIVED` | V10 |
| T21 | 编辑已归档的 Dad 的一段已有出行 | 可以保存 | V10 |
| T22 | 版本 1 的数据库升级到版本 2 | 已有人员、身份、覆盖、出行和设置全部保留；三张新表存在 | 第 5 节 |

## Sources

- Workflow-selected scope: mvp
- `inception/units-generation/unit-of-work.md`、`unit-of-work-story-map.md`
- `inception/user-stories/stories.md`
- `inception/requirements-analysis/requirements.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`
- `inception/refined-mockups/mockups.md`
- [Q1] 编辑页去掉 PR 获批日期字段，改用身份时间线；[Q2] 例外之间、排除期之间不能重叠；[Q3] 归档的人的显示规则；[Q4] 删除确认不需要输入昵称；[Q5] 可信度两个取值，只录入和显示

## Assumptions & Open Questions

None.
