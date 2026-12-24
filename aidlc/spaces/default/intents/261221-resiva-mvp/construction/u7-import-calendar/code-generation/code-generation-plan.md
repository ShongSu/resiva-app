# U7 u7-import-calendar — 代码生成计划

## Summary
- Builds: 出行区域"实际"标签上的"导入 CSV"：下载模板、选文件、分段检查（可取消）、四块预览、确认后一个事务整体写入（带批次标记，数据变化时 `STALE`）；出行区域的"日历"标签：一次看一个人、按月显示四种状态和无身份标记、月汇总、当天详情、键盘操作
- Touches: `packages/domain/src/`（导入契约和原因代码、CSV 解析器、重叠索引、导入检查、模板、`normalizeDays` 第四个参数、`summarizeDays`、`clipPlannedToFuture`）、`packages/persistence/src/`（`buildTripRecords`、`writeTripInTx` 重构、新文件 `dataTransaction.ts`、`StorageServices.dataTransaction`）、`packages/i18n/src/`、`packages/test-fixtures/src/`、`apps/web/src/features/import/`（新）、`apps/web/src/features/calendar/`（新）、`apps/web/src/features/trips/`（`TripsPage.tsx`、`ActualTripsTab.tsx`）、`apps/web/src/lib/logErrorCode.ts`、`apps/web/src/test/appHarness.tsx`、`apps/web/e2e/import-calendar.spec.ts`、`apps/web/e2e/fixtures.ts`、`aidlc/.../inception/contract-design/contract-summary.md`
- Tests: 约 150 个：解析器、重叠索引与参考实现对照、五步检查和规格场景、日历计算和与 PR 规则的一致性、存储事务（回滚、`STALE`、标记碰撞、调用次数、规模）、文案和用词检查、导入对话框和日历的组件测试，以及导入到日历的端到端流程（两种视口）

## 依据
- 功能设计：`construction/u7-import-calendar/functional-design/functional-spec.md`（第 2 至 8 节、R1 至 R10、T1 至 T17）、`frontend-components.md`
- 非功能需求和设计：`construction/u7-import-calendar/nfr-requirements/`、`nfr-design/`（单遍解析生成器、每 500 行让出和取消、与 `tripsOverlap` 等价的重叠索引、检查和写入分开、每表一次 `bulkAdd`、三个新错误代码、可访问性和文案）
- 基础设施设计：`construction/u7-import-calendar/infrastructure-design/`（数据库版本不变、CSP 和 ESLint 不改、CI 新检查）
- 契约：`inception/contract-design/contract-summary.md`（C1、C2、C3、C6、C8）
- 故事：US3.9（AC3.9.1 至 AC3.9.3）、US4.10（AC4.10.1、AC4.10.2）；PRD T-14
- Testing Contract：test-after，标准策略，80% 行覆盖率（`packages/domain/src` 95%），CI 中运行

## 前几个阶段审阅留下、在本计划中定下的做法
| 来源 | 问题 | 本计划的做法 |
|---|---|---|
| 功能设计审阅 | `source` 最长 32 字符；`purpose` 是自由文字 | 批次标记 `import:` 加 12 位十六进制（19 字符）；`purpose` 最长 200 字符，C8 写回 |
| NFR 需求审阅 | `File.text()` 不能检测非 UTF-8；解析器不能回溯 | `File.arrayBuffer()` 加 `TextDecoder('utf-8', { fatal: true })`；逐字符状态机，不用正则，第 5,001 行立即停止 |
| NFR 设计审阅（Major） | 簇规则与 `tripsOverlap` 不等价 | `overlapIndex.ts` 按行查询三种情形（更早离开的最晚返回、同一离开日、下一个离开日）；固定边界用例加 10 天范围随机数据加打乱顺序，与两两比较的参考实现逐行对照 |
| NFR 设计审阅（Major） | 写入路径职责不清；线性扫描达不到耗时目标 | 重新检查只读（`checkGroupsAgainstContext`，用索引），`buildTripRecords` 只生成记录，写入只在两次 `bulkAdd`；导入不用 `findTripParticipantIssues` |
| NFR 设计审阅 | 分段检查没有取消；日历的计划来源和重读 | `AbortController` 加检查序号；日历读 `listPlannedTrips`，按 `DataChanged` 的 kind 重读快照或计划 |
| NFR 设计审阅（Minor） | `importTrips` 签名两处不同 | 以 NFR 设计为准：`importTrips(groups, options?: { markerFactory? })`，默认从注入的 `newId()` 取 12 位；契约写回和 `code-summary.md` 注明 |
| 基础设施审阅（Major） | 耗时基准规模不对，双阈值无法区分插桩 | 与 U4、U5 一样只用一个固定上限 3 秒；规模按 NFR6.23：5,000 行、20 人每人 1,000 次已有出行；fake-indexeddb 写入规模测试上限 5 秒 |
| 基础设施审阅（Minor） | 1 MB 与 100 KB 的耗时比值会抖动 | 改为断言解析器内部的字符步数计数器（只在测试里可见）与输入长度成正比，不比耗时 |
| 基础设施审阅（Minor） | 漏列 `DataTransaction` 接口、`StorageServices` 接线 | Step 2 加 `DataTransaction` 接口，Step 7 接入 `StorageServices.dataTransaction`，测试工具 `appHarness.tsx` 随之可用 |
| 基础设施审阅（Minor） | domain 边界规则只禁止导入、`Date.now()`、无参数 `new Date()`、`Math.random` | 随机数据测试用手写的固定种子伪随机数（mulberry32），不用 `Math.random`；"不用浏览器接口"由代码审阅和 Step 5 的 `globalThis` 检查保证 |
| 基础设施审阅（Minor） | 端到端 CSV 数据和 `SENSITIVE_VALUES`；`e2e/fixtures/` 与 `fixtures.ts` 同名 | CSV 放在 `apps/web/e2e/data/`；其中的昵称、日期和备注加入 `SENSITIVE_VALUES` |

## 实施步骤
每一层先实现，再写这一层的测试并运行，通过后进入下一层（Testing Contract：test-after）。
- [x] **Step 1 — 测试运行环境确认**
  - 运行 `unit-test-instructions.md` 的起点命令，确认 U1 至 U5 的测试全部通过，作为起点。
- [x] **Step 2 — 计算层：契约（实现）**（US3.9、US4.10）
  - `packages/domain/src/contracts/`：
    - `ImportRowReason`：`PERSON_NOT_FOUND`、`PERSON_AMBIGUOUS`、`MUST_BE_EMPTY`、`DUPLICATE_ROW`、`DUPLICATE_EXISTING`、`ROW_OVERLAP`，加上沿用的 `IssueCode` 和 `PERSON_ARCHIVED`；单独的类型，不进 `IssueCode` 和 `DOMAIN_ERROR_CODES`。
    - `ImportFileError`（`FILE_TOO_LARGE`、`INVALID_FILE`，带缺的列名或行数上限）。
    - `CsvRow`（行号、按列名取值）、`ImportPreview`（四块、有效行数、合并后出行数、共享出行数）、`ValidatedImportGroup` 和 `ValidatedImportGroupSchema`（zod）、`ImportSummary`。
    - `DataTransaction` 接口：`importTrips(groups, options?: { markerFactory?: () => string }): Promise<Result<ImportSummary>>`（C6；其余方法留给 U6）。
    - `NormalizeDaysOptions`：`{ knownThrough?: IsoDate }`。
- [x] **Step 3 — 计算层：导入和日历（实现）**
  - `packages/domain/src/import/csvParser.ts`：四状态逐字符状态机；生成器 `parseTripCsvRows(text)` 和便捷形式 `parseTripCsv(text)`；表头检查（七列、不区分大小写、去空格、可多列、缺列报 `INVALID_FILE` 并列出）；NUL、第 51 个单元格、不闭合的引号报 `INVALID_FILE`；CRLF、LF、单独 CR；空行跳过不计数；第 5,001 个数据行立即停止报 `FILE_TOO_LARGE`；单元格超过 2,000 字符时这一行记 `TOO_LONG`；字符步数计数器只在测试里可见。
  - `import/overlapIndex.ts`：`buildOverlapIndex(trips)` 和 `overlapsAny(index, candidate, self?)`，按 performance-design 第 2 节三种情形；文件头注释写明与 `tripsOverlap` 的等价推导。
  - `import/validateImport.ts`：`createImportValidator(context)`（`addRows`、`finish`）、`validateImportRows(rows, context)`、`checkGroupsAgainstContext(groups, context)`；五步顺序；字段复用 `validateTripInput` 和日期检查；昵称 `Map`；规范化和合并键；第 4 步先判 `DUPLICATE_EXISTING` 再判 `TRIP_OVERLAP`；第 5 步对通过前四步的行建索引并标 `ROW_OVERLAP`，互相指出行号；全部被跳过的组不生成。
  - `import/template.ts`：`buildTripCsvTemplate()`，以 `\uFEFF` 开头，七个固定英文列名和一行 `Example` 示例。
  - `engine/days.ts`：`normalizeDays` 第四个参数，传了 `knownThrough` 时晚于它的日子只有 `planned` 或 `unknown`；不传时行为不变，`DayClassifier` 不改。
  - `engine/calendar.ts`：`summarizeDays(days, range)`（状态乘身份的交叉计数）、`clipPlannedToFuture(planned, knownThrough)`。
  - `index.ts` 导出新函数和类型。全部是纯函数，不读系统日期，不修改输入。
- [x] **Step 4 — 契约文档写回**
  - 在 `inception/contract-design/contract-summary.md` 写回 functional-spec 第 7 节和 NFR 设计的改动：C2 `normalizeDays` 第四个参数；C6 `DataTransaction.importTrips` 的签名（`options.markerFactory`，偏离：不建 `before-import` 恢复点）；C1 内部 `buildTripRecords`；C3 导入后一条 `trip`；C8 `purpose` 为自由文字最长 200 字符、合并键、规范化、表头规则。只追加和更正，不改原有内容的含义。
- [x] **Step 5 — 计算层（测试）**
  - 解析器：T6（5,001 行、缺列）、T7（引号、逗号、换行、中文、`=` 开头、开头单引号）、NUL、第 51 个单元格、不闭合引号、单独 CR、超长单元格后继续、开头 BOM 和第二个 BOM、空行；1 MB 全空行时字符步数与长度成正比；第 5,001 行处停止后不再读取（步数不超过到该行为止的长度）。
  - 重叠索引：固定边界用例（当天往返、相同离开日不同返回、返回日等于另一条离开日、完全相同、进行中与进行中、进行中与已结束）；200 组 10 天范围随机数据（mulberry32，种子固定）逐行与两两比较的参考实现相同；每组打乱顺序再比一次。
  - 检查：T2 的预览数量和行号、T8、T14、T15（打乱顺序）、五步顺序（前一步跳过的行不参与后面）、合并和共享出行、`MUST_BE_EMPTY`、`PERSON_AMBIGUOUS`、`checkGroupsAgainstContext` 对归档和新重叠返回不通过。
  - 模板：T1，前三个字节 `EF BB BF`（编码后）、七个列名、示例行能被自己的解析器和检查器读通。
  - 日历：T9、T11、T12、T16；T10 用 `evaluatePrResidency` 对照 1,817 和 1,821，加身份空档和进行中出行的人。
  - 规模：5,000 行、20 人每人 1,000 次已有出行的解析加检查，固定上限 3 秒（与 U4、U5 相同，只拦复杂度退化）。
  - 不用 `Math.random`、`Date.now()`；U1 至 U5 黄金测试不改。约 70 个测试。全部通过且 `packages/domain/src` 行覆盖率不低于 95% 后才继续。
- [x] **Step 6 — 测试数据**
  - `packages/test-fixtures`：`buildImportCsv(rows)`（按 C8 列名拼出 CSV 文本，正确加引号）、T2 的十行文件、规模夹具（20 人每人 1,000 次出行，加 5,000 行文件）。确定性，只用虚构数据。约 3 个测试。
- [x] **Step 7 — 存储层（实现）**（US3.9）
  - `tripWrite.ts`：新增 `buildTripRecords(tripInput, options?: { source?: string })`（同步，只生成记录）；`writeTripInTx` 改为 `loadPlanContext`、`findTripParticipantIssues`、`buildTripRecords`、`add` 和 `bulkAdd`，签名和行为不变。
  - 新文件 `dataTransaction.ts`：`createDataTransaction(deps)` 的 `importTrips`。入口用 `ValidatedImportGroupSchema` 校验；一个读写事务（`people`、`trips`、`tripParticipations`）：一次 `loadPlanContext`、一次标记整表游标（碰撞重新生成，最多 5 次）、`checkGroupsAgainstContext`（不通过抛 `StaleImportError`）、`buildTripRecords`、每表一次 `bulkAdd`；事务外换成 `Result`（`VALIDATION_FAILED` 加 `STALE`，或现有的存储错误换算）；提交后发一条 `trip`（`profileIds` 为所有导入的人）。
  - `index.ts`：`StorageServices` 加 `dataTransaction`，`createStorageServices` 接线；导出类型。
- [x] **Step 8 — 存储层（测试）**
  - T3（5 条出行、6 条参与记录、同一标记、能被 `TripParticipationSchema` 解析、一条通知）；T4（第 3 组时注入 `bulkAdd` 失败，两张表逐项不变，没有通知）；T5、T17（`STALE`，数据不变）；标记碰撞重试（注入固定 id）和重试用完；只新增（已有记录逐项不变）；表名集合仍为 13 张、版本仍为 3。
  - 调用次数：`loadPlanContext` 1 次（5 组和 500 组）、每表 `bulkAdd` 1 次、`add` 和 `put` 0 次。
  - 规模：5,000 组同一人已有 1,000 次出行，全部写入，固定上限 5 秒。
  - `writeTripInTx` 重构后 U3、U5 的存储测试不改并全部通过。约 20 个测试。
- [x] **Step 9 — 中英文（实现和测试）**
  - `packages/i18n`：`import.*`（按钮、对话框各步骤、文件错误、四块标题和数量、行错误整句、原因代码、确认按钮、`STALE`、结果和恢复点提示、进度）和 `calendar.*`（导航、星期、四种状态全称和缩写、无身份标记、开始记录之前、详情、月汇总和"统计到"、范围说明、图例、选人提示、出错）。
  - 测试：键一致、整句插值、英文 `_one` / `_other`、用词检查（T13：中文不含"合格"，英文不含 `eligible`、`qualified`）。约 8 个测试。
- [x] **Step 10 — 网页应用：导入（实现）**（US3.9；frontend-components）
  - `apps/web/src/lib/logErrorCode.ts`：`ErrorCode` 加 `IMPORT_READ_FAILED`、`IMPORT_FAILED`、`CALENDAR_FAILED`。
  - `features/import/readCsvFile.ts`：扩展名和大小检查、`arrayBuffer`、严格解码；意外异常记 `IMPORT_READ_FAILED`。
  - `features/import/useImportCheck.ts`：每 500 行 `addRows` 后 `setTimeout(0)` 让出；`AbortController` 和检查序号；进度只在 0%、25%、50%、75%、完成时变化。
  - `ImportCsvButton`、`ImportCsvDialog`（选文件、检查中、预览、写入中、结果；写入中不可关闭）、`ImportFilePicker`（`<input type="file" accept=".csv,text/csv">`、下载模板：`Blob` 加锚点 `download`，随后 `revokeObjectURL`）、`ImportPreview`（四块各前 50 行和"显示全部"、`aria-live="polite"`、确认按钮"导入 N 条有效行"）、`ImportResult`（焦点回到"导入 CSV"）。`STALE` 时用最新数据重新检查。
  - `features/trips/ActualTripsTab.tsx`：加"导入 CSV"按钮。
  - 所有错误只经 `logErrorCode`；交互元素加 `data-testid`；触摸目标不小于 44 px；文字只用 React 文本节点。
- [x] **Step 11 — 网页应用：日历（实现）**（US4.10）
  - `features/calendar/`：`CalendarTab`（当前人员的快照和 `listPlannedTrips`，`clipPlannedToFuture`，`knownThrough` 取 `useToday` 的前一天；按 `DataChanged` kind 重读；加载中、出错、无人三种视图；失败记 `CALENDAR_FAILED`）、`MonthNavigator`（范围从开始记录的月到今天后五年的月）、`MonthGrid` 和 `DayCell`（原生 `<table>`，每格 `aria-label` 整句，图案加缩写，无身份标记，今天边框，开始记录之前灰色；roving tabindex，方向键、Home/End、PageUp/PageDown、回车或空格打开详情；窄屏每格至少 44 px，只有网格容器横向滚动）、`DayDetail`（"查看出行"用 `focusTripId` 跳到实际标签；Esc 关闭后焦点回到那一天）、`MonthSummary`、`CalendarLegend`。
  - `features/trips/TripsPage.tsx`："日历"标签换成 `CalendarTab`；`ComingSoonPanel` 不再被使用时删除它和它的文案键。
- [x] **Step 12 — 网页应用（组件测试）**
  - 导入：选文件前、过大（不读内容）、编码错误、缺列、T2 预览、首屏行元素不超过 200、"显示全部"、没有有效行时确认不可用、检查中途关闭（状态清空、没有预览）、检查中途换文件（只显示新文件结果）、`STALE` 后重新预览、存储失败回到预览、成功结果和焦点、进度文字只在五个节点变化、模板下载调用 `createObjectURL` 和 `revokeObjectURL`、日志只含错误代码。
  - 日历：T9 的 5 月和 6 月、T11 无身份标记、T16 过去的计划、只请求当前月、换月和边界月按钮、方向键和 PageUp/PageDown、每格名称、详情和"查看出行"、按 kind 重读（`document` 和 `settings` 不重读）、出错视图。
  - 键盘全程可操作；axe 无严重问题。约 40 个测试。
- [x] **Step 13 — 端到端测试**
  - `apps/web/e2e/import-calendar.spec.ts`：下载模板；导入 T2 的文件（`apps/web/e2e/data/`），看预览、确认、结果；出行列表和总览更新；日历显示导入的出行和计划（PRD T-14）；断网下导入和看日历；axe 扫描导入对话框和日历；360 px 和 1280 px 下无横向滚动、触摸目标不小于 44 px；网络请求记录无跨源请求，CSV 里的昵称、日期、备注加入 `SENSITIVE_VALUES`。两个 Chromium 视口，约 4 个用例。
- [x] **Step 14 — 构建和验证**
  - 运行 `npm run verify`，全部通过；不改 `eslint.config.js`、`scripts/check-dist.mjs`、`vitest.config.ts`、`ci.yml`、`cross-browser.yml` 和覆盖率门槛。
- [x] **Step 15 — 说明和对照**
  - `code-summary.md`：如何运行、新增和修改的文件、偏离（`ImportBatch` 不存储、没有导入前恢复点、`importTrips` 签名、`purpose` 自由文字、NFR2.20 的簇规则改为索引查询）和未运行的测试；回滚说明（数据格式不变，可直接 `git revert`）；留给后续单元：U6 的导入前恢复点和按批次删除（`source`）、导出 `purpose` 自由文字；U8 的浏览器实测（预览 2 秒、事务 3 秒、换月 200 ms、展开 500 ms、`finish()` 长任务）。
  - `traceability.json`；`source-manifest.json`。

## 故事与步骤对照
| 故事 | 步骤 |
|---|---|
| US3.9 从 CSV 导入出行（AC3.9.1 模板、AC3.9.2 预览、AC3.9.3 整体回滚） | 2、3、5、6、7、8、9、10、12、13 |
| US4.10 在日历上查看每天的状态（AC4.10.1 四种状态、AC4.10.2 月汇总） | 2、3、5、9、11、12、13 |

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "team",
  "ordering": "每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。",
  "scope": "mvp",
  "test_strategy": "standard",
  "project_type": "greenfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    },
    {
      "layer": "team",
      "text": "- **Methodology**: test-after\n- **Ordering**: 每一层可测试的代码先实现，然后为这一层写测试并运行，通过后再进入下一层。\n- **Methodology evidence**: 访谈 Q4 选择 A：所有层都先写代码再写测试，计算规则也一样。\n- 覆盖率：统一要求代码行覆盖率不低于 80%，由 CI 检查；低于 80% 时 CI 失败（访谈 Q5）。\n- 计算规则必须有黄金测试，对照 IRCC 官方示例（CIT 0407）和 IRCC 在线计算器的结果核对（PRD 第 10 节、第 12 节）。这些测试照样要写，只是在实现之后写。\n- 测试只用虚构人物；评估日期、记录覆盖区间和身份日期在测试里写死，不依赖系统当天日期（PRD 第 10 节）。\n- 工具：Vitest 做单元和规则测试，React Testing Library 做组件测试，Playwright 做端到端和离线测试（PRD 第 8 节）。\n- 测试的数量和种类另由工作流的测试策略设定；上面的要求只增不减。"
    }
  ],
  "obligations": {
    "strategy": "standard",
    "strategy_volume": [
      "Five to eight tests per component.",
      "Unit tests plus integration tests for key boundaries.",
      "Add E2E, performance, or security tests when requirements demand them."
    ],
    "scope_floor": [
      "Meet an 80% line-coverage floor.",
      "Run the selected tests in CI before merge."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:5260bb9d6185c90daf9b19c849457f6ae9d3db84f5a97ab7823ea81e6cff0283",
  "contract_sha256": "sha256:3b4de8881d096eab37a2e76430dc7a68fee20be17e0fe8cb074f7754e3f550a8"
}
```
