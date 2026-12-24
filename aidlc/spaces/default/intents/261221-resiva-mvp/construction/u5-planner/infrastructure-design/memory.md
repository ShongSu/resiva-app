<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
- 2026-12-23T20:00:00Z — 基础设施评审 READY，留下要带进代码计划的点：（1）回滚说法要改：Dexie 4.4.7 遇到更高版本的数据库会按现有版本重新打开，不会显示存储错误页；真正的风险是旧代码的 deletePerson 不清理计划表，留下孤立的计划参与记录；先实测一次降级，再把结论写进 code-summary；（2）耗时断言只放宽一个固定上限（3 秒），不按是否开覆盖率分支；（3）Worker 退回路径只由 jsdom 组件测试覆盖，不要写成每周工作流覆盖；（4）CalculationProvider 的例外块要同时保留 PLANNER_FUNCTIONS 限制，文本检查要包含规划函数名；（5）check-dist 用 Vite 的 manifest 或文件名前缀匹配带哈希的 Worker 文件，worker.format 设为 es；planner.worker.ts 只做薄的消息转发，逻辑放在可测的 plannerRunner 里，避免拉低覆盖率。
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
