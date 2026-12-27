## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-26T23:28:37Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | scripts/scan-repo.mjs > SKIPPED_PREFIXES；docs/release/release-checklist.md > 公开仓库前扫描；code-summary.md > scan-repo 结果 | 脚本默认跳过 `aidlc/` 和 `.kiro/`，但这两个目录都已提交到 git（`aidlc/` 有 353 个文件）。我用 `git grep` 查到，7 个已跟踪的文件含个人邮箱或密钥文件名：`aidlc/spaces/default/memory/project.md`、`inception/practices-discovery/discovered-rules.md` 和 `evidence.md`、U1 的 `security-design.md`、`security-requirements.md`、`cicd-pipeline.md`、`code-generation/reviews/review-01.md`。脚本只报 5 处命中，且全部判为无害，所以产品负责人公开仓库前看到的"扫描结果"没有覆盖这些文件。清单只写"运行脚本、逐条确认命中项无害"，没有提醒还要处理被跳过的目录。设计里写了"`aidlc/` 会有命中所以跳过"，但没有给公开前对它们做什么的步骤。仓库现在是私有的，所以不是现在的泄露，是公开前的漏检风险。 | 在 `release-checklist.md` 加一项：公开前对 `aidlc/` 和 `.kiro/` 单独决定去留（从仓库移出并清理历史、改为不提交，或逐个脱敏），并说明扫描默认跳过了它们。`scan-repo.mjs` 输出里把"跳过的目录里含已跟踪文件 N 个"写清楚，或加 `--include-records` 选项让这两个目录也能被扫。`code-summary.md` 的 scan-repo 一节补一句：被跳过的目录里有已知命中。 | New |
| R-02 | Minor | docs/release/rollback-check.md > 构建表和"本次用 `--allow-dirty` 运行"一段 | 记录写"应用代码（`apps/web/src`、`packages/`）没有变化"，可是紧接着列出的多出路径里有 `packages/persistence/src/plannerRepository.ts`，它正是 Step 16a 的修复。表里的版本 4 提交写成 `50e326a`，但被核对的构建包含这处未提交的修复。核对本身有效（步骤 3 的修复前后结果都有记录），但这份给产品负责人签字的记录里有一句自相矛盾的话，也让人无法按提交复现。 | 把这句改成"除 `plannerRepository.ts`（Step 16a 的修复）及其测试外，应用代码没有变化"；表里的提交列写明"`50e326a` 加 Step 16a 修复（后来提交为 `9828aaf`）"，或在修复提交后用干净工作区重跑一次 `rollback-check`。 | New |
| R-03 | Minor | code-summary.md > 体积、关键决定、新增和修改的文件 | 摘要写"主块超过 500 kB 的提示被接受，没有拆包"，但源码里已经按 Step 6 做了按需加载：`TripsPage.tsx` 里计划标签和日历标签用 `React.lazy`，`ImportCsvButton.tsx` 里导入对话框用 `React.lazy`，`packages/i18n/src/index.ts` 里中文词表动态导入，还有 `TripsLazyTabs.test.tsx`、`lazy-language.test.ts`。摘要的"新增和修改的文件"也没写这些，没写 `scripts/perf.mjs`、`lib/cleanTree.mjs`、`lib/tmpDir.mjs`、`lib/licenseList.mjs`，以及 `apps/web/perf/` 下的 `catalog.ts`、`judge.ts`、`paths.ts`、`results.ts`、`global-setup.ts`。读摘要的人会以为没改过加载方式。NFR6.22（计划标签首屏 1545 ms）和这个懒加载是否有关也没有说明。 | 改写摘要的体积一节：说明做了哪些懒加载、主块 814 kB 是拆分之后的数值；补全文件清单；在 NFR6.22 的说明里写一句懒加载是否可能影响了首屏计时（不确定就写"未核对"）。 | New |
| R-04 | Minor | docs/release/release-notes.md > 性能结论 > "需要优化（超出目标 20% 及以上）"表；docs/release/performance.md > NFR6.18（all）行 | 表头写"超出目标 20% 及以上"，但 NFR6.18 对比全部更新是 1184 ms，目标 1000 ms，超出 18.4%，不到 20%。它被判为"需要优化"是因为第一个人的结果 341 ms 超过 300 ms，不满足三档里"已知偏离"的条件，不是因为超出比例。发布说明没有写这个原因，读者按表头会觉得判断有误。产品负责人已决定这 6 项和 2 项记为已知问题，所以只是文字问题。 | 在发布说明这一行或表头下加一句：NFR6.18 对比全部更新按三档判定，1 至 2.5 秒但第一个人超过 300 ms，所以记为需要优化，实际超出 18.4%。 | New |
| R-05 | Minor | packages/persistence/src/plannerRepository.ts > readPlanned；docs/release/rollback-check.md > 步骤 3 | 修复后"无法读取"的数字是按跳过的记录数算的：被删人员在共享计划里记 1，在只属于他的计划里记 2（孤立参与记录 1 加计划 1）。界面提示写的是"3 planned trip records couldn't be read"，用户看到的是 3 条"计划"，实际只有 1 条计划不可见加 1 个共享计划里的同行人缺失。另外 `readPlanned` 用 `Promise.all` 分别读三张表，没有放在同一个读事务里，读的过程中如果人员被另一个标签页删除，计数可能前后不一致。两点都不影响数据，也没有数据被删。 | 二选一：把提示改成按"受影响的记录"说明，或把计数改为不重复算同一个计划；有余力时用 `db.transaction('r', ...)` 包住三次读取。可以作为已知问题记入发布说明，不必在本单元修。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability 检查（主机已运行） | pass: true，gaps 为空 | 追溯文件覆盖了 AC8.2.1、AC8.2.2、AC8.3.1、AC8.4.1、AC8.4.2 和本单元的 NFR，没有缺口 |
| `npx vitest run --project scripts --project persistence` | 21 个文件、369 个测试全部通过 | 脚本单元测试和存储测试（含 Step 16a 的孤立参与记录用例和 U5 回滚用例）在当前工作区通过 |
| `npx prettier --check .` | 通过 | CI 的格式检查不会因此失败 |
| `npx eslint .` | 无输出，退出码 0 | CI 的 lint 步骤不会失败 |
| `git grep` 查个人邮箱和密钥文件名 | `aidlc/` 下 7 个已跟踪文件命中 | 确认 R-01：扫描脚本跳过了这些文件 |
| 未运行 | perf、rollback-check、compare-builds、licenses --write、render-icons、完整 e2e | 按评审要求不运行会写文件的脚本；e2e 和 `npm run verify` 的结果只看了摘要和发布文档里的记录，没有独立复现 |

### Summary

实现与计划和设计基本一致：三节设置、统一免责句、PNG 图标和版本号、构建产物检查、许可证检查、回滚核对和 Step 16a 的修复都在代码里，Step 16a 的存储测试覆盖了共享计划和单人计划两种情形，格式、lint 和单元测试在当前工作区通过，没有发现会让 CI 失败的地方。最需要处理的是 R-01：公开仓库前的扫描跳过了已提交的 `aidlc/` 和 `.kiro/`，而其中有个人邮箱和密钥文件名，发布清单没有对应步骤。其余四个是文档与实际不符或说明不足的小问题。没有 Critical，只有 1 个 Major，所以判定 READY。
