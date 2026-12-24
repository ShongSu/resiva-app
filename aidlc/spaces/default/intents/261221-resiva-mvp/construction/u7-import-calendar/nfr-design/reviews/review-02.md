## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T22:27:51Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-design/performance-design.md > 第 2 节 汇总段 文件内比较 | 排序扫描的簇规则是"离开日期早于簇内最晚返回日就并入簇"，与现有 `tripsOverlap`（packages/domain/src/engine/overlap.ts）不等价。`tripsOverlap` 要求 A.离开 < B.返回 且 B.离开 < A.返回，所以当天离开当天返回的出行 B（离开=返回=d）与另一条 X（离开 d，返回 d+5）不重叠，而簇规则里 d < d+5 会把 B 并入簇，并把两行都标成 `ROW_OVERLAP`。离开日期相同时的排序先后还会改变结果：B 排在 X 前面时 B 单独成簇，排在后面时被并入。功能规格允许返回日等于离开日，并要求结果与行的顺序无关（T15），NFR2.20 也要求与两两比较结果相同。设计里"200 组随机数据对照慢版本"只有在随机数据覆盖当天往返和相同离开日期时才能发现这个差异，设计没有要求覆盖。 | 把簇规则改成与 `tripsOverlap` 完全一致：处理当天往返（离开=返回）和离开日期相同的情形，并规定相同离开日期时的稳定排序。在对照测试里明确加入这些边界用例：当天往返、离开日期相同、返回日等于另一条的离开日、进行中，不能只靠随机数据。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-design/performance-design.md > 第 3 节 写入 第 4、5 步；security-design.md > 第 2 节 整体回滚 | 写入路径的设计前后矛盾，并且不能达到 NFR6.24 的耗时目标。第 4 步说 `writeTripWithContext` "写入后把新出行加进 context"，并且 security-design 说它返回 `err` 时会转为抛出，也就是它自己做重叠检查并写入；第 5 步又说用 `bulkAdd` 对 `trips`、`tripParticipations` 各一次写入全部记录。实现者无法判断逐组写入和批量写入由谁负责，有重复写入或只批量写一半的风险。另外，现有 `writeTripInTx` 里的 `findTripParticipantIssues` 对每个参与人都扫描此人的全部已有出行（`filter`、`map`、`findTripOverlap` 里的排序，每次 O(m)）。5,000 行同一人、已有 1,000 次出行时，约有 1,750 万次 `tripsOverlap` 调用，每次两次日期解析；再加上第 3 步的重新检查是第二遍。设计的排序扫描 O(n log m) 只用在预览，写入路径没有同样的估计，4 倍降速下 3 秒的目标没有依据。 | 明确 `writeTripWithContext` 的职责：要么只构造记录、不再做重叠检查（重叠已由第 3 步的重新检查完成），由 `importTrips` 统一 `bulkAdd`；要么写明它如何用已排序的结构做 O(log m) 检查。写清第 3 步和第 4 步谁做重叠判断、谁往 context 里追加。给写入阶段补上耗时估计和 5,000 行同一人加 1,000 次已有出行的规模测试。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-design/traceability.json > upstream_ids 与 coverage | 本单元 NFR 需求（tech-stack-decisions.md）里还有 NFR4.6、NFR9.5、NFR10.7、NFR11.8、NFR14.6，traceability 的 `upstream_ids` 和 `coverage` 都没有列出。其中 NFR10.7 只在 security-design 第 6 节提到，没有对应的 coverage 行；NFR4.6 要求预览数量和检查进度用 `aria-live="polite"` 读出、键盘可完成全流程，而分段检查（每 500 行让出）正好需要进度状态的设计，性能设计和安全设计里完全没有；NFR11.8（中英文案键一致、整句插值、模板固定英文列名、带 BOM）也没有任何设计措施。上游阶段的 traceability 把这些 NFR 列为 OK，本阶段把它们丢了。 | 把 NFR4.6、NFR9.5、NFR10.7、NFR11.8、NFR14.6 加入 `upstream_ids` 和 `coverage`，并在设计文档里写出对应措施。至少为 NFR4.6 设计分段检查的进度状态（含 `aria-live`）和对话框焦点管理，为 NFR11.8 设计文案键和 BOM 的验证位置；确实只属于界面单元阶段的，用 `N/A` 写明理由。 | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-design/security-design.md > 第 3 节 不留下原始文件 | 检查是每 500 行让出一次的异步循环，设计只说关闭对话框时把状态设为 `null`，没有写取消机制。检查期间用户关闭对话框，或再选另一个文件，旧的循环会继续运行，并可能在清空之后重新把解析结果写回状态，与 NFR3.9 的"关闭后不再持有文件内容"冲突，也会让预览显示旧文件的结果。 | 设计一个取消令牌或批次序号：关闭、取消和重新选文件时使旧循环停止，旧循环的结果不得写回状态；在组件测试里覆盖"检查中途关闭"和"检查中途换文件"。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-design/performance-design.md > 第 4 节 日历 | 日历需要的计划参与记录（再经 `clipPlannedToFuture` 裁剪后传入 `normalizeDays`）从哪里读、`DataChanged` 的哪些种类（`trip`、计划转换等）会触发重读，设计没有写，只写了快照读取。该节还留着一句"沿用……吗？不沿用"的自问自答。 | 补上计划数据的读取来源和触发重读的通知种类；整理该节的文字。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-design/performance-design.md > 第 3 节 写入 开头 `importTrips(groups, markerFactory)` | 功能规格第 5 节和第 8 节写的签名是 `importTrips(groups, batchMarker: string)`，这里改成了注入 `markerFactory`（因为要在事务里查重并重新生成）。上游规格没有同步，Code Generation 的实现者会看到两个签名。不阻断：`ImportSummary` 里仍有 `batchMarker`，行为一致。 | Code Generation 前在 C6 契约写回处把签名统一为 `markerFactory` 形式，或在 `code-summary.md` 里注明这一调整。 | New |

> R-01 Reviewer note: 已放弃"簇"，改为对每一行单独查询的重叠索引。我按 `overlap.ts` 里 `tripsOverlap` 的定义逐情形核对：离开日更早时看前缀最大返回日是否大于 d；离开日相同时重复或两边都大于 d；离开日更晚时看下一个离开日是否小于 r。三种情形与 `tripsOverlap` 等价，当天往返、相同离开日、进行中（无穷远）都覆盖。结果与顺序无关，并有两两比较的参考实现、10 天内随机数据和打乱顺序的对照测试。

> R-02 Reviewer note: 职责已分清：`buildTripRecords` 只生成记录（同步，不检查、不写），重新检查由 `checkGroupsAgainstContext` 用索引做 O(log m) 查询，写入只在第 5 步两次 `bulkAdd`。已补分步耗时表和规模测试（5,000 组、同一人已有 1,000 次出行，断言调用次数和结果，另在 Node 里对第 3 步计时）。耗时仍是假设，设计里已写明由 U8 实测。

> R-03 Reviewer note: `traceability.json` 的 `upstream_ids` 和 `coverage` 已含 NFR4.6、NFR9.5、NFR10.7、NFR11.8、NFR14.6，对应 security-design 第 6 至 9 节的具体措施（aria-live 节流与焦点、文案键与 BOM 测试、覆盖率门槛）。

> R-04 Reviewer note: 已设计 `AbortController` 加检查序号，旧检查结果丢弃；组件测试覆盖检查中途关闭和中途换文件。

> R-05 Reviewer note: 第 4 节已写明计划数据来源（`listPlannedTrips`，只取 `planned`，经 `clipPlannedToFuture`）和触发重读的 `DataChanged` 种类。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| sensor-traceability | 未运行（按任务说明，主机已报告 pass: true、gaps 为空） | 人工核对：`upstream_ids` 与 `coverage` 的 21 个编号一一对应，包含此前缺失的五项。 |

### Summary

此前三个 Major 和两个 Minor 都已修复；重叠索引与现有 `tripsOverlap` 等价，写入路径职责清楚，只剩一条不阻断的签名同步问题，开发者可以据此实现。
