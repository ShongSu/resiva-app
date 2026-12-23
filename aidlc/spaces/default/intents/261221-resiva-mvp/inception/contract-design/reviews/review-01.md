## Review

**Verdict:** NOT-READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明没有给出 `Date for this review:` 行，此处不填写日期
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > C4 行为约定第 1 条（convertToActual） | 契约说转换后"把计划标为已转换"，重复转换返回 `CONVERSION_ALREADY_DONE`；但 components.md 的 ResidencyEngine 行为写的是"新建实际出行，成功后才删除计划"，PlannedParticipation 实体也没有任何"已转换"字段，C7 备份里的 `plannedParticipations` 同样没有。两种做法会得到不同的数据模型和备份格式。另外，新建实际出行（事实存储）和改动计划（计划存储）要在同一个 IndexedDB 事务里完成，但 C1 的 `saveTrip` 自己开事务，C6 也没有"转换"方法，契约没有说明两者怎样放进一个事务 | 二选一并写清楚：要么转换后删除计划（与 components.md 一致，重复转换时返回 `NOT_FOUND`），要么给 PlannedParticipation 加 `convertedTripId` 之类的字段，同时更新 components.md 的实体和 C7 的备份字段。再写明 `convertToActual` 由 `packages/persistence` 在一个覆盖出行和计划两个存储的事务里完成，并复用与 `saveTrip` 相同的内部校验函数；同时说明多条计划参与记录各自日期不同时，`confirmed` 的一组日期怎样应用到每个人 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > C1 接口、C6 `importTrips`、第 2 节依赖边 U7 → U3、U4 | 依赖边表说 U7 通过 C1 "重叠检查"复用 U3 的校验，但 C1 只在写入时（`saveTrip`、`applyTripChange`）做重叠检查，没有不写入就能检查的方法。FR17.2 要求导入前预览"与现有记录的冲突和重复"，U7 因此没有可用的接口，只能自己再写一套重叠逻辑或在预览时真的写入。C6 的 `importTrips` 也没有写明在事务内是否再做重叠检查、冲突时返回什么、同一文件内的行互相重叠怎么办，以及是否在同一事务里写 ImportBatch 记录 | 在 C1 里加一个只读的检查方法，例如 `checkTrips(inputs: TripInput[]): Promise<Result<TripCheckReport>>`，返回每行的重叠、重复和冲突记录 id，供 U7 预览使用；在 C6 写明 `importTrips` 在事务内用同一套检查再验一次，任何一行冲突就整笔返回 `TRIP_OVERLAP`（带行号和 `conflictingId`），文件内互相重叠也按冲突处理，ImportBatch 在同一事务内写入 | New |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > C1 `TripInput`、`TripChange`，C6 `BackupPayload`、`ValidatedTripRow` | 几个跨单元使用的类型没有定义结构：`TripInput`（U1 建立，U3、U5、U7 都调用）、`ValidatedTripRow`（U7 产生，交给 U1 负责的 C6）、`BackupPayload` 和 `RestoreSummary`（U6）。其中 `TripInput` 的形状决定数据模型：共享出行的日期是每个参与人各一组还是整次出行一组；`scope: 'this-person'` 修改目的地、目的或备注这类出行级字段时，是把这个人拆成一条新的出行，还是拒绝。备份文件也没有"读取、校验、迁移、预览"的入口：`NEWER_BACKUP_VERSION`、`INVALID_FILE`、`FILE_TOO_LARGE` 由哪个函数返回、FR16.2 的预览（人数、行程数、错误、冲突）从哪里来，都没有写 | 在第 3 节或 C1 中写出 `TripInput` 的结构（建议：出行级字段加 `participants: [{ profileId, departureDate, returnDate, ongoing }]`），并写明 this-person 修改出行级字段时的处理方式；为 `ValidatedTripRow` 和 `BackupPayload` 写出结构（`BackupPayload` 可直接引用 C7 的 `data`）；在 C7 加一个纯函数入口，例如 `parseBackup(text): Result<{ payload: BackupPayload; preview: RestorePreview }>`，写明它负责大小检查、zod 校验、版本判断和逐级迁移，返回上述三种错误代码 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > 第 1 节"错误"规则；C1 `listPeople`、`listTrips`；C2 `normalizeDays`、`listRuleDefinitions`；C4 `listScenarios`；C5 `get` | 第 1 节规定运行时检查不通过时按 `VALIDATION_FAILED` 返回，但上面这些方法直接返回数组或对象，不返回 `Result`，`listTrips(filter)` 和 `normalizeDays(snapshot, range)` 的输入检查失败时只能抛异常，与 Q5 的分法矛盾。另外，从本地数据库读出的数据 zod 检查不通过（数据损坏或迁移缺漏）时，是抛 `StorageFailure` 还是返回错误，也没有写。`normalizeDays` 有单独的 `planned` 参数，`EvaluationInput.options.planned` 又有一份，两处并存 | 让有输入参数的读取方法和 `normalizeDays` 也返回 `Result`，或明确写"这些方法的输入由类型保证，检查失败视为程序错误并抛出"；为读出数据检查失败加一种处理，例如 `StorageFailure` 的 `reason` 增加 `CORRUPT_DATA`；`planned` 只保留一处 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > 第 1 节"调用方式"、C2 开头 | 契约把存储接口定为异步（`Promise`），并让计算包不读取 AppSettings、由参数传入安全余量。这两点都合理，但与上游不一致：unit-of-work-dependency 集成点表写"同步调用存储接口"，components.md 中 ResidencyEngine 对 HouseholdFacts、AppSettings 的依赖都标 `style: sync`，并写"读取入籍安全余量" | 在契约里写一句这是有意调整及原因，或者把上游两份文档的对应处改过来，免得构建阶段按上游写成同步接口 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > C1 开头、C5 `LocalSettings`、C7 兼容规则 | C1 说覆盖 HouseholdFacts 的全部实体，但没有任何读写 Household（`displayName`）的方法，C7 备份却要导出 `household`。C5 的 `LocalSettings` 少了 components.md 中的 `id`。`schemaVersion` 同时出现在 Household、LocalSettings 和备份文件里，C7 说本地数据"使用同一套 schemaVersion"，但没说以哪一个为准 | 写明 Household 由 persistence 在首次启动时自动建立，并加一个读取方法（第一版如果不能改名，也说明这一点）；补上 `id`；指定本地数据版本号存在哪一处，另外两处要么删掉，要么写明与它保持一致 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > C3 DataChanged | `kind: settings` 时 `profileIds` 应填什么没有写；任何设置写入（包括改语言、外观和导出备份后更新 `lastBackupAt`）都会让全部入籍结果失效，做了不必要的重算。订阅方怎样订阅（函数签名、取消订阅、事件对象由哪个包提供）也没有定义，U4、U5 和界面层都要用 | 在 payload 里加一个 `settingsKeys` 字段，或把会影响计算的设置单独列为一种 kind，只有安全余量变化时才让入籍结果失效；在 `packages/domain` 写出 `subscribe(handler): () => void` 之类的签名 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > C6 DataTransaction | `replaceAll` 说"先建恢复点"，同时又有独立的 `createRestorePoint`，不清楚由谁调用，可能建两次。`resetAll` 清空"全部组件"时是否也清空恢复点，没有写，而 `before-reset` 恢复点会因此一起被清掉。恢复点建好之后没有任何方法列出或用它恢复。FR18.3 写的是"执行过程中可以取消"，契约改成只能在确认前取消，没有说明这是有意的理解 | 写明恢复点只由 C6 方法在内部建立（或只由调用方建立，二选一）；写明 `resetAll` 保留恢复点或一并清除；如果第一版需要用恢复点恢复，补上 `listRestorePoints` 和 `restoreFrom(id)`；在 C6 注明对 FR18.3"执行过程中可以取消"的理解 | New |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > C8 列 `person`、`destinations`、`escaping` | 导入按昵称匹配人员，但 FR2.1 和 C1 都没有要求昵称唯一，同名时无法确定是谁，导出再导入也会出错。`destinations` 要求 ISO 3166-1 代码，但 Trip.destinations 在 components.md 和 C1 中没有规定格式，如果界面允许自由文字，导出时就写不出代码。导出时加在单元格前的单引号，导入时是否去掉也没有写 | 在 C1 加"同一家庭内昵称唯一"的校验和错误代码，或者在 CSV 里改用别的人员标识；写明 Trip.destinations 在领域模型里就存 ISO 两位代码；写明导入时去掉防公式用的前导单引号 | New |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/inception/contract-design/contract-summary.md > 第 2 节依赖边表、第 3 节 `CONVERSION_ALREADY_DONE` | 依赖边 U2 → U1 和 U3 → U1 都列了 C6，但 U2 的删除人员和 U3 的共享出行都走 C1，不用 C6 的恢复、重置或导入。`CONVERSION_ALREADY_DONE` 引用 FR7.3，但 FR7.3 只说计划不影响实际天数，"重复转换不会生成两条实际出行"来自 unit-of-work 的 U5 负责项 | 从这两条边里去掉 C6（或写明用到它的哪个方法）；把该错误代码的出处改为 unit-of-work U5 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 无 | 未运行 | 派发说明和本阶段没有列出校验工具；以上发现都来自逐条对照上游文档 |

### Summary

契约覆盖了依赖图的全部 7 条依赖边和集成点表的全部 6 个集成点，实体与 components.md 基本一致，需求编号引用除一处外都正确，产品负责人的 Q1 至 Q7 决定也都落实了。不能直接交给构建阶段的原因有三处：计划转实际与 components.md 矛盾，且缺少跨存储事务的说明；U7 导入预览没有可用的只读重叠检查；`TripInput` 和备份读取入口等跨单元类型没有定义结构，其中共享出行"只改这个人"的语义会影响数据模型。这三处补清楚后即可视为 READY。
