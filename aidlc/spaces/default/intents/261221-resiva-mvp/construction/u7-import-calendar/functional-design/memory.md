<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
- 2026-12-23T22:15:00Z — 功能设计第 2 轮 READY，留下要带进后续阶段的两点：（1）`writeTripInTx` 每次调用都重新 loadPlanContext，导入要另写一个接受预加载上下文的批量写入核心（或给 writeTripInTx 加可选的上下文参数），并加 5,000 行规模的耗时测试，NFR 需求和代码计划要写进去；（2）六个新增预览原因代码要定义成单独的类型（例如 ImportRowReason），不进 IssueCode 和 DomainErrorCode。
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
