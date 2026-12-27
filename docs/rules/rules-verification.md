# 规则核实清单

本清单列出所有 `boundaryStatus: 'pending'`（边界规则待核实）的规则口径，以及要对照的官方资料和覆盖它们的测试。产品负责人逐条对照官方资料后，在"核对结果"和"核对日期"两栏填写；全部确认后才把 `packages/domain/src/engine/rules.ts` 里两条规则的 `boundaryStatus` 改为 `verified`（U8 之前完成）。

本清单是开发文档，不在应用的构建输入里，不进入离线缓存。

## 官方来源（PRD 第 15 节）

| 编号 | 来源 | 适用规则 |
| --- | --- | --- |
| S1 | 《移民和难民保护法》第 28 条 | PR 居住义务 |
| S2 | IRCC，PR 卡申请指南 5445 | PR 居住义务（首五年与满五年） |
| S3 | IRCC，IMM 5444 填表说明 | PR 居住义务（出入境当天、例外类别） |
| S4 | IRCC，入籍资格页（成年人实际居住条件、半天封顶、排除期） | 入籍实际居住 |
| S5 | IRCC，实际居住计算器常见问题 | 入籍实际居住（出入境当天、2 月 29 日） |
| S6 | IRCC，CIT 0407《如何计算实际居住》 | 入籍实际居住（签字日、示例） |
| S9 | IRCC，了解 PR 身份 | PR 卡到期与居住义务的关系 |

## 待核实的边界规则

"核对结果"写"一致"、"不一致（说明）"或"官方未说明"；"核对日期"写核对当天（`YYYY-MM-DD`）。两栏现在留空。

| 编号 | 规则 | 边界规则 | 当前口径 | 测试编号 | 官方来源 | 核对结果 | 核对日期 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| V1 | 两者 | 评估日（PR）和签字日（入籍）本身是否计入 | 都不计入；窗口算到评估日或签字日的前一天 | G4、G13、T3 | S3、S6 | | |
| V2 | 两者 | 五年窗口的起点 | 评估日往前五个日历年的同一天，首尾都计入 | G4、G8、T1 | S1、S2、S4 | | |
| V3 | 两者 | 窗口起点遇到 2 月 29 日 | 没有同月同日时取 3 月 1 日（`sameDayYearsBefore`） | G8、T17 | S5、S6 | | |
| V4 | PR | 首五年截止日遇到 2 月 29 日 | PR 获批日期的五年后同一天的前一天；没有同一天时按日历规则取 2 月 28 日 | G9、G10 | S2 | | |
| V5 | 两者 | 出入境当天算在加拿大 | 离开日期和返回日期当天都算在加拿大（前提是当天有有效身份）；整天在外 = 返回日期 − 离开日期 − 1 | G1、G2、G3、G13 | S3、S5 | | |
| V6 | 两者 | 同一天离开又返回、一日游 | 整天在外为 0，当天算在加拿大 | G2 | S5 | | |
| V7 | 入籍 | 入籍签字日当天 | 不计入；第 1,095 个计入日如果落在签字日，则不计 | T3 | S6 | | |
| V8 | 入籍 | 入籍的半天和封顶 | PR 期间每天 2 个半天；PR 之前每天 1 个半天，合计最多 730 个半天（365 天）；目标 2,190 个半天（1,095 天） | T1、T2、T26 | S4、S6 | | |
| V9 | 入籍 | 入籍排除期 | 排除期内的日子从所有分类中去掉；只有类别为"其他"的排除期要求人工确认 | T4、T5、T16、T31 | S4 | | |
| V10 | 两者 | 进行中的出行 | 离开之后到"今天的前一天"都算整天在外；今天及以后按未知 | T28 | S3 | | |
| V11 | 两者 | 将来的日子 | 今天及以后没有记录，一律按未知，加假设 `FUTURE_UNKNOWN` | T23、T28 | （产品决定 Q2） | | |
| V12 | 两者 | 身份空档 | 没有任何有效身份的日子既不算已确认也不算未知 | G11、T16 | S1、S4 | | |
| V13 | PR | 首五年的"剩余天数" | 评估日到首五年截止日（首尾都计入），假设今后一直在加拿大 | G6、G7、T30 | S2 | | |
| V14 | PR | PR 境外例外 | 只作为"若例外成立"另起一行显示，不改变主结果；系统不判断例外是否成立 | T7、T8 | S1、S3 | | |
| V15 | 入籍 | 临时身份和受保护人身份计入入籍 | 按每天 1 个半天计入 PR 之前的部分，并受封顶限制 | T1、T25 | S4 | | |
| V16 | PR | PR 卡到期与居住义务 | 分开显示，卡到期不影响居住义务结果 | T18 | S9 | | |

"规则"列写 `PR`、`入籍` 或 `两者`，表示这条边界规则实际适用于哪条规则；核对时可以改。

## 规则状态

状态只能是 `通过`、`不通过`、`待核实`。核对人只写角色"产品负责人"，不写真实姓名。来源网址与 `rules.ts` 里各规则的 `sourceLinks` 一致，多个网址用 `<br>` 分隔。下次核对日期默认是核对日期之后 6 个月。状态为 `通过` 之前，`rules.ts` 里的 `boundaryStatus` 必须保持 `pending`。

| 规则 id | 状态 | 核对人 | 核对日期 | 来源网址 | 下次核对日期 |
| --- | --- | --- | --- | --- | --- |
| CA_PR_RESIDENCY | 待核实 | | | https://laws-lois.justice.gc.ca/eng/acts/I-2.5/section-28.html<br>https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides/guide-5445-applying-permanent-resident-card-card-first-application-replacement-renewal-change-gender-identifier.html<br>https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides/imm5444.html<br>https://www.canada.ca/en/immigration-refugees-citizenship/services/permanent-residents/status.html | |
| CA_CITIZENSHIP_PRESENCE | 待核实 | | | https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-citizenship/adult-minor/who.html<br>https://eservices.cic.gc.ca/rescalc/redir.do?redir=faq<br>https://ircc.canada.ca/english/pdf/kits/citizen/CIT0407E-2.pdf | |

## OAS 居住年限参考统计

OAS 卡片只是居住年限的参考统计，不判断是否有资格领取养老金。居住（residence）和在场（presence）是两回事：这里按 18 岁之后的生日年统计，一个生日年里有一次超过 183 天的离境就不计入，和 PR、入籍的天数口径不同。门槛为 10 年、20 年、40 年（`oasResidence.ts` 里的常量）。

| 编号 | 来源 | 适用规则 |
| --- | --- | --- |
| S7 | Service Canada，OAS 资格页：https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/eligibility.html | OAS 门槛 10 / 20 / 40 年 |
| S8 | 《老年保障条例》第 21 条：https://laws-lois.justice.gc.ca/eng/regulations/C.R.C.%2C_c._1246/section-21.html | 长时间离境（183 天）的处理 |

| 规则 | 状态 | 核对日期 | 核对结果 |
| --- | --- | --- | --- |
| OAS 居住年限统计（统计版本 0.1.0） | 待对照原文核对 | | |

## 核对流程

1. 逐条打开对应的官方来源，对照"当前口径"。
2. 与 IRCC 在线计算器和 CIT 0407 的示例核对黄金测试里的数字（PRD 第 10 节、第 12 节）。
3. 一致的写"一致"和核对日期；不一致的写明差异，先改规则和测试，再回来填写。
4. 全部一致后，把两条规则的 `boundaryStatus` 改为 `verified`，并更新 `reviewedOn`。
