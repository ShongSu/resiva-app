<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
- 2026-12-23T19:45:00Z — NFR 设计评审 READY 但留下两条 Major，要写进代码计划：（1）Worker 作废要么每个人算完后让出事件循环（await 一个 MessageChannel 或 setTimeout 0）再检查请求号，要么新请求到来时 terminate 并重建 Worker；（2）性能目标要计入需要确认的格子取 missingInfo 的完整计算、zod 校验和结构化克隆，完整计算只在用户展开某格的缺失信息时才做，否则只给状态。Minor：快速路径要复现 decide 之前的三步（无 PR、评估日不晚于获批日、其他类排除期），PR 首五年窗口从获批日起算；20 人 2.5 秒是对 Q1 的偏离，要在代码摘要里写明；ESLint 例外块要保留 evaluate 限制，PLANNER_FUNCTIONS 用单独的 paths 条目；表名是 people；Worker 启动失败要走主线程退回。
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
