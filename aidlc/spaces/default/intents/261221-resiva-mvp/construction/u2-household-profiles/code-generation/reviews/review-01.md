## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明没有给出 `Date for this review:` 一行，此处不填日期
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/code-generation/traceability.json > coverage 中 AC2.4.3 | AC2.4.3 是"结束日期早于开始日期时保存被拒绝并说明原因"，对应 V1 和 T3。追溯表把它的目标写成 `apps/web/src/features/family/coverageGap.ts`。该文件只判断"记录覆盖是否有空缺"，和这条验收标准无关。真正实现它的是 `packages/domain/src/contracts/validation.ts` 中 `validateStatusPeriodInput` 的 `END_BEFORE_START` 检查，以及对应的单元测试。 | 把 AC2.4.3 的目标改为 `packages/domain/src/contracts/validation.ts`，必要时加上覆盖 T3 的测试文件，使追溯真实反映覆盖关系。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/code-generation/code-generation-plan.md > Step 15 | Step 15"说明和对照"仍是 `[ ]`，其余 14 步都已勾选。`code-summary.md` 已写明回滚说明、U1 追溯更正、偏离和未运行的测试，所以内容实际已完成，只是计划状态没有同步。 | 把 Step 15 勾为已完成，让计划状态与交付一致。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/code-generation/traceability.json > coverage 中 NFR6.7 | NFR6.7 的验证方式是"单元测试检查使用索引查询"。仓储实现确实按 `profileId` 和 `tripId` 索引批量查询（`countPersonRecords` 使用 `where(...).anyOf`），但 `householdFacts-u2.test.ts` 里没有断言查询走索引或不扫全表的测试。追溯表却标成 `OK`，目标只写了源文件。 | 补一个断言索引查询的测试（例如监视 `toArray` 不在出行全表上被调用），或把 NFR6.7 的状态改为"结构已实现、检查未写"并在总结里说明。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/code-generation/traceability.json > coverage 中 AC2.7.2 | AC2.7.2 要求无效起止日期被拒绝。目标写的是存储测试 `householdFacts-u2.test.ts`，它确实覆盖了 T15（日期顺序、将来的开始日期）。`contracts-u2.test.ts` 里的校验正反例也覆盖，但没有列入目标。内容不算错，只是只列了一半。 | 可以在目标里补充 `packages/domain/test/contracts-u2.test.ts`；不补也不影响正确性。 | New |
| R-05 | Minor | apps/web/src/features/family/DocumentsSection.tsx > 第 31 行附近的证件显示文字 | 证件名用模板字符串拼接：类型文字加 ASCII 括号加昵称。中文界面里括号应是全角，且拼接没有走 `t()` 的整句插值，和计划里"整句插值"的做法不一致。昵称由 `t()` 之外拼入，也绕过了 i18next 的转义，不过 React 文本节点本身会转义，不构成注入。 | 改为一条带变量的文案键，例如 `documents.withNickname`（"{{type}}（{{nickname}}）"），两种语言各一套模板。 | New |
| R-06 | Minor | apps/web/src/features/family/ManageSection.tsx > DeletePersonDialog 和 DeleteBody | 删除请求发出后（`deleting` 为真），对话框仍可用 Esc 或右上角关闭键关掉。事务不会因此中止，但用户会看不到结果，也看不到失败提示。计划写明的是"提交后禁用"，这里只禁用了确认按钮。 | 删除进行中屏蔽 `onOpenChange` 的关闭，或同时禁用取消和关闭键。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/code-generation/traceability.json > coverage 中 NFR5.2 | NFR5.2（360 px 下触摸目标不小于 44×44 px）在 U2 的 NFR 文件里标的负责单元是 U2，追溯却标为 Deferred 到 u8-release。`code-summary.md` 第 7 节已如实列为偏离，所以不是隐瞒。但这是把本单元的验收项推后，需要产品负责人知情。 | 在批准时请产品负责人确认这次推后；或在 U2 内补一条量 44 px 的端到端断言。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `npx vitest run packages apps/web/src/features/family` | 17 个文件、203 个测试全部通过 | 领域、存储、文案和人员详情组件测试在审阅时重新运行通过；全量 `npm run verify`（含端到端）没有重跑，采信 `code-summary.md` 的记录 |
| `grep` 控制台输出和网络调用（`console.`、`fetch(`、`XMLHttpRequest`、`sendBeacon`、`WebSocket`、`EventSource`） | 非测试源码里只有 `logErrorCode.ts` 调用 `console.error`，没有任何网络请求调用 | `logErrorCode` 只接收 `ErrorCode` 联合类型，类型上就排除了昵称、日期和备注；`save.ts` 和各处 `.catch` 都只传代码 |

### 逐项核对结果

- **计划步骤**：Step 1 至 14 已勾选，且能在代码和测试里找到对应实现；只有 Step 15 未勾选（见上表 Minor）。
- **V1 至 V10 在仓储层执行**：V1、V3 在 `validateStatusPeriodInput`，V4、V6 和 V8 在对应的 `validate*Input`，V2、V5、V7 和 V9 在 `saveStatusPeriod` 与 `saveRange` 里用 `findRangeOverlap(siblings, input, id)` 检查，编辑时排除自身，重叠返回带 `conflictingId` 的 `STATUS_OVERLAP` 或 `SPECIAL_OVERLAP`。每个写方法都先校验再进事务，不依赖界面。T7、T15 至 T18、T20 有存储测试。
- **V10**：`saveTrip` 和 `applyTripChange` 的事务都包含 `people` 表，用 `findArchivedNewParticipants(existing, next, archived)` 只检查新加入的参与人。新建时 `existing` 为空，编辑时用库里已有的参与记录。T20、T21 有测试，编辑已归档者的已有出行可以保存。
- **`deletePerson`**：一个 `rw` 事务覆盖八张表。先在事务内用 `countPersonRecords` 收集出行 id，再依次删除状态、覆盖、例外、排除期、证件和本人参与记录，之后才检查剩余参与人并删除空出行，最后删人员。删除顺序正确，不会漏删只有他一人的出行。T14 通过让 `trips.bulkDelete` 在参与记录删除之后抛错，证明整体回滚、数据不变、不发通知。通知在事务提交后发出，`profileIds` 含同行的人。
- **迁移 v2**：`MIGRATION_V2` 只新建三张带 `profileId` 索引的表，`upgrade` 只把 `households` 和 `settings` 的 `schemaVersion` 改成 2。新建库时 `db.ts` 和 `settingsRepository.ts` 直接写 `SCHEMA_VERSION`（等于 2）。`migrations.test.ts` 验证了数据保留、新表存在、版本值、旧实例打开行为和 `onBlocked`。回滚说明如实标注"只在 fake-indexeddb 观察到，没有真实浏览器验证"。
- **错误日志**：所有输出只经 `logErrorCode`。`PersonDetail.test.tsx` 在存储失败、删除失败和校验失败三条路径上断言日志不含昵称、日期或人员 id。
- **无网络请求**：源码里没有任何网络调用，与 NFR1.3 一致；端到端的请求检查由 `household.spec.ts` 负责，本次没有重跑。
- **i18n**：键一致性测试去掉复数后缀再比较；英文带 `count` 的键都有 `_one` 和 `_other`；中文无后缀；变量一致；`formatPeriod` 和 `validation.*OVERLAP` 用整句模板，两种语言都有测试。唯一不一致处是 `DocumentsSection.tsx` 的拼接（见上表 Minor）。
- **偏离的如实报告**：`code-summary.md` 第 7 节列出的偏离（细分代码、`certainty` 收紧、`deleteSpecialRecord` 取值、出行列表不加"已归档"标记、颜色选择器、NFR5.2 推后、误用 `sed -i`）与代码一致，没有发现未报告的偏离。

### Summary

U2 的核心约束（V1 至 V10 在仓储层执行、`deletePerson` 的事务原子性和顺序、V10 只检查新参与人、迁移 v2、只记录错误代码、没有网络请求）都在代码里落实，测试重跑通过，因此给 READY。需要处理的主要是追溯表：AC2.4.3 的目标指错了文件，NFR6.7 标 OK 但没有对应的检查测试；其余是计划状态、文案拼接和删除对话框的小问题。
