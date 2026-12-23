# U3 u3-travel-ledger — 监控设计（Monitoring Design）

依据：`construction/u3-travel-ledger/nfr-design/security-design.md`（第 6 节）、`performance-design.md`、`logical-components.md`、`inception/requirements-analysis/requirements.md`（NFR1、NFR12）。

U3 沿用 U1、U2 的做法：不做远程上报，监控只发生在开发和 CI 中，用户端的问题靠界面提示和家人反馈发现。U3 新增的检查项如下。

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| 代码行覆盖率 | Vitest（CI） | 全局 ≥ 80%；`packages/domain/src/**` ≥ 95%；否则 CI 失败 | NFR14.3 |
| U3 校验和场景测试 | Vitest（CI） | V1 至 V9、T1 至 T33 全部通过 | 规则正确 |
| 事务回滚和预览一致性测试 | Vitest 加 fake-indexeddb（CI） | 中途失败整次不生效；预览与实际结果逐项相等；预览后数据被改动时返回 `STALE` | NFR8.4、NFR8.5 |
| 批量取数结构测试 | Vitest（CI） | 100 次和 1,000 次出行下对 Dexie 表的调用次数相同 | NFR6.10 |
| 日志不含个人数据 | 组件测试（CI） | 保存、编辑、删除、读取失败路径的控制台输出不含测试昵称、日期、目的、备注、目的地、搜索文字 | NFR12.5 |
| axe 严重问题和触摸目标 | Playwright（CI） | 出行页和各对话框 0 个严重问题；360 px 下触摸目标不小于 44×44 px | NFR4.3、NFR5.3 |

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| CI 失败 | 推送工作流任一步失败 | 高：先修复再继续 | GitHub 邮件通知 Shongsu 账号 |

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| 出行页首屏（1,500 条参与记录，4 倍 CPU 降速） | < 1 秒 | U8 发布前一次性实测 |
| 改变一个筛选条件到列表更新 | < 300 ms | U8 发布前一次性实测 |
| 输入一个搜索字符到列表更新 | < 100 ms | U8 发布前一次性实测 |

## Logs & Tracing

- 用户端只显示提示和错误代码："保存失败，数据没有改动"、"删除失败，数据没有改动"、"暂时无法读取出行"、"这条出行刚被改动过，请重新打开再试"、"无法生成预览"。
- 不做日志收集和追踪；筛选和搜索条件不写入日志、网址和本地存储。

## Sources

- `construction/u3-travel-ledger/nfr-design/security-design.md`、`performance-design.md`、`logical-components.md`
- `inception/requirements-analysis/requirements.md`

## Assumptions & Open Questions

None.
