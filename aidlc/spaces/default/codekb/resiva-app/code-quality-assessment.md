# Code Quality Assessment

## 测试

- 目录：`packages/domain/test/`、`packages/persistence/test/`（15 个文件）、`packages/i18n/test/`、`packages/ui/test/`、`scripts/test/`、`apps/web/src/**/*.test.{ts,tsx}`、`apps/web/e2e/`（Playwright）、`apps/web/perf/`（性能和回滚，不在 `verify` 和 CI 里）。
- 框架：Vitest（六个项目）、Playwright。
- 覆盖率（`vitest.config.ts`，v8）：统计 `packages/*/src/**` 与 `apps/web/src/**`（排除测试、`packages/test-fixtures/**`、`apps/web/src/main.tsx`、i18n JSON）。全局行覆盖率 80%，`packages/domain/src/**` 为 95%。`packages/persistence/src/**` 和 `apps/web/src/**` 没有单独门槛。

## 静态检查

- ESLint flat config（`eslint.config.js`）：`no-restricted-imports` 和 `no-restricted-syntax` 强制边界（见 `architecture.md` 的 Architectural Style）。
- TypeScript 严格模式。Prettier 配置在 `.prettierrc`。
- 词表检查：`wording-release.test.ts` 禁用 `eligible`、`qualified`、`guarantee`、`officially` 和中文 `合格`、`保证`、`官方认证`；`i18n.test.ts` 要求两种语言键与插值变量一致，英文用 `_one/_other`，中文不用；`i18nCompleteness.test.tsx` 检查页面文字的中英文混杂，新标题含缩写要核对豁免清单；`e2e/accessibility.spec.ts` 做 axe 检查。

## CI/CD

- `.github/workflows/ci.yml`：推送到 `main` 或手动运行；顺序为 `npm ci`、format:check、lint、typecheck、test:coverage、audit:check、licenses:check、build、check:dist、Playwright（`chromium-mobile`、`chromium-desktop`）。`npm run verify` 与它等价。
- `.github/workflows/cross-browser.yml`：每周，四个浏览器项目。
- 没有部署流水线。

## 文档

根目录无 README。`docs/requirements/resiva-prd-v1.0.md` 是需求来源；`docs/release/rollback-check.md` 记录 v2、v3、v4 三个构建。源码注释很多，是中文，常引用不在本仓库里的设计文档章节号。没有 `TODO`、`FIXME` 标记。

## 技术债与风险

本节是本仓库所有发现的唯一记录处，其他文件只做引用。下面的风险以"新增一张按人的表并把数据格式从 4 升到 5"为参照，因为这是 application-timeline 意图的最小改动面。

### D1 备份表清单散在十几处，没有单一来源

新增第 14 张表要逐一修改：

1. `packages/domain/src/contracts/backup.ts`：`BACKUP_TABLE_NAMES`、`BACKUP_ROW_SCHEMAS`、各 `*StrictSchema`、`BackupTables`、`BackupDataSchema`、`RestorePointDataSchema.tables`（13 个键写了两遍）、注释里的 "13"。
2. `packages/persistence/src/db.ts` 的 `declare` 字段；`migrations/index.ts` 的新 `MIGRATION_V5`、`MIGRATIONS` 数组（`SCHEMA_VERSION` 由它自动得出）；`index.ts` 导出 `MIGRATION_V5`。
3. `backup/shape.ts`：`dataToTables`、`tablesToData` 各手写 13 个键。
4. `backup/checkBackup.ts`：`DATA_KEYS`、`ADDED_IN_V3`、`checkRelations` 里按人的表的列表。
5. `backup/payload.ts`：`ofPerson` 的泛型限定五张按人的表、`kept` 的构造。
6. `householdFactsRepository.ts`：`countPersonRecords`、`deletePerson` 的事务表清单和逐表删除、`getPersonSnapshot`、`deleteSpecialRecord` 的 `tables` 映射、新的 `saveXxx`；`DeletePersonSummary`（`contracts/inputs.ts`）加计数字段。
7. 界面：`ManageSection.tsx` 的 `SUMMARY_KEYS` 与 `manage.<key>` 文案，`FamilyPage.tsx` 的 `DeletedNotice` 合计，中英文两份词表。
8. 测试夹具：`packages/test-fixtures/src/backup.ts` 的 `BACKUP_FIXTURE_SCHEMA_VERSION`、`payloadOf`、`buildBackupFamily`、`buildBackupScaleFixture`、`BACKUP_FIXTURE_TABLES`、`oldData`（版本 2 和 3 的手写备份）；`apps/web/perf/fixtures.ts`；`apps/web/src/app/AppRefresh.test.tsx`。
9. 回滚脚本和文档：`scripts/rollback-check.mjs`（`dataVersion: 4`，标签 `v2/v3/v4`）、`scripts/lib/rollbackRecord.mjs`、`apps/web/perf/rollback.spec.ts`、`scripts/test/rollbackCheck.test.ts`、`docs/release/rollback-check.md`。这套检查不在 `verify` 和 CI 里，升版后不会自动失败，但内容会过时。

已经自动跟随 `BACKUP_TABLE_NAMES` 的地方：`readAll.ts`、`dataTransaction.ts` 的 `dataTables`、`allTables`、`writeAllTables`，`countUnreadable.ts`，`payload.ts` 的 `droppedCount` 循环，`resetAll`。

### D2 升级函数有两个落点，必须同步

- Dexie 的 `MIGRATIONS`（`migrations/index.ts`）：每版一个 `Migration`，`stores` 写新表和索引，`upgrade` 把 `households` 和 `settings` 的 `schemaVersion` 改成新版本。
- 备份和恢复点用的 `STEPS`（`migrations/backup.ts`）：现有 `step2To3` 补三张空表，`step3To4` 只改版本号。新增 `step4To5` 要补空表并 `bumpVersion` 到 5。判断条件是 `fromVersion <= step.from && step.from < SCHEMA_VERSION`。

### D3 旧备份缺少新表的放行条件是硬编码的

`prepareBackup`（`checkBackup.ts` 第 158 行起）用 `ADDED_IN_V3` 和 `file.schemaVersion < 3` 判断一张表是否可缺。新表需要同样的集合和 `< 5` 判断，否则版本 2 到 4 的备份会因缺键报 `INVALID`。同一段代码里，可缺的表如果在旧版本文件里却出现了，会报 `EXTRA_FIELD`；这条逻辑目前只对版本 3 写过。

### D4 旧恢复点会在升级前被判为损坏

`rawTablesOf`（`dataTransaction.ts`）要求恢复点的 `tables` 里每个表名都有数组。它在两处先于 `migrateTables` 被调用：

- `getRestorePoint`：缺键时抛 `CORRUPT_DATA`。`RestoreDialog.tsx` 和 `RestorePointList.tsx` 都是先调它，拿到结果后才 `migrateTables(tables, summary.schemaVersion)`。
- `loadRestorePointTables`（`replaceAll` 从恢复点恢复时）：缺键时抛 `RestoreInputError('INVALID')`，在 `migrateTables` 之前。

所以版本 4 创建的恢复点（没有新表）在升到 5 之后，列表预览、下载和恢复都会失败，除非让 `rawTablesOf` 容忍缺键，或先升级再检查。这是升级时必须验证的风险点，需要专门的测试。

### D5 版本 5 现在代表"比当前新"，升级后要改成 6 或更高

- `apps/web/e2e/data/backup-v5.json`（`schemaVersion: 5`、`data: {}`）被 `backup-reports.spec.ts` 的 T-22 使用，期望出现 "comes from a newer version of Resiva"。升到 5 之后，`data: {}` 会变成缺键的 `INVALID_FILE`，T-22 会失败。
- `apps/web/src/features/backup/RestoreDialog.test.tsx` 第 238、673 行写了 `schemaVersion: 5`。
- `packages/persistence/test/backup-check.test.ts` 第 66 行 `root['schemaVersion'] = 5`，升级后会变成当前版本。第 108 行用的是 9，不受影响。

### D6 写死版本 4 或 15 张表的测试

- `packages/persistence/test/migrations.test.ts`：`SCHEMA_VERSION` 为 4、版本列表 `[2, 3, 4]`、`v4.tables` 长度 15、恢复点 `schemaVersion: 4`、`toHaveLength(15)`、`readThirteen`。
- `packages/persistence/test/backup-check.test.ts`、`import-u7.test.ts`、`infrastructure.test.ts`：版本号 4。
- `apps/web/src/features/backup/BackupExportDialog.test.tsx`（第 128 行起对 `Object.keys(payload.data).sort()` 做完整列表比较）、`RestorePointList.test.tsx`：版本号 4。
- `packages/persistence/test/backup-u6.test.ts` 的 `ALL_TABLE_NAMES` 自动跟随，但"每张表都有行"的断言依赖夹具给新表也放行。
- `packages/domain/test/fixtures-u6.test.ts`：`BACKUP_FIXTURE_TABLES` 必须等于 `BACKUP_TABLE_NAMES`，每张表的 `buildCorruptRow` 必须通不过 strict 校验。
- `packages/i18n/test/i18n.test.ts` 第 793 行：每个表名必须有 `backup.table.<表名>` 键（`RestoreProblems.tsx` 用它显示问题所在的表），中英文各一个。
- `apps/web/src/features/family/PersonDetail.test.tsx`："shows six collapsible sections" 逐个检查 `profile`、`status`、`coverage`、`special`、`documents`、`manage`；新增分组不会让它失败，但它不覆盖新分组。

### D7 按人的删除依赖手写清单

`deletePerson`、`countPersonRecords`、`previewDeletePerson` 的表清单都要加新表。漏掉任一处会留下孤立行：导出时 `ofPerson` 静默剔除并计入 `droppedCount`，恢复时 `checkRelations` 报 `MISSING_REFERENCE`。

### D8 `updatePerson` 整份替换

必须提交完整的 `PersonInput`，没带的选填字段被删（接口注释写明 BR1.2）。新实体如果挂在人员行上而不是单独成表，这条会变成风险；单独成表（像证件）不受影响。

### D9 事件种类与缓存

新实体若用新的 `DataChangeKind`，要加入 `DATA_CHANGE_KINDS` 并让用到它的组件订阅。`CalculationProvider` 和 `usePersonSnapshot` 对除 `settings` 外的所有事件都按 `profileIds` 清缓存或重读，所以新事件会让 PR、入籍、OAS 的缓存无谓失效。要么复用现有 kind（例如 `special`），要么接受这一点。

### D10 ESLint 对 OAS 没有限制

`ENGINE_FUNCTIONS`（`eslint.config.js` 第 66 行）只列出 `evaluatePrResidency`、`evaluateCitizenshipResidency`，没有 `evaluateOasResidence`。`CalculationProvider.tsx` 是它唯一的调用方，靠约定而不是规则。

### D11 其他

- `PlannerProvider.tsx` 有两处带说明的 `eslint-disable-next-line react-hooks/exhaustive-deps`。
- 回滚方向：旧代码打开新库时，Dexie 能打开，新表对旧代码不可见，数据保留。版本 4 的程序读版本 5 的备份会直接 `NEWER_BACKUP_VERSION`，没有回退路径。
- 工作树里 `apps/web/vite.config.ts` 有未提交的 `preview.host: true`，与本意图无关，改动时不要覆盖。

## 版本升级风险摘要

升级相关的风险是 D2 到 D6：两个升级落点要同步、旧备份缺表的放行条件、旧恢复点在升级前被判为损坏、版本 5 的测试夹具含义反转、写死版本与表数的测试。D4 的影响最大，因为它会让已有用户的恢复点失效。
