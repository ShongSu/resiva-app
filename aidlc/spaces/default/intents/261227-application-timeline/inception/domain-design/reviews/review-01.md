## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-27T20:48:17Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261227-application-timeline/inception/domain-design/components.md > component CalculationProvider（以及 ADR-003 in decisions.md） | 设计只让 CalculationProvider 忽略 application 通知，以满足 NFR3。但 apps/web/src/features/planner/PlannerProvider.tsx 的订阅同样只跳过 settings，其他任何通知都会令 reloadTick 加一，重新加载全部计划。所以每次保存申请，规划器仍会重新加载，NFR3 只做到一半，目录里也没有这个组件。 | 把 PlannerProvider 作为要改的现有组件加入目录，让它和 settings 一样忽略 application，并在 NFR3 的测试里同时验证计算缓存和规划器没有因 application 通知而重跑。另外逐个核对其他"除 settings 外都响应"的订阅方（例如 usePersonSnapshot，ADR-003 已接受它重读）。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261227-application-timeline/inception/domain-design/components.md > component ApplicationsSection 和 ApplicationProgressCard 的 depends_on（DataChangeBus 一行） | 两个界面组件只订阅 application 通知。恢复备份和清空数据发出的是 restore 和 reset，不是 application，所以这两个通知之后申请内容已变，而卡片和分组不会刷新。现有的 DocumentReminders 订阅 document、person、restore、reset，说明总览组件需要这几类。人员被删除时发的是 person。 | 写明两个组件订阅的通知种类：application（按受影响人员），加上 restore、reset 和 person。同时把 BackupService 补成 DataChangeBus 的调用方，它实际发出 restore 和 reset，目录里还没有这条依赖。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/domain-design/components.md > component SchemaMigration 的 behaviour，以及 component BackupService | "旧恢复点先升级再检查表是否齐全"写在 SchemaMigration 名下。实际要改的是 packages/persistence/src/dataTransaction.ts 里的 rawTablesOf，它在 getRestorePoint（预览）和 loadRestorePointTables（恢复）两处都先于 migrateTables 被调用，这个文件属于 BackupService。BackupService 的 behaviour 没提这件事，FR6.4 的预览和恢复两条路径都会失败。 | 把这条行为和两个调用点移到 BackupService 的 behaviour，SchemaMigration 只保留升级步骤。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/domain-design/components.md > component HouseholdFacts 的 behaviour，以及 Rationale 表 | 几处契约要改，但没有组件写明归属：@resiva/domain 里的 HouseholdFactsRepository 接口（新方法）、DeletePersonSummary（FR6.5 要在确认里显示申请数，需要新增字段）、DATA_CHANGE_KINDS、packages/domain/src/contracts/backup.ts 里的 BACKUP_TABLE_NAMES 与每表行结构。此外 deletePerson 的事务表清单是手写的，漏写申请表会在事务里报错。另外 Rationale 称 HouseholdFacts 是"唯一的数据拥有者"，而实体表把 Application 归给 ApplicationRecords，两处说法不一致。 | 在 behaviour 里列出这些契约改动和各自归属，写明 deletePerson 的事务表清单要加申请表，并把 Rationale 的措辞和实体归属统一（规则形状归 ApplicationRecords，存储行归 HouseholdFacts）。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/domain-design/components.md > component ApplicationsSection 和 ApplicationProgressCard 的 dependents，以及开头"其他现有组件不变" | 两个新界面组件的 dependents 都是 []，没有调用方。实际上人员详情页（要加"申请"分组）、总览页（要放卡片）、删除人员的确认界面（要显示申请数）、i18n 词表都要改，目录却说其他现有组件不变。 | 把宿主组件加入目录，或在文中写明这几处是界面接线，不作为领域组件，并改掉"其他现有组件不变"的说法。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/domain-design/components.md > entity ApplicationStep | identifier 写成"application id + position"，但 application id 不在该实体的 attributes 里。FR2.4 的同日排序靠"加入顺序"，目录没有说 position 是什么：是否就是列表下标，编辑日期或删除步骤后是否重新编号。 | 把 identifier 写成该实体自己的属性（例如 position），说明它是加入顺序、在申请内唯一，编辑和删除时的处理规则写进 ApplicationRecords 的 behaviour。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261227-application-timeline/inception/domain-design/traceability.json > FR6.6 | FR6.6 要求出行 CSV 和计算报告不含申请，被映射到 HouseholdFacts。这个组件并不导出 CSV 或报告，真正的保证是这两处不读申请表。 | 把 FR6.6 改成 N/A 并写明原因，或映射到明确的测试责任。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| components.md 的 YAML 规则（人工核对，未运行工具） | 通过 | 8 个组件名唯一；所有 component 和 owned_by 引用都已声明；depends_on 和 dependents 互相对称；没有自依赖，依赖图无环；每个实体有唯一归属和 identifier（ApplicationStep 的 identifier 见 Minor 一条）；两条 references 都在所属组件下声明。 |
| 对照项目源码 | 部分通过 | 通知机制、D1 到 D9 的表清单、版本升级的两个落点与源码一致。PlannerProvider 和 restore、reset 订阅两处与设计不符，见 Major 两条。 |

### Summary

组件划分和依赖图本身成立，YAML 规则都满足。两处 Major 都是对现有订阅方的遗漏，补上目录里的几行就能解决：规划器会因 application 通知重新加载，破坏 NFR3；卡片和分组在恢复或清空数据后不刷新。没有 Critical，Major 为 2 条，按规则判定 READY，建议在批准前处理这两条。
