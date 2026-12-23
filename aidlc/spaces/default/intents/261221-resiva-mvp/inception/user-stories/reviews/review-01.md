## Review

**Verdict:** READY
**Reviewer:** aidlc-product-lead-agent
**Date:** 2026-12-22T00:43:50Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US7.2 从备份恢复 | FR16.2 要求恢复"要么整体成功，要么整体不生效"，traceability.json 也把 NFR8（写入和导入是原子操作）记为由 US7.2 覆盖，但 US7.2 的四条验收标准都没有测试恢复中途中断的情况。导入（AC3.9.3）和共享行程（AC3.5.3）都写了中断场景，唯独恢复没有，而恢复正是最可能让全家记录丢失的操作。 | 在 US7.2 加一条验收标准：确认恢复后在写入过程中中断，重新打开时数据与恢复前完全一致（或可从自动恢复点还原）。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US4.4 > AC4.4.4 | AC4.4.4 的前提是"涉及公职人员条款等复杂情况"，但没有任何故事让用户录入或标记公职人员条款、复杂身份或复杂排除情况（US2.4 只有 PR、临时居民等身份区间，US2.8 只有排除期类别）。QA 无法准备这条验收标准的前提，开发也不知道系统凭什么判断"复杂"。根源在 FR9.6 本身没有定义触发条件。 | 写明触发"需要人工确认"的具体数据条件（例如某个排除期类别或某个身份类型），并指向录入它的故事；若 FR9.6 无法据此落实，请在功能设计阶段补定，并在 AC4.4.4 中注明待定。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US4.1、US4.4（AC4.4.3）、US4.5 | 屏幕上的 PR 和入籍结果用哪一天作评估日或签字日，故事里没有说明。AC4.4.3 写"以该日为签字日计算"，暗示用户可以设定签字日，但没有故事描述在哪里设、默认是哪天。计算模块的黄金测试可以写死日期，但界面层的验收无法复现。这是需求阶段已接受为风险的评估日缺口。 | 在 US4.1 和 US4.4 中注明评估日（签字日）的来源，或明确标注"评估日的界面取值在功能设计阶段确定"，避免实现时各自假设。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US3.3 记录还在境外的出行 | US3.3 的收益是"天数随时更新"，但唯一的验收标准只测试能保存和显示"进行中"，没有任何标准说明进行中的出行在计算里算到哪一天为止。这是需求阶段已接受为风险的进行中行程截止日缺口，故事的收益因此无法验收。 | 加一条验收标准说明进行中出行对计算结果的影响，或注明截止规则在功能设计阶段确定并链接到该决定。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US5.2 > AC5.2.1；US4.9；US4.10 > AC4.10.2 | FR10.3 只规定"需要确认"时结果卡片不显示天数。规划对比的两列结果和差值（AC5.2.1）、"这是怎么算的"展开内容（US4.9）、日历月汇总（AC4.10.2）在"需要确认"状态下是否显示天数，故事都没有说。这是需求阶段已接受为风险的"隐藏天数范围"缺口，开发会在这三处各自做选择。 | 在这三条故事中各注明"需要确认"时的显示方式，或统一注明在功能设计阶段确定。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US2.5 > AC2.5.1 | AC2.5.1 只说明身份空档的天数不计入，没有说明空档是否会让结果变成"需要确认"（FR10.2 只针对"未知"的在境状态）。这是需求阶段已接受为风险的身份空档缺口。 | 注明身份空档对结果状态的影响，或标注待功能设计阶段确定。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US3.8 > AC3.8.2 | FR7.2 要求按人员、日期范围、国家、状态筛选并可搜索；故事标题也写了"国家"，但验收标准只测试人员加年份，国家、状态（实际、进行中、计划）和搜索都没有验收标准。traceability.json 仍把 FR7.2 记为 OK。 | 为国家筛选、状态筛选和搜索各补一条验收标准。 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US6.1 > AC6.1.2 | FR15.4 要求处理以 `=`、`+`、`-`、`@` 开头的单元格，AC6.1.2 只测试 `=`。 | 把 AC6.1.2 扩展为覆盖四种开头字符。 | New |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > US2.4、US3.1、US2.6、US3.9、US4.3、US4.9 | 若干需求子项在所列故事中没有对应的验收标准：FR3.1 的身份类型和可信度字段、FR5.1 的"按加拿大当地日期填写"提示、FR4.1 的开始时所在国家、FR17.3 不保存原始导入文件、FR8.7 对记录不完整和不支持例外的说明、FR11.3 不支持情况与已评估结果的区分。traceability 都记为 OK，验收时容易漏掉。 | 为这些子项补上简短的验收标准，或在对应故事中注明由哪条标准覆盖。 | New |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > INVEST 说明；traceability.json > NFR4、NFR8、NFR13 | 文件内部说法不一致：INVEST 说明称 NFR2 至 NFR8、NFR10 至 NFR14 不单独写故事，但 traceability.json 把 NFR8 记为 US3.5、US7.2 覆盖，NFR13 记为 US4.9 覆盖；文件开头又说所有故事都要求键盘可操作（NFR4），而 traceability 把 NFR4 记为延后。 | 统一 INVEST 说明与 traceability.json 的表述。 | New |
| R-11 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/user-stories-assessment.md > 故事计划（已确认）；stories.md > 故事总览 | 评估文件写共 46 条故事，故事总览各组相加为 49 条（4+9+9+11+4+3+5+4），也超出 Q3 确认的"大约 35 到 45 条"。 | 更正评估文件中的条数；如 49 条是有意为之，在计划中说明超出 Q3 范围的原因。 | New |
| R-12 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/user-stories/stories.md > 依赖关系 | 依赖表把 US4.1 至 US4.11 统一列为依赖 US2.4、US2.6、US3.1，但 US4.6 还需要 US2.7（例外），US4.11 还需要 US2.9（证件），US4.5 需要设置项。 | 补上这几条特定依赖。 | New |

### Summary

故事结构清楚，八组 49 条故事覆盖了 requirements.md 的全部 FR 子项，计算类验收标准的数值经核对都与 FR8、FR9 和 PRD 测试场景一致，可以据此开始后续设计。批准前最值得补的是恢复中断的原子性验收（US7.2）和 AC4.4.4 无法复现的前提；其余多为需求阶段已接受风险留下的待定点，以及少量验收标准覆盖不全，建议在故事中显式标注"待功能设计确定"。
