# U4 u4-citizenship-results — 逻辑组件（Logical Components）

依据：`security-design.md`、`performance-design.md`（本目录）、`construction/u4-citizenship-results/functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`。U1 至 U3 建立的组件和依赖方向不变，本文只列 U4 新增或扩充的部分。

| 组件 | 代码包 | U4 的变化 | 出错时的影响范围 |
|---|---|---|---|
| 单遍扫描 | `packages/domain` | 新增 `engine/scan.ts`：`scanWindow`，同时推进状态、身份、排除期、估计、例外游标；`DayClassifier` 加 `knownThrough` | 两条规则的结果 |
| 判断函数 | `packages/domain` | 新增 `engine/decide.ts`：共用的状态判断（第 3 节判断顺序）、最好情况、首五年 | 两条规则的状态 |
| 入籍规则 | `packages/domain` | 新增 `engine/citizenshipResidency.ts`：`evaluateCitizenshipResidency`、`isManualReview`、`formatHalfDays` | 入籍结果 |
| PR 规则 | `packages/domain` | `prResidency.ts` 改用 `scanWindow` 和 `decide`；版本 0.2.0；`conditionalWithExceptions` | PR 结果 |
| 规则定义和链接 | `packages/domain` | `rules.ts`：两条规则的定义（按规则 id 取来源）；`isOfficialUrl` | 说明面板 |
| 契约结构 | `packages/domain` | `EvaluationInput.knownThrough`、`EvaluationCounts.citizenship`、`EvaluationExplanation.estimatedRanges`、`AssumptionCode` 加 `FUTURE_UNKNOWN`、`LocalSettings` 加 `documentReminderDays` 和 `.max(365)`、`HouseholdFactsRepository.listDocumentsForProfiles` | 全部计算和设置 |
| 设置存储 | `packages/persistence` | `normalizeSettingsRow`（读出前规范化）；`listDocumentsForProfiles` | 设置读写、证件区域 |
| 计算提供者 | `apps/web` | `CalculationProvider`：快照缓存（存 Promise）、结果缓存、`useToday`（建立在注入的 `today()` 上，60 秒轮询加焦点事件）、传入 `knownThrough` 和计算日期；唯一调用引擎的文件 | 总览所有卡片 |
| 总览 | `apps/web` | `CalculationDateBar`、`PersonResultSection`、`PrResultCard`、`CitizenshipResultCard`、`MissingInfoList`、`ExplanationPanel`、`DocumentReminders` 等 | 总览 |
| 设置页 | `apps/web` | 入籍安全余量输入、证件提醒范围单选 | 设置页 |
| 文案 | `packages/i18n` | U4 全部文字（命名空间 `result.*`、`explanation.*`、`reminders.*` 及设置键）；整句插值和复数；"合格"类用词检查 | 文字显示 |
| 测试数据 | `packages/test-fixtures` | `buildFamily(n)` 确定性生成器；入籍黄金场景夹具 | 测试 |
| 配置 | 仓库根 | `eslint.config.js`：`apps/web/src` 禁止直接读系统时间并限制引擎导入（保留 `NO_INNER_HTML`） | 检查 |

## 失败域

| 失败 | 影响 | 处理 |
|---|---|---|
| 某个人的计算抛错或快照读取失败 | 这个人的两张卡片 | 显示"暂时无法计算"和错误代码，其他人和证件区域不受影响 |
| 设置读出时有损坏的字段 | 设置页和卡片上的建议天数 | 先规范化再解析；仍无法解析时按 `CORRUPT_DATA` 处理，显示整句提示，卡片用默认余量 |
| 证件读取失败 | 证件区域 | 显示"暂时无法读取证件"和错误代码，结果卡片不受影响 |
| 计算日期无效 | 总览 | 字段下方提示原因，保持上一个有效日期 |
| 过了午夜没有重新计算 | 总览 | `useToday` 的 60 秒轮询和 `focus`、`pageshow`、`visibilitychange` 事件重新读取今天，缓存按新的 `knownThrough` 失效 |

## Sources

- `security-design.md`、`performance-design.md`
- `construction/u4-citizenship-results/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
