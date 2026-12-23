<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
- 2026-12-21T19:40:00Z 新项目且协作者关闭：以 org.md 五节为建议默认值起草；Changes reach main 建议 by pull request（依据 PRD 11.3），硬性规则只收录个人 GitHub 账号要求，gh、零预算等留给访谈决定。
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
- 2026-12-22T00:23:17Z 访谈 Q1 选择直接推送到 main、不使用 pull request，有意偏离 PRD 11.3；已在 evidence.md 第 4 节记录，CI 只能在推送后报错。
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
