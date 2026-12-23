<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
- 2026-12-22 第 2 轮 READY，交给代码生成计划：V10 由 U2 在 saveTrip 和 applyTripChange 中执行，编辑时只检查新加的参与人；新增错误代码和 previewDeletePerson 在 U2 代码生成时写回 contract-summary；deletePerson 返回 DeletePersonSummary；临时身份的将来到期日按 V3 结束日期可以是将来；AC2.8.1 交给 U4 但故事表 US2.8 只列 U2。
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
