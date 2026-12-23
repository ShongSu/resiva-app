# U4 u4-citizenship-results — 性能设计（Performance Design）

依据：`construction/u4-citizenship-results/nfr-requirements/performance-requirements.md`（NFR5.4、NFR6.14 至 NFR6.17、NFR7.4）、`tech-stack-decisions.md`（NFR4.4、NFR9.2、NFR9.3、NFR10.5、NFR11.5、NFR11.6、NFR13.4、NFR14.4）、`construction/u4-citizenship-results/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C2、C3）。U1 至 U3 的性能设计照常适用。

## 1. 单遍扫描（NFR6.14）

- 新增 `packages/domain/src/engine/scan.ts`：`scanWindow(snapshot, window, options)`，在窗口内按天递增扫描一遍，同时推进下面这些游标（都沿用 `IntervalCursor`，区间已排序合并，所以每个游标整体只前进不回头；`IntervalCursor` 已经能处理结束为 `Infinity` 的开放区间）：
  - `DayClassifier` 里的两个游标（整天在外、覆盖区间）；`DayClassifier` 新增 `knownThrough` 参数：`stateOf(day)` 在 `day > knownThrough` 时提前返回 `unknown`，所以进行中的出行和开放结束日期的覆盖区间不需要改游标，就在 `knownThrough` 处被裁剪；
  - PR 身份、临时身份、受保护人身份三个状态游标；
  - 入籍排除期游标（只对入籍规则启用）；
  - "估计"身份游标（用来产生 `estimatedRanges`）；
  - PR 例外游标（用来算 `creditedDays`）。
  合计最多 8 个游标。
- 每一天先得到"状态加身份加是否在排除期"，累计计数，并用 U1 已有的 `RunCollector` 记录连续区间（计入、排除、未知、身份空档、估计）。全程没有对每一天的数组过滤；复杂度是 O(窗口天数 + 区间总数 × log 区间总数)，后一项是各类区间在扫描前的排序合并（`mergeIntervals`）。
- PR 和入籍各扫描一遍（同一份快照，窗口不同），两次扫描互相独立；`evaluatePrResidency` 的现有结构（`scanRange`）改为调用 `scanWindow`，这样 U1 的行为只在第 3 节判断顺序里有变化。
- 测试：20 个人的固定规模数据（每人 1,000 次出行、50 段身份、50 段例外和排除期）在 Node 里总耗时少于 1 秒；代码审阅检查没有每天一次的 `filter`、`find`、`some`。

## 2. 计算缓存、快照缓存和跨日（NFR6.15）

- `CalculationProvider`（现有的单人 `usePrEvaluation` 结构扩展为两条规则、多人）持有两个只在内存里的缓存：
  - **快照缓存** `Map<profileId, Promise<Result<PersonFactsSnapshot>>>`，**存的是 Promise，不是值**：同一个人的 PR 卡片和入籍卡片在冷启动时同时请求，拿到同一个 Promise，只读一次。收到 `DataChanged`（`profileIds` 里有它）时只删除相关人员的条目；因为缓存里放的是请求发出时的 Promise 本身，在途的旧读取完成后不会往缓存里写任何东西，也就不会把旧快照写回；调用方在 `await` 之后用"这个 Promise 是否仍是缓存里的那个"判断结果是否过期，过期就丢弃并重新请求。改变计算日期不会重新读取快照。
  - **结果缓存** `Map<key, RuleEvaluation>`，键是 `profileId|evaluationDate|ruleId|ruleVersion|knownThrough`（安全余量和提醒范围不在键里：它们不影响结果，只影响界面上的建议天数和证件区域；功能规格第 10 节已同步这一点）。`DataChanged` 同时删除这个人的结果缓存条目；今天变了（`knownThrough` 变了）时，删除键里 `knownThrough` 不是新值的所有条目，不留旧条目。
- **今天**（审阅修订）：现有的"今天"是 `AppContext` 注入的 `today()`（`main.tsx` 传入 `deviceLocalToday`，测试传入固定函数）。新增 `apps/web/src/lib/useToday.ts`，**建立在 `useApp().today` 上，不直接读 `lib/today.ts` 或系统时间**：
  - `useToday()` 返回状态里的今天，初值 `today()`；
  - 检查函数 `check()`：调用 `today()`，和状态不同就更新；
  - 触发检查的来源只有这些：`document` 的 `visibilitychange`（可见时）、`window` 的 `focus` 和 `pageshow`，以及一个每 60 秒一次的 `setInterval`（页面可见时才运行，不可见时清除，可见时立即检查一次再开始）。用轮询而不是"算到下一个午夜的 `setTimeout`"：这样不需要读取当前时刻，不受夏令时影响，电脑睡眠唤醒后下一次轮询或焦点事件就会纠正，页面一直可见时最多延迟 60 秒；后台标签页被浏览器限速的计时器在页面重新可见时由 `visibilitychange` 补上。
  - `knownThrough` = `addDays(today, -1)`。
  - **默认计算日期**：总览的计算日期状态是 `IsoDate | null`，`null` 表示"跟随今天"，有效值 = `useToday()`；用户选了日期才存入状态，选择器上有"回到今天"按钮把它置回 `null`。所以不改日期的用户过了午夜，计算日期自动变成新的一天；现有 `OverviewPage` 里用 `useState(yesterday)` 初始化的 `calcTo` 改为由它推出。
- 改变计算日期：状态更新，对每个未归档的人各调用一次两条规则（结果缓存未命中的才算）。改变安全余量：只重新渲染卡片上的建议天数，不调用引擎。
- 被拒绝的快照 Promise 不留在缓存里：失败后立即从缓存删除，下一次请求会重新读取（不需要刷新页面）。
- `DocumentReminders` 订阅 `DataChangeBus` 时，除了 `document`、`person` 之外，`restore` 和 `reset`（它们带全部人员 id）也触发重新读取。
- 测试方法：`useToday` 的轮询单独用 `renderHook` 加 `vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })` 测（只假装间隔计时器，不假装 `setTimeout`、`Promise`、`queueMicrotask`，否则 `fake-indexeddb` 的读写会挂起）；组件级测试里不推进假计时器，而是改变注入的 `today` 返回值后触发 `window` 的 `focus` 事件，再用 React Testing Library 的 `waitFor`（它依赖真实的 `setInterval`，所以组件测试里不假装它）。断言：改变计算日期后快照读取次数不增加；改变安全余量后引擎调用次数不变；两张卡片冷启动只读一次快照；`DataChanged` 到来后在途的旧读取不会写回缓存；过了午夜后（注入的 `today` 变了）重新计算且旧条目被清除（T29）。

## 3. 说明面板（NFR6.16）

- 面板用原生 `details`，所以收起时子节点仍在文档里；省渲染的办法是：内容放进一个只有 `open` 为真才挂载的子组件（`details` 的 `onToggle` 更新 `open` 状态，子组件在 `open` 之前返回 `null`），因此收起时文档里没有区间行。
- 区间列表组件 `RangeList` 默认只渲染前 10 条，"显示全部"按钮把 `showAll` 置真后再渲染其余；每个区间一行，用 `formatPeriod`。
- 测试：收起时没有区间行；展开后有 10 行；点"显示全部"后有全部行（500 段区间的夹具）。

## 4. 证件区域（NFR6.17）

- `HouseholdFactsRepository.listDocumentsForProfiles(profileIds)`（`packages/persistence`）：`db.documents.where('profileId').anyOf(profileIds).toArray()`，一次读取；读出的每条证件用宽松的结构校验，无法解析的行**不在存储层记录日志**（存储包不能依赖 `apps/web` 的 `logErrorCode`），而是跳过并计数，返回 `{ documents: DocumentMetadata[]; skipped: number }`；`apps/web` 在 `skipped > 0` 时调用 `logErrorCode('CORRUPT_DATA')`，区域仍显示能解析的证件。
- `DocumentReminders` 在内存里按人员昵称和到期日排序、分组；"已到期"和"即将到期"的判断用真实今天（`useToday`），不用计算日期；提醒范围来自设置。它订阅 `DataChangeBus`：`kind` 为 `document` 或 `person`（归档、删除、恢复）时重新读取一次；设置里改提醒范围时只重新分组，不重新读取。
- 测试：存储层测试单独调用 `listDocumentsForProfiles`（不经过 `getPersonSnapshot`），对 `db.documents.where` 计数，5 人和 20 人下调用次数都是 1；组件测试断言新增证件后区域更新。

## 5. 界面和规模（NFR5.4、NFR7.4）

- 总览的卡片在 360 px 宽度下纵向排列，数字和日期不截断（`min-width: 0` 加换行），按钮最小 44×44 px；说明面板在窄屏下区间每行一个，日期区间允许换行。
- 20 人的夹具：`packages/test-fixtures` 现有的确定性生成器只造人员和出行，要扩充为 `buildFamily(n)`：每人 1,000 次出行、十年以上历史、50 段身份区间、50 段例外、50 段排除期、20 个证件（都是虚构数据，不重叠）。`apps/web` 目前没有依赖 `@resiva/test-fixtures`，U4 的代码计划把它加为 `apps/web` 的开发依赖（工作区内的包，只改 `package.json` 和锁文件，不新增外部依赖）；规则的规模测试在 `packages/domain/test` 里直接用它。单元测试对若干人的结果用小规模等价数据手算核对；组件测试渲染 20 人的总览并跑 axe。
- Playwright（360 px 和 1280 px）：总览、说明面板展开、设置页的新增项，断言 `scrollWidth ≤ clientWidth` 和触摸目标尺寸（沿用 U3 的做法：复选框和单选框量标签）。

## 6. 推迟到 U8 的实测（NFR6.9、NFR6.10、NFR6.13、NFR5.2、NFR6.14 至 NFR6.17 的数值）

- 这些项已写入 `unit-of-work.md` 的 U8"负责"清单；实测脚本在 `apps/web/perf/`，由 U8 创建，不进入 `npm run verify`。U4 的 CI 只检查结构（单遍扫描、缓存命中、批量读取、只渲染前 10 条）。
- U4 的 `code-summary.md` 在"留给后续单元的说明"里再列一遍这些项。

## 7. 其他

| ID | 设计 |
|---|---|
| NFR10.5 | 规则判断全部在 `packages/domain`（`scan.ts`、`citizenshipResidency.ts`、`prResidency.ts`、`decide.ts`）；`apps/web` 只有取数、传 `knownThrough` 和计算日期、按状态选文案；`CalculationProvider` 是 `apps/web` 里唯一调用引擎的文件 |
| NFR13.4 | `useToday` 是唯一读今天的 hook，建立在 `AppContext` 注入的 `today()` 上（第 2 节）；`eslint.config.js` 在 `apps/web/src` 禁止直接读系统时间（例外：`lib/today.ts`、`main.tsx` 的 `now` 注入、测试文件）。注意 flat config 里同名规则会整体替换前一个块的设置：新增的 `apps/web/src/**` 块（`files: ['apps/web/src/**/*.{ts,tsx}']`）要把现有块里的全部限制（`dexie` 导入限制、`dangerouslySetInnerHTML` 的 `NO_INNER_HTML` 等）原样复制进去，再加上读系统时间的选择器和对 `evaluatePrResidency`、`evaluateCitizenshipResidency` 的 `no-restricted-imports`（只有 `CalculationProvider.tsx` 和测试文件可以导入）；例外用后面单独的块（`files: ['apps/web/src/lib/today.ts', 'apps/web/src/main.tsx', 'apps/web/src/**/*.test.{ts,tsx}', 'apps/web/src/test/**']` 和 `files: ['apps/web/src/app/CalculationProvider.tsx']`），每个例外块只关掉它例外的那一条，其余限制（含 dexie 导入限制和 `NO_INNER_HTML`）同样复制；代码生成时用一条测试性的 lint 检查（故意写一个违规文件，确认 lint 报错，再删掉）确认旧限制没被覆盖 |
| NFR14.4 | 规则 R1 至 R10 和场景 T1 至 T32 都有测试；计算层 95% 门槛已在 `vitest.config.ts` |
| NFR4.4 | 见第 8 节 |
| NFR11.6 | 见第 9 节 |
| NFR9.2、NFR9.3 | 见第 10 节 |

## 8. 无障碍（NFR4.4）

- 状态用图标加文字：`ResultCard` 的状态区域由 `role="status"` 之外的静态文字承担，图标 `aria-hidden`，文字永远可读；"含估计日期"、"边界规则待核实"、"已到期"、"即将到期"同样。
- 说明面板用原生 `details/summary`，展开状态由浏览器暴露给读屏；`summary` 的文字写明卡片对象（例如"Mom 的 PR 居住义务：这是怎么算的"）。
- "去补充"按钮的无障碍名称：`aria-label` = 人员昵称加缺失类型加区间；复杂情况项没有按钮。
- 键盘：计算日期选择器、"回到今天"、"显示全部"、设置里的输入都可以纯键盘操作；组件测试用 `userEvent.tab` 走一遍；Playwright 做 axe 扫描总览、展开的说明面板和设置页。

## 9. 数字和日期显示（NFR11.6）

- `packages/domain` 的 `formatHalfDays(halfDays)` 只负责把半天整数换算成 `{ whole: number; half: boolean }`（不做语言处理，纯函数，可测）；`packages/i18n` 的 `formatDays(value, language)` 用 `Intl.NumberFormat(language, { maximumFractionDigits: 1, minimumFractionDigits: half ? 1 : 0 })` 输出，整数不带小数，有半天显示一位小数，千位分隔符按语言。
- 证件剩余天数和"已到期 N 天"用整句插值（`_one` / `_other`）；日期区间用 U2 的 `formatPeriod`。
- 测试：1,094.5、1,095、0.5、10,000 在两种语言下的输出（T26）。

## 10. 兼容性（NFR9.2、NFR9.3）

- U4 只用 U1 已经在用的浏览器能力：`Intl.NumberFormat`、`details`、`useSyncExternalStore`（React 自带）、`visibilitychange`、`setInterval`；不引入新的浏览器接口，每周跨浏览器工作流（Firefox、WebKit）覆盖 U4 的端到端用例。
- 规则定义随应用打包（`packages/domain/src/engine/rules.ts` 里的常量），说明面板不请求任何外部资源；《规则核实清单》放在 `docs/rules/rules-verification.md`，不进入构建产物（`check:dist` 会检查预缓存清单里没有 `docs/` 下的文件）。

## Sources

- `construction/u4-citizenship-results/nfr-requirements/performance-requirements.md`、`tech-stack-decisions.md`
- `construction/u4-citizenship-results/functional-design/functional-spec.md`
- `packages/domain/src/engine/{prResidency,days,intervals}.ts`、`apps/web/src/app/CalculationProvider.tsx`（现有结构）

## Assumptions & Open Questions

None.
