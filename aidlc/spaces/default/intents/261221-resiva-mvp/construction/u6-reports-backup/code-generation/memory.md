<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations

- Step 13 and 14: restore ends on the overview page with a restore-done notice, so the e2e checks that notice instead of the dialog result step. Two checkbox labels (backup reminder, reset dialog) were under 44 px tall and now use min-h-11. One U4 overview test (follows today by default) failed once under full-suite load and passed on the next full run.

- 2026-12-24T22:56:51Z Step 12: wrote 219 web tests (plan said about 60) because each dialog and panel got its normal, error and edge cases; also added test/backupHelpers.tsx (shared helpers) and features/reports/printStyles.test.ts (checks print.css rules). Fixed one defect found by tests: lib/download.ts left the temporary link in the page when click threw.

- Step 11: DataChanged restore event carries no summary, so ReadyApp counts people (listPeople) and trips (listTrips all) after restore and passes them to the overview via router state; the notice clears the state on read so a reload does not show it again.

- Step 10 (backup UI): restore file limit is 50 MB per security-design section 1 and the existing zh/en copy, not the 20 MB in functional-spec 3.1; backup JSON is written compact per the plan, not indented as in functional-spec section 2; the restore 'other tab' note uses the existing key backup.restore.otherTabNote instead of backup.otherTabsWarning; APP_VERSION moved from main.tsx to lib/appVersion.ts so restore point download can stamp the same version.

- Step 9: 恢复完成句用 backup.restore.done 加 backup.count.* 片段整句插值（一句里有两个数量，单个 count 无法同时选复数）；报告页复数键 reports.csv.count 的中文写作“出行 N 次”。

- Step 8: exportBackup 选家庭改为按被最多通过校验的人引用选择，且多余的空家庭不计入 droppedCount（原来取主键顺序第一条，随机 UUID 导致 droppedCount 偶发为 1，最坏会丢掉全部成员）。实现改动在 packages/persistence/src/backup/payload.ts，已加回归测试。

- Step 7: import-u7.test.ts 的一个用例断言 13 张表和版本 3，已改为 15 张表和版本 4；exportBackup 在存储层自己计算 UTF-8 字节数并支持注入 maxBackupBytes（为了存储层测试 50 MB 上限）；defaultSettings 增加 backupReminderFrequencyDays 30。

- 2026-12-22 Step 5 and 6: isBackupReminderDue got an optional third parameter toLocalDate, default is the UTC date part, so the web app can pass the device local date in Step 10. Fixtures live in packages/test-fixtures/src/backup.ts; U7 import tests had already been updated to the new rules in the earlier segment.

- 2026-12-22 Steps 1-4: DataTransaction moved to contracts/backup.ts; unguardCell lives in csvWriter.ts; buildReportFacts takes an optional third argument trips because the snapshot has no destinations, purpose or notes; getRestorePoint returns raw tables, not a BackupPayload.
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions

- Step 10: ReadyApp navigates to the overview or onboarding after restore or reset, which unmounts SettingsPage and its dialog, so the restore result step (backup.restore.done) is visible only for a moment. Needs a decision in Step 12/13: keep as is, or carry the summary to the overview through router state.
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
