## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T22:16:34Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-requirements/security-requirements.md > NFR2.18；tech-stack-decisions.md > 表中"文件"一行 | 要求写成"读出后不是有效 UTF-8（`TextDecoder` 的 `fatal: true`）时报 `INVALID_FILE`"，同时技术栈又指定用 `File.text()` 读内容。`File.text()` 在内部按 UTF-8 宽松解码，遇到非法字节只会换成 U+FFFD，不会报错，所以"非 UTF-8 报 `INVALID_FILE`"（T6 的最后一项）永远测不出，非法字节还会悄悄进入昵称和备注。BOM 也在 `File.text()` 里被去掉，规格第 3.1 节"开头的 BOM 去掉"没有对应的做法。 | 改为：先检查 `File.size`，再用 `File.arrayBuffer()` 读字节，用 `new TextDecoder('utf-8', { fatal: true })` 解码（说明 BOM 由解码器去掉，`ignoreBOM` 为默认值）；同步修改技术栈"文件"一行；验证里加：带 BOM 的文件、含非法字节（例如 0xFF）的文件、重复 BOM。 | Unresolved |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-requirements/security-requirements.md > NFR12.8 | 要求"失败只用 `logErrorCode` 输出 `IMPORT_FAILED` 等错误代码"，但现有 `apps/web/src/lib/logErrorCode.ts` 的 `ErrorCode` 只有 `StorageFailureReason`（`QUOTA_EXCEEDED`、`DATABASE_UNAVAILABLE`、`TRANSACTION_ABORTED`、`CORRUPT_DATA`、`UNKNOWN`）加 `STORAGE_OPEN_FAILED`、`STORAGE_WRITE_FAILED`、`VERSION_CHANGE`、`ENGINE_ERROR`、`PLANNER_FAILED`、`RENDER_ERROR`、`CHUNK_LOAD_FAILED`。`IMPORT_FAILED` 不在其中，类型检查会失败；"等"也没有说明还有哪些代码，也没有说明要不要给文件级失败（`FILE_TOO_LARGE`、`INVALID_FILE`）输出代码。 | 在 NFR12.8 里写明 U7 新增的 `ErrorCode` 成员的完整清单（例如 `IMPORT_FAILED`，以及是否输出文件级代码），并要求同步修改 `logErrorCode.ts`；验证里加类型检查和控制台输出只含 `RESIVA_ERROR <代码>`。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-requirements/performance-requirements.md > NFR6.24；security-requirements.md > NFR8.13 | "对 `people` 和 `tripParticipations` 的读取次数不随组数增长"在 fake-indexeddb 上没有可用的计数方法：Dexie 的 `reading` 钩子按行触发，行数本来就随数据增长；规格也没有说明数什么。另外 NFR8.13 要求在事务里检查批次标记唯一，而 `tripParticipations` 的索引只有 `id, tripId, profileId`（`migrations/index.ts`），`source` 没有索引，NFR3.9 又禁止改结构，所以这个检查只能是整表扫描。`loadPlanContext` 只读涉及的人，不覆盖其他人的参与记录，扫描必须单独做，它也是一次对 `tripParticipations` 的读取，与"读取次数不随组数增长"的断言互相影响。 | 把断言改成可实现的形式：对 `db.people.bulkGet`、`db.tripParticipations.where('profileId').anyOf` 和 `loadPlanContext` 做调用次数监视，要求整次导入各只调用 1 次，与组数无关；明确标记唯一性检查是一次独立的 `tripParticipations` 全表扫描（只扫一次，不在每组里重复），并在 NFR6.24 里把它的耗时算进 3 秒预算（20 人每人 1,000 条已有出行时约 2 万行）。 | Resolved (reviewer) |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-requirements/security-requirements.md > NFR2.18、NFR2.19（威胁表） | CSV 解析器的算法性质没有成为要求。威胁表没有列出：灾难性回溯（对单元格或行用正则时）、一个 1 MB 文件在 5,000 行上限之前就已经完整解析再拒绝（"读出后数据行超过 5,000 行"在整个文件解析完之后才检查）、单独的回车（旧式行尾）、NUL 字符、行内的 BOM、1 MB 全是空行或全是空单元格。规格第 3.1 节只承诺 CRLF 和 LF 行尾。另外规格第 3.3 节第 5 步写"两两比较"，5,000 行同一个人时是 O(n²)，NFR6.23 的 1 秒基准没有约束算法复杂度。 | 在 NFR2.19 里加：解析是单遍线性时间，不使用对内容的正则；读到第 5,001 个数据行或第 51 个单元格就立即中止；规定单独的回车和 NUL 的处理（接受或报 `INVALID_FILE`）；在 NFR6.23 里要求第 5 步按人排序后扫描（O(n log n)），而不是两两比较。验证里加：1 MB 的空行、引号地狱输入（大量交替引号）、仅 CR 行尾、含 NUL 的文件，并设耗时上限。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-requirements/performance-requirements.md > NFR6.23 | "主线程上任何一次连续执行不超过 50 ms，每 500 行让出一次"与功能规格第 7 节不一致：`parseTripCsv(text)` 和 `validateImportRows(rows, context)` 是同步纯函数，签名里没有分段或让出的方式；而 1 MB 的解析本身就是一次不可分的同步调用。"不超过 50 ms"的验证方式只是"断言有让出"，没有测量。 | 说明让出怎样实现（例如 `validateImportRows` 改为分块调用或由 `apps/web` 分批传入行），并写明解析的 50 ms 要求是否包含在内；验证方式加长任务（Long Tasks）观测或明确标为 U8 实测项。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-requirements/traceability.json > NFR13 | NFR13 的覆盖目标写成 `NFR8.14`，U7 没有以 NFR13 开头的详细编号（前面的单元用到 NFR13.5），文案要求（不出现"合格 / 不合格"）只靠 NFR8.14 的"文案词语检查"，没有双语（中英）覆盖的明确验证。 | 新增 NFR13.6（日历和导入文案在中英两种语言里都不含"合格"、`eligible`、`qualified`，对应 T13），并让 NFR13 指向它。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u7-import-calendar/nfr-requirements/tech-stack-decisions.md > 表中"文件"一行 | 该行仍写"`File.text()`"，与 security-requirements.md 的 NFR2.18（明确禁止 `File.text()`）矛盾，按技术栈文档实现的开发者会选错读取方式。 | 把该行改为 `File.size`、`File.arrayBuffer()`、`TextDecoder`（`fatal: true`），并在 NFR2.18 的验证里补一个重复 BOM 的文件用例。 | New |

> R-01 Reviewer note: NFR2.18 已改为 `File.arrayBuffer()` 加 `TextDecoder('utf-8', { fatal: true })`，BOM 的处理和验证用例也有了，主要问题已解决。但 tech-stack-decisions.md 表中"文件"一行仍写 `File.text()`，与 NFR2.18 直接矛盾，且验证里只有"带和不带 BOM"，没有重复 BOM 的用例。降为 Minor。

> R-02 Reviewer note: NFR12.8 列出完整的三个新增代码（`IMPORT_READ_FAILED`、`IMPORT_FAILED`、`CALENDAR_FAILED`），写明文件级失败不记日志，并要求类型检查和控制台输出断言。现有 `logErrorCode.ts` 的 `ErrorCode` 联合类型确实需要这三项，要求是明确可实现的。

> R-03 Reviewer note: NFR6.24 改为用依赖注入包装统计 `loadPlanContext` 的调用次数（5 组和 500 组都是 1 次）；NFR8.13 与 NFR6.24 明确批次标记扫描是事务内一次独立整表扫描，并计入写入耗时预算。

> R-04 Reviewer note: NFR2.19 规定单遍状态机、不用正则、单独 CR、NUL、全空行、第 5,001 行立即停止；NFR2.20 把第 5 步改为按人排序后一次扫描，并要求与两两比较的参考实现对拍和耗时上限。

> R-05 Reviewer note: NFR6.23 说明了分段形式、每 500 行用 `setTimeout(0)` 让出、同步签名保留为便捷形式，并用组件测试断言有让出，数值留给 U8 实测。

> R-06 Reviewer note: 新增 NFR13.6，traceability.json 中 NFR13 已指向它；文案词语检查和范围说明断言已写明。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| sensor-traceability（主持人已运行） | pass: true | 追溯文件结构有效；NFR13 现在指向 NFR13.6，与正文一致。 |

### Summary

上一轮的四个 Major 已全部解决，没有 Critical，仅剩一个 Minor 的文档不一致（技术栈表仍写 `File.text()`），不阻塞实现。
