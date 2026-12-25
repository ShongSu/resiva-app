# U6 u6-reports-backup — 安全设计（Security Design）

依据：本单元 `nfr-requirements/security-requirements.md`（NFR1.8、NFR2.21、NFR2.22、NFR3.10、NFR8.15 至 NFR8.21、NFR12.9、NFR13.7）、`nfr-requirements/tech-stack-decisions.md`（NFR4.7、NFR9.6、NFR10.8、NFR11.9、NFR14.7）、`nfr-requirements/performance-requirements.md`、`functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C5、C6、C7、C8）。U1 至 U5、U7 的措施照常适用。

## 1. 恢复文件的边界（NFR2.21）

| 层 | 措施 |
|---|---|
| `apps/web/src/features/backup/readBackupFile.ts` | 只接受 `.json`；`File.size` 大于 52,428,800 字节时不读，`FILE_TOO_LARGE`；`arrayBuffer()` 加 `TextDecoder('utf-8', { fatal: true })`，解码失败 `INVALID_FILE`；意外错误记 `RESTORE_FAILED` |
| `packages/persistence/src/backup/checkBackup.ts` | 第一步 `JSON.parse`（不传 reviver），失败 `INVALID_FILE`；外层用 `BackupFileSchema`（`format`、`schemaVersion`、`exportedAt`、`appVersion`、`encrypted: false`、`data`）检查；然后升级、逐行 strict 校验、关联检查（performance-design 第 3 节） |
| strict 结构 | `packages/domain/src/contracts/backup.ts` 为 13 张表各导出一个 strict 版本：现有结构加 `.strict()`，多余字段（包括 `__proto__`、`constructor`）一律拒绝。现有结构本身不改，所以读出时的宽松处理和写入时的校验不受影响 |
| 问题列表 | 每条只有 `{ table, index, field, code }`，不含字段值；最多 20 条，另报总数 |
| 显示 | 预览和问题列表只用 React 文本节点 |

`JSON.parse` 遇到 `"__proto__"` 键时只生成一个普通的自有属性，不会改动原型；strict 校验再把它当作多余字段拒绝，两层都挡住。

## 2. 事务和恢复点（NFR8.15、NFR8.16、NFR8.18、NFR8.19、NFR8.20）

- **整体回滚**：
  - `replaceAll`、`resetAll`、`importTrips` 都用 `db.transaction('rw', [13 张数据表, restorePoints, restorePointData], ...)`。
  - 任何一步抛错（包括恢复点的 `add`、`bulkDelete`），Dexie 回滚全部，两张恢复点表也回到原样。
  - 事务外用现有的 `guardStorage` 把错误换成 `Result`；`StaleImportError` 仍为 `STALE`（U7）。
- **提交后通知**：`await db.transaction(...)` 成功返回后才发通知：`replaceAll` 发 `restore`，`resetAll` 发 `reset`，`importTrips` 发 `trip`。`profileIds` 为前后全部人员的并集。
- **重置后可用**：`resetAll({ keepRestorePoint, language })` 清空后写入新的 `Household`（新 id、`createdAt`、`schemaVersion` 为当前版本），写法与 `db.ts` 的 `ensureHousehold` 相同，抽成共用函数 `buildHousehold(now, newId)`；`householdFactsRepository` 的 `readHouseholdId` 用 `households.toCollection().first()`，重置后正好读到这一条。再写入 `defaultSettings()`，语言为参数 `language`（调用方传当前界面语言），`onboardingCompleted: false`。
- **恢复点原样保存**：
  - 恢复点保存 `readAllTables` 的原样行，不剔除（NFR8.19）。
  - 元数据和内容分两张表（performance-design 第 4 节）。`RestorePointSchema` 校验元数据；`RestorePointDataSchema` 只校验外层：`id`、`tables`（13 个键，每个是对象数组）。
  - 列出恢复点时只读 `restorePoints`，`restorePointData` 只在恢复或下载那一条时读。
  - 恢复到恢复点时原样写回，这些行与恢复点建立时库里的行完全相同；之后的读出照现有方式宽松处理（无法解析的行跳过并计数），不会因为写回而变得更糟。
- **"下载为备份文件"**：读出 `tables`，`schemaVersion` 低于当前版本时先用 `migrateTables` 升级，再走 `toBackupPayload`（剔除损坏行、自检、提示条数），所以下载的文件一定能通过恢复检查。
- **入口再校验**：`replaceAll({ source: 'file', payload })` 在事务开始前再跑一次逐行和关联检查，不通过返回 `VALIDATION_FAILED`，什么都不写。
- **版本 4 升级**：`MIGRATION_V4` 新建 `restorePoints: 'id, createdAt'` 和 `restorePointData: 'id'`（本地共 15 张表，13 张数据表加两张恢复点表），`upgrade` 只改 `households` 和 `settings` 的 `schemaVersion`。升级失败由 Dexie 回滚，沿用 U1 的存储错误页。测试写在 `migrations.test.ts`：
  - 版本 3 的数据升级后，除 `schemaVersion` 外逐项相等；
  - `upgrade` 抛错时，用版本 3 的定义仍能原样打开。

## 3. 往返一致（NFR8.17）

- 契约测试 `packages/persistence/test/backup-roundtrip.test.ts`：
  1. 用规格 T2 的家庭（含已归档的人、共享出行、计划、证件和例外）写入；
  2. 导出得到 `payload`；
  3. 重置，再用 `replaceAll({ source: 'file', payload })` 恢复；
  4. 断言 13 张表逐行逐字段等于 `payload.data`（`settings` 等于 `payload.data.settings`），且每个人在 2026-06-01 的 PR 和入籍结果与导出前相等。
- 迁移测试：手写的版本 2、版本 3 备份夹具，升级后通过严格校验并恢复成功。

## 4. CSV 导出和导入的对称（NFR2.22）

- `csvWriter.ts` 的 `escapeCell(value)`：
  - 第一个字符属于 `=+-@\t\r'` 时前加 `'`；
  - 含 `,`、`"`、`\r`、`\n` 时整格加引号，`"` 写两遍。
- U7 `validateImport.ts` 的 `stripLeadingQuote` 改为 `unguardCell(value)`：第一个字符是 `'` 且第二个字符属于 `=+-@\t\r'` 时去掉第一个字符，否则原样。用于 `person`、`purpose`、`notes`。
- **顺序**：导入时先 `trim()`，再 `unguardCell`。导出的 `'\tabc` 先 trim（开头是单引号，不变），再去掉单引号，得到 `\tabc`，与原值相同。如果先去单引号再 trim，开头的制表符会被 trim 掉，不对称。
- **长度**：防公式前缀会让单元格多一个字符。U7 解析器的每格上限从 2,000 改为 2,001 字符（只多出前缀的一位，NFR2.19 的防护意图不变）；字段长度（`purpose` 200、`notes` 2,000）在 `unguardCell` 之后检查。这样 2,000 字符、以 `=` 开头的备注能往返。
- **往返的范围**：对首尾没有空白的值（U3 表单和 U7 导入保存的值都是如此；首尾有空白的值导入时会被 trim）成立。
- U7 现有测试里"开头单引号无条件去掉"和"2,000 字符上限"的用例按新规则更新，并在 `code-summary.md` 说明。
- 往返测试走完整的导入路径（`parseTripCsv` 加 `validateImportRows`），不只测两个函数：每种开头字符、`'abc`、含逗号引号换行的单元格、2,000 字符以 `=` 开头的备注、200 字符以 `-` 开头的目的，导入后的字段与导出前逐项相同。

## 5. 敏感数据（NFR3.10）

- 文件名只含日期：`resiva-backup-YYYY-MM-DD.json`、`resiva-trips-<开始>-<结束>.csv`。
- 备份文本、恢复文件内容、检查结果只在组件状态里，对话框关闭后设为 `null`；不写 `localStorage`、`sessionStorage`、网址。
- 恢复点只在 IndexedDB 的 `restorePoints`；`toBackupPayload` 不读这张表。
- 重置勾选"同时删除恢复点"时 `restorePoints.clear()`，事务内完成。

## 6. 日志和报告文案（NFR12.9、NFR13.7）

- `logErrorCode.ts` 的 `ErrorCode` 新增 `BACKUP_EXPORT_FAILED`、`RESTORE_FAILED`、`RESET_FAILED`、`CSV_EXPORT_FAILED`、`REPORT_FAILED`。只在 `catch` 到意外错误时记录；`StorageFailure` 仍记已有的存储代码。
- 报告的免责声明和"未完成"标记是固定文案键 `reports.disclaimer`、`reports.incomplete`，由 `ReportDisclaimer` 渲染在报告外层布局表格的 `<thead>` 和 `<tfoot>` 里（打印时每页重复，占文档流位置），并在正文开头和结尾各一次（performance-design 第 6 节）。Chromium 端到端测试用 `page.pdf()` 生成两页以上的报告，逐页提取文本断言两者都在；Firefox 和 WebKit 的打印效果列入 U8 人工走查。
- 文案词语检查测试加入 `reports.*`、`backup.*`、`privacy.*`：中文不含"合格""一定保留""永久保存"，英文不含 `eligible`、`qualified`、`guaranteed`。

## 7. 边界、网络和兼容（NFR10.8、NFR1.8、NFR9.6）

- 检查、迁移、`toBackupPayload`、`readAllTables` 在 `packages/persistence`；`buildTripCsv`、`buildReportFacts`、`isBackupReminderDue` 在 `packages/domain`。都不用 `File`、`TextDecoder`、`TextEncoder`、`Blob`、`window`。
- `computeReport` 写在 `CalculationProvider.tsx` 里，ESLint 规则不变。`eslintGuards.test.ts` 加一条：`features/reports/` 下的文件导入 `evaluatePrResidency` 时报错。
- 下载都用 `Blob` 加锚点 `download`，随后 `revokeObjectURL`；打印用 `window.print()`；`print.css` 不引用外部字体或图片。Playwright 的请求记录覆盖报告页、导出、恢复、重置，断言没有跨源请求。
- 只用 U1 已支持的浏览器能力，加上 `TextEncoder`（同一批浏览器都支持）。

## 8. 可访问性和文案（NFR4.7、NFR11.9）

- 对话框用 `packages/ui` 的 Dialog。写入中禁止 Esc 和点击外部关闭（`onOpenChange` 忽略关闭），完成后恢复。
- 恢复检查进度、写入结果放在 `aria-live="polite"` 区域，进度只在每段结束时更新；错误用 `role="alert"`。
- 重置确认输入框：
  - 标签整句"请输入"{{word}}"以确认"，`word` 取 `t('privacy.resetConfirmWord')`（中文"重置"、英文 `RESET`）；
  - 比较 `value.trim() === word`；
  - 切换语言后 `word` 随之改变，已输入的内容清空。
- "未完成"标记用加粗边框加文字，不只靠颜色。
- 文案键一致性测试自动覆盖新命名空间；数量用 `_one` / `_other`。

## 9. 恢复和重置后的应用刷新（功能规格第 3.4、6 节）

现在 `App.tsx` 的 `ReadyApp` 把 `settings`、`onboarding`、当前人员 id 放在 React state 里，只用启动时的初始值；语言和主题在启动时应用一次。U6 改为：

- `ReadyApp` 订阅 `DataChanged`，kind 为 `restore`、`reset` 或 `settings` 时：
  1. `services.settings.get()` 重新读设置，`setSettings`；
  2. 语言不同时调用 `i18n.changeLanguage`，并重新应用主题（与启动时同一个函数）；
  3. `onboarding` 重新设为 `!settings.onboardingCompleted`；
  4. 人员列表由现有的 `usePeopleList` 重读；当前人员 id 不在新列表里（或是已归档的人）时，改为第一个未归档的人，没有就设为空；
  5. `restore` 时导航到总览，`reset` 时导航到引导。
- 组件测试：恢复一个英文、引导已完成的备份到中文界面后，界面文字变为英文，显示总览；重置后显示引导，并能新建第一个人。

## 10. 多标签页（NFR8.21）

恢复和重置的确认步骤显示固定提示 `backup.otherTabsWarning`。不做跨标签页通知，风险写进 `code-summary.md`。

## Sources

- `construction/u6-reports-backup/nfr-requirements/security-requirements.md`、`tech-stack-decisions.md`、`performance-requirements.md`
- `construction/u6-reports-backup/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C5、C6、C7、C8
- `packages/domain/src/import/validateImport.ts`、`packages/persistence/src/db.ts`

## Assumptions & Open Questions

None.
