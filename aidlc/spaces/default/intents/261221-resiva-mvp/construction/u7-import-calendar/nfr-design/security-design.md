# U7 u7-import-calendar — 安全设计（Security Design）

依据：本单元 `nfr-requirements/security-requirements.md`（NFR1.7、NFR2.18 至 NFR2.20、NFR3.9、NFR8.12 至 NFR8.14、NFR12.8、NFR13.6）、`nfr-requirements/tech-stack-decisions.md`（NFR4.6、NFR9.5、NFR10.7、NFR11.8、NFR14.6）、`nfr-requirements/performance-requirements.md`、`functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C1、C2、C6、C8）。U1 至 U5 的措施照常适用。

## 1. 输入的边界（NFR2.18、NFR2.19）

| 层 | 措施 |
|---|---|
| `apps/web` 的文件读取（`features/import/readCsvFile.ts`） | 只接受 `.csv`；`File.size` 超过 1 MB 不读；`arrayBuffer()` 加 `TextDecoder(fatal: true)`；解码失败报 `INVALID_FILE`；意外错误记 `IMPORT_READ_FAILED` |
| `packages/domain` 的解析器 | 第 1 节的状态机（见 performance-design）：NUL、超过 50 个单元格、不闭合的引号报 `INVALID_FILE`，第 5,001 行立即停止；不执行任何内容 |
| `packages/domain` 的检查 | 字段复用 `validateTripInput` 和日期检查；每个值规范化后再进入 `ValidatedImportGroup`，`ValidatedImportGroupSchema`（zod）在 `importTrips` 入口再校验一次 |
| 显示 | 预览和导入后的出行列表都用 React 文本节点显示；不用 `dangerouslySetInnerHTML`（已有 ESLint 规则） |

## 2. 写入的完整性（NFR8.12、NFR8.13）

- **整体回滚**：`importTrips` 在 `db.transaction('rw', [people, trips, tripParticipations], ...)` 里运行。顺序见 performance-design 第 3 节：先只读地重新检查，再生成记录，最后两次 `bulkAdd`。重新检查失败抛出 `StaleImportError`；标记重试用完时抛出 `ImportWriteError`；`bulkAdd` 失败时 Dexie 抛出自己的错误。三种情况 Dexie 都回滚整个事务。事务外把它们换成 `Result`：`StaleImportError` 为 `STALE`；`ImportWriteError` 和 Dexie 的错误沿用现有的存储错误换算（`QUOTA_EXCEEDED`、写入失败等）。界面对意外错误记日志 `IMPORT_FAILED`。
- **只新增**：导入只调用 `bulkAdd`，不调用 `put`、`update`、`delete`；测试断言导入后已有记录逐项不变。
- **提交后通知**：通知在 `await db.transaction(...)` 成功返回之后发；失败时不发。
- **重新检查**：用与预览相同的纯函数（`checkGroupsAgainstContext`），保证预览和写入的判断一致；`STALE` 的判定见功能规格第 4 节。
- **批次标记**：`markerFactory` 默认取 `crypto.randomUUID()` 去掉连字符的前 12 位，可注入。整表扫描收集已用标记后，碰撞就重新生成，最多重试 5 次，仍碰撞时抛出 `ImportWriteError`（实际上不会发生）。

## 3. 不留下原始文件（NFR3.9）

- 文件对象、文本、解析后的行只存在 `ImportCsvDialog` 的组件状态里；关闭对话框、取消或导入完成后把这些状态设为 `null`。
- 正在进行的分段检查用 `AbortController` 和检查序号取消（performance-design 第 2 节）：关闭、取消、重新选文件后，旧循环停止，它的结果不写回状态，因此清空之后不会再出现旧文件的内容。组件测试覆盖"检查中途关闭"和"检查中途换文件"：前者断言关闭后状态为空、没有预览；后者断言预览只显示新文件的结果。
- 不写 `localStorage`、`sessionStorage`、网址；导入只写 `trips` 和 `tripParticipations`；表名集合仍为 13 张，数据格式版本不变。
- `ImportBatch` 不存储（功能规格第 5 节的有意偏离，交给 U6）。

## 4. 日历的正确性（NFR8.14、NFR13.6）

- `clipPlannedToFuture(planned, knownThrough)`：离开日期改为原离开日期和 `knownThrough` 中较晚者；裁剪后整天在外为空的计划去掉。纯函数，有单元测试（T16）。
- `normalizeDays` 的第四个参数只接受 `{ knownThrough }`，不接受 `projection`，日历不会把将来显示为"在加拿大"。
- 日历和导入的文案在 `calendar.*`、`import.*`，加入已有的词语检查测试（中文不含"合格"，英文不含 `eligible`、`qualified`）；月汇总的范围说明是固定文案，始终渲染。

## 5. 隐私和日志（NFR12.8、NFR1.7）

- `apps/web/src/lib/logErrorCode.ts` 的 `ErrorCode` 加入 `IMPORT_READ_FAILED`、`IMPORT_FAILED`、`CALENDAR_FAILED`。只在意外错误时记录；文件过大、编码错误、行级错误是检查结果，只显示给用户，不记日志。
- 模板用 `new Blob([text], { type: 'text/csv;charset=utf-8' })` 和 `URL.createObjectURL` 下载，点击后立即 `revokeObjectURL`；不发网络请求，现有 CSP 不改（`blob:` 下载走锚点的 `download` 属性，不受 `connect-src` 限制）。
- 端到端测试的请求记录覆盖导入对话框和日历。

## 6. 边界和兼容（NFR10.7、NFR9.5）

- 解析、检查、汇总、裁剪都在 `packages/domain`，不使用 `File`、`TextDecoder`、`Blob`；边界 lint 规则不变。
- `normalizeDays` 和 `summarizeDays` 不是规则判断函数，不加入 `ENGINE_FUNCTIONS` 或 `PLANNER_FUNCTIONS` 的限制；日历组件里没有规则判断的分支。
- 浏览器能力只用 `File.size`、`File.arrayBuffer()`、`TextDecoder`、`Blob`、`URL.createObjectURL`、`AbortController`、`crypto.randomUUID()`，都在 U1 支持的浏览器范围内；选文件用 `<input type="file" accept=".csv,text/csv">`，不用 File System Access API。每周的跨浏览器工作流（已有）加入导入到日历的端到端用例。

## 7. 可访问性（NFR4.6）

- 导入对话框沿用 `packages/ui` 的 Dialog（焦点困在对话框内，打开时焦点到标题，关闭后回到"导入"按钮，Esc 关闭并取消检查）。选文件、确认、取消都是原生按钮或 `<input type="file">`，键盘可达。
- 检查进度和预览数量放在一个 `aria-live="polite"` 区域里。为了不让读屏每 500 行都打断一次，进度文字只在开始、每过 25%、结束时改变（"正在检查：已完成 50%"），结束后换成预览数量（"可导入 N 条，跳过 M 行"）。
- 预览四块各有标题，"显示全部"是按钮，展开后焦点留在按钮上。
- 日历网格用 `<table>`：表头是星期，每格的可读名称是"日期、状态、无身份记录（如有）"的整句（`aria-label`），状态用图案加文字，不只靠颜色。网格用一个可聚焦单元格（`tabindex` 轮换）：方向键移动一天，Home/End 到周首周末，PageUp/PageDown 换月；回车打开当天详情。
- 测试：Playwright 加 axe 扫描导入对话框（选文件前、预览、结果）和日历，无严重问题；组件测试检查焦点进出、方向键移动、每格的名称和进度区域的文字只在上述节点变化。

## 8. 文案和模板（NFR11.8）

- 文案放在 `import.*` 和 `calendar.*`，中英两份。已有的文案键一致性测试（两种语言键集合相同）自动覆盖新命名空间。
- 行号、天数、日期用整句插值（例如 `import.rowError`："第 {{row}} 行：{{reason}}"），不拼接片段；英文复数用 `_one` / `_other`，测试检查 `count` 为 1 和 2 时的英文。
- CSV 的列名和模板固定英文，与界面语言无关：`buildTripCsvTemplate()` 不接受语言参数；导入时表头匹配不看界面语言。
- 模板文本以 `\uFEFF` 开头（UTF-8 BOM），测试检查前三个字节是 `EF BB BF`；导入时由 `TextDecoder` 去掉开头的一个 BOM（第 1 节），带 BOM 和不带 BOM 的文件都能导入，各有一个测试。

## 9. 测试覆盖（NFR14.6）

- 覆盖率门槛沿用 CI：全项目行覆盖率不低于 80%，`packages/domain/src` 不低于 95%。
- 功能规格的规则 R1 至 R10、场景 T1 至 T17 每条至少一个测试，测试名里写编号，便于 Code Generation 的追溯表引用；PRD T-14 对应导入到日历的端到端用例。
- U1 至 U5 的黄金测试不改；`writeTripInTx` 的重构以 U3、U5 现有测试不改并全部通过为准。

## Sources

- `construction/u7-import-calendar/nfr-requirements/security-requirements.md`、`tech-stack-decisions.md`、`performance-requirements.md`
- `construction/u7-import-calendar/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C1、C2、C6、C8

## Assumptions & Open Questions

None.
