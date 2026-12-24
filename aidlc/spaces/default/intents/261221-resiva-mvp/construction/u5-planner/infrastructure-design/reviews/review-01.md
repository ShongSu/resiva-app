## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23T19:56:14Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/infrastructure-design/cicd-pipeline.md > 第 4 节"发布和回滚"第一条；infrastructure-specification.md > Infrastructure Services 表 IndexedDB 行"回滚到旧版本时，旧版本打开版本 3 的数据库会失败" | 这个说法与仓库实际使用的 Dexie 4.4.7 不符。`node_modules/dexie/dist/dexie.mjs` 的 `dexieOpen` 在收到 `VersionError` 时，会把 `nativeVerToOpen` 置 0 并重新 `indexedDB.open(dbName)`，以数据库现有版本打开。所以 `git revert` 后的版本 2 代码能成功打开版本 3 的数据库，不会进入 U1 的存储错误页（`StorageErrorPage` 只在 `openDatabase` 抛错时显示，这里不会抛）。真正的回滚风险不同：旧代码的 `deletePerson` 不认识两张计划表，删人后 `plannedParticipations` 会留下孤立记录；旧代码也不会改动 `scenarios` 和 `plannedTrips`。"不能只靠代码回滚、必须向前修复"的结论建立在错误前提上，而且这段话要原样写进 `code-summary.md`。 | 在 Dexie 4.4.7 上实测一次：先用版本 3 打开并写入数据，再用只声明到版本 2 的 `ResivaDb` 打开，确认能否打开。然后按结果改写两处说法：回滚后能打开，但会留下孤立的计划数据，列出具体后果和处理办法。向前修复仍可作为推荐做法，但理由要换成真实的风险。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/infrastructure-design/cicd-pipeline.md > 第 2 节末段；monitoring-design.md > Metrics & KPIs 第一行 | 20 人耗时上限"少于 1 秒，覆盖率插桩下放宽到 3 秒"没有说明测试怎么知道自己是否在覆盖率下运行。`npm test` 和 `npm run test:coverage` 用同一份测试文件，Vitest 没有标准的开关可读。另外 `vitest.config.ts` 用的是 `@vitest/coverage-v8`，它不改写源码，主要的不稳定来源是 `ubuntu-latest` 共享机器上各测试项目并行运行，而不是插桩。1 秒的墙钟断言很可能在 CI 上偶发失败，而按团队实践失败后要先修 CI。 | 只保留一个对所有运行方式都成立的上限（3 秒），或者只靠分类调用次数计数器做复杂度检查；写明耗时断言怎么读取，不要依赖"是否开启覆盖率"。同时把监控表里的 1 秒阈值改成与之一致。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/infrastructure-design/monitoring-design.md > Alerts 第二行"包括规划 Worker 的退回路径" | `cross-browser.yml` 跑的是 Firefox 和 WebKit 的真实浏览器，两者都支持模块 Worker（`vite.config.ts` 的目标是 Firefox 114、Safari 16.4），所以退回路径在那里不会被触发。退回路径实际只被 jsdom 组件测试（模拟创建失败）覆盖。这条说法夸大了每周工作流的覆盖范围。 | 把这句改成"每周工作流验证真实 Worker 路径；退回路径由组件测试覆盖"，或者在端到端里加一个用 `addInitScript` 让 `Worker` 创建失败的用例，再保留原说法。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/infrastructure-design/infrastructure-specification.md > 仓库级配置和依赖改动表 `eslint.config.js` 行；cicd-pipeline.md > 第 2 节 ESLint 守卫行 | 现有 `eslint.config.js` 的"例外三"（`CalculationProvider.tsx`）把整条 `no-restricted-imports` 替换为只含 dexie 的设置。新增的 `PLANNER_FUNCTIONS` 限制因此在 `CalculationProvider.tsx` 里会失效，lint 不会拦住它导入 `comparePlan`。规格里列的文本检查只查 `planned`、`projection`、`PlannerRepository`、`listPlannedTrips`，也不含规划函数名。唯一的兜底是"规划函数调用点只在三个文件"的测试，而它只看调用，不看导入。 | 规格里写明：例外三也要带上 `PLANNER_FUNCTIONS` 限制；并在 `eslintGuards.test.ts` 加一个用例：在 `CalculationProvider.tsx` 路径下导入 `comparePlan` 必须报错。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u5-planner/infrastructure-design/cicd-pipeline.md > 第 2 节"构建产物"行；infrastructure-specification.md > Service Worker 行 | 现有 `scripts/check-dist.mjs` 已经要求 `dist` 里每个 `.js` 文件都在预缓存清单里，所以 Worker 文件被预缓存已经是被检查的。规格新增的检查没有说明如何找到 Worker 文件：Vite 输出的是带哈希的 `assets/planner.worker-<hash>.js`。`vite.config.ts` 也没有设置 `worker.format`，规格没有说明默认的 `iife` 格式能否配合 `{ type: 'module' }` 使用。同时 `planner.worker.ts` 在 jsdom 里不会被加载，v8 覆盖率里它是 0%，会计入全局 80% 的门槛，规格写的是"覆盖率门槛沿用"。 | 写明 check-dist 按 `assets/planner.worker-*.js` 匹配并要求它存在于清单中；在代码计划里说明 `worker.format` 的取舍，并在构建后确认产物里没有顶层 import；让 Worker 文件只放一个很薄的消息入口，业务逻辑放在可测试的模块里，或者在覆盖率设置里明确处理它。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| aidlc engine sensor-traceability --stage infrastructure-design | 主持人已运行，pass: true | 结构上通过；我没有重复运行。上面的发现都来自对代码和配置的核对，不是这个工具能发现的内容。 |

### Summary

CI 步骤、npm 脚本、`ci.yml` 和 `cross-browser.yml` 与产物描述基本一致，Worker 在 CSP、预缓存和 jsdom 下的说法大体成立，没有 Critical。最需要改的是回滚说法：Dexie 4.4.7 打开更高版本数据库时会重试并成功，而不是显示存储错误页。其余是 Minor，包括耗时断言的取值方式、每周工作流的覆盖范围、ESLint 例外三和 Worker 产物检查的细节。
