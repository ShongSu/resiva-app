# U4 u4-citizenship-results — 监控设计（Monitoring Design）

依据：`construction/u4-citizenship-results/nfr-design/security-design.md`（第 7 节）、`performance-design.md`、`logical-components.md`、`inception/requirements-analysis/requirements.md`（NFR1、NFR12）。

U4 沿用 U1 至 U3 的做法：不做远程上报，监控只发生在开发和 CI 中，用户端的问题靠界面提示和家人反馈发现。U4 新增的检查项如下。

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| 代码行覆盖率 | Vitest（CI） | 全局 ≥ 80%；`packages/domain/src/**` ≥ 95%；否则 CI 失败 | NFR14.4 |
| 黄金测试 | Vitest（CI） | PRD T-09 至 T-13、T-18、T-19 对应的用例全部通过；T-20 按保守口径的用例通过 | 规则正确 |
| 判断顺序和状态测试 | Vitest（CI） | 第 3 节的每个分支（`cannot-calculate`、`not-applicable`、`met`、`met-with-unconfirmed`、`needs-review`、`below-target`、首五年两个状态、`COMPLEX_CASE`）至少一个用例；500/100/150 的首五年例子 | FR10 |
| 确定性测试 | Vitest（CI） | 打乱记录顺序、冻结快照后结果相等 | NFR8.7 |
| 用词检查 | Vitest（CI） | U4 命名空间的中文文案不含"合格"，英文不含 `eligible`、`qualified`；结果对象没有 `isEligible` 之类的字段 | NFR8.6、NFR11.5 |
| 设置读出规范化 | Vitest 加 fake-indexeddb（CI） | 坏值读出不抛错并按规则规范化，`update()` 能修复 | NFR2.13 |
| 批量读取和缓存结构测试 | Vitest（CI） | `listDocumentsForProfiles` 在 5 人和 20 人下调用次数相同；两张卡片冷启动只读一次快照；改变安全余量不调用引擎 | NFR6.15、NFR6.17 |
| 日志不含个人数据 | 组件测试（CI） | 计算、设置、证件读取的失败路径的控制台输出不含测试昵称、日期、证件昵称 | NFR12.6 |
| 链接白名单 | Vitest（CI） | 规则定义里每个链接通过 `isOfficialUrl`，反例（`evilcanada.ca`、`canada.ca.evil.com`、`http://`、带用户名）不通过 | NFR2.14 |
| 20 人规模 | Vitest（CI） | 20 人的两条规则在 Node 里总耗时少于 1 秒 | NFR6.14 |
| axe、无横向滚动和触摸目标 | Playwright（CI） | 总览、展开的说明面板、设置页 0 个严重问题；360 px 下 `scrollWidth ≤ clientWidth`，触摸目标不小于 44×44 px | NFR4.4、NFR5.4 |

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| CI 失败 | 推送工作流任一步失败 | 高：先修复再继续 | GitHub 邮件通知 Shongsu 账号 |

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| 一个人两条规则的计算（桌面 Chromium） | < 10 ms | U8 发布前一次性实测 |
| 20 人时从改动到卡片更新（4 倍 CPU 降速） | < 1 秒 | U8 发布前一次性实测 |
| 打开总览（20 人，数据已在本地） | < 2 秒 | U8 发布前一次性实测 |

## Logs & Tracing

- 用户端只显示提示和错误代码："暂时无法计算"、"暂时无法读取证件"、"设置已重置为默认值"、"计算日期无效"。
- 不做日志收集和追踪；计算日期、结果、说明和证件信息不写入网址、本地存储或日志。

## Sources

- `construction/u4-citizenship-results/nfr-design/security-design.md`、`performance-design.md`、`logical-components.md`
- `inception/requirements-analysis/requirements.md`

## Assumptions & Open Questions

None.
