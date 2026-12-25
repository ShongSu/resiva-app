# U8 u8-release — 监控设计（Monitoring Design）

依据：本单元 `nfr-design/security-design.md`（第 10、11、13、14 节）、`nfr-requirements/tech-stack-decisions.md` 第 1 节。Resiva 没有服务器，也不收集任何使用数据或错误报告（NFR1、`project.md` 禁止统计和追踪）。所以"监控"只指两类：每次推送时 CI 给出的检查结果，和发布前在本机运行一次的测量与核对。应用在用户设备上只用 `logErrorCode` 把错误代码写到本机控制台，不上传（U1 至 U7 不变）。

## 1. 指标（Metrics & KPIs）

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| 首屏 JS gzip 合计 | `check:dist`（每次 CI） | 不超过 300 kB（307,200 字节） | NFR6.34；与打开总览 2 秒（NFR6.2）有关 |
| 主块未压缩大小 | Vite 构建输出 | 超过 500 kB 只记入发布说明，不失败 | NFR6.34 的软性提示 |
| 行覆盖率 | `test:coverage`（每次 CI） | 全局 80%，`packages/domain/src` 95% | NFR14.8 |
| 生产依赖漏洞 | `audit:check`（每次 CI） | 无高危和严重 | NFR2.24 |
| 不在允许清单内的许可证 | `licenses:check`（每次 CI） | 0 个 | NFR2.24 |
| 预缓存文件和清单图标 | `check:dist`（每次 CI） | 全部存在、同源、在预缓存清单里；PNG 宽高与 `sizes` 一致 | NFR9.8 |
| 源码映射和测试数据 | `check:dist`（每次 CI） | 0 个 `.map`，0 处 `FIXTURE_MARKER` | NFR2.23 |
| 规则状态与清单一致 | `rules-verification.test.ts`（每次 CI） | 全部一致 | NFR13.9 |
| 文案词表 | `wording-release.test.ts`（每次 CI） | 0 处命中 | NFR13.8 |
| 发布文档敏感模式 | `release-docs.test.ts`（每次 CI） | 0 处命中 | NFR12.10 |
| 跨浏览器端到端 | `cross-browser.yml`（每周） | 全部通过 | NFR9.7 |
| 性能实测各项 | `npm run perf`（发布前，本机） | `tech-stack-decisions.md` 第 1 节的每项目标；中位数，5 次 | NFR6.33 |
| 规划路径标记 | `performance.mark('resiva:planner-path')` | 判定项必须是 `main` | NFR6.18 至 NFR6.20 的测量有效性 |
| 搜索期间最长的主线程任务 | `PerformanceObserver` 的 `longtask` | 不超过 50 ms | NFR6.20 |
| 两次构建的差异文件数 | `compare-builds.mjs`（发布前，本机） | 0 | NFR10.9 |
| 回滚核对的不一致项 | `rollback.spec.ts`（发布前，本机，三种浏览器） | 0；有不一致时写明影响 | NFR8.22 |

## 2. 告警（Alerts）

没有在线告警。失败的处理方式：

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| CI 失败 | `ci.yml` 任一步失败 | 阻塞：修好之前不加新功能（`team.md`） | GitHub 发给仓库所有者 Shongsu 的邮件通知 |
| 每周跨浏览器失败 | `cross-browser.yml` 失败 | 阻塞发布 | 同上 |
| 性能未达标 | 某项超出目标 | 超出不到 20%：已知偏离，产品负责人决定；20% 及以上：在 U8 内优化后重测；U5 对比 1 至 2.5 秒：已知偏离，超过 2.5 秒：不通过 | `docs/release/performance.md` 和发布说明 |
| 出行列表或计划列表未达标 | NFR6.9、NFR6.10 或 NFR6.22 在 1,500 条参与记录（计划 200 条）时超出目标 | 按 NFR6.13 给列表加分页或虚拟滚动 | 改代码后重新运行 `npm run verify`、推送通过 CI，再重跑 `npm run perf` 的全部项 |
| 任何为达标而改的代码 | 优化、拆包、分页 | 同一般改动 | 改完后重跑 `verify`、CI 和受影响的实测项；回滚核对和两次构建比较在最后一次代码提交上重跑 |
| 测量无效 | 规划路径标记不是 `main`，或降速自检失败 | 该项不判定，修脚本后重测 | 性能报告 |
| 构建不可重复 | 两次构建有差异文件 | 阻塞发布 | `docs/release/build.md` |
| 回滚核对不一致 | 任一步结果与 fake-indexeddb 上的结论不同 | 写明影响和处理办法后由产品负责人决定 | `docs/release/rollback-check.md` 和发布说明 |
| 规则未核实 | "规则状态"表不是"通过" | 不阻塞发布；提示保留，发布说明写明 | 发布说明"规则核实"一节 |

## 3. SLI 和 SLO

应用没有服务端，没有可用性 SLO。U8 用发布前实测的数值作为质量目标：

| SLI | SLO target | Measurement window |
|---|---|---|
| `tech-stack-decisions.md` 第 1 节每一项的中位数 | 该项目标（4 倍降速的 Chromium） | 每次发布前一次，5 次取中位数 |
| 首屏 JS gzip | ≤ 300 kB | 每次 CI |
| 跨浏览器端到端通过率 | 100% | 每周一次，发布前最近一次 |

## 4. 日志和报告

- CI 日志：GitHub Actions 自带，`check:dist` 输出首屏体积和预缓存文件数；端到端失败时上传报告，保留 7 天（现有）。
- 发布前报告：`npm run perf` 写 `apps/web/perf/results.json`（不提交）和 `docs/release/performance.md`（提交）。报告只写相对路径、浏览器名称和版本、Playwright 版本，不写机器名和用户目录（NFR12.10）。
- 回滚和构建比较的结果写进 `docs/release/rollback-check.md` 和 `docs/release/build.md`。
- 没有追踪和仪表板。

## Sources

- `construction/u8-release/nfr-design/security-design.md`
- `construction/u8-release/nfr-requirements/tech-stack-decisions.md`
- `aidlc/spaces/default/memory/team.md`、`project.md`

## Assumptions & Open Questions

None.
