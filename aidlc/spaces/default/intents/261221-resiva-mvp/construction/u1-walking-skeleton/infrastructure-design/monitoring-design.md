# U1 u1-walking-skeleton — 监控设计（Monitoring Design）

依据：`construction/u1-walking-skeleton/nfr-design/security-design.md`（第 4、7 节）、`performance-design.md`、`logical-components.md`（第 3 节失败域）、`inception/requirements-analysis/requirements.md`（NFR1、NFR12）、本阶段 Q3。

应用不允许发出任何数据，也不做远程错误上报（NFR1、NFR12）。产品负责人决定不在应用里加诊断功能（Q3）。因此"监控"只发生在开发和 CI 中；用户端的问题靠界面上的明确提示和家人的反馈发现。

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| 代码行覆盖率 | Vitest v8 覆盖率（CI） | ≥ 80%，低于则 CI 失败 | NFR14.1 |
| 黄金测试通过数 | Vitest（CI） | G1 至 G19 全部通过 | 计算正确性 |
| 生产依赖高危漏洞数 | `npm audit --audit-level=high --omit=dev`（CI） | 0，否则 CI 失败 | NFR2.5 |
| CSP 违规数 | Playwright 监听 `securitypolicyviolation`（CI） | 0 | NFR2.1 |
| 外部网络请求数 | Playwright 请求记录（CI） | 0 | NFR1.1 |
| axe 严重问题数 | Playwright 加 axe（CI） | 0 | NFR4.1 |
| CI 运行时长 | GitHub Actions | 推送工作流不超过 15 分钟 | 私有仓库每月 2,000 分钟免费额度 |

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| CI 失败 | 推送工作流任一步失败 | 高：按团队实践先修复再继续 | GitHub 默认邮件通知到 Shongsu 账号邮箱 |
| 每周跨浏览器测试失败 | 定时工作流失败 | 中 | 同上 |
| Dependabot 安全提醒 | 发现有漏洞的依赖 | 按漏洞等级 | GitHub 通知到 Shongsu 账号 |

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| `main` 上 CI 通过率 | 失败后在下一次推送前修复 | 每次推送 |
| PR 计算耗时（一个人五年数据） | < 250 ms | U8 发布前一次性实测（NFR 需求 Q5） |
| 打开总览耗时 | < 2 秒 | U8 发布前一次性实测 |

没有线上可用性 SLO：应用离线运行，不依赖任何服务。

## Logs & Tracing

- 应用内：不记录日志，不上报；只有 `logErrorCode(code)` 在出错时向浏览器控制台写错误代码，不含个人数据（security-design 7）。
- 用户端的故障直接显示给用户：整页"无法读取本地数据"、"无法升级本地数据"、"保存失败，数据没有改动"、结果卡片上的"暂时无法计算"加错误代码（logical-components 3）。家人遇到问题时，告诉产品负责人屏幕上的提示和错误代码即可。
- CI：Playwright 失败时上传测试报告和截图（`playwright-report`，保留 7 天），截图里只有虚构测试人物。这不是应用的构建产物，不违反 Q2。
- 不需要分布式追踪和仪表盘。

## Sources

- `construction/u1-walking-skeleton/nfr-design/security-design.md`、`performance-design.md`、`logical-components.md`
- `inception/requirements-analysis/requirements.md`：NFR1、NFR12
- [Q3] 不加诊断功能

## Assumptions & Open Questions

None.
