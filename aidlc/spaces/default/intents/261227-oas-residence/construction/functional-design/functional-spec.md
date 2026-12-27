# 功能规格：OAS 居住年限参考统计

来源：`requirements.md`（FR1–FR6、NFR1–NFR7）、`components.md`、`decisions.md`、`entities.md`、`rules.md`、`functional-design-questions.md`。本计划没有用户故事，也没有工作单元划分；本文件覆盖整个改动。

本文件是流程和状态的依据；实体形状以 `entities.md` 的 YAML 为准，判定逻辑以 `rules.md` 的 YAML 为准。

## 1. 流程

### W1 计算一个人的 OAS 结果（OasResidenceEvaluator）

输入：人员快照（资料、实际出行参与、记录覆盖区间）、评估日期、knownThrough。不读系统日期（NFR7）。

1. 算截止日 cutoffDate = min(evaluationDate, knownThrough)（BR2.3）。
2. 没有出生日期：返回 state = missing-birth-date，结束（BR2.4）。
3. 算 18 岁生日（BR2.1）。它晚于截止日：返回 state = under-eighteen 和 18 岁生日，结束（BR2.4）。
4. 列出生日年 k = 1, 2, …，直到某年的开始日晚于截止日（BR2.2）。结束日晚于截止日的那一年是当前生日年，outcome = in-progress（BR2.3）。
5. 取已确认的记录覆盖区间（`coverageIntervals`，只含 completenessAttested 为真的区间），标出每个已结束生日年是否记录完整（BR3.1）。
6. 对每条实际出行参与：算整天在外的日子，截到截止日（BR3.2）。超过 183 天就是长时间离境：按生日年切分天数（BR3.3），定出被扣的年（BR3.4）。
7. 给每个已结束的生日年定 outcome：被扣 → long-absence；否则记录不全 → incomplete-record；否则 counted（BR3.5）。
8. 汇总：已计入年数、三个门槛差距（BR4.1）、n/40（BR4.2）、当前生日年已确认天数（BR4.3）、两类未计入年数（BR4.4）。
9. 返回 state = computed 和以上结果，带 statVersion 和来源链接。

失败：快照里的日期不合法时，按现有计算模块的做法返回失败结果，不抛出异常；界面显示"暂时无法计算"（BR5.1）。

### W2 总览显示 OAS 卡片（CalculationProvider → OasResultCard）

1. 总览为每位显示的人渲染结果区：PR 卡、入籍卡、OAS 卡（BR4.7）。
2. OAS 卡向 CalculationProvider 请求"这个人、这个评估日期"的 OAS 结果。
3. CalculationProvider 按缓存键（人员 id、评估日期、"oas"、statVersion、knownThrough）查缓存；没有命中就取快照（与 PR、入籍共用），调用 W1，成功时写缓存（BR5.1）。
4. 计算中显示和现有卡片一样的加载状态；结果到达后按状态渲染（BR4.6），固定说明一直显示（BR4.5）。

### W3 数据变化后更新

1. 用户修改出生日期、出行、记录覆盖，或恢复备份：现有的数据变化事件发出。
2. CalculationProvider 删除受影响人员的快照和全部结果（PR、入籍、OAS），版本号加一。
3. 三张卡片重新请求，一起更新（FR5.1）。
4. 评估日期变化：缓存键不同，自然重新计算。今天变化：knownThrough 变化，旧条目被删除。

### W4 新建人员时录入出生日期（PersonForm）

1. 新建人员页显示出生日期栏（选填）；引导页不显示（BR1.3）。
2. 保存时按 BR1.1 校验；不合法时在该栏显示错误，不保存。
3. 保存成功后，编辑页显示同一个出生日期。

### W5 修改人员资料（ProfileSection → HouseholdFacts）

1. 编辑页用已存资料填好表单，包括出生日期。
2. 用户修改任意字段后保存：提交完整资料，出生日期栏有值就带上，为空就不带（BR1.2）。
3. 存储整份替换：没带出生日期就删除它。
4. 接口说明写明"修改人员资料必须提交完整资料"，防止以后的入口只提交部分字段。

### W6 备份往返（BackupService，只补测试）

1. 导出备份：第 4 版格式，人员资料里有出生日期的照常带上。
2. 清空数据后恢复：出生日期和导出前一致；同一评估日期的 OAS 结果一致（BR6.2）。
3. 恢复第 4 版以前的备份：按现有升级步骤升到第 4 版，有出生日期的保留（BR6.2）。

## 2. 状态

### OasResidenceResult.state

```mermaid
stateDiagram-v2
  [*] --> missing_birth_date: 没有出生日期
  [*] --> under_eighteen: 18 岁生日晚于截止日
  [*] --> computed: 18 岁生日不晚于截止日
  missing_birth_date --> under_eighteen: 填了出生日期，但还未满 18 岁
  missing_birth_date --> computed: 填了出生日期，已满 18 岁
  under_eighteen --> computed: 截止日到了 18 岁生日
  computed --> missing_birth_date: 清空出生日期
  under_eighteen --> missing_birth_date: 清空出生日期
```

文字说明：结果每次现算，所以"状态转换"指同一个人在数据或日期变化后，下一次计算得到的状态。清空出生日期回到 missing-birth-date；评估日期往前调到 18 岁之前也会回到 under-eighteen。

### OasBirthdayYear.outcome

一个生日年在截止日之前是 in-progress；截止日到了它的结束日之后，按 BR3.5 变成 long-absence、incomplete-record 或 counted 之一。补上记录覆盖可以让 incomplete-record 变成 counted；被扣的年不会因为补记录而改变。

## 3. 算例

下面的算例写进单元测试（NFR1），全部用虚构人物和固定日期。

| # | 情形 | 输入 | 期望 |
|---|---|---|---|
| E1 | 缺出生日期 | 无出生日期 | state = missing-birth-date |
| E2 | 未满 18 岁 | 出生 2010-06-01，评估 2026-12-27，knownThrough 2026-12-26 | state = under-eighteen，18 岁生日 2028-06-01 |
| E3 | 18 岁生日当天 | 出生 2008-12-26，截止日 2026-12-26 | state = computed，0 个已结束年，当前生日年从 2026-12-26 开始，currentYearConfirmedDays 为当天是否确认在加拿大（0 或 1） |
| E4 | 2 月 29 日出生 | 出生 2000-02-29 | 第 1 年 2018-03-01 到 2019-02-28（365 天）；第 2 年 2019-03-01 到 2020-02-28（365 天）；第 3 年 2020-02-29 到 2021-02-28（366 天） |
| E5 | 记录缺一天 | 某已结束年里有一天不在已确认覆盖内 | 该年 incomplete-record，M 加 1 |
| E6 | 恰好 183 天 | 一次离境整天在外 183 天 | 不是长时间离境，不扣 |
| E7 | 184 天，跨两年各不到一半 | 第 3 年 120 天、第 4 年 64 天 | 只扣第 3 年 |
| E8 | 跨两年天数相同 | 第 3 年 100 天、第 4 年 100 天 | 扣第 3 年（相同取前一年） |
| E9 | 离开 730 天 | 第 5 年 200 天、第 6 年 365 天、第 7 年 165 天 | 扣第 5、6 年；第 7 年按记录完整性判定 |
| E10 | 366 天的年 | 第 3 年（2020-02-29 起，366 天）里有 183 天整天在外 | 183 × 2 = 366，不大于 366，不超过一半；这次离境共 190 天、其余 7 天在第 4 年时，没有哪年超过一半，按"天数最多"扣第 3 年 |
| E11 | 进行中的出行 | 离开 2026-01-01，没有返回日期，截止日 2026-12-26 | 整天在外算到截止日，共 359 天，是长时间离境 |
| E12 | 被扣且记录不全 | 某年既被扣又有未覆盖的日子 | outcome = long-absence，只算进 L |
| E13 | 已达到 | countedYears = 12 | yearsToTen = 0（显示"已达到"），yearsToTwenty = 8，yearsToForty = 28，partialFortieths = 12 |
| E14 | 不足 10 年 | countedYears = 3 | partialFortieths = 3，显示 3/40 和"仅供参考"（Q3 B） |
| E15 | 修改资料 | 有出生日期，只改名字 | 出生日期不变；清空后保存则被删除 |
| E16 | 备份往返 | 两人，一个有出生日期一个没有 | 恢复后出生日期一致，OAS 结果一致 |

## 4. 实体关系图（由 `entities.md` 派生）

```mermaid
erDiagram
  PersonProfile ||--o{ TripParticipation : "有"
  PersonProfile ||--o{ CoveragePeriod : "有"
  PersonProfile ||--o{ OasResidenceResult : "现算得到"
  OasResidenceResult ||--o{ OasBirthdayYear : "内嵌"
  OasResidenceResult ||--o{ LongAbsence : "内嵌"
  LongAbsence }o--|| TripParticipation : "对应"
```

文字说明：一个人有多条出行参与和多个覆盖区间；每次按评估日期现算出一个 OAS 结果，结果里内嵌生日年明细和长时间离境明细，每个长时间离境对应一条出行参与。

## 5. 规则摘要（由 `rules.md` 派生）

- 出生日期：选填、有效、不晚于当天（BR1.1）；修改是整份替换（BR1.2）；只在新建页显示（BR1.3）。
- 生日年：18 岁生日按同月同日，2 月 29 日取 3 月 1 日（BR2.1）；第 k 年的起止（BR2.2）；截止日 = min(评估日期, knownThrough)（BR2.3）；三种状态（BR2.4）。
- 一年算不算：记录完整（BR3.1）；长时间离境 > 183 天（BR3.2），按年切分（BR3.3），超过实际年天数一半就扣，否则扣最多的一年，相同取前一年（BR3.4）；被扣优先于记录不全（BR3.5）。
- 卡片：年数和差距（BR4.1）、n/40（BR4.2）、当前年天数（BR4.3）、两类未计入（BR4.4）、固定说明（BR4.5）、按状态显示（BR4.6）、位置和排列（BR4.7）。
- 计算和备份：和 PR、入籍一起算、一起失效（BR5.1）；数据格式不变（BR6.1）；备份往返（BR6.2）。

## 6. 非功能要求怎么落地

| NFR | 落地方式 |
|---|---|
| NFR1 | 第 3 节算例 E1–E14 写成计算模块的单元测试 |
| NFR2 | 新代码在 domain 包内，沿用 95% 行覆盖率门槛 |
| NFR3 | 每人每次计算逐日扫描最多约 80 × 366 天，在现有性能脚本的大数据样例上测量，总览重算耗时增加不超过 20% |
| NFR4 | 不新增任何网络请求，出生日期只在本机 |
| NFR5 | 新文案键中英文都加，过现有键一致性和词表检查 |
| NFR6 | OAS 卡片过 axe；360 像素宽无横向滚动，端到端测试覆盖 |
| NFR7 | 计算放在 `@resiva/domain` 的 engine 下，ESLint 边界不变；界面只经 CalculationProvider |
