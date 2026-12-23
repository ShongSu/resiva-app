# U2 u2-household-profiles — 监控设计（Monitoring Design）

依据：`construction/u2-household-profiles/nfr-design/security-design.md`（第 6 节）、`performance-design.md`、`logical-components.md`、`inception/requirements-analysis/requirements.md`（NFR1、NFR12）。

U2 沿用 U1 的做法：不做远程上报，监控只发生在开发和 CI 中，用户端的问题靠界面提示和家人反馈发现。U2 新增的检查项如下。

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| 代码行覆盖率 | Vitest（CI） | ≥ 80%，否则 CI 失败 | NFR14.2 |
| U2 校验和场景测试 | Vitest（CI） | V1 至 V10、T1 至 T22 全部通过 | 规则正确 |
| 数据格式升级测试 | Vitest 加 fake-indexeddb（CI） | 版本 1 到 2 的升级测试通过，已有数据全部保留 | NFR8.3 |
| 日志不含个人数据 | 组件测试（CI） | 删除、归档、校验失败路径的控制台输出不含测试昵称和日期 | NFR12.4 |
| axe 严重问题 | Playwright（CI） | 人员详情和删除确认框 0 个 | NFR4.2 |

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| CI 失败 | 推送工作流任一步失败 | 高：先修复再继续 | GitHub 邮件通知 Shongsu 账号 |

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| 打开人员详情耗时 | < 1 秒 | U8 发布前一次性实测 |
| 删除预览耗时（1,000 次出行） | < 500 ms | U8 发布前一次性实测 |

## Logs & Tracing

- 用户端只显示提示和错误代码："保存失败，数据没有改动"、"删除失败，数据没有改动"、"无法统计要删除的数据"、"正在等待其他窗口关闭"。
- 不做日志收集和追踪。

## Sources

- `construction/u2-household-profiles/nfr-design/security-design.md`、`performance-design.md`、`logical-components.md`
- `inception/requirements-analysis/requirements.md`

## Assumptions & Open Questions

None.
