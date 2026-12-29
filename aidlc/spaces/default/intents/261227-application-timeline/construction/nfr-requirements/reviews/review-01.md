## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-28T05:33:45Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261227-application-timeline/construction/nfr-requirements/performance-requirements.md > NFR8.1 | 通过标准"中位数慢不超过 20%"在现有测量噪声内无法可靠判定：`docs/release/performance.md` 里 NFR6.2（打开总览）的 5 次样本是 775、674、615、596、604 ms，最大和最小相差约 30%。同时 `scripts/perf.mjs` 的正式运行要求工作区干净、不在 CI 里，`apps/web/perf/catalog.ts` 和 `packages/test-fixtures` 的家庭基准也没有"每人 3 个申请、每个 8 步"的夹具，文档没有说明由谁补、怎么在同一次运行里成对测量。 | 写明测量办法：在同一次运行里交替测"有申请"和"无申请"两组数据，各自取 5 次以上的中位数再比较；加一条绝对上限（例如不超过基线加固定毫秒数），避免噪声造成误判；列出要新增的夹具和 `catalog.ts` 条目，并规定结果记入 `docs/release/performance.md`。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261227-application-timeline/construction/nfr-requirements/security-requirements.md > NFR4.3 和 NFR4.5 | NFR4.5 要求备份检查对申请行"使用与保存相同的形状和规则"，但现有备份检查（`packages/domain/src/contracts/backup.ts` 的 `BACKUP_ROW_SCHEMAS` 加 `packages/persistence/src/backup/checkBackup.ts` 的 `validateRows`、`checkRelations`）是不带时钟的严格形状校验加跨行关联检查。"日期不晚于今天"需要当前日期（ADR-002 规定"今天"由调用方传入），"同类型只有一个进行中"和"结束日期不早于最晚步骤"也是跨字段或跨行规则。按字面要求，这些规则在备份检查里没有实现位置，也没有说明哪些不适用。结果是实现者要自己猜：要么在导入时拒绝时钟偏慢的设备上本来有效的备份，要么悄悄放过违规数据。 | 把 NFR4.5 拆成明确的两类：备份检查必须执行的规则（严格形状、长度、预设标识属于该类型、`profileId` 引用、50 个申请和 40 个步骤的上限，上限可用现有 `LIMIT_EXCEEDED` 问题码）；以及备份检查不执行或另行处理的规则（未来日期、进行中唯一性、结束日期顺序），并写清楚是否改用导入时传入的今天，每一项给出可测的通过标准。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261227-application-timeline/construction/nfr-requirements/performance-requirements.md > NFR8.2 | 测量方式写成"组件测试计时或性能脚本新增一项"，两个选项没有选定。jsdom 里的 1 秒计时门槛在不同机器上不稳定，且不能证明真实浏览器的体验。 | 选定一种：放进 `apps/web/perf` 的性能脚本（真实浏览器），或改成以渲染行数和渲染次数为准的组件测试；不要用 jsdom 的墙钟时间当门槛。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261227-application-timeline/construction/nfr-requirements/performance-requirements.md > NFR3.1、NFR3.2 | 现有订阅总线的页面不止 `CalculationProvider.tsx`（第 130 行）和 `PlannerProvider.tsx`（第 157 行）两处用"只排除 settings"的写法：`apps/web/src/features/reports/CalculationReportPanel.tsx` 第 97 行同样对任何非 settings 通知重新调用 `computeReport`，`usePersonSnapshot.ts` 第 23 行也会重读。`components.md` 只列了 `CalculationProvider` 要改，NFR3.1 的测试只数计算入口的调用，覆盖不到报告页的重算。 | 在 NFR3 里列出所有订阅总线的位置，逐个说明 application 通知是忽略还是接受；报告页要么忽略 application，要么注明保留重算并有测试说明原因；同时让 `components.md` 的改动清单与这份清单一致。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261227-application-timeline/construction/nfr-requirements/observability-requirements.md > NFR7.1 和 traceability.json > NFR7 | NFR7.1（错误只记错误码）被挂在 NFR7（测试门槛）下，NFR7.2 又把 NFR7 原文重述一遍，所以 traceability.json 里 NFR7 的目标 NFR7.1 并不是测试要求。错误码要求实际来自 NFR4（隐私）。NFR5.1、NFR6.1 也放在可观测性文件里。另外 `apps/web/src/lib/logErrorCode.ts` 的 `ErrorCode` 是封闭联合类型，没有申请专用码，文档只说"沿用现有方式"，"日志里不出现个人内容"也没有可执行的检查。 | 把错误码要求改用 NFR4.x 编号，NFR7 只对应测试要求；写明申请保存、删除、升级失败各自使用哪个现有错误码（例如 `STORAGE_WRITE_FAILED`、`STORAGE_OPEN_FAILED`），通过标准改为：测试里监听 `console.error`，输出恰好是 `RESIVA_ERROR <code>`，不含任何输入内容。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261227-application-timeline/construction/nfr-requirements/reliability-requirements.md > NFR1.1，以及 scalability-requirements.md > NFR8.3 | NFR1.1 写"13 张表都有数据的第 4 版测试数据库"，但第 4 版数据库实际有 15 张表（13 张数据表加 `restorePoints`、`restorePointData`，见 `packages/persistence/src/migrations/index.ts` 的 `MIGRATION_V4`）；恢复点两张表是 NFR2.2 的依赖，却不在"升级前后逐表一致"的检查里。NFR8.3 的"家庭最多 20 人"产品里没有这个限制（`packages/test-fixtures` 里的 `FAMILY_MAX_PEOPLE` 是 50，只限测试夹具），所以 1,000 行不是真实上限。 | NFR1.1 改为数据表加恢复点表一起核对；NFR8.3 把 20 人改成"基准规模"，或明确说明没有人数上限，上限数据测试以 20 人为代表。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261227-application-timeline/construction/nfr-requirements/security-requirements.md > NFR4.1 | 通过标准依赖"现有的网络和 CSP 端到端测试"，但 `apps/web/e2e/network-and-csp.spec.ts` 只走了添加出行的流程，没有碰申请的任何界面，所以对新功能是空转通过。（夹具会在每个测试结束时检查请求和 CSP 违规，这一点可以利用。） | 要求新增的申请端到端测试（添加申请、登陆询问、备份往返）也运行在带请求和 CSP 检查的夹具下，并把这条写进 NFR4.1 的通过标准。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| aidlc engine sensor-traceability | 被权限规则拒绝，未运行 | 改为手工核对：traceability.json 的 `upstream_ids` 覆盖 NFR1 到 NFR8，每个 `target` 引用的 NFRx.y 都能在六个要求文件中找到（NFR1.1、1.2；NFR2.1 到 2.6；NFR3.1 到 3.3；NFR4.1 到 4.8；NFR5.1；NFR6.1；NFR7.1、7.2；NFR8.1 到 8.4），没有悬空目标；NFR7 的归属问题见上面的 Minor |
| 代码核对 | 多数引用属实 | 已核对：SCHEMA_VERSION 来自 `MIGRATIONS` 最大版本；Dexie 升级在同一个 versionchange 事务内（NFR1.2 成立，且 `rollback.spec.ts` 已有注入失败的先例）；旧恢复点在 `rawTablesOf` 里缺表会被判损坏（NFR2.2 针对的就是它）；`NEWER_BACKUP_VERSION` 在版本大于 `SCHEMA_VERSION` 时返回；备份关联检查已有 `LIMIT_EXCEEDED` 问题码和计划行程 200 条的先例，NFR4.4 可以沿用；`CalculationProvider.tsx` 和 `PlannerProvider.tsx` 都只排除 settings；`csp-plugin.ts` 的 `script-src 'self'` 与 NFR4.7 一致 |

### Summary

六个文件的 NFR 编号继承自 requirements.md，traceability.json 覆盖完整，多数对现有代码的描述属实，所以判为 READY。有两项 Major（NFR8.1 的性能判据在噪声内不可靠，NFR4.5 与备份检查的实际能力不匹配），按规则不超过两项不阻塞，但进入代码生成前应先补上。
