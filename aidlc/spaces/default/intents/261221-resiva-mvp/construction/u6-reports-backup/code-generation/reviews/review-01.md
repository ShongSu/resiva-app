## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-25T03:07:05Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | apps/web/src/features/backup/RestoreDialog.tsx（从文件恢复的预览步骤）；apps/web/src/features/privacy/ResetDataDialog.tsx（确认步骤） | 批准的数据安全要求（NFR8.19）规定：恢复和重置的确认步骤里，如果本设备有读不出来的行，要显示"本设备有 N 条记录无法读取，它们会原样留在恢复点里"。现在只有"恢复到恢复点"这一条路径显示 `backup.restore.corruptNote`，而且只是一句不带数量的话。从文件恢复和重置的对话框里都没有这个提示，代码里也找不到设计里写的 `countUnreadable`。code-summary 的"偏离"没有提到这一点，traceability.json 却把 NFR8.19 标为 OK。恢复点本身确实原样保存了损坏行，数据没有丢，缺的是告知。 | 在从文件恢复的预览和重置的确认步骤里，读出本设备现有数据中通过不了严格校验的行数，大于 0 时显示该提示（可复用 `toBackupPayload` 的剔除计数），并补两个组件测试。如果决定不做，就把这条写进 code-summary 的偏离，并把 traceability 里 NFR8.19 的状态改成与事实相符。 | New |
| R-02 | Minor | apps/web/src/features/reports/print.css（`@page` 规则和 `@media print` 里不带前缀的 `tr { break-inside: avoid }`） | 文件头说"只在报告页生效"，但这两条规则没有挂在 `body.reports-page-active` 或 `.report-sheet` 下。样式表随报告页的懒加载块载入后是全局的，访问过报告页之后，打印其他页面也会套用 16 mm 页边距和"行不跨页"。`printStyles.test.ts` 还把这两条当成应有的样子在断言。影响只限于打印外观，不影响数据。 | 把 `tr` 规则改成 `.report-sheet tr`。`@page` 无法按类限定，把文件头改成如实说明，并让测试按此断言。 | New |
| R-03 | Minor | apps/web/src/features/reports/print.css（`@media print` 里 `tr { break-inside: avoid }` 与 ReportDocument.tsx 外层布局表格的单个 `tbody > tr`） | 整份报告在布局表格的唯一一行里，这一行也被 `break-inside: avoid` 约束。报告超过一页时，各浏览器对这么大的不可分行的处理不一致，有可能出现大片空白或把整份报告推到下一页。code-summary 已说明每页免责声明靠 U8 的人工打印走查确认。 | 对布局表格的 `tbody > tr` 显式设 `break-inside: auto`，并把它列入 U8 的三浏览器打印走查项。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `npx vitest run packages/persistence/test/backup-check.test.ts packages/persistence/test/backup-u6.test.ts packages/persistence/test/backup-roundtrip.test.ts` | PASS：3 个文件，98 个测试 | 备份检查、事务、恢复点、往返和规模测试通过 |
| `npx eslint .` | PASS，退出码 0 | 模块边界和其他 lint 规则通过 |
| `npm run typecheck` | PASS，6 个工作区退出码 0 | 类型检查通过 |
| traceability（主机） | pass: true | 目标文件都存在；NFR8.19 的目标虽然存在，但上面第一条说明该要求只实现了一部分 |

### Summary

重点核查项里，事务（`replaceAll`、`resetAll`、`importTrips` 都在 15 张表的一个读写事务里，通知在提交后发，失败整体回滚含恢复点）、恢复点（保留 3 个、先把内容读进内存再建新点和删旧点、原样保存、低版本先升级）、备份检查（strict、`__proto__`、版本 5 被拒、版本 2 和 3 升级、关联检查、导出依赖闭包剔除和自检）、重置后的新家庭和默认设置、`escapeCell` 与 `unguardCell` 对称，以及报告只经 `computeReport`、没有 dexie 和引擎的越界调用、日志只含代码，都核对无误。没有 Critical 问题，只有一个 Major（确认步骤缺少"本设备有无法读取的记录"提示，且偏离未披露），按判定规则为 READY，建议在进入下一阶段前补上或如实记录这一项。
