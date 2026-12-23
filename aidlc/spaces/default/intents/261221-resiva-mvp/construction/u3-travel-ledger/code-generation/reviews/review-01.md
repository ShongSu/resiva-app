## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-22
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/code-generation/traceability.json > upstream_ids 与 coverage | 本阶段的追溯文件比上一阶段（nfr-design/traceability.json）少了 6 个要求编号：NFR4.3（焦点、axe、纯键盘）、NFR10.4（分层放置和边界 lint）、NFR11.3（整句插值和键一致性）、NFR11.4（国家名称和旧自由文本目的地）、NFR13.3（注入 today 和 now、删除 defaultNow）、NFR14.3（domain 95% 门槛）。这六项在代码里都有实现和测试（useTripLabels 与 i18n 测试、eslint.config.js 的 PERSISTENCE_CLOCK、vitest.config.ts 的 95% 门槛、trips.spec.ts 的 axe 扫描），但追溯文件没有记录，读者无法从编号找到对应的代码和测试。 | 把这六个编号加进 upstream_ids 和 coverage，目标写到真实存在的文件：NFR4.3 指向 apps/web/e2e/trips.spec.ts 和 apps/web/src/features/trips/TripsFlows.test.tsx；NFR10.4 指向 eslint.config.js；NFR11.3 和 NFR11.4 指向 packages/i18n/test/i18n.test.ts；NFR13.3 指向 eslint.config.js 和 packages/persistence/src/db.ts；NFR14.3 指向 vitest.config.ts。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/code-generation/traceability.json > NFR6.10 | NFR6.10 标为 OK，目标只写了 householdFactsRepository.ts。需求本身有三部分：查询次数不随出行条数增长（trips-u3.test.ts 已测）、搜索不调用存储（TripsFlows.test.tsx 已测）、一次筛选只调用一次 listTrips（没有找到对应的组件测试；改变"人员"筛选时 ActualTripsTab 的 base 和 filtered 两个 useTripList 会各读一次）。毫秒数值部分在 code-summary.md 6 节写明留给 U8，但追溯文件里没有对应的 Deferred。 | 把 NFR6.10 的目标改成包含两个测试文件，并在追溯文件里为数值部分写一条指向 u8-release 的 Deferred 说明；或补一个断言一次筛选只调用一次 listTrips 的组件测试。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/code-generation/traceability.json > NFR5.3 | NFR5.3 要求 360 px 下"不截断日期和按钮，不出现横向滚动"。端到端测试（apps/web/e2e/trips.spec.ts）只断言触摸目标不小于 44×44 px，没有断言横向滚动或截断；表格和卡片切换只在组件测试里靠模拟 matchMedia 验证。追溯标 OK 偏宽。 | 在 trips.spec.ts 的 360 px 视口加一条 document.documentElement.scrollWidth 不大于 clientWidth 的断言，或把 NFR5.3 的追溯说明改成"触摸目标和布局切换已测，横向溢出未测"。 | New |
| R-04 | Minor | packages/persistence/src/householdFactsRepository.ts > applyTripChange（事务内写入部分）与 aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/code-generation/code-summary.md > 5 与计划的偏离 | code-summary 写"没有实际变化也会更新出行的 updatedAt，对结果和通知没有影响"。实际上没有变化的确认也会写入新的 updatedAt，并且按 affected 发一条 DataChanged，所有参与人的计算缓存都会被失效。这与 NFR6.11"只让涉及的人的缓存失效"相比多了不必要的重算，偏离说明里"对通知没有影响"的说法不准确。 | 要么在计划里改动为空（changed、added、removed 为空且 commonChanged 为假）时不写入也不发通知；要么把偏离说明改成"没有变化的确认也会发出 DataChanged"。 | New |
| R-05 | Minor | apps/web/src/features/trips/TripChangePreviewDialog.tsx > useTripChangeFlow 的 apply() | 确认时如果因另一个窗口的改动而返回 TRIP_OVERLAP 或 PERSON_ARCHIVED，apply() 只显示 trips.previewFailed 加原始代码，不说明是谁与哪条出行冲突。功能规格 WF2 第 6、7 步要求失败时提示冲突的人和出行。预览已经拦住了常见情况，这里只是并发时的边角，但文案是代码而不是句子。 | 在 apply() 失败且 issues 含 TRIP_OVERLAP 或 PERSON_ARCHIVED 时，同样调用 describeConflicts 并显示整句冲突说明。 | New |
| R-06 | Minor | apps/web/src/features/trips/TripScopeDialog.tsx > DialogDescription | "改谁 / 删谁"对话框的屏幕阅读器描述用的是 trips.participantsHint（"勾选这次出行的所有人"），与这个对话框的内容无关，会误导读屏用户。 | 改用 scopeTitle 对应的说明句，或新增一条描述"选择这次修改作用于谁"的文案，中英文都加。 | New |
| R-07 | Minor | packages/domain/src/engine/tripPlan.ts > planUpdateAll 中对 overrides 的校验 | 校验会拒绝同行人名单重复（participantIds），但不检查 overrides 里同一个 profileId 出现两次；后一条用 Map.set 静默覆盖前一条。表单不会产生这种输入，只有直接调用接口才会遇到。 | 对重复的 overrides 返回 DUPLICATE（路径 overrides 加序号），并补一个测试。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| npx vitest run --coverage | PASS：29 个文件、373 个测试全部通过；全项目行覆盖率 95.56%；packages/domain/src 行覆盖率 100%（tripPlan.ts 100%）；vitest.config.ts 里 95% 门槛存在 | 与 code-summary.md 第 3 节一致 |
| npx eslint packages apps --max-warnings=0 | PASS（退出码 0） | PERSISTENCE_CLOCK 规则对 packages/persistence/src 生效；搜索 defaultNow、Date.now、new Date 的结果显示 packages/persistence/src 没有残留，只有测试文件和 apps/web 的 main.tsx、today.ts 读系统时间 |
| npm run build | PASS | 产物能构建 |
| npx playwright test（chromium-mobile 和 chromium-desktop，trips.spec.ts） | PASS：6 个用例 | 添加、只改一人和所有同行人、删除三个流程，含 axe 扫描和触摸目标断言，在两个视口下通过 |

### 对各检查项的结论

- 14 个步骤：计划里 Step 1 至 Step 14 全部勾选；manifest 里的文件都存在，契约文档写回（contract-summary.md 的 C1、C3 的 U3 写回）已核对。
- V1 至 V9 在存储层执行：saveTrip 先调用 validateTripInput，再在事务内读取全部参与人并用 findTripParticipantIssues 校验，通过后才写入；校验失败在写入之前 return err，不靠抛错回滚。applyTripChange 在事务内重新读取出行和人员，先返回 NOT_FOUND，再由 planTripChange 检查 STALE、V1、V3、V7、V8，最后检查 V4 至 V6，有任何 issue 就在写入之前返回。
- 预览和确认共用 planTripChange；toTripChangePreview 对冲突保留明细，对 STALE、NOT_FOUND 和输入错误让预览整体失败，issues 与 applyTripChange 失败时相同。
- originalShared 按人数最多、离开日期最早、返回日期较早且进行中靠后排序，与 WF2 第 3 步一致（T28 有测试）。覆盖顺序是单独日期，其次日期等于 originalShared 的人改成 newShared，否则保持不变；"日期已等于新日期"列为 not-affected，与规格一致。this-person 只改本人日期，共同内容和名单在界面只读（输入框 readOnly、复选框 disabled、CountryMultiSelect readOnly），计划层也忽略 common。增删同行人按单独日期，其次 newShared 处理。
- V5 只对 isNew 的参与人检查归档；已在出行里的已归档的人保持原样。
- listTrips：一次候选参与记录查询、一次 bulkGet、一次 anyOf，次数固定（100 和 1,000 次出行查询次数相同的测试通过）；孤立参与记录跳过；matchedParticipationIds 只含满足条件的记录；排序为进行中在前，再按匹配记录的最晚离开日期倒序，界面 expandRows 再按行排序。
- DataChanged 的 profileIds 为改动前后参与人的并集（含被移除的人）；出行 updatedAt 用注入的 now()。
- 日志只经 logErrorCode；筛选和搜索条件只在组件内存，URL 参数只有 tab；没有 fetch、XMLHttpRequest 或新的网络请求（trips.spec.ts 沿用夹具的网络和 CSP 检查）。
- i18n：键一致性、整句插值、英文 _one 和 _other、中文无后缀都有测试；DocumentsSection 的证件名已改为整句插值。
- Dialog 的 dismissible 已实现并有 4 个测试；TripForm、预览对话框、删除对话框在提交中都传 dismissible 为 false。
- 偏离说明总体与代码相符（TripDateRange、"改谁"在表单之前弹出、单人出行直接应用、DUPLICATE 保护等都核对过），不准确之处见上面第 4 条 Minor。
- 我没有逐项重跑 Firefox 和 WebKit 项目；code-summary 第 4 节已如实说明这两个只在每周工作流中运行。

### Summary

实现与功能规格、NFR 设计一致：校验、计划、事务和 STALE 处理都在存储层，预览与确认共用同一份计划，测试、lint、构建和端到端我都重新跑过并通过。主要问题是追溯文件漏了 NFR4.3、NFR10.4、NFR11.3、NFR11.4、NFR13.3、NFR14.3 六个编号，其余是可以顺手修的 Minor；没有 Critical，Major 只有 1 条，所以判定为 READY。
