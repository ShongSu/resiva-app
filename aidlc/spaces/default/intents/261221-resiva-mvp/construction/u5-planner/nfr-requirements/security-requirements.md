# U5 u5-planner — 安全要求（Security Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR1、NFR2、NFR3、NFR8、NFR12、NFR13）、`construction/u5-planner/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C1、C2、C3、C4、C7）、`aidlc/spaces/default/memory/project.md`。U1 至 U4 的安全措施（CSP、无外部请求、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验、只经 `today()` 读日期、引擎只有一个调用点）照常适用。

## 1. U5 新增的威胁

| 威胁 | 例子 | 对应要求 |
|---|---|---|
| 计划混进实际结果 | 总览或报告的计算带上了计划；计划的保存改动了实际出行 | NFR8.8 |
| 重复或半途而废的转换 | 双击或两个标签页各转一次，生成两条实际出行；新建出行成功但计划没标为已转换 | NFR8.9 |
| 删除人员后留下孤立的计划 | 人员删了，计划参与记录还在，之后对比时引用不存在的人 | NFR8.10 |
| 把估算当作保证 | 最早达标日期或最晚返回日期被写成"安全的日期"，或在信息不完整时显示一个确定的日期 | NFR13.5、NFR8.11 |
| 计划数据损坏或被篡改 | 一行计划的日期不合法、`plannedTripId` 指向不存在的计划，导致列表或计算抛错 | NFR2.16 |
| 无限增长 | 计划数量没有上限，搜索时间随之增长 | NFR2.17 |
| 泄露隐私 | 对比、搜索、转换的日志里带昵称或日期；新增网络请求 | NFR12.7、NFR1.6 |

## 2. 要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR8.8 | 计划永远不进入实际结果：`CalculationProvider`（总览）不读计划表，调用引擎时不传 `planned` 和 `projection`；规划的计算只在内存里完成；保存、编辑、删除计划和对比都不写入任何事实表（`trips`、`tripParticipations` 等）。只有 `convertToActual` 写实际出行 | 存储测试：执行全部计划操作（不含转换）前后，事实表的内容逐项相等；组件测试：有计划时总览结果与没有计划时相同（T6）；ESLint 和代码审阅：`CalculationProvider` 里没有 `planned`、`projection` | FR7.3、FR13.4 |
| NFR8.9 | `convertToActual` 是一个事务：新建实际出行（复用 C1 的校验和重叠检查）、计划标为 `converted` 并记下 `convertedTripId`、删除没勾选的人的计划参与记录，三步整体成功或整体不生效。事务开始时读取计划状态，已是 `converted` 时返回 `CONVERSION_ALREADY_DONE`，不新建出行；计划不存在时返回 `NOT_FOUND`。界面在提交期间禁用确认按钮 | 存储测试：在第二步注入失败后，出行表和计划表都不变；连续调用两次只生成一条出行（T11）；两个并发调用只有一个成功；组件测试：双击只提交一次 | FR7.3、NFR8 |
| NFR8.10 | `deletePerson` 在同一个事务里删除此人的全部计划参与记录和因此没有参与人的计划；`previewDeletePerson` 返回同样的数量；删除失败时什么都不删 | 存储测试（T14）：删除后计划表里没有此人的 `profileId`；注入失败后计划表不变 | C1、C4 |
| NFR8.11 | 规划计算（`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`、带 `planned` 或 `projection` 的规则计算）是纯函数：相同输入得到相同输出；不读系统日期、随机数，不修改传入的快照和计划；计划和出行的顺序不影响结果。`projection` 不带 `knownThrough` 时返回 `VALIDATION_FAILED`；任何结果在 `needs-review` 或 `cannot-calculate` 时不给出日期或天数 | 单元测试：打乱顺序后结果逐项相等；冻结输入后调用不报错；T7、T17、T19 | NFR8、NFR13 |
| NFR2.16 | 计划数据在存储接口和界面两处校验。写入严格：参与人至少一人、不能是已归档的人；离开和返回日期都是有效日期，离开不晚于返回，在今天前五年到今天后五年减一天之间；目的地、目的、备注沿用 U3 的规则；与本人实际出行重叠时返回 `TRIP_OVERLAP`。读出宽松：一行无法解析的计划或参与记录跳过并计数（列表上方显示"有 N 条计划无法读取"），不让整个列表或对比抛错；`plannedTripId` 指向不存在的计划的参与记录同样跳过 | 单元测试和存储测试（非法日期、空参与人、已归档的人、损坏的行、孤立的参与记录） | NFR2、NFR8 |
| NFR2.17 | 计划数量和对比范围有上限：整个家庭最多 200 条计划（含已转换的），第 201 条返回 `LIMIT_REACHED`；一次最多勾选 10 条；评估日期最多 3 个，在今天到今天后五年之间；搜索范围最多五年 | 存储测试、组件测试 | NFR2、Q2 |
| NFR3.8 | 规划结果（对比、最早达标、最晚返回）不写入任何存储，页面关闭即丢弃；新增的只有 `scenarios`、`plannedTrips`、`plannedParticipations` 三张表，都只存用户输入的计划，不存计算结果；数据格式版本加一，升级只建表 | 存储测试：数据库的表名固定为已知的一组（U1 的七张、U2 的三张，加 U5 的三张），没有结果表；升级测试：版本 2 的数据库升级后原有数据逐项相等 | NFR3、FR10 |
| NFR13.5 | 每个规划结果都显示计算假设"计划之外的日子按在加拿大计算"和"这只是估算，不代表保证安全"，以及边界规则待核实；结果对象带 `OUTSIDE_PLAN_IN_CANADA`；文案和结果字段里没有暗示保证的词（中文"保证安全""一定""合格"只能出现在否定句"不代表保证安全"里，英文不含 `safe to travel`、`guaranteed`、`eligible`、`qualified`） | 组件测试；文案词语检查测试（规划命名空间，T15） | NFR13、FR13.3、FR10.5 |
| NFR12.7 | 计划保存、对比、搜索、转换失败时只用 `logErrorCode` 输出错误代码；不输出昵称、日期、天数、目的地；计划和规划结果不写入网址、本地存储（除了计划表本身）或日志 | 组件测试断言控制台输出（失败路径）；代码审阅 | NFR12 |
| NFR1.6 | U5 不新增任何网络请求；如果 NFR 设计选用后台线程，线程脚本随应用一起打包、同源加载，离线可用，并在 CSP 下允许（`worker-src 'self'`） | Playwright 请求记录；断网端到端打开"计划"标签并对比；`check:dist` 检查 | NFR1、NFR2 |

## Sources

- `inception/requirements-analysis/requirements.md`：NFR1、NFR2、NFR3、NFR8、NFR12、NFR13
- `construction/u5-planner/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C1、C2、C3、C4、C7
- `aidlc/spaces/default/memory/project.md`
- [Q2] 最多 200 条计划，一次最多勾选 10 条

## Assumptions & Open Questions

None.
