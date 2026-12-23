<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations

- 2026-12-22 Step 10：ActualTripList 没有加"已归档"标记：U1/U2 的出行列表只显示当前人员自己的出行，而当前人员永远是未归档的，所以没有可标记的名字；标记留给 U3 的共享出行列表。档案分组没有做颜色选择器（契约里只定义了 6 种显示颜色，没有"8 种"的来源），只保留已有颜色。

- 12:05 Steps 1-7：issue 细分代码表新增 STATUS_OVERLAP、SPECIAL_OVERLAP、PERSON_ARCHIVED（用于 conflictingId 提示，与 TRIP_OVERLAP 同一做法）；StatusPeriod.certainty 由任意字符串收紧为 confirmed/estimated；快照加三个必填数组并更新 test-fixtures 的 buildSnapshot；U1 的 infrastructure.test.ts 因默认版本升到 2 做了调整（schemaVersion 期望 2，旧测试显式用 migrations: []）。
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
