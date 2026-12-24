# U7 u7-import-calendar — 监控设计（Monitoring Design）

依据：`construction/u7-import-calendar/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`、`inception/requirements-analysis/requirements.md`（NFR1：不做远程上报；NFR12：日志不含敏感数据）。

Resiva 没有服务器，也不做远程错误上报或统计（NFR1、NFR12）。U7 的"监控"和前几个 Unit 一样只有三种：CI 里的检查、开发和测试时的本地日志、U8 的本地实测。

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| 解析和检查 5,000 行同一人（不降速的 Node） | CI 单元测试 | 少于 1 秒（覆盖率插桩下放宽到 3 秒，只拦复杂度退化） | NFR6.23、NFR2.20 |
| 1 MB 全是换行的文件的解析耗时 | CI 单元测试 | 与 100 KB 同类文件相比不超过 15 倍（断言线性，不断言绝对值） | NFR2.19 |
| 第 5,001 行处停止：停止后读取的字符数 | CI 单元测试 | 0（生成器不再取下一行） | NFR7.6 |
| 快慢两种重叠判定的结果差异 | CI 单元测试（固定边界用例、200 组 10 天范围的随机数据、打乱顺序） | 0 处不同 | NFR2.20 |
| `importTrips` 里 `loadPlanContext` 调用次数；每张表 `bulkAdd` 调用次数；`add`、`put` 调用次数 | CI 存储测试（注入的包装计数） | 1；1；0 | NFR6.24 |
| fake-indexeddb 上 5,000 组的 `importTrips`（同一人已有 1,000 次出行） | CI 存储测试 | 少于 5 秒 | NFR6.24 的 CI 基准 |
| 选好文件到预览出现（5,000 行，20 人每人 1,000 次出行）；导入事务；日历换月；预览展开一块 | U8 实测（Chromium，4 倍 CPU 降速，`apps/web/perf/`） | 2 秒；3 秒；200 ms；500 ms | NFR6.23、NFR6.24、NFR6.25、NFR6.26 |
| 预览首屏的行元素数（5,000 行错误） | CI 组件测试 | 不超过 200 | NFR6.26 |
| 覆盖率 | CI | 全局 80%，`packages/domain/src/**` 95% | NFR14.6 |

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| CI 失败 | 任一检查（格式、lint、类型、测试、覆盖率、审计、构建、`check:dist`、端到端）失败 | 阻断 | 产品负责人（GitHub 的推送通知）；按团队实践，修好之前不加新功能 |
| 每周跨浏览器工作流失败 | Firefox 或 WebKit 上导入到日历的端到端失败（含 `arrayBuffer`、`TextDecoder` 的差异） | 高 | 同上 |

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| `main` 上 CI 通过 | 每次推送都通过 | 每次推送 |
| 重叠判定与参考实现一致 | 100% | 每次推送 |
| 导入失败后数据与导入前逐项相等 | 100%（注入失败的存储测试） | 每次推送 |

## Logs & Tracing

- 只在意外错误时用 `logErrorCode` 输出错误代码：读文件的意外异常记 `IMPORT_READ_FAILED`，事务的意外失败记 `IMPORT_FAILED`，日历读取失败记 `CALENDAR_FAILED`。不输出文件名、文件内容、行内容、昵称、日期、目的地。
- 文件过大、编码错误、行级错误、`STALE` 是检查结果，只显示给用户，不记日志。
- 组件测试断言失败路径的控制台输出只有错误代码；端到端的网络请求记录覆盖导入对话框和日历，断言没有跨源请求。
- 没有追踪、没有远程日志、没有仪表盘（NFR1）。

## Sources

- `construction/u7-import-calendar/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `inception/requirements-analysis/requirements.md`：NFR1、NFR12

## Assumptions & Open Questions

None.
