## Review

**Verdict:** NOT-READY
**Reviewer:** aidlc-product-lead-agent
**Date:** 2026-12-22T00:35:26Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/requirements-analysis/requirements.md > FR10.3、FR11.1、FR12.2、FR13.2 | FR10.3 规定"需要确认"时结果卡片不显示任何天数，但没说这条规则管到哪里。FR11.1 的"这是怎么算的"会列出计入和排除的日期区间，FR12.2 的日历每月有天数汇总，FR13.2 的规划对比会显示"不出行/出行"的结果和差值。这三处都能让用户看到或推算出天数。开发者只能猜：结果不完整时，说明面板、日历汇总和规划对比是隐藏天数、照常显示，还是不提供。 | 写明"不完整时隐藏天数"在哪些界面生效（结果卡片、说明面板、日历月汇总、规划对比、总览），在每一处是隐藏、照常显示还是禁用，并各补一条 Given/When/Then。报告（FR15.3）的例外处理已经写清，保持不变。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/requirements-analysis/requirements.md > FR3.2、FR10.2 | FR10.2 只按"未知的出行日"判断是否完整，FR3.2 又把身份空档当作"不计入合格身份"，所以按现在的写法，身份空档只会少算天数，不会触发"需要确认"。但已批准的草图（wireframes.md 总览示例）里，入籍卡片正是因为"缺少 2022-03-01 之前的身份状态"才显示"需要确认"；PRD 6.1 也要求身份不确定、可能影响结论时标为待确认。需求和草图在这一点上冲突，计算规则的黄金测试没法写。 | 写明身份空档（以及可信度低的身份区间）是否参与 FR10.2 的"按影响判断"：例如把空档日当作合格身份，结论会不会改变；会就标"需要确认"，并把"缺少某段身份状态"列入缺失清单。补一条与草图示例一致的验收标准。 | New |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/requirements-analysis/requirements.md > FR5.1、FR8.3、FR9.1 | 总览用哪个日期计算没有写成需求。FR8.3 只给 PR 规则定了保守口径；FR9.1 按"申请签字日期"计算，但没说用户在哪里填签字日期，没填时总览用哪天。草图总览显示"计算日期 2026-12-20，只计已结束的日子"，需求里却没有对应条目。另外，FR5.1 允许"仍在境外"的进行中行程，但 PRD 5.2 要求的算法（整天在外只算到截止日，当天按保守处理，并显示截止日）没有写进来。这些决定了每个数字，NFR14 要求的固定评估日测试也依赖它们。 | 加一条需求：总览的计算日期默认取哪天，用户能不能改，入籍结果在没有签字日期时用什么日期，界面怎么显示截止日。在 FR5 或 FR10 中写明进行中行程从离开日到截止日如何计算，并补验收标准（例如离开 2026-12-01、截止 2026-12-20、仍在境外时，整天在外是多少天）。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/requirements-analysis/requirements.md > FR10.2、FR10.5 | FR10.2 的两条验收标准只覆盖"仍达标"和"可能改变结论"两种情况，没覆盖第三种：把未知日全算作在加拿大也达不到目标（例如已确认 600 天、未知 60 天、目标 730）。另外，"已达标（含未确认日期）"不在 FR10.5 的结果状态清单里，FR8.2（首五年）和 FR9.2（入籍半天计分）怎么套用"按影响判断"也没写。 | 补第三种情况的验收标准，写明显示"低于目标"并带天数，还是显示"需要确认"。把"已达标（含未确认日期）"加进 FR10.5 的清单，或说明它只是"已达标"的一种显示方式。再说明首五年规则和入籍规则怎样做上下界判断。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/requirements-analysis/requirements.md > FR17.1、FR17.2 | CSV 导入没写三种边界情况：人员标识对不上现有人员时怎么办；日期格式不规范时是规范化还是报错（PRD FR-019 要求规范化日期）；与已有记录冲突或重复时，用户能选择跳过、覆盖还是只能取消整批。 | 写明人员标识的匹配方式和对不上时的处理，日期规范化的范围，以及冲突或重复行有哪些处理选项。每种情况补一条验收标准。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/requirements-analysis/requirements.md > FR16.2 | FR16.2 写了"来自更新版本的备份要拒绝"，但没写旧版本的备份怎么处理。PRD 第 7 节要求数据迁移保持备份兼容。 | 补一条：旧版本的备份要先迁移到当前版本再预览和恢复，并给出验收标准。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/requirements-analysis/requirements.md > NFR6 | "中档设备"没有定义，"以实测为准，可以调整"又让 250 ms 和 2 秒都不算硬标准，QA 没法判定通过还是不通过。 | 写明测试用哪台参考设备或哪种 CPU 降速设置，并说明这两个数值在什么时候、由谁定稿（例如功能设计阶段由产品负责人确认）。 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/requirements-analysis/requirements.md > FR1.2、FR18.2 | PRD 4.2 允许用户推迟引导，FR1.2 没说引导能不能跳过或中途离开。FR18.2 默认不提醒备份（产品负责人的决定），这样一来，浏览器清除数据的高影响风险（可行性 R-04）只能靠设置里的"上次备份时间"提示，但从未备份时那里显示什么没有写。 | 说明引导能否跳过，跳过后进入什么界面。写明从未备份时"上次备份时间"显示什么（例如"从未备份"）。如果想降低 R-04 风险，可以考虑在 FR18.1 的风险说明里引导用户开启提醒。 | New |

### Summary

需求结构完整，PRD 的 P0 条目和本阶段 10 个决定都有对应。traceability.json 的 `ids` 与 requirements.md 定义的 FR1–FR21（含全部子项）和 NFR1–NFR14 一一对应，没有遗漏。问题集中在计算结果的边界上：隐藏天数在哪些界面生效、身份空档是否触发"需要确认"、总览按哪个日期计算以及进行中行程怎么算，这三点没写清，开发者和 QA 只能猜，而且其中一点与已批准的草图冲突。
