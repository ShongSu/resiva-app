# Resiva — 故事与工作单元对照（Unit of Work Story Map）

依据：`unit-of-work.md`、`unit-of-work-dependency.md`（本目录）、`inception/user-stories/stories.md`（49 条故事）、`inception/requirements-analysis/requirements.md`、`inception/refined-mockups/mockups.md`。

每条故事只归一个单元，由这个单元完整实现该故事的全部验收标准。U8 是 `packaging` 类型，它负责的两条故事要通过已有界面使用，具体位置写在"Reached through"一栏；其余单元都是 `ui` 类型，这一栏留空。

## 对照表

| Story | Unit ID | Directory | Reached through |
|---|---|---|---|
| US1.1 | U1 | u1-walking-skeleton |
| US1.2 | U1 | u1-walking-skeleton |
| US1.3 | U1 | u1-walking-skeleton |
| US1.4 | U1 | u1-walking-skeleton |
| US2.1 | U1 | u1-walking-skeleton |
| US2.2 | U2 | u2-household-profiles |
| US2.3 | U2 | u2-household-profiles |
| US2.4 | U2 | u2-household-profiles |
| US2.5 | U1 | u1-walking-skeleton |
| US2.6 | U1 | u1-walking-skeleton |
| US2.7 | U2 | u2-household-profiles |
| US2.8 | U2 | u2-household-profiles |
| US2.9 | U2 | u2-household-profiles |
| US3.1 | U1 | u1-walking-skeleton |
| US3.2 | U3 | u3-travel-ledger |
| US3.3 | U3 | u3-travel-ledger |
| US3.4 | U3 | u3-travel-ledger |
| US3.5 | U3 | u3-travel-ledger |
| US3.6 | U3 | u3-travel-ledger |
| US3.7 | U3 | u3-travel-ledger |
| US3.8 | U3 | u3-travel-ledger |
| US3.9 | U7 | u7-import-calendar |
| US4.1 | U1 | u1-walking-skeleton |
| US4.2 | U1 | u1-walking-skeleton |
| US4.3 | U4 | u4-citizenship-results |
| US4.4 | U4 | u4-citizenship-results |
| US4.5 | U4 | u4-citizenship-results |
| US4.6 | U4 | u4-citizenship-results |
| US4.7 | U4 | u4-citizenship-results |
| US4.8 | U4 | u4-citizenship-results |
| US4.9 | U4 | u4-citizenship-results |
| US4.10 | U7 | u7-import-calendar |
| US4.11 | U4 | u4-citizenship-results |
| US5.1 | U5 | u5-planner |
| US5.2 | U5 | u5-planner |
| US5.3 | U5 | u5-planner |
| US5.4 | U5 | u5-planner |
| US6.1 | U6 | u6-reports-backup |
| US6.2 | U6 | u6-reports-backup |
| US6.3 | U6 | u6-reports-backup |
| US7.1 | U6 | u6-reports-backup |
| US7.2 | U6 | u6-reports-backup |
| US7.3 | U6 | u6-reports-backup |
| US7.4 | U6 | u6-reports-backup |
| US7.5 | U6 | u6-reports-backup |
| US8.1 | U1 | u1-walking-skeleton |
| US8.2 | U8 | u8-release | existing: U1 建立的应用外壳和设置页中的"安装"分组 |
| US8.3 | U1 | u1-walking-skeleton | |
| US8.4 | U8 | u8-release | existing: U1 建立的设置页中的"关于"和"规则来源"分组，以及 U4 的说明面板 |

## 各单元的故事数

| 单元 | 故事 | 数量 |
|---|---|---|
| U1 | US1.1、US1.2、US1.3、US1.4、US2.1、US2.5、US2.6、US3.1、US4.1、US4.2、US8.1、US8.3 | 12 |
| U2 | US2.2、US2.3、US2.4、US2.7、US2.8、US2.9 | 6 |
| U3 | US3.2 至 US3.8 | 7 |
| U4 | US4.3 至 US4.9、US4.11 | 8 |
| U5 | US5.1 至 US5.4 | 4 |
| U6 | US6.1 至 US6.3、US7.1 至 US7.5 | 8 |
| U7 | US3.9、US4.10 | 2 |
| U8 | US8.2、US8.4 | 2 |
| 合计 | | 49 |

## 跨单元的关注点

这些要求不是某一条故事，而是每个单元都要遵守：

| 关注点 | 处理方式 |
|---|---|
| 中英双语（FR19） | 每个单元的新界面同时提供英文和简体中文；U8 做最终的完整性检查 |
| 无障碍（NFR4） | 每个单元按 `accessibility-checklist.md` 实现自己的界面；U8 做整体走查 |
| 隐私，不发出任何数据（NFR1） | 每个单元都不引入网络请求；U1 在 CI 中加入网络请求检查 |
| 测试和覆盖率（NFR14） | 每个单元的代码行覆盖率都不低于 80%；计算类单元（U1、U4、U5）写黄金测试 |
| 模块边界（NFR10） | U1 建立 lint 规则，之后的单元都必须通过 |

## 单元内的实现顺序

| 单元 | 顺序 |
|---|---|
| U1 | 项目和 CI → 存储接口 → 人员和 PR 区间 → 覆盖区间 → 单人出行 → 每日归一和 PR 计算 → 总览卡片 → 引导、语言、主题 → 离线和端到端测试 |
| U2 | 身份时间线 → 特殊情况 → 证件 → 归档 → 删除 |
| U3 | 目的地和进行中 → 重叠检查 → 共享保存 → 共享编辑和删除 → 列表和筛选 |
| U4 | 入籍计算 → 状态判断和缺失清单 → 例外估算 → 说明面板 → 计算日期 → 安全余量 → 证件提醒 |
| U5 | 计划存储 → 对比计算 → 最早达标和最晚返回 → 转为实际 → 删除人员时的清理 |
| U6 | 备份导出 → 恢复（预览、事务、恢复点、升级）→ 备份设置 → 重置 → CSV 导出 → 打印报告 |
| U7 | CSV 模板和校验 → 预览和导入 → 日历 |
| U8 | 规则来源、安装、关于 → 免责检查 → 文案检查 → 无障碍和兼容走查 → 发布说明 |

## 覆盖检查

- 49 条故事都分配到了一个单元，没有遗漏，也没有重复分配。
- 8 个单元都至少有一条故事。
- `mockups.md` 中的每个屏幕和控件，都在 `unit-of-work.md` 的"界面元素归属"表里有负责的单元。
