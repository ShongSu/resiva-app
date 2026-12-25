# U6 u6-reports-backup — 技术栈决定（Tech Stack Decisions）

依据：U1 至 U5、U7 的技术栈决定（已建成并通过 `npm run verify`：Node.js 22、npm workspaces、React、Vite、Tailwind、shadcn/ui、React Router、Dexie、zod、i18next、Vitest、React Testing Library、fake-indexeddb、Playwright、axe）、`construction/u6-reports-backup/functional-design/functional-spec.md`、`inception/requirements-analysis/requirements.md`、`inception/contract-design/contract-summary.md`。

U6 不引入新的依赖。打印报告用浏览器自带的打印和 CSS `@media print`，不用 PDF 库（jsPDF、pdfmake 等会增加约 300 KB 以上的包体，还要自己处理中文字体）；备份是普通 JSON，不用压缩或加密库（MVP 不加密，导出前提示）。

| 层 | 选择 | 说明 | 来源 |
|---|---|---|---|
| 计算 | `packages/domain`：`buildTripCsv`（放在 U7 解析器所在的 `import/` 目录，不新建目录）、`buildReportFacts`、`isBackupReminderDue` | 纯函数；CSV 写法与 U7 解析对称 | 规格第 5.2、7、8 节 |
| 存储 | `packages/persistence/src/backup/`（导出组装、检查、关联检查）、`migrations/backup.ts`（2 → 3、3 → 4）、`MIGRATION_V4`（`restorePoints` 表）、`dataTransaction.ts` 的 `replaceAll`、`resetAll`、`listRestorePoints`、`getRestorePoint`，`importTrips` 加恢复点 | 本地数据格式升到 4；备份迁移是纯函数 | 规格第 2 至 4、6 节 |
| 校验 | zod：`BackupFileSchema`（外层）和每张表的 strict 写入结构；`RestorePointSchema`；`LocalSettings` 新增两个可选字段，`backupReminderFrequencyDays` 收窄为 7、30、90 | 与前几个单元一致；读出时规范化，写入和恢复时严格 | 规格第 3.1、5.2、10 节 |
| 文件 | 浏览器原生 `File.size`、`File.arrayBuffer()`、`TextDecoder`（`fatal: true`）、`JSON.parse`；下载用 `Blob` 和 `URL.createObjectURL`；打印用 `window.print()` | U1 已支持的浏览器能力 | NFR9 |
| 界面 | 复用 `packages/ui` 的 Dialog、Button、Input、Switch（若没有 Switch，用原生复选框加样式）；报告用原生表格和 `@media print` | 不引入报表或打印库 | frontend-components |
| 计算入口 | `CalculationProvider.tsx` 新增 `computeReport`，ESLint 规则不变（`evaluate*` 仍只在这个文件） | 报告和总览同一套计算 | 规格第 8.3 节 |
| 测试 | Vitest（CSV、报告事实、提醒判定、备份检查和迁移）、fake-indexeddb（事务、回滚、往返、恢复点）、React Testing Library（对话框、设置、报告页）、Playwright（导出、重置、恢复、报告打印、断网） | 沿用已有配置 | 团队实践 Testing Posture |

## 其他技术栈要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR10.8 | 边界：备份检查和迁移在 `packages/persistence`，CSV 生成、报告事实、提醒判定在 `packages/domain`，都不依赖浏览器接口（`File`、`TextDecoder`、`Blob`、`window.print` 只在 `apps/web`）；报告的规则结果只经 `CalculationProvider.computeReport`，`apps/web` 其他文件不调用 `evaluate*`；`apps/web` 不直接用 dexie；边界 lint 规则不变 | CI lint；`eslintGuards.test.ts` 加一条：报告页文件里导入 `evaluatePrResidency` 报错 | NFR10、C2 |
| NFR4.7 | 报告页、备份和恢复、重置对话框以 WCAG 2.2 AA 为目标：键盘可完成全部操作；对话框焦点管理沿用 U3；恢复检查和写入的进度和结果用 `aria-live="polite"`，错误用 `role="alert"`；确认文字输入框有可读标签并写明要输入的文字；"未完成"标记不只靠颜色 | Playwright 加 axe 扫描报告页、设置页的备份和隐私两节、三个对话框，无严重问题；组件测试检查焦点和名称 | NFR4 |
| NFR11.9 | 文案放在 `reports.*`、`backup.*`、`privacy.*` 命名空间，中英两份键一致；数量、日期用整句插值，英文复数用 `_one` / `_other`；重置的确认文字随界面语言（中文"重置"、英文 `RESET`），比较时只去掉首尾空格；CSV 列名和备份字段名固定英文，与界面语言无关；报告日期按界面语言格式化 | 文案键一致性测试、整句测试；组件测试切换语言后确认文字随之改变 | NFR11、Q6 |
| NFR9.6 | 只用 U1 已支持的浏览器能力（见上表"文件"一行）；不使用 File System Access API；打印在 Chromium、Firefox、WebKit 上都能打开打印对话框 | 每周跨浏览器工作流覆盖 U6 的端到端用例（打印只断言 `window.print` 被调用和打印样式生效） | NFR9 |
| NFR14.7 | 全项目行覆盖率不低于 80%，`packages/domain/src` 不低于 95%；规格的规则 R1 至 R13 和场景 T1 至 T19 都有测试；PRD T-21、T-22、T-24 有对应用例；U1 至 U5、U7 黄金测试不改（U7 导入去单引号的规则改为对称后，相关测试按新规则更新并在 `code-summary.md` 说明） | CI 覆盖率检查 | NFR14 |

## Sources

- `construction/u6-reports-backup/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/requirements-analysis/requirements.md`
- `inception/contract-design/contract-summary.md`
- U7 的 `nfr-requirements/tech-stack-decisions.md`

## Assumptions & Open Questions

None.
