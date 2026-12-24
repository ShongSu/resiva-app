<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations

- Step 7: `markerFactory` returns only the short code (default: first 12 chars of `newId()` without hyphens); the `import:` prefix is added by `importTrips`. An empty `groups` array is rejected as `VALIDATION_FAILED` with `REQUIRED` at path `groups`.

- 2026-12-22 Step 4 to 6: scale fixture rows carry a unique note each so they do not merge (5,000 rows are 5,000 groups, the worst case); the T10 rule comparison reads the window from the evaluation result instead of recomputing it; test files reuse the existing createSeededRandom (mulberry32) from test-fixtures.
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations

- 2026-12-22 e2e axe 发现日历格的名称不包含可见文字（label-content-name-mismatch）：状态缩写改用 CSS 生成内容（data-short），组件测试改查该属性；计划 Step 11 没有写这一做法。
- 2026-12-22 Step 12: useCalendarData had one failed flag shared by the snapshot and plan reads, so a later snapshot success cleared a plan failure; split into two flags. Chinese month title shows 2026年六月 (Intl month long, same as the date picker), not 2026年6月 as the old comment said; comment corrected, behaviour kept. appHarness got an optional today argument. jsdom File.arrayBuffer works, no stand-in added.

- 2026-12-22 Step 10/11：导入进度按 500 行一批，先整体解析（每 500 行让出）再分批检查，百分比取检查阶段的 0、25、50、75；"显示全部"按钮展开后保留并用 aria-expanded 切换，因为文案里没有"收起"键。日历详情用 Dialog 实现，焦点回到当天格子。
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
