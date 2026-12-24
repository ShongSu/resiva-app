# U7 u7-import-calendar — 技术栈决定（Tech Stack Decisions）

依据：U1 至 U5 的技术栈决定（已建成并通过 `npm run verify`：Node.js 22、npm workspaces、React、Vite、Tailwind、shadcn/ui、React Router、Dexie、zod、i18next、Vitest、React Testing Library、Playwright、axe）、`construction/u7-import-calendar/functional-design/functional-spec.md`、`inception/requirements-analysis/requirements.md`、`inception/contract-design/contract-summary.md`。

U7 不引入新的依赖。CSV 解析不用第三方库（例如 Papa Parse）：C8 的格式固定、只有七列，自己写一个 RFC 4180 解析器（约百行）更小、更容易审计，也不增加依赖扫描的面。

| 层 | 选择 | 说明 | 来源 |
|---|---|---|---|
| 计算 | `packages/domain/src/import/`：`parseTripCsv`、`validateImportRows`、`buildTripCsvTemplate`；`packages/domain/src/engine/`：`normalizeDays` 的第四个参数、`summarizeDays`、`clipPlannedToFuture` | 纯函数；重叠用现有的 `tripsOverlap`；字段规则复用 `validateTripInput` | functional-spec 第 3、6、7 节 |
| 存储 | `packages/persistence/src/dataTransaction.ts`：`importTrips`；`tripWrite.ts` 的写入核心接受预先读出的上下文和可选 `source` | 数据格式版本不变，不建表 | functional-spec 第 5 节、NFR6.24 |
| 校验 | zod：`ValidatedImportGroup`、`ImportSummary`；导入预览的原因代码定义为单独的类型 `ImportRowReason`（不进 `IssueCode` 和 `DomainErrorCode`） | 与 U2 至 U5 的做法一致 | 功能设计第 2 轮评审 |
| 文件 | 浏览器原生 `File.size`、`File.text()`、`TextDecoder`（`fatal: true`）；下载用 `Blob` 和 `URL.createObjectURL` | U1 已支持的浏览器能力 | NFR9 |
| 界面 | 复用 `packages/ui` 的 Dialog、Button；U3 的人员切换和出行标签；日历用原生 `<table>` | 不引入日历或图表库 | frontend-components |
| 测试 | Vitest（解析、检查、汇总、裁剪）、fake-indexeddb（事务、回滚、规模）、React Testing Library（导入对话框、日历）、Playwright（导入到日历的端到端、断网） | 沿用已有配置 | 团队实践 Testing Posture |

## 其他技术栈要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR10.7 | CSV 解析和检查、日历汇总都在 `packages/domain`，不依赖浏览器接口（`File`、`TextDecoder` 只在 `apps/web`）；边界 lint 规则不变 | CI lint；代码审阅 | NFR10 |
| NFR4.6 | 导入对话框和日历以 WCAG 2.2 AA 为目标：键盘可完成选文件、确认、取消和日历的方向键移动；四种状态和无身份标记是图案加文字；预览数量和检查进度通过 `aria-live="polite"` 读出；日历网格用表格结构，每格有可读名称 | Playwright 加 axe 扫描导入对话框和日历，无严重问题；组件测试检查键盘和名称 | NFR4、FR12.1 |
| NFR11.8 | 文案放在 `import.*` 和 `calendar.*` 命名空间，中英两份键一致；行号、天数、日期用整句插值，英文复数用 `_one` / `_other`；CSV 的列名和模板固定英文，与界面语言无关；模板和导入用 UTF-8（带 BOM） | 文案键一致性测试、整句测试；模板测试检查 BOM | NFR11、C8 |
| NFR9.5 | 只用 U1 已支持的浏览器能力（见上表"文件"一行）；不使用 File System Access API | 每周跨浏览器工作流覆盖 U7 的端到端用例 | NFR9 |
| NFR14.6 | 全项目行覆盖率不低于 80%，`packages/domain/src` 不低于 95%；规格的规则 R1 至 R10 和场景 T1 至 T17 都有测试；PRD T-14 有对应用例；U1 至 U5 黄金测试不改 | CI 覆盖率检查 | NFR14 |

## Sources

- `construction/u7-import-calendar/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/requirements-analysis/requirements.md`
- `inception/contract-design/contract-summary.md`
- `construction/u7-import-calendar/functional-design/reviews/review-02.md` 的待解决点

## Assumptions & Open Questions

None.
