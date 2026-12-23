<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations

- 2026-12-22 Steps 1-5: 封顶（730 半天）只体现在 counts（preprRawHalfDays 与 preprHalfDays），excludedRanges 不列"封顶"区间，因为 PR 之前的日子哪些被封掉没有规格依据。入籍和 PR 的 FUTURE_IN_CANADA 在首五年内一律加入（含 needs-review），与 U1 在 met 分支才加的写法相比更一致；G6 期望不变。conditionalWithExceptions 在 needs-review 时仍给出（界面隐藏）。
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations

- Steps 11-13: The existing e2e specs (onboarding, offline, network-and-csp, accessibility) and `completeOnboarding` in `e2e/fixtures.ts` still used the pre-U4 test ids `result-card-status` / `result-card-counts` / `result-card-boundary` and the text `1826 / 730 days`. Updated them to `prCard(page)` + `card-status` / `days-count` / `card-badge-boundary` and `Days counted: 1,826 / 730` (new helpers `prCard`, `citizenshipCard`, `expectTouchTargets`, `expectNoHorizontalScroll`, `addDocumentViaUi` in fixtures.ts). `sed -i` was used once to rename test titles (T-numbers) in two new test files; no other shell writes.
- Step 11: the component tests import `axe-core` (a transitive dependency of `@axe-core/playwright`, hoisted) without declaring it in `apps/web/package.json`; jsdom has no layout so `color-contrast` is disabled there and left to the e2e axe scan. The 20-person axe test uses the full `buildFamily(20)` data through a `getPersonSnapshot` spy on 20 really created people. Typing a value into the safety margin field saves each valid prefix (`366` saves `36` first), so the T32 rejection tests change the value in one step.

- Step 10: 设置页的一次性提示（设置行不是对象时被重置）没有做：SettingsRepository 的读出规范化不向界面暴露"发生过重置"的信号，也没有对应文案键，加信号需要改存储契约，超出本步范围。留给 Step 11 或后续决定。
- Step 10: 总览保留了 PersonSwitcher（只决定"快速添加出行"的默认人员），结果区按计划为每位未归档的人各一组；packages/ui 的旧 ResultCard 没有删除（packages/ui 自己的测试还在用它），只是 apps/web 不再引用。
- 2026-12-22T12:00:00Z — Step 9: CalculationProvider gained an optional `today` prop (falls back to AppContext today) so the five existing provider tests, which render without AppContext, only needed `today={() => '2026-12-22'}` added. eslintGuards.test.ts uses process.cwd() as the repo root because import.meta.url is not a file URL in the jsdom project.

- 2026-12-22 Step 3: 把 listDocumentsForProfiles 的真实实现提前写进 householdFactsRepository.ts（接口新增后编译必需），测试留给 Step 7。packages/domain 的 tsconfig 没有 DOM 库，isOfficialUrl 用本地 declare 声明 URL，没有改 tsconfig。
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
