## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 未提供（派发简报中没有 `Date for this review:` 一行，按规定不自行推断）
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/infrastructure-design/cicd-pipeline.md > 第 3 节 数据格式升级的发布注意，第 1 条 | 回滚说明写"旧版本应用打开版本 2 的数据库时 Dexie 会因版本更高而拒绝打开"。这个行为取决于 Dexie 的大版本，文档没有写 U1 用的是哪个版本，也没有测试证明。Dexie 3 会报 VersionError，应用整个打不开；Dexie 4 在遇到 VersionError 时会改为不带版本号重新打开，旧应用能照常打开版本 2 的数据库，只是看不到三张新表。后一种情况下，回滚后的旧版本删除人员时只删 U1 的七张表，这个人的入籍排除期、例外和证件会作为孤立记录留在设备上，违反 NFR3.4（删除彻底），而且这些正是 security-design 第 3 节说的更敏感的数据。两种情况的后果完全不同，文档只写了其中一种，开发者照着写代码总结会写错 | 查明 U1 锁定的 Dexie 大版本并写进本节；在 `packages/persistence/test/` 加一个测试：用版本 2 建库后，再只用 `STORES_V1` 调用 `applySchema` 打开，断言实际行为（拒绝打开，或能打开但看不到新表）。按测试结果改写回滚说明：写清旧版本打开后是报错还是能用，若能用，写明回滚期间删除人员会留下三张新表的记录、再次升级后如何清理（例如版本 3 的 upgrade 删除 profileId 已不存在的记录），或明确规定版本 2 发布后一律只做向前修复 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/infrastructure-design/infrastructure-specification.md > Infrastructure Services 表 IndexedDB 行（"不写 upgrade 函数，已有数据不变"） | U1 的 `packages/persistence/src/migrations/index.ts` 注释写明 Household 和 LocalSettings 的 `schemaVersion` 写入时与 Dexie 版本号一致；functional-spec.md 第 5 节写"Household 和 LocalSettings 的 `schemaVersion` 随之写为 2"；contract-summary.md C7 兼容规则写"本地 IndexedDB 数据使用同一套 `schemaVersion` 和迁移步骤，应用启动时升级"。本设计却规定不写 upgrade 函数、已有数据不变，那么升级后数据库是版本 2，而已有的 household 和 settings 记录里仍是 `schemaVersion: 1`，直到下一次写入才变。如果 U1 读取时按 `SCHEMA_VERSION` 校验这个字段，升级后会读成 `CORRUPT_DATA`；如果不校验，U6 备份取"当时的本地数据版本"时会拿到两个不同的数。T22 和 monitoring-design 的升级测试只检查"已有数据全部保留"，发现不了这个问题。开发者无法从文档判断该不该写 upgrade 函数 | 二选一并写进本表和 cicd-pipeline.md 第 2 节的测试说明：(a) 版本 2 写一个 upgrade 函数，只把 households 和 settings 中的 `schemaVersion` 改为 2，T22 增加断言这两类记录升级后为 2；或 (b) 写明本地数据版本以 Dexie 数据库版本号为准，记录里的 `schemaVersion` 只在写入时更新、读取时不校验，并同步改正 functional-spec.md 第 5 节的说法 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/infrastructure-design/cicd-pipeline.md > 第 3 节 第 1、2 条 | 回滚写成"`git revert` 后推送"，又写"U2 发布给家人使用前"。但第 1 节和团队实践都写明不部署、托管服务未选定，推送 `main` 只触发 CI，不会让任何设备拿到旧版本；即使以后有托管，Service Worker 也要等下次打开才换成旧版本。"发布给家人"走什么渠道、回滚怎样到达家人的设备，文档没有说。第 2 条的手动检查也没写怎样得到一份版本 1 的数据库（IndexedDB 按来源隔离，要在同一个地址和端口上先跑 U1 的构建再跑新构建） | 写明在部署方式确定之前，"发布"和"回滚"只指产品负责人本机的本地预览，回滚步骤在选定托管服务时一并定义；第 2 条写出具体步骤：检出 U1 的提交，用同一端口运行 `npm run preview` 录入虚构人物，再切到 U2 的构建打开同一地址 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/infrastructure-design/traceability.json > upstream_ids | 本阶段规定 upstream_ids 列出本单元 NFR 设计的全部 NFRx.y。nfr-design/traceability.json 有 NFR6.1、NFR6.5（两行都是 N/A），本文件没有这两条，也没有说明为什么去掉。另外本文件多出的 NFR4.2、NFR8.2、NFR8.3、NFR10.3、NFR11.2、NFR13.2、NFR14.2 来自 nfr-requirements，补上是对的 | 补上 NFR6.1、NFR6.5 两行，状态 N/A，理由写"U2 不改 PR 计算算法，不需要基础设施"；或在文件旁说明这两条是 U1 的编号、为什么不属于本单元 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/infrastructure-design/traceability.json > NFR6.7、NFR2.9 及各 N/A 行 | NFR6.7 的 target 写"infrastructure-specification.md profileId 和 tripId 索引"，但该文件没有提到 tripId 索引（它在 U1 的 `STORES_V1` 的 tripParticipations 中），引用对不上。判断 OK 和 N/A 的标准也不一致：NFR2.8、NFR3.3、NFR3.5、NFR6.8、NFR13.2 以"在应用内，不需要基础设施"标为 N/A，而同样是应用内逻辑、同样只靠 CI 测试的 NFR7.2、NFR11.2、NFR4.2 标为 OK；NFR2.9 的归档检查是 `packages/domain` 的纯函数，却被列进 infrastructure-specification.md 的 Shared Infrastructure 表 | 统一一条标准写进文件说明，例如"只由 CI 中的测试验证的条目标 OK，target 指向 cicd-pipeline.md 第 2 节对应的测试行"，按这条标准重新标注 NFR2.8、NFR3.3、NFR3.5；NFR6.7 的 target 改为 performance-design.md 第 1 节和 U1 的 tripParticipations 索引；把归档检查从 Shared Infrastructure 表移到 cicd-pipeline.md 的测试行或单独的"共享代码"说明 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/infrastructure-design/cicd-pipeline.md > 第 2 节 末段"Vitest 和 Playwright 会自动发现，不需要改配置。覆盖率范围和 80% 门槛不变" | 这句是对 U1 的 Vitest 和 Playwright 配置的断言，但文档没有指出依据（哪个配置文件的 include 和 coverage 范围覆盖 `apps/web/src/features/family/`、`packages/i18n/test/`）。如果 U1 的覆盖率只统计部分目录，U2 新代码不会计入 80% 门槛 | 写明依据的配置文件和 include 规则；若无法确认，改为"代码生成时核对 Vitest 的 include 和 coverage.include 覆盖这些目录，需要时修改配置"，并在第 1 节去掉"不改配置"的绝对说法（CI 工作流文件确实不需要改） | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/infrastructure-design/monitoring-design.md > Metrics & KPIs 表 "日志不含个人数据" 行 | 这一行写测试覆盖"删除、归档、校验失败路径"，而 security-design.md 第 6 节只设计了"删除失败、校验失败两条路径"，归档失败路径的测试从哪里来没有交代，两份文档的范围对不上 | 与 security-design.md 第 6 节对齐：要么在这里去掉"归档"，要么在 cicd-pipeline.md 第 2 节组件测试一行写明增加归档失败路径的日志测试 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| aidlc engine sensor-traceability | 未运行：审阅人环境的权限规则禁止执行 `aidlc engine` 命令 | 追溯问题改为人工核对：上游 ID 与 nfr-design/traceability.json 逐条比对，发现缺 NFR6.1、NFR6.5；target 逐条对照文件内容，发现 NFR6.7 引用对不上 |
| 人工核对 `.github/workflows/ci.yml`、`cross-browser.yml` | 一致 | 推送工作流步骤 1 至 11（含两个"8"和"9a"）、`npm run test:coverage` 在步骤 7、两个 Chromium 视口的端到端在步骤 10、每周三种浏览器，与 cicd-pipeline.md 第 1、2 节的说法相符；U2 不需要改工作流文件 |
| 人工核对 `packages/persistence/src/migrations/index.ts` | 可实现，有一处不一致 | 在 `MIGRATIONS` 加一项 version 2、只含三张新表的 `stores`，`applySchema` 会保留版本 1 声明并按递增校验，设计可直接实现；但该文件注释要求 schemaVersion 与版本号一致，和"不写 upgrade 函数"冲突（见第 2 条 Major） |

### Summary

U2 的基础设施变化只有 IndexedDB 升到版本 2，CI 沿用 U1 的说法与仓库里的工作流一致，设计可以实现。需要在批准前处理的是两处：回滚说明里 Dexie 打开更高版本数据库的行为没有核实，且在 Dexie 4 下结论相反并会留下敏感的孤立记录；"不写 upgrade 函数"与 functional-spec、契约 C7 和 U1 代码对 schemaVersion 的要求相矛盾。
