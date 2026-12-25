## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-24T14:03:46Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-requirements/security-requirements.md > NFR8.16（resetAll） | NFR8.16 要求重置"清空 13 张数据表"，其中包括 `households`，只写入默认设置，没有重建 Household。现有代码里 Household 只在 `openDatabase` 的 `ensureHousehold` 里建立（packages/persistence/src/db.ts），而 `householdFactsRepository.readHouseholdId` 用 `households.toCollection().first()` 取 id，取不到时 `parseRow` 抛 `CORRUPT_DATA`。重置之后应用回到首次引导、不重新打开数据库，新建第一个人会直接失败。NFR8.16 的验证方式只检查"数据不变"和恢复点结果，抓不到这个问题。 | 在 NFR8.16 增加：重置事务在清空后同一事务内写入一条全新的 Household（`schemaVersion` 为当前版本）。验证里加一条存储测试：重置之后不重新打开数据库，直接创建第一个人并成功；同时断言重置后 `households` 恰好一行。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-requirements/performance-requirements.md > NFR7.7（备份文件大小估算与 20 MB 上限） | "规模基准的备份约 6 MB"没有计算依据，而且备份是缩进两格的 JSON，每个字段一行。规模基准有约 20,000 条参与记录，一条参与记录有 8 个字段、每行带 10 个以上缩进空格和 36 字符的 UUID，一条约 350 字节，再加上同样量级的出行行，合计约 12 至 14 MB，约为文档估算的两倍。恢复点共约 18 MB 的估算同样偏低。更严重的是：应用自己导出的文件一旦超过 20 MB（略大于基准的家庭就会），恢复时会被自己的 `FILE_TOO_LARGE` 拒绝，用户存了备份却恢复不了。文档对导出端超限没有任何要求。 | 按实际字段和缩进重新估算文件大小并写出算式；要么把恢复上限调到相对基准有明显余量的数值，要么要求导出时用同一上限检查生成的文本，超限时给出明确提示而不是静默生成无法恢复的文件。加一条测试：规模基准的导出文件大小低于恢复上限，并留出至少一倍余量，或导出超限时有明确拒绝。同步修正恢复点 3 份副本的存储估算。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-requirements/security-requirements.md > NFR8.15、NFR8.16、NFR8.18（恢复点内容与损坏行） | 功能规格第 2 节规定恢复点的 `payload` 与导出用同一个函数生成，该函数会剔除严格校验不通过的行及其依赖行。NFR8.15、NFR8.16 随后清空全部 13 张表。库里已损坏但仍留在磁盘上的行（以及它们的整个人员、出行依赖链）既不在恢复点里，又被清掉，无法再找回。上游 NFR8 要求"不会悄悄删除事实"。这里只有导出要求提示"有 N 条记录无法读取"，恢复和重置没有要求。 | 在 NFR8.15、NFR8.16 增加要求：建恢复点时如有被剔除的行，在确认前向用户显示数量，并在恢复或重置成功后的提示中再说一次；或者要求恢复点保存原始行而不做剔除。验证里加存储测试：库里放一条损坏行，恢复或重置前后用户能看到被丢弃的条数。 | Resolved (reviewer) |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-requirements/performance-requirements.md > NFR6.29 与 NFR8.18（importTrips 加恢复点） | 规格要求 `importTrips` 在同一事务里建 `before-import` 恢复点，事务表集扩大到 13 张数据表加恢复点表。现有实现（packages/persistence/src/dataTransaction.ts）的事务只含 `people`、`trips`、`tripParticipations`，U7 的 NFR6.24 要求 5,000 行导入在 3 秒内完成（4 倍降速）、fake-indexeddb 少于 5 秒，并按"只调用一次 `loadPlanContext`"验收。现在每次导入都要先读出并校验全部约 40,000 行、生成约十几 MB 的 payload、写入恢复点、必要时删旧点，这些成本没有任何性能目标，也没有说明 NFR6.24 的目标和断言是否修改。U6 的 NFR8.18 只写了回滚。 | 在 U6 性能要求里为带恢复点的 `importTrips` 单独写目标（规模基准下的耗时、一次读每张表、一次写恢复点），并明确修订 U7 NFR6.24 的数值或写明它改为不含恢复点的部分；同时写明事务表集扩大为全部 13 张加恢复点表，验证里加存储测试：导入事务里每张表只读一次。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-requirements/performance-requirements.md > NFR6.29 的 CI 基准 | "fake-indexeddb 少于 8 秒"没有依据：该写入含约 40,000 行的 `bulkAdd`、全表读取、`structuredClone` 约十几 MB 的恢复点和 `clear`，U7 的 5,000 行上限已经是 5 秒。8 秒很可能达不到，或者成为不稳定的测试。 | 在代码生成阶段先实测一次，再把上限写成实测值的合理倍数，或改为只断言调用次数而不设墙钟上限。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-requirements/performance-requirements.md > NFR6.29 验证方式 | 要求"`put`、`add` 为 0 次"，但恢复点行本身要用 `add` 或 `put` 写入，与要求自相矛盾。 | 写明该断言只针对 13 张数据表，恢复点表单独说明写入方式。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-requirements/security-requirements.md > NFR8.15、NFR8.18 | `replaceAll` 自己不要求在入口再校验 payload（`importTrips` 就是在入口用 `ValidatedImportGroupSchema` 再校验），`getRestorePoint` 返回的 payload 也没有要求走与文件相同的严格检查。恢复点来自本地库，但可能来自旧版本或已损坏。 | 增加：`replaceAll` 在入口对 payload 做同一套严格校验和关联检查，恢复点的 payload 恢复前同样检查；验证里加测试：传入不合格 payload 时数据和恢复点不变。 | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-requirements/security-requirements.md > NFR8.15 至 NFR8.18 | 没有要求本地数据库 3 到 4 的升级（`MIGRATION_V4`）失败回滚、原数据不变的测试，也没有说明多个标签页同时打开时，一个标签页恢复或重置后其他标签页的界面如何处理（`DataChanged` 只在同一个标签页内）。 | 增加升级测试要求（已有数据升级后逐项不变）；写明其他标签页在恢复或重置后的处理方式，或明确不覆盖。 | Resolved (reviewer) |

> R-01 Reviewer note: NFR8.16 现在在重置事务内写入新的 Household 和默认设置，并有"重置后不重开数据库直接新建一个人"的存储测试。

> R-02 Reviewer note: NFR7.7 给出估算算式（约 9 MB），上限改为 50 MB，导出超过上限时不下载并提示，并有对应测试；恢复点存储估算改为 3 个约 27 MB。

> R-03 Reviewer note: NFR8.19 让恢复点保存原样行，不剔除损坏行；确认步骤提示无法读取的行数，并有存储测试和组件测试。

> R-04 Reviewer note: 新增 NFR6.32，单独写出带恢复点的导入目标（4 秒、CI 10 秒），修订 U7 NFR6.24，写明事务表集为 13 张数据表加恢复点表，并要求规模测试带恢复点运行。

> R-05 Reviewer note: NFR6.29 的 CI 上限 15 秒现在有依据（按 U7 的写入速率估算 8 至 10 秒加余量），并说明只拦复杂度退化。

> R-06 Reviewer note: 调用次数断言改为只针对 13 张数据表（`add`、`put` 为 0），恢复点表的 `add` 1 次单独写明。

> R-07 Reviewer note: NFR8.20 要求 `replaceAll` 入口对文件来源再校验，恢复点来源检查外层结构，并有直接调用的存储测试。

> R-08 Reviewer note: NFR8.20 加了版本 4 升级失败回退到版本 3 的测试；NFR8.21 写明多标签页的处理和不在 U6 覆盖的范围。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability（主机已运行） | pass: true，gaps 为空 | 未重新运行；NFR8.19 至 NFR8.21 和 NFR6.32 已列入 traceability.json 的目标。 |

### Summary

第 1 轮的 4 个 Major 和 4 个 Minor 问题在这一版里都已处理，且各有可测的验证方式。我没有找到新的阻断问题，开发者可以据此进入下一阶段。
