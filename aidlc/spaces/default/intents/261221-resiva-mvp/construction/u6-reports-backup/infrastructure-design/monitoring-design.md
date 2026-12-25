# U6 u6-reports-backup — 监控设计（Monitoring Design）

依据：`construction/u6-reports-backup/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`、`inception/requirements-analysis/requirements.md`（NFR1：不做远程上报；NFR12：日志不含敏感数据）。

Resiva 没有服务器，也不做远程错误上报或统计（NFR1、NFR12）。U6 的"监控"和前几个 Unit 一样只有三种：CI 里的检查、开发和测试时的本地日志、U8 的本地实测。

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| 规模基准的恢复检查耗时（不降速的 Node） | CI 单元测试 | 少于 1 秒（固定上限，只拦复杂度退化） | NFR6.28 |
| 规模基准的 `buildTripCsv` 耗时 | CI 单元测试 | 少于 1 秒 | NFR6.30 |
| 规模基准的导出、恢复、导入事务（fake-indexeddb） | CI 存储测试 | 导出 10 秒、恢复 15 秒、带恢复点的 5,000 行导入 10 秒（固定粗上限） | NFR6.27、NFR6.29、NFR6.32 |
| 事务里的调用次数 | CI 存储测试（注入的包装计数） | 数据表每张 `clear` 1 次、`bulkAdd` 1 次、`add` 和 `put` 0 次；两张恢复点表各 `add` 1 次、`bulkDelete` 最多 1 次 | NFR6.29 |
| 规模夹具导出的文件大小 | CI 单元测试 | 5 至 15 MB（核对 NFR7.7 的估算，远低于 50 MB 上限） | NFR7.7 |
| 往返一致：13 张表逐行相等、结果相等 | CI 契约测试 | 0 处不同 | NFR8.17 |
| 损坏行场景下导出文件能通过恢复检查 | CI 存储测试（分别损坏 households、scenarios、people、trips、plannedTrips 中的一行） | 全部通过；households 唯一一行损坏时导出不可用 | NFR8.19、performance-design 第 2 节 |
| 浏览器里的导出、预览、恢复事务、导入、报告预览耗时 | U8 实测（Chromium，4 倍 CPU 降速，`apps/web/perf/`） | 2 秒、3 秒、4 秒、4 秒、1.5 秒 | NFR6.27 至 NFR6.32 |
| 覆盖率 | CI | 全局 80%，`packages/domain/src/**` 95% | NFR14.7 |

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| CI 失败 | 任一检查（格式、lint、类型、测试、覆盖率、审计、构建、`check:dist`、端到端）失败 | 阻断 | 产品负责人（GitHub 的推送通知）；按团队实践，修好之前不加新功能 |
| 每周跨浏览器工作流失败 | Firefox 或 WebKit 上导出、恢复、重置、报告页的端到端失败 | 高 | 同上 |

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| `main` 上 CI 通过 | 每次推送都通过 | 每次推送 |
| 往返一致的契约测试 | 100% | 每次推送 |
| 恢复、重置、导入注入失败后数据和恢复点与之前逐项相等 | 100% | 每次推送 |

## Logs & Tracing

- 只在意外错误时用 `logErrorCode` 输出代码：`BACKUP_EXPORT_FAILED`、`RESTORE_FAILED`、`RESET_FAILED`、`CSV_EXPORT_FAILED`、`REPORT_FAILED`；存储错误仍记已有的存储代码。不输出文件名、文件内容、昵称、日期、字段值。
- `FILE_TOO_LARGE`、`INVALID_FILE`、`NEWER_BACKUP_VERSION`、损坏行提示是检查结果，只显示给用户，不记日志。
- 组件测试断言失败路径的控制台输出只有错误代码；端到端的网络请求记录覆盖报告页、导出、恢复、重置，断言没有跨源请求。
- 没有追踪、没有远程日志、没有仪表盘（NFR1）。

## Sources

- `construction/u6-reports-backup/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `inception/requirements-analysis/requirements.md`：NFR1、NFR12

## Assumptions & Open Questions

None.
