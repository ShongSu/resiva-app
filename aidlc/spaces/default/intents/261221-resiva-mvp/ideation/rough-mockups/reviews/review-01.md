## Review

**Verdict:** READY
**Reviewer:** aidlc-product-lead-agent
**Date:** 2026-12-21T19:29:00Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/ideation/rough-mockups/wireframes.md > 6. 报告（S4） | 报告页没有说明结果"需要确认"时显示什么。PRD 5.3 要求报告包含"已观察到的实际居住总天数"和"缺失信息"，而 Q8 决定信息补齐前不显示任何天数。报告是否也不显示天数、事实清单（出行记录）是否照常导出，线框图没有交代。开发和测试会按不同理解去做，"报告可读性"这个成功指标也无从验证。 | 在 S4 补一行"信息不完整时"的显示规则：说明规则结果部分是否隐藏天数、事实清单是否照常显示和导出、缺失信息怎么列出；并注明这是 Q8 对 PRD 5.3 的影响，交给需求分析阶段一起改。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/ideation/rough-mockups/wireframes.md > 4. 家庭（S2） > 人员详情 | 没有录入"PR 境外例外"（陪同加拿大公民配偶或父母、境外受雇等，PRD BR-PR-03）和"入籍排除期"（PRD BR-CIT-05）的地方。这两项属于第一版 P0 的 FR-009（"确认 / 声明的例外"）和 FR-010（"排除期"）。人员详情只列了档案、身份状态时间线、记录覆盖和证件，用户没有入口填这些信息，总览上的"去补充"也无处可跳。 | 在人员详情里加一个分组（或说明放在身份状态时间线中），用来录入声明的 PR 例外（类别、起止日期、证据备注）和入籍排除期；同时在结果卡片的显示规则表里说明有例外声明时卡片怎么显示，以及 Q8 的"不显示天数"规则是否适用于这种情况（BR-PR-03 要求单独显示有条件的估算）。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/ideation/rough-mockups/wireframes.md > 3. 总览（S1） > 结果卡片的显示规则 | Q8 决定后，"什么算信息不完整"决定了用户能不能看到任何天数，但线框图没有给出判断标准。比如五年窗口里只要有一天没被记录覆盖确认，入籍卡片就一直不显示天数。多数新用户刚开始时历史记录都不完整，可能很长时间看不到任何数字，这会影响"首次上手"和"认知正确"两个成功指标的体验。 | 在显示规则表下注明：哪些缺失会触发"需要确认"（未确认的覆盖区间、缺 PR 获批日期、缺此前身份、声明的例外等），并把这个判断标准列为需求分析阶段要定的事项。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/ideation/rough-mockups/wireframes.md > 4. 家庭（S2）、5. 出行（S3）、6. 报告（S4）、7. 设置（S5） 的无障碍说明 | 本阶段定义要求每个屏幕写一行无障碍说明，包含标题层级、主要区域（header/main/nav/footer）和键盘入口。S0 和 S1 写齐了；S2 只写了 h1，S3 没写标题层级和区域，S4 和 S5 都没写区域和键盘入口。 | 给 S2 到 S5 各补齐一行：标题层级、主要区域、键盘先落在哪里。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/ideation/rough-mockups/wireframes.md > 3. 总览（S1） > 手机版 | 信息架构表把"快速添加"列为总览内容（PRD 4.1 也要求），但手机版总览草图里没有快速添加的按钮。"3 分钟内建好档案并录入一次行程"这个成功指标依赖从总览能快速进入添加行程。 | 在手机版和桌面版总览草图上标出"快速添加行程"按钮的位置。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/ideation/rough-mockups/wireframes.md > 2. 首次打开引导（S0） 第 3 步；user-flow.md > F1 首次使用 第 3 步 | 两份文件对第 3 步的字段说法不一致：线框图有"PR 获批日期（可选）"，用户流程只有昵称和基本国家。另外 PRD 5.1 把"开始记录的日期"列为必填，两处都没有提到；PRD 4.2 说引导可以推迟，线框图没说第 3 步能否跳过。 | 统一第 3 步的字段，说明"开始记录的日期"在哪里填（这里还是记录覆盖区间），并写明第 3 步是否允许"稍后再建"。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/ideation/rough-mockups/wireframes.md > 5.3 计划行程标签 | 规划并入出行后，PRD 4.1 原"规划"里的"在选定的未来日期比较结果"没有体现：对比只写了两列结果和差值，没有说用户在哪里选评估日期。PRD BR-CIT-07 的"申请安全余量"设置也没有出现在设置或计划页面。 | 在计划对比里加上"评估日期"选择，并说明安全余量设置放在哪里（或明确推迟到需求分析阶段决定）。 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/ideation/rough-mockups/user-flow.md > F3 只修改其中一人的行程 | 只写了编辑共享行程，没写删除共享行程（PRD FR-007 同时要求编辑和删除）：删除时是只删一人还是全部删除、会不会预览影响到谁，没有交代。 | 在 F3 或新增一个流程里补上删除共享行程的步骤，与编辑一样先问"只删这个人还是全部同行人"并预览。 | New |

### Summary

线框图和用户流程整体覆盖了增量 1 到 3 的主要屏幕，五个区域、共享行程、首次引导和"需要确认"的显示都与 Q1 到 Q8 的回答一致，可以批准。批准前最值得考虑的是两点：Q8"信息不完整时不显示天数"在报告页和例外声明场景下怎么处理还没定，以及 PR 境外例外和入籍排除期目前没有录入入口。
