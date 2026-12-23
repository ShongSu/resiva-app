# U4 u4-citizenship-results — 技术栈决定（Tech Stack Decisions）

依据：U1 至 U3 的技术栈决定（已建成并通过 `npm run verify`：Node.js 22、npm workspaces、React、Vite、Tailwind、shadcn/ui、React Router、Dexie、zod、i18next、Vitest、React Testing Library、Playwright、axe）、`construction/u4-citizenship-results/functional-design/functional-spec.md`、`inception/requirements-analysis/requirements.md`。

U4 不引入新的依赖，沿用已有的技术栈和项目结构。本阶段没有需要产品负责人决定的新问题。

| 层 | 选择 | 说明 | 来源 |
|---|---|---|---|
| 计算 | `packages/domain` 里的纯函数：`evaluateCitizenshipResidency`、`evaluatePrResidency`（0.2.0）、`isManualReview`、`formatHalfDays`；沿用 `DayClassifier`、`IntervalCursor` 的游标扫描 | 不读系统日期；"记录到哪天"由 `knownThrough` 传入；半天用整数 | functional-spec 第 3、4 节 |
| 存储 | Dexie 数据格式不变（版本 2）；设置记录的结构（可选字段、读出前规范化）；新增一个只读的批量读取方法 `listDocumentsForProfiles(profileIds)`（用 `documents` 表已有的 `profileId` 索引做 `anyOf`），供总览的证件区域使用，该方法和 `LocalSettings` 的改动一起写回契约 | 不建表、不加索引、不升版本 | functional-spec 第 9、10 节 |
| 校验 | zod：`LocalSettings` 的 `citizenshipSafetyMarginDays` 加 `.max(365)`，新增可选 `documentReminderDays`（90、180、365）；`EvaluationInput` 新增可选 `knownThrough`；`EvaluationExplanation` 新增可选 `estimatedRanges`；`EvaluationCounts` 新增可选 `citizenship` | 读出用宽松处理，写入用严格校验 | functional-spec 第 10 节 |
| 界面 | 复用 `packages/ui` 的 `ResultCard`、`DateField`、Dialog；说明面板用原生 `details`；不引入图表库 | 状态用图标加文字 | frontend-components |
| 日期和数字显示 | `packages/i18n` 的 `formatPeriod`、`formatDisplayDate`；千位分隔符和小数用 `Intl.NumberFormat`，按当前语言 | 半天显示一位小数 | functional-spec 第 4 节 |
| 测试 | Vitest（规则、黄金、设置）、React Testing Library（卡片、总览、设置）、Playwright（总览端到端） | 沿用已有配置 | 团队实践 Testing Posture |

## 其他技术栈要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR4.4 | U4 新界面（结果卡片、缺失清单、说明面板、证件区域、计算日期选择器、设置里的两项）以 WCAG 2.2 AA 为目标：键盘可完成全部操作；状态、"含估计日期"、"边界规则待核实"、"已到期"、"即将到期"都是图标加文字；说明面板的展开状态对读屏可见；"去补充"按钮的无障碍名称含人员和缺失类型 | Playwright 加 axe 扫描总览和设置，无严重问题；组件测试检查名称和展开状态 | NFR4 |
| NFR10.5 | 所有规则判断（状态、半天、封顶、排除、例外、复杂情况、最好情况）只在 `packages/domain`；`apps/web` 只负责取数、传入 `knownThrough` 和计算日期、显示；界面里没有规则判断的分支（只有"按状态选文案"）；边界 lint 规则不变 | CI lint；代码审阅 | NFR10 |
| NFR11.5 | U4 的文案命名空间（`result.*`、`explanation.*`、`reminders.*` 及设置里入籍余量和提醒范围的键）中文不含"合格"，英文不含 `eligible`、`qualified`；两种语言的键一致；带数量、日期区间、人员名称的句子用整句插值，英文复数用 `_one` / `_other` | 文案键一致性测试、词语检查测试、整句测试 | NFR11、FR10.5 |
| NFR11.6 | 天数的显示：整数不带小数，有半天时显示一位小数；千位分隔符和日期格式按当前语言；证件剩余天数和"已到期 N 天"用整句插值 | 单元测试（`formatHalfDays`、T26）和文案测试 | NFR11 |
| NFR13.4 | 引擎不读系统时间；"记录到哪天"由调用方传入 `knownThrough`。`apps/web` 里读系统日期的地方（`lib/today.ts`、`main.tsx`、总览、人员列表、证件、出行筛选）都只经 `today()` 这一个函数，不直接调用 `Date.now()` 或 `new Date()`：`eslint.config.js` 为 `apps/web/src` 增加同样的禁止规则（这个规则块要同时保留已有的禁止 `dangerouslySetInnerHTML` 的 `no-restricted-syntax` 条目，不能覆盖掉它），例外只有三处：`lib/today.ts` 本身（唯一读日期的函数）、`main.tsx`（组装根，那里的 `new Date().toISOString()` 只是把 `now` 时间戳函数注入存储层，不用于任何日期判断）、测试文件。`CalculationProvider` 是唯一调用引擎的地方，每次调用都传入 `knownThrough = 今天前一天`（`evaluatePrResidency` 和 `evaluateCitizenshipResidency` 在 `apps/web` 里只有这一个调用点，用 ESLint 的 `no-restricted-imports` 限制其他文件导入它们）；它在窗口重新获得焦点和本地午夜时重新读取今天；证件提醒用同一个 `today()`；测试用固定日期和假定时器 | ESLint 规则（扩展到 `apps/web/src`）；组件测试用假定时器（T28、T29）；测试断言"没有传 `knownThrough` 的调用只出现在 `packages/domain` 的测试里" | NFR13 |
| NFR14.4 | 全项目行覆盖率不低于 80%，`packages/domain/src` 不低于 95%（`vitest.config.ts` 已有门槛）；U4 的规则编号 R1 至 R10 和场景 T1 至 T32 都有测试；黄金测试 PRD T-09 至 T-13、T-18、T-19 都有对应的用例，T-20 先按保守口径写好 | CI 覆盖率检查 | NFR14 |
| NFR9.2 | U4 只用 U1 已经支持的浏览器能力：`Intl.NumberFormat`、`details`、`useSyncExternalStore`、`visibilitychange`、`setTimeout`，不引入新的浏览器接口；兼容性范围沿用 U1 的 NFR9.1，每周跨浏览器工作流（Firefox、WebKit）覆盖 U4 的端到端用例 | 每周跨浏览器工作流；U4 的端到端用例不使用只有 Chromium 才有的接口 | NFR9 |
| NFR9.3 | 规则定义（版本、来源链接、核对日期、`boundaryStatus`）随应用打包，离线可用；《规则核实清单》放在 `docs/rules/rules-verification.md`，不进入构建产物 | 构建产物检查；断网端到端 | FR11.2 |

## Sources

- `construction/u4-citizenship-results/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/requirements-analysis/requirements.md`
- `inception/contract-design/contract-summary.md`
- `inception/practices-discovery/team-practices.md`

## Assumptions & Open Questions

None.
