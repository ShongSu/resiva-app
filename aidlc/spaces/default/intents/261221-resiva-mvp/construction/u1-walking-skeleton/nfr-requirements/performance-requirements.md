# U1 u1-walking-skeleton — 性能要求（Performance Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR5、NFR6、NFR7）、`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C2、C3）、本阶段 `nfr-requirements-questions.md` Q5。

U1 是 ui 类型的单元，所有计算在用户设备的浏览器里完成，没有服务器。

## 要求

| ID | 要求 | 目标 | 如何验证 | 何时验证 |
|---|---|---|---|---|
| NFR6.1 | 一个人的 PR 计算（每日状态归一加判断） | 中档设备上，一个人五年数据少于 250 ms | 用测试数据实测 | U8 发布前统一实测（Q5） |
| NFR6.2 | 本地数据已加载时打开总览 | 少于 2 秒 | Playwright 在本地构建上手动测 | U8 发布前（Q5） |
| NFR6.3 | 计算写法不妨碍达到 NFR6.1 | 每次计算只遍历一次计算范围（最多约 1,827 天），出行和覆盖区间先排序再合并，不做"每天 × 每条记录"的嵌套循环 | 代码审阅 | U1 代码生成 |
| NFR6.4 | 只重新计算受影响的人 | 收到 `DataChanged` 后只让对应人员的计算缓存失效；改"计算到"日期只重算当前人员 | 单元测试检查缓存失效范围 | U1 |
| NFR6.5 | 出行表单的"整天在外"实时显示 | 只调用 `countFullDaysAbroad` 两个日期之差，不读存储 | 单元测试 | U1 |
| NFR5.1 | 360 px 到桌面宽度都能用 | 核心流程不截断日期和表格；触摸目标不小于 44×44 px | Playwright 在 360 px 和 1280 px 下跑端到端流程 | U1 |
| NFR7.1 | 大量数据下结果仍然正确 | 计算函数在 20 个人、每人 1,000 次出行、十年历史的测试数据上结果正确 | 规模测试数据放在 `packages/test-fixtures`，U1 先写一个人的版本，完整规模在 U8 实测 | U1 部分，U8 完整 |

## 说明

- 产品负责人选择不在 CI 里自动检查性能数值（Q5），避免 CI 机器速度不稳定造成误报；U1 只保证算法结构合理（NFR6.3）。
- NFR6 的数值是 PRD 提出的建议基线，以实测为准，可以调整（requirements 第 6 节）。
- 计算结果只缓存在内存里，不保存（components.md ResidencyEngine）。

## Sources

- `inception/requirements-analysis/requirements.md`：NFR5、NFR6、NFR7
- `construction/u1-walking-skeleton/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
- [Q5] 性能目标不放进 CI

## Assumptions & Open Questions

None.
