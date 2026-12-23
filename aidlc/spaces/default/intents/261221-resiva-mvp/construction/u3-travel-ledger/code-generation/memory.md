<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations

- Step 10：共享出行编辑时，"改谁"对话框在点"编辑"之后、表单打开之前出现（不是点保存之后），这样"只改这一个人"才能让同行人名单和共同内容在表单里只读；因此把 trips.sharedReadOnly 两种语言的措辞从"保存时"改成"开始编辑时"。单人出行且没有加同行人时保存即应用（不弹预览），其余编辑都先预览。`packages/ui` 的 `DateField` 新增可选 `disabled` 属性（"仍在境外"时禁用返回日期）。新增 i18n 键：purposeVisit/Travel/Work/Study/Other、deleteConfirmBodyOngoing、previewConflictOngoing。

- 2026-12-22 Steps 6-9: (1) `LegacyTripUpdate` 已删除；`ActualTripList.tsx` 的删除和 `TripForm.tsx` 的编辑各做了最小改动（先 `listTrips` 取出行再用 `computeTripBasis` 算 basis，编辑改用 `this-person` 加 `dates`），Step 10 整体改写；(2) 应用改动时即使没有任何实际变化也会写入并更新出行 `updatedAt`；(3) `DocumentsSection` 在中文用全角括号、英文保留 `(…)`，都在整句模板 `documents.labelWithNickname` 里。

- 2026-12-22 Steps 1-5: (1) 契约类型名用 `TripDateRange`，因为 `TripDates` 已被 engine/overlap 导出；(2) `TripChange` 暂时多一个 `LegacyTripUpdate` 成员，让 Step 6/10 之前的存储实现、TripForm 和旧测试继续通过，Step 6 删除；(3) `computeTripBasis` 的参与记录放在嵌套数组里；(4) 目的和备注的 TOO_LONG 按 UTF-16 长度计，与读出结构一致。
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
