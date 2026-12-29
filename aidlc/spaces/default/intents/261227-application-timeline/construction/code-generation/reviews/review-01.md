## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-28T21:35:22Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | apps/web/src/features/family/ApplicationsSection.tsx > 申请标题、备注行、操作按钮的读屏名称、删除确认；ApplicationFormDialog.tsx > 冲突提示；ApplicationProgressCard.tsx > 卡片读屏名称；packages/i18n/src/index.ts 第 66 行 `escapeValue: true` | R-01：用户填写的文字（"其他"申请的名称、备注、人员昵称）通过 `t('applications.…', { kind / notes / label / type })` 插值进入界面，而 i18n 实例开了 `escapeValue: true`，本功能的文件里没有一处像导入预览、恢复弹窗、出行 CSV 面板那样传 `interpolation: { escapeValue: false }`。React 文本节点不会把实体还原，所以备注 `Lawyer's file`、名称 `Work & study`、`<script>` 会显示成 `Lawyer&#39;s file`、`Work &amp; study`、`&lt;script&gt;`。NFR4.7 的通过标准是"输入 `<script>` 之类的内容显示为原样文字"，这一条在备注、其他名称和自定义步骤名（步骤名没走插值，是对的）之外的位置不成立。没有任何测试覆盖含 `&`、`'`、`<` 的文字，所以 61 个界面测试和 traceability 的 NFR4.7 都没发现。 | 在这些 `t(...)` 调用上加 `interpolation: { escapeValue: false }`（与 `ImportPreview.tsx` 的 `RAW` 做法一致；React 本身已转义，不会引入注入）。补两条组件测试：备注 `Lawyer's & <b>x</b>` 和其他名称 `Work & study` 在列表、卡片、删除确认里按原样显示，页面里没有新增的 `b` 元素。 | New |
| R-02 | Major | packages/persistence/src/backup/applicationRows.ts 和 packages/persistence/src/backup/checkBackup.ts > 申请的关系检查 | R-02：NFR4.5 要求恢复前对申请"使用与保存相同的形状和规则"。实际检查只覆盖行结构、预设属于类型、每人 50 个、40 步和人员引用。`applicationRows.ts` 的注释只为"未来日期、进行中唯一、结束日期顺序"这三条依赖设备时钟或顺序的规则免检，但下面这些与时钟无关的不变量也没有检查：`status: 'ended'` 而 `endDate` 为 null、`status: 'in-progress'` 而 `endDate` 有值、`kind: 'other'` 没有 `otherName`、同一申请里重复的预设步骤、重复的 `position`。通过检查的备份可以让界面出现空的结束日期、已等待天数每天增长的"已结束"申请、没有名称的"其他"申请，并且之后任何一次保存会因校验失败而无法编辑。backup-check 测试里也没有这些用例。 | 在 `applicationPresetsValid` 旁边加一个不依赖今天日期的检查（结束状态与结束日期一致、"其他"必须有名称、预设不重复），出问题时报 `INVALID`，字段取 `endDate`、`otherName`、`steps`。每条补一个 backup-check 测试。或者在摘要和 NFR4.5 里明确写下只检查哪些规则，并让产品负责人确认接受。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261227-application-timeline/construction/code-generation/traceability.json > FR6.6、NFR3.3、NFR2.5、NFR4.7 | R-03：这几条的目标文件并没有实现对应编号。FR6.6（出行 CSV 和计算报告不含申请）指向 `householdFactsRepository.ts`，而这个要求靠"CSV 和报告不读申请"成立，仓库里没有任何测试断言它；NFR3.3（现有计算结果不变）同样指向该仓库文件；NFR4.7 指向 `ApplicationsSection.tsx`，正是 R-01 所在的文件。traceability 检查通过只说明目标文件存在。 | 把 FR6.6 的目标改成一条真实的断言：在出行 CSV 导出和计算报告的测试里放一个带申请的人，断言输出里没有申请内容。NFR3.3 指向现有黄金测试的运行结果。NFR4.7 在 R-01 修好并有测试后指向那条测试。 | New |
| R-04 | Minor | apps/web/perf/scenarios.spec.ts > NFR8.1（第 608 至 648 行附近）；apps/web/perf/judge.ts > judgeOverhead | R-04：判定逻辑与 1.2 倍且不超过 150 ms 一致，没有问题。但测量在 40 张结果卡片出现时就结束，申请卡片"在结果卡片之后读取数据，不计入时间"（脚本自己的备注）。摘要里"有申请 755 ms，无申请 755 ms"相同，说明这项只证明了申请数据没有拖慢计算结果出现，没有测到申请卡片本身的读取和渲染成本。NFR8.1 的文字是"打开总览到全部结果出现"，所以不违反，但摘要把它写成"达到"，容易被读成卡片也测过了。 | 在摘要和性能报告里写明这个测量范围；正式测量时可以另加一个"申请卡片出现"的计时作为参考项（不判定）。 | New |
| R-05 | Minor | apps/web/src/features/applications/useApplications.ts；ApplicationsSection.tsx > `applications === null` 的分支 | R-05：读取失败时只记一行 `STORAGE_OPEN_FAILED`，`applications` 一直是 null，分组永远显示"加载中"，没有失败提示。`listApplicationsForProfiles` 返回的 `skipped`（读不出来的坏行）被完全忽略，用户看不到也没有日志。连续两次通知触发的两次读取没有先后保护（`active` 只防卸载），先发出的读取晚到会盖掉新结果。 | 读取失败时显示一行"读取失败"提示；有 `skipped` 时用现有的错误码日志方式记一次；用递增的请求序号丢弃过期结果。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261227-application-timeline/construction/code-generation/code-summary.md > 写了但本阶段没有执行或没有通过的测试 | R-06：摘要写"CI 只跑两个 Chromium 项目"，但 `.github/workflows/cross-browser.yml` 每周一在 Firefox 和 WebKit 上跑全部四个项目。已有问题被接受没有问题，但这条每周工作流在本机问题同样存在时会失败，新增的 `e2e/applications.spec.ts` 在 Firefox 上也没有验证过，摘要没有说这两点。 | 摘要补上每周跨浏览器工作流会显示这些失败，以及新场景没有在 Firefox 上验证。 | New |
| R-07 | Minor | apps/web/src/features/family/ApplicationFormDialog.tsx > `editStep`、`submit` | R-07：编辑一个步骤时先把它从列表删掉再放进"添加一步"栏，重新加入后排到末尾，所以同一天的两个步骤编辑其中一个会改变它们的先后（FR2.4 按添加先后）。"保存"按钮在写入期间没有禁用；连点两次新建，第二次会被事务里的冲突检查挡住，不会重复写入，但会在已关闭的表单上设置状态。 | 编辑步骤时保留原 `position`；保存期间禁用保存按钮。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| npx vitest run ApplicationsSection.test.tsx ApplicationProgressCard.test.tsx persistence/test/applications.test.ts | 3 个文件，38 个测试全部通过（16、6、16） | 与摘要一致；测试断言的是具体行为，不是恒真，但没有含特殊字符的用例（R-01） |
| grep dangerouslySetInnerHTML 于 apps/web/src | 只出现在 eslint 规则的测试里 | 没有直接注入点；R-01 是实体转义问题，不是注入问题 |
| 阅读核对：第 5 版迁移与备份升级 | `MIGRATION_V5` 只新增表并改版本号；`step4To5` 补空表；`restorePointTablesOf` 先补 `applications: []` 再升级再检查；第 6 版备份在 `prepareBackup` 之前返回 `NEWER_BACKUP_VERSION`；`firstProblem` 把 `steps` 的 `too_big` 映射成 `LIMIT_EXCEEDED` | 没有发现数据丢失风险；对应测试在 migrations、backup-check、backup-u6 中存在 |
| 阅读核对：保存校验 | `saveApplication` 在 `[people, applications]` 读写事务里重新读取该人全部申请并再次调用 `validateApplicationInput`，冲突、数量上限、日期都在事务内判断 | 没有发现竞态；界面的预校验只是提前提示 |
| 阅读核对：通知订阅 | `CalculationProvider`、`PlannerProvider`、`CalculationReportPanel` 忽略 `application`；`useApplications` 订阅 `application`、`person`、`restore`、`reset`；`reset`、`restore` 事件带的是操作前的人员 id | 与 NFR3.1、NFR3.2、ADR-003 一致；各有一条测试 |
| 未运行：端到端、`npm run verify`、覆盖率 | 按任务限制没有运行 | 覆盖率和 firefox 结论只能采信摘要，已在 R-06 提出核对 |

### Summary

迁移、备份升级、事务内校验、通知订阅和登陆询问都与需求一致，没有发现数据丢失或竞态，38 个相关测试通过。有两项 Major：用户填写的文字被 i18n 转义，显示成 `&amp;`、`&#39;`，NFR4.7 的验收不成立且没有测试；备份检查缺少与时钟无关的申请一致性规则，和 NFR4.5 的"与保存相同的规则"不符。按规则（无 Critical，不超过 2 个 Major）判定 READY，但建议在构建测试阶段之前先修 R-01，它改动很小。
