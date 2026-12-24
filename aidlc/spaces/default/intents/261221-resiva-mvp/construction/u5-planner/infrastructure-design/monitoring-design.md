# U5 u5-planner — 监控设计（Monitoring Design）

依据：`construction/u5-planner/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`、`inception/requirements-analysis/requirements.md`（NFR1：不做远程上报；NFR12：日志不含敏感数据）。

Resiva 没有服务器，也不做远程错误上报或统计（NFR1、NFR12）。所以"监控"只有三种：CI 里的检查、开发和测试时的本地日志、U8 的本地实测。

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| 规划纯计算耗时（20 人，不降速的 Node） | CI 单元测试 | 少于 1 秒（覆盖率插桩下放宽到 3 秒，只拦复杂度退化） | NFR6.18、NFR6.19 |
| 逐日分类调用次数（一个人完成对比、最早达标、最晚返回） | CI 单元测试里的计数器 | 不超过 2 × 分类范围天数 | NFR6.19 |
| 快慢两条路径的结果差异 | CI 单元测试（固定夹具和 200 组随机小数据） | 0 处不同 | NFR8.11 |
| 第一个人的结果出现时间、20 人全部结果时间、勾选反应时间 | U8 实测（Chromium，4 倍降速，`apps/web/perf/`） | 300 ms、2.5 秒、200 ms | NFR6.18、NFR6.20 |
| 覆盖率 | CI | 全局 80%，`packages/domain/src/**` 95% | NFR14.5 |

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| CI 失败 | 任一检查（格式、lint、类型、测试、覆盖率、审计、构建、`check:dist`、端到端）失败 | 阻断 | 产品负责人（GitHub 的推送通知）；按团队实践，修好之前不加新功能 |
| 每周跨浏览器工作流失败 | Firefox 或 WebKit 上的端到端失败（包括规划 Worker 的退回路径） | 高 | 同上 |

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| `main` 上 CI 通过 | 每次推送都通过 | 每次推送 |
| 规划结果与参考实现一致 | 100% | 每次推送 |

## Logs & Tracing

- 规划提供者、Worker、规划存储的失败只用 `logErrorCode` 输出错误代码（如 `PLANNER_FAILED`、`LIMIT_REACHED`、`CONVERSION_ALREADY_DONE`），不输出昵称、日期、天数、目的地。Worker 的 `onerror` 在主线程转为错误代码，不打印消息正文。
- 没有追踪、没有远程日志、没有仪表盘（NFR1）。组件测试断言失败路径的控制台输出只有错误代码。

## Sources

- `construction/u5-planner/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `inception/requirements-analysis/requirements.md`：NFR1、NFR12

## Assumptions & Open Questions

None.
