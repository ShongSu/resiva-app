## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T19:36:43Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-requirements/performance-requirements.md > NFR6.18 | 目标与 U4 已记录的实测估算对不上。U4 的 NFR6.14 写明：一个人、一个计算日期、两条规则，4 倍降速下约 40 ms，桌面约 10 ms。NFR6.18 的规模是 20 人 × 3 个评估日期 × 2 列（不出行、出行），共 120 次"一个人两条规则"的计算，按 U4 的数字约 4.8 秒（4 倍降速），桌面约 1.2 秒；而且投影口径还要多扫将来的日子。即使只有一个评估日期，也是约 1.6 秒。目标"少于 1 秒"以及 CI 里"不降速的 Node 少于 1 秒"在现有引擎调用方式下很可能达不到。另外，现在 `evaluatePrResidency` 和 `evaluateCitizenshipResidency` 每次调用都会对整份快照做 zod 校验，120 次调用会重复解析 1,000 次出行的快照。 | 在 NFR 里二选一并写明：（a）要求在同一次计算里复用快照解析和身份、出行游标，多个评估日期共用一次扫描，并把目标改成可由 U4 基准推出的数字；（b）按 120 次计算的实际成本放宽目标，并规定超过多少毫秒要显示"正在计算"。同时规定规划计算不能每次都走带 zod 校验的公开入口。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-requirements/security-requirements.md > NFR2.17（并见 traceability.json 的 NFR2 覆盖） | 要求第 201 条计划返回 `LIMIT_REACHED`，但这个错误代码既不在 `packages/domain/src/contracts/common.ts` 的 `DOMAIN_ERROR_CODES` 里，也不在 contract-summary.md 的错误代码列表里，功能规格第 8 节"契约和接口的改动"也没有列它。开发者要在没有契约依据的情况下新增一个跨单元的错误代码，界面翻译和 U6 恢复时是否检查上限也没有规定。 | 把 `LIMIT_REACHED` 写进本单元要回写的契约改动清单（并注明是对 C1 的通用错误代码的扩充）；说明编辑已有计划（不新增）在 200 条时不受限制，上限检查和写入在同一个事务里，避免两个标签页同时越过上限。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-requirements/performance-requirements.md > NFR6.19 | 复杂度要求"工作量与搜索天数加窗口天数成正比"只用耗时上限和参考实现对照验证，耗时上限在 CI 里"只拦明显退化"，证明不了复杂度。现有 `scanWindow` 是对一个窗口做整段扫描，没有增量接口，所以"滑动窗口逐日累加"需要新的内部路径；要求里没有说明它如何复现 `decide` 用到的"最好情况""剩余天数""未知天数"等量。 | 增加一条可验证的指标，例如在测试里统计"逐日分类调用次数"，规定最早达标搜索不超过窗口天数加搜索天数的固定倍数；说明增量路径与现有 `decide` 共用同一判断函数，并保留与逐日从头计算的参考实现的逐项对照。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-requirements/performance-requirements.md > NFR6.20、NFR6.21 | 不卡主线程的要求只覆盖最早达标和最晚返回的搜索；对比本身（第一条里最多 120 次计算）也可能连续占用主线程超过 50 ms，"勾选后 200 ms 内有反应"只在搜索期间验证。另外 2 秒的目标是"每个人"的，勾选了 20 个人时总时间没有规定（顺序算约 40 秒）。 | 把"主线程单次连续执行不超过 50 ms、分段让出"同样适用于对比计算；写明多人搜索是按人逐个显示结果还是并行，并给出总时间上界或"逐人出结果"的要求。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-requirements/security-requirements.md > NFR3.8 | "升级只建表"和"版本 2 的数据库升级后原有数据逐项相等"与现有迁移惯例冲突：`packages/persistence/src/migrations/index.ts` 的 `MIGRATION_V2` 在升级里把 `households` 和 `settings` 的 `schemaVersion` 改成新版本，`SCHEMA_VERSION` 也随最新迁移变化。按字面做版本 3 要么不更新 `schemaVersion`（与代码注释"写入时与它一致"不符），要么升级后数据并非逐项相等。 | 写明 `MIGRATION_V3` 是否同样把 `schemaVersion` 改为 3，并把升级测试的断言改成"除 `schemaVersion` 外逐项相等"。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-requirements/security-requirements.md > NFR13.5 | 允许中文"合格"出现在否定句里，但功能规格 R10 和 T15 要求规划文案不含"合格"（也不含 `eligible`、`qualified`），U4 的检查也是整词禁用。同时把"一定"列为受限词，会误伤"一定范围"之类的正常文案。 | 与功能规格对齐：规划命名空间里完全不出现"合格"；把受限词改成具体短语（如"一定安全""保证安全"），并只允许"不代表保证安全"这一句固定否定句。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-requirements/security-requirements.md > NFR8.9 | 事务要求没有规定通知和状态保护：`convertToActual` 复用 C1 `saveTrip`，而现有写入辅助函数在每次成功的事务后各自发布 `DataChanged`，嵌套调用可能在外层事务提交前发出通知或发出多条；也没有要求 `savePlannedTrip`、`deletePlannedTrip` 拒绝对已是 `converted` 的计划的过期操作（另一个标签页刚转换完，这个标签页仍在编辑）。 | 补充：`DataChanged` 只在整个事务提交后各发一次（`trip` 和 `planned`）；对 `converted` 的计划，保存返回明确错误，删除只允许"从列表移除"；存储测试覆盖这两点。 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/nfr-requirements/tech-stack-decisions.md > NFR10.6、NFR9.4（并见 security-requirements.md NFR8.8 的验证方式） | 若选用后台线程，worker 入口文件会成为 `apps/web` 里第二个调用规划计算的地方，与"只有一个提供者"冲突；现有 `eslint.config.js` 的引擎限制只按名称限制两个 `evaluate*` 函数，没有覆盖 `comparePlan` 等新函数，也没有给 worker 文件的例外。NFR8.8 的"ESLint 和代码审阅：`CalculationProvider` 里没有 `planned`、`projection`"也没有给出可自动执行的规则。 | 写明新函数加入 `ENGINE_FUNCTIONS` 式的限制，worker 入口作为提供者的一部分列入例外，并在 `eslintGuards.test.ts` 里加入对 `CalculationProvider.tsx` 不含 `planned`、`projection`、规划存储接口的检查。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| aidlc engine sensor-traceability（nfr-requirements，u5-planner） | 未在本评审中运行；主持人报告 pass: true | 说明：沿用主持人的结果。我另外核对了编号：NFR6.18 起、NFR8.8 起、NFR2.16 起、NFR7.5、NFR5.5、NFR3.8、NFR12.7、NFR1.6 均接在 U3、U4 已用编号之后，没有重号。 |

### Summary

没有 Critical。威胁清单覆盖了计划混入实际结果、重复转换、删除人员后的孤立计划、把估算当保证等主要风险，表数量（现有 10 张，加 3 张）、Dexie 版本（2 升到 3）和 CSP 的 `worker-src 'self'` 与现有代码一致。两个 Major 是 NFR6.18 的目标按 U4 自己的数字算达不到，以及 `LIMIT_REACHED` 没有契约依据；在进入 NFR 设计前应先修正。
