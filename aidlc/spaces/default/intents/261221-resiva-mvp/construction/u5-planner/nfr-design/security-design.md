# U5 u5-planner — 安全设计（Security Design）

依据：本单元 `nfr-requirements/security-requirements.md`（NFR1.6、NFR2.16、NFR2.17、NFR3.8、NFR8.8 至 NFR8.11、NFR12.7、NFR13.5）、`nfr-requirements/tech-stack-decisions.md`（NFR10.6、NFR11.7）、`nfr-requirements/performance-requirements.md`、`functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C1、C3、C4、C7）。U1 至 U4 的措施照常适用。上一阶段评审记下的待解决点（`LIMIT_REACHED` 没有契约依据、迁移版本号、受限词、通知时机和已转换计划的保护、ESLint 守卫）在本文件里给出设计。

## 1. 计划和实际隔离（NFR8.8、NFR10.6）

| 措施 | 设计 |
|---|---|
| 只有一个规划入口 | `apps/web` 里只有三个文件能导入规划函数（`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate` 和内部的 `planScenario`）：`features/planner/PlannerProvider.tsx`、`features/planner/planner.worker.ts`、`features/planner/plannerRunner.ts`（主线程退回路径）。`eslint.config.js` 新增 `PLANNER_FUNCTIONS` 限制，写法与现有的 `ENGINE_FUNCTIONS` 相同，并为这三个文件加例外块（例外块照旧保留 Dexie、时钟和 `NO_INNER_HTML` 的限制） |
| 总览不碰计划 | `eslintGuards.test.ts` 新增检查：`CalculationProvider.tsx` 的源码里不出现 `planned`、`projection`、`PlannerRepository`、`listPlannedTrips`；规划提供者不导入 `evaluatePrResidency`、`evaluateCitizenshipResidency` 以外的总览函数 |
| 规划不写事实 | `PlannerRepository` 的实现只写 `scenarios`、`plannedTrips`、`plannedParticipations` 三张表；只有 `convertToActual` 在同一个事务里调用内部的出行写入函数 |

## 2. 事务、通知和状态保护（NFR8.9、NFR8.10）

- **转为实际**：一个 Dexie 读写事务覆盖 `trips`、`tripParticipations`、`plannedTrips`、`plannedParticipations`、`persons`（读归档状态）。步骤：读计划，已是 `converted` 时返回 `CONVERSION_ALREADY_DONE`，不存在时返回 `NOT_FOUND`；用 C1 的校验和重叠检查写出行；更新计划状态；删除没勾选的人的参与记录。任一步失败就抛出，让 Dexie 回滚。
- **通知在提交后发**：出行写入拆成两层。内部函数 `writeTripInTx` 只写、不发通知；公开的 `saveTrip` 是"事务 + 提交后发通知"。`convertToActual` 用内部函数，事务提交后发两条 `DataChanged`：`trip`（勾选的人）和 `planned`（全部原参与人）。事务失败时一条都不发。`deletePerson` 同样在提交后发一次通知。
- **已转换的计划**：`savePlannedTrip` 对已是 `converted` 的计划返回 `CONVERSION_ALREADY_DONE`（界面提示"这条计划已经转为实际"并刷新列表）。`deletePlannedTrip` 允许删除已转换的计划（"从列表移除"），不影响实际出行。
- **并发**：两个标签页同时转换时，Dexie 读写事务串行执行，后一个读到 `converted` 后返回 `CONVERSION_ALREADY_DONE`。测试用两个并发调用断言只有一条出行。
- **删除人员**：现有 `deletePerson` 事务的表范围加上 `plannedTrips`、`plannedParticipations`，按 `profileId` 索引删除此人的参与记录，再删除没有参与人的计划。`previewDeletePerson` 用同一个计数函数。

## 3. 校验和上限（NFR2.16、NFR2.17）

- **写入严格**：zod 的 `PlannedTripInputSchema`。参与人至少一人、不重复、不是已归档的人（在事务里读 `persons` 检查）。日期校验和与本人实际出行的重叠检查复用 U3 的 `planTripChange` 和重叠函数，只是"计划之间"不检查。
- **读出宽松**：`listPlannedTrips` 逐行 `safeParse`。无法解析的计划，以及 `plannedTripId` 指向不存在的计划的参与记录，都跳过并计数，返回 `{ items, skipped }`，界面显示"有 N 条计划无法读取"。不抛错。
- **新错误代码 `LIMIT_REACHED`**：加入 `packages/domain/src/contracts/common.ts` 的 `DOMAIN_ERROR_CODES`，写回 contract-summary 的错误代码列表，作为通用代码（C1 和 C4 都可以用），文案键 `errors.LIMIT_REACHED` 中英两份。`savePlannedTrip` 新建时在同一个事务里先数 `plannedTrips` 的行数，已有 200 条就返回它。编辑已有计划不计数。U6 恢复备份时，计划超过 200 条按格式错误拒绝（写进 U6 的交接说明）。
- **对比范围**：勾选最多 10 条、评估日期最多 3 个且在今天到今天后五年之间。这些都在规划入口的 zod 校验里再查一次，超出返回 `VALIDATION_FAILED`。

## 4. 存储和迁移（NFR3.8）

- Dexie 版本 3 的 `MIGRATION_V3`：新建 `scenarios`（`id`）、`plannedTrips`（`id, scenarioId, status`）、`plannedParticipations`（`id, plannedTripId, profileId`）三张表。做法与 `MIGRATION_V2` 相同，把 `households` 和 `settings` 的 `schemaVersion` 改为 3，`SCHEMA_VERSION` 随之为 3。不改其他已有数据。
- 升级测试：版本 2 的数据库升级后，除 `schemaVersion` 外逐项相等；表名固定为已知的 13 张（U1 的七张、U2 的三张、U5 的三张），没有结果表。
- 规划结果只存在 Worker 和界面的内存里，不写任何存储。

## 5. 文案和"不代表保证"（NFR13.5、NFR11.7）

- 规划文案在 `planner.*` 命名空间。词语检查测试规定：
  - 中文不出现"合格"；
  - 中文的"保证安全""一定安全"只允许出现在固定的否定句 `planner.notGuaranteed`（"这只是估算，不代表保证安全"）里；
  - 英文不出现 `eligible`、`qualified`、`safe to travel`、`guaranteed`，只有 `planner.notGuaranteed`（"This is an estimate, not a guarantee"）可以出现 `guarantee`。
- 每个结果区域都渲染 `planner.assumption`（"计划之外的日子按在加拿大计算"）、`planner.notGuaranteed` 和 U4 的"边界规则待核实"。结果对象带 `OUTSIDE_PLAN_IN_CANADA`。

## 6. 隐私和日志（NFR12.7、NFR1.6）

- 规划提供者和 Worker 只用 `logErrorCode` 输出错误代码。Worker 的未捕获错误在主线程的 `onerror` 里转为 `PLANNER_FAILED` 代码，不输出消息正文（消息可能带日期）。
- Worker 脚本由 Vite 打包为同源文件，进入 Service Worker 预缓存（`check:dist` 检查预缓存列表里有它且不跨源），离线可用。现有 CSP 已有 `worker-src 'self'`，不改 CSP。
- 不新增网络请求，Playwright 请求记录覆盖"计划"标签和对比。

## Sources

- `construction/u5-planner/nfr-requirements/security-requirements.md`、`tech-stack-decisions.md`、`performance-requirements.md`
- `construction/u5-planner/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C1、C3、C4、C7
- `construction/u5-planner/nfr-requirements/reviews/review-01.md` 的待解决点

## Assumptions & Open Questions

None.
