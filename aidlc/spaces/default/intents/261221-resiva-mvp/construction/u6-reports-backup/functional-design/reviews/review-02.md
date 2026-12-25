## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-24T13:56:19Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/functional-design/functional-spec.md > 3.4 写入、6 重置所有数据 | 规格说恢复后"语言相同"、重置后"应用回到首次使用引导"，但现有代码做不到。`App.tsx` 把设置读一次放进 React state（`settings`），只在 `updateSettings` 里更新，引导开关 `onboarding` 也只在初始化时算一次。`AppContext` 的 `usePeopleList` 在 `restore`、`reset` 事件上只重读人员，不重读设置。恢复或重置写入数据库后，界面语言、外观和引导状态都停在旧值，T2、T10 的期望不成立。`frontend-components.md` 第 3 节也只写"成功后跳到引导"，没有说谁来刷新设置和引导状态。 | 在规格和组件文档里写明：`App` 订阅 `restore`、`reset`，重新读取设置并更新 `settings`、语言和主题；重置后把 `onboarding` 置为真（人员为空且 `onboardingCompleted` 为假）。同时把这条列入 `App.tsx` 的改动清单和 T2、T10 的验证步骤。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/functional-design/functional-spec.md > 7 CSV 出行清单导出（防公式前缀、"可以原样再导入"）、T12 | 导出和 U7 导入不能原样往返。契约 C8 的 U7 写回和 `validateImport.ts` 的 `stripLeadingQuote` 只对 `notes` 去掉开头单引号；规格却写"U7 导入时会去掉这个单引号"，并对所有以 `=`、`+`、`-`、`@` 开头的单元格加前缀。`purpose`（自由文字）或 `person` 以 `-` 或 `=` 开头时，导出为 `'-…`，导入后多出一个单引号。另一方面，本来就以 `'` 开头的备注，导出时不加前缀，导入时却被去掉一个字符。另外，规格允许单独导出已归档的人，而 U7 对已归档的人返回 `PERSON_ARCHIVED`，这样的文件不能再导入。T12 只覆盖了普通数据，测不出这些情况。 | 二选一并写明：（a）导出对所有被转义的单元格都加前缀，同时对本来以 `'` 开头的单元格也加前缀，并在 U7 写回里规定 `person`、`purpose`、`notes` 导入时统一去掉一个前缀；（b）收窄"原样再导入"的承诺并说明例外。写回 C8 和 U7 的改动清单。已归档的人导出再导入的结果也要写明（例如导出界面提示，或明确不保证）。T12 增加以 `-`、`=`、`'` 开头的 `purpose` 和 `notes`、以及已归档人员的用例。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/functional-design/functional-spec.md > 2 完整备份导出、3.1 第 5 步、4 恢复点、10（C5 `backupReminderFrequencyDays`） | 严格校验可能拒绝用户自己合法导出的备份。现有 `settingsRepository.ts` 的 `normalizeSettingsRow` 正是因为库里的设置行可能带不合法值，才在读出时修复（安全余量越界、`documentReminderDays` 不在 90/180/365）。规格没有说导出和恢复点的 `settings` 来自哪里：若读原始行，修复前的值进了备份，恢复时被第 3.1 节第 5 步的严格校验拒绝（`INVALID_FILE`），用户无法恢复自己的备份和 `before-*` 恢复点。设置行不存在时（读出时用默认值）规格也没有说怎么生成 `settings`，而恢复要求 `settings.id` 为 `local`。规格第 10 节又要把 `backupReminderFrequencyDays` 收窄为 7、30、90 并"读出时不合法按 30"，这个规范化同样没有放进导出路径。 | 写明导出、恢复点和 `before-*` 快照的 `settings` 一律经过 `normalizeSettingsRow`（或设置仓库的 `get`）得到，缺行时用默认设置；`backupReminderFrequencyDays` 的规范化也在这条路径里。恢复时对 `settings` 的严格校验要与此一致。补一条测试：库里有待修复的设置值时，导出的备份能被恢复。 | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/functional-design/functional-spec.md > 8.3 计算从哪里来 | `computeReport` 被描述为"返回所选规则的结果和说明"，但 `buildReportFacts(snapshot, results)` 需要快照，而 `CalculationProvider` 的 `getSnapshot` 没有对外暴露。事实清单和规则结果必须来自同一个快照，否则读取期间数据变化会让两部分不一致。 | 写明 `computeReport` 的返回形状，包含它计算所用的快照，并保证结果和事实清单用同一个快照；说明评估日期和 `knownThrough` 的取值。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/functional-design/functional-spec.md > 2 完整备份导出、5.2 备份提醒、T2 | `lastBackupAt` 在文件生成之后才更新，所以备份文件里的 `lastBackupAt` 是导出前的旧值。恢复后"上次导出备份"回到更早的时间或"从未备份"，刚恢复完就可能出现备份提醒。T2 说"13 张表与备份前逐项相等"，但导出之后 `settings` 行已经变了，"备份前"指哪个时刻不明确。 | 写明恢复后 `lastBackupAt` 的预期（保留备份里的值，或恢复后不立即提醒），并把 T2 的比较基准限定为导出时刻的快照，对 `settings.lastBackupAt` 单独说明。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/functional-design/functional-spec.md > 9 错误代码和日志、10 契约和接口的改动 | 规格说要把 `NEWER_BACKUP_VERSION` 加入 `DOMAIN_ERROR_CODES`，但 `packages/domain/src/contracts/common.ts` 里已经有它（同时有 `INVALID_FILE`、`FILE_TOO_LARGE`）。这是对现状的错误说法，会让实现者重复添加或误判改动范围。 | 从改动清单里删除这一项，只保留日志代码的新增。 | Resolved (reviewer) |

> R-01 Reviewer note: 3.4 已写明 App 订阅 restore、reset、settings 通知，重读设置和人员，重新应用语言外观，重新决定引导和路由；组件测试、端到端测试和 T18 覆盖。

> R-02 Reviewer note: 第 7 节统一了导出加前缀与导入去前缀的规则（person、purpose、notes 三列对称），写回 C8 和 U7 并列入第 10 节；已归档人员的情况已说明；T12 增加了 `-work`、`'abc`、`=SUM(A1)`、`@` 昵称用例。

> R-03 Reviewer note: 第 2 节写明 settings 经 normalizeSettingsRow 规范化，缺行用 defaultSettings()；频率读出规范化在第 10 节；损坏行的跳过与关联剔除规则及 T19 已补。

> R-04 Reviewer note: 8.3 的 computeReport 返回形状含 snapshot 和 results。

> R-05 Reviewer note: 第 2 节写明导出时 lastBackupAt 同时写入文件和本地，恢复后提醒从该次导出算起；T2 比较基准为备份前后的 13 张表逐行相等，一致。

> R-06 Reviewer note: 第 9、10 节已说明 NEWER_BACKUP_VERSION 已在 DOMAIN_ERROR_CODES，不新增。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability | 主机报告 pass: true，gaps 为空 | 未重跑；没有发现与之矛盾的内容 |

### Summary

先前六个问题都已在功能规格里解决，没有找到新的阻断问题。开发者可以据此实现备份、恢复、重置、CSV 导出和打印报告。
