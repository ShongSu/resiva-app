# U6 u6-reports-backup — CI/CD 流水线（CI/CD Pipeline）

依据：
- U1 建立的 `.github/workflows/ci.yml` 和 `cross-browser.yml`：每次推送跑完整检查，每周跑三种浏览器；仓库 `ShongSu/resiva-app` 的 CI 已在 GitHub 上通过。
- 团队实践。
- `construction/u6-reports-backup/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`。
- 本 Unit 的 `infrastructure-specification.md`、`monitoring-design.md`。

## 1. 不变的部分

- 工作流不改：触发方式、权限（`contents: read`）、超时、步骤全部沿用 U1，不改 `ci.yml` 和 `cross-browser.yml`，不新增密钥。
- 验证命令仍是 `npm run verify`（产品负责人已批准）。
- 直接推送到 `main`，推送后运行 CI；只用个人账号 Shongsu，不用 `gh`；不部署。
- 不新增依赖，`npm ci` 和两步 `audit` 不受影响。
- `eslint.config.js`、`scripts/check-dist.mjs`、`vitest.config.ts` 不改。`print.css` 是普通的构建产物，被现有的预缓存检查覆盖。

## 2. U6 新增的检查如何进入流水线

所有检查都在现有步骤里运行：

| 测试或检查 | 位置 | 在哪一步运行 |
|---|---|---|
| 计算层：<br>- `buildTripCsv` 和 `escapeCell`：每种开头字符、引号逗号换行、中文、BOM、CRLF；规模基准 1 秒上限<br>- U7 解析和检查的调整：每格 2,001、先 trim 再 `unguardCell`、去前缀后再查长度；U7 原有用例按新规则更新<br>- CSV 往返：经 `parseTripCsv` 和 `validateImportRows` 的完整导入路径，含 2,000 字符以 `=` 开头的备注、200 字符以 `-` 开头的目的<br>- `isBackupReminderDue`：规格 T9 的五种情况<br>- `buildReportFacts`<br>- U1 至 U5、U7 的黄金测试照常运行且不改 | `packages/domain/test/` | Vitest 步骤 |
| 备份检查和迁移：<br>- 外层、版本 5、版本 1、非 JSON、`__proto__` 和多余字段、每种关联错误、超过 200 条计划<br>- 版本 2、3 夹具升级到 4<br>- 规模基准检查 1 秒上限；问题列表不含字段值 | `packages/persistence/test/backup-check.test.ts` | Vitest 步骤 |
| 存储：<br>- 导出（每表读 1 次、剔除依赖闭包、自检、分别损坏 5 类行、规模文件大小 5 至 15 MB、超过 50 MB 不下载）<br>- `replaceAll`（文件和恢复点两条路径、入口再校验、注入失败回滚、提交后通知、调用次数、15 秒上限）<br>- 恢复点（保留 3 个、恢复到最旧的点、原样保存损坏行、低版本先升级）<br>- `resetAll`（两种选项、重置后直接新建一个人成功、`households` 恰好一行）<br>- 带恢复点的 `importTrips`（失败时恢复点也不留、10 秒上限、U7 原有存储测试不改）<br>- `MIGRATION_V4`（升级后除 `schemaVersion` 外逐项相等、升级抛错时版本 3 原样打开、共 15 张表）<br>- 往返契约测试（规格 T2） | `packages/persistence/test/` | Vitest 步骤 |
| 文案：<br>- `reports.*`、`backup.*`、`privacy.*` 键一致，整句插值和复数<br>- 确认文字随语言<br>- 词语检查：中文不含"合格""一定保留""永久保存"，英文不含 `eligible`、`qualified`、`guaranteed` | `packages/i18n/test/` | Vitest 步骤 |
| ESLint 守卫：报告页文件导入 `evaluatePrResidency` 报错 | `apps/web/src/lib/eslintGuards.test.ts` | Vitest 步骤 |
| 组件：<br>- 导出提示和取消<br>- 恢复对话框：过大不读、各类拒绝、预览数量、冲突、取消不写、写入中不可关闭、检查中途取消、其他标签页提示、损坏行提示<br>- 恢复点列表和下载<br>- 提醒设置和总览横幅<br>- 重置对话框：确认文字两种语言、取消、两种选项<br>- `ReadyApp` 刷新：恢复英文备份后界面变英文并显示总览；重置后显示引导<br>- 报告页：选项、`computeReport` 只调用一次、未完成标记、免责声明首尾各一次<br>- CSV 导出面板：范围错误、已归档人员提示<br>- 日志只含错误代码；axe 无严重问题 | `apps/web/src/features/{reports,backup,privacy,overview}/`、`apps/web/src/app/` | Vitest 步骤 |
| 端到端：<br>- 导出备份、重置、恢复后总览结果相同（PRD T-21）<br>- 恢复版本 5 的文件被拒绝（PRD T-22）<br>- 重置中途取消数据不变（PRD T-24）<br>- 导出 CSV 再导入<br>- 打印报告：Chromium 用 `page.pdf()` 生成两页以上，逐页断言免责声明和未完成标记，以及每页第一行完整<br>- 打印样式：`emulateMedia({ media: 'print' })` 后导航隐藏<br>- 断网下导出、恢复、重置、报告<br>- axe；360 px 和 1280 px 下无横向滚动、触摸目标不小于 44 px<br>- 网络请求记录无跨源请求，测试数据加入 `SENSITIVE_VALUES` | `apps/web/e2e/backup-reports.spec.ts`，测试用备份和 CSV 放在 `apps/web/e2e/data/`（只含虚构人物） | Playwright 步骤（两个 Chromium 视口）；每周工作流跑三种浏览器（`page.pdf()` 用例在 Firefox 和 WebKit 上跳过，只跑打印样式断言） |

新测试文件放在上述目录中，Vitest 和 Playwright 会自动发现。覆盖率门槛沿用：全局 80%，`packages/domain/src/**` 95%。耗时只用固定的粗上限，只拦复杂度退化；浏览器里的精确数值由 U8 实测。

## 3. 性能数值

NFR6.27 至 NFR6.32 的浏览器数值不在每次推送的 CI 里测，CI 只检查结构和粗上限。

精确数值由 U8 用 `apps/web/perf/` 的脚本实测（Chromium，4 倍 CPU 降速），追加到 `unit-of-work.md` 的 U8 实测清单：

- 导出 2 秒
- 恢复预览 3 秒
- 恢复事务 4 秒
- 带恢复点的 5,000 行导入 4 秒
- 报告预览 1.5 秒

U8 的人工走查清单另加一项：在 Firefox 和 Safari 各打印一次多页报告，确认每页都有免责声明和未完成标记，且没有遮挡。

## 4. 发布和回滚

- U6 把本地数据格式从版本 3 升到 4，只新增两张恢复点表。
- 回滚到 U7 的代码后，Dexie 4 用版本 3 的表定义打开版本 4 的数据库时，会按现有版本重新打开，不报错（U5 已实测同类情况）。
  - 13 张数据表照常可用。
  - 两张恢复点表留在库里，但旧代码不读它们。
  - 风险：旧代码的导入不建恢复点，也不清理恢复点表。
  - 代码生成时用一条存储测试实测一次（用版本 3 的定义打开已升级到 4 的库），按实测结果写进 `code-summary.md`。
- 备份文件版本 4：回滚后的旧代码没有恢复功能（恢复从 U6 开始），所以不存在旧代码读版本 4 备份的情况。
- U7 导入规则的调整（每格 2,001、先 trim 再去前缀）只影响新导入的数据，不改已有数据。
- 推送前：
  - 在本地用一份虚构数据从版本 3 升到 4，确认原有数据完整；
  - 走一遍导出、重置、恢复、打印报告；
  - 运行 `npm run verify`。
- 给家人使用前，在本地用虚构的多人数据手动走一遍：导出备份、在另一个浏览器配置文件里恢复、对照总览结果；打印一份报告看免责声明。

## Sources

- U1 至 U5、U7 的 `cicd-pipeline.md`
- `inception/practices-discovery/team-practices.md`
- `construction/u6-reports-backup/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u6-reports-backup/nfr-requirements/performance-requirements.md`

## Assumptions & Open Questions

None.
