# Resiva — Bolt 计划（Bolt Plan）

依据：`inception/units-generation/unit-of-work.md`、`unit-of-work-dependency.md`、`unit-of-work-story-map.md`、`inception/domain-design/components.md`（各单元涉及的组件）、`inception/contract-design/contract-summary.md`、`inception/requirements-analysis/requirements.md`、团队实践（`inception/practices-discovery/team-practices.md`）、本阶段 `delivery-planning-questions.md` Q1 至 Q10。

**Bolt** 是构建阶段的一次完整构建：把一个或几个工作单元从设计、写代码、测试一直做到能运行，结束时由产品负责人确认。本计划一个 Bolt 只含一个单元，共 8 个 Bolt（Q3），按顺序逐个构建，前一个确认后再开始下一个（Q4）。

**最薄的端到端版本（walking skeleton）**：第一个 Bolt 只做一条最细的完整通路——界面、存储、计算、离线、CI 全部打通——证明整体结构能跑起来，后面的 Bolt 再往里加功能（团队实践 Walking Skeleton）。

## 顺序一览

| 顺序 | Bolt | 单元 | 最薄端到端版本 | 故事数 | 主要契约 | 完成后的里程碑 |
|---|---|---|---|---|---|---|
| 1 | B1 | U1 u1-walking-skeleton | 是 | 12 | 建立 C1、C2（PR）、C3、C5、C6 | 端到端跑通 |
| 2 | B2 | U2 u2-household-profiles | 否 | 6 | 扩充 C1 | — |
| 3 | B3 | U3 u3-travel-ledger | 否 | 7 | 扩充 C1（共享出行） | — |
| 4 | B4 | U4 u4-citizenship-results | 否 | 8 | 扩充 C2（入籍、状态判断）、C5 | **家人开始正式使用**（Q7、Q9） |
| 5 | B5 | U5 u5-planner | 否 | 4 | 建立 C4 | 第二增量的规划完成 |
| 6 | B6 | U6 u6-reports-backup | 否 | 8 | 建立 C7、C8（导出）；使用 C6 | 备份可用，第一、第二增量完成 |
| 7 | B7 | U7 u7-import-calendar | 否 | 2 | 使用 C8（导入）、C6 | 第三增量（Should）；**可以推迟**（Q10） |
| 8 | B8 | U8 u8-release | 否 | 2 | 不新增契约 | 满足公开发布标准 |

这个顺序是依赖图的一种合法拓扑顺序，每个 Bolt 依赖的单元都排在它前面（见 `risk-and-sequencing-rationale.md`）。

## 各 Bolt 详情

### B1 — U1 最薄端到端版本（含 PR 计算）

- **单元**：U1 u1-walking-skeleton
- **最薄端到端版本**：是。验证的结构：PRD 8.1 多包结构和边界 lint 规则；C1 事实存储接口与 IndexedDB 实现；C2 计算接口（每日状态归一和 PR 计算）；C3 改动通知和计算缓存；C5 设置；C6 跨组件事务的基础；离线缓存和安装；中英双语框架；GitHub Actions CI。
- **完成标准**：
  - US1.1 至 US1.4、US2.1、US2.5、US2.6、US3.1、US4.1、US4.2、US8.1、US8.3 的验收标准全部通过。
  - 黄金测试覆盖 PRD T-01 至 T-08、T-20 中与 PR 相关的场景，评估日当天不计入并标"边界规则待核实"（FR8.3）。
  - 代码行覆盖率不低于 80%；lint、类型检查、单元测试、构建和 Playwright 端到端测试全部通过（NFR14）。
  - CI 在 `Shongsu/resiva-app` 上运行通过，所有提交都用 Shongsu 身份（project.md Mandated）。
  - 网络请求检查确认不发出任何个人数据（NFR1）。
  - 产品负责人批准的验证命令在本地跑通（第一个检查点时确定，Q8）。
- **这个 Bolt 要证明什么**：多包结构、纯函数计算、IndexedDB 存储和离线缓存能配合工作；一个人从打开应用到看到 PR 结果，全程不需要网络。
- **演示**：打开应用 → 选语言 → 看隐私说明 → 建一个人并填 PR 获批日期 → 录入覆盖区间和一次出行 → 总览显示 PR 结果卡片 → 断网刷新，数据和结果仍在。

### B2 — U2 家庭档案完整版

- **单元**：U2 u2-household-profiles
- **完成标准**：US2.2、US2.3、US2.4、US2.7、US2.8、US2.9 的验收标准通过；身份区间重叠返回 `STATUS_OVERLAP`（FR3.1、C1）；删除人员保留共享出行中其他人的记录（FR2.3）；覆盖率不低于 80%。
- **这个 Bolt 要证明什么**：C1 能在不改动已有方法含义的前提下扩充；完整的身份时间线能被 U1 的计算正确读取。
- **演示**：为父母分别录入临时居民和 PR 身份区间、一段排除期和 PR 卡到期日；归档一人再显示；删除一人后其他人的结果不变。

### B3 — U3 出行记录与家庭共享

- **单元**：U3 u3-travel-ledger
- **完成标准**：US3.2 至 US3.8 的验收标准通过；共享出行的保存、修改、删除整体成功或整体不生效（FR6.3）；"只改这个人"不影响其他人（PRD T-15）；覆盖率不低于 80%。
- **这个 Bolt 要证明什么**：一次出行只录一次，多人各自的结果都能正确更新——这是产品的核心价值。
- **演示**：为三人录入一次共享出行，只改其中一人的返回日期，另外两人不变；筛选和搜索出行列表。

### B4 — U4 入籍计算与结果说明（家人开始使用）

- **单元**：U4 u4-citizenship-results
- **完成标准**：US4.3 至 US4.9、US4.11 的验收标准通过；黄金测试覆盖 PRD T-09 至 T-13、T-18、T-19；"需要确认"时卡片不显示天数，说明面板显示天数并标"未完成"（FR10.3、FR11.1）；结果数据里没有 `isEligible` 类字段（FR10.5）；覆盖率不低于 80%。
- **这个 Bolt 要证明什么**：两条规则共用每日状态归一后结果仍然正确；"按影响判断是否完整"的状态逻辑在真实数据上让人看得懂。
- **演示**：一位父亲的入籍结果，PR 之前的半天折算和排除期扣除可以在说明面板里逐项核对；改计算日期后结果随之变化。
- **里程碑**：B4 完成后家人开始正式使用（Q7、Q9）。此时还没有备份功能，产品负责人已接受这段时间浏览器清除数据会丢失记录的风险（见 `risk-and-sequencing-rationale.md` 风险 R2）。

### B5 — U5 规划

- **单元**：U5 u5-planner
- **完成标准**：US5.1 至 US5.4 的验收标准通过；黄金测试覆盖 PRD T-16；计划转实际重复操作不会生成两条实际出行；删除人员时一并清除计划参与记录；规划永远不改动实际数据（FR13.4）；覆盖率不低于 80%。
- **这个 Bolt 要证明什么**：在每个评估日重新计算滚动窗口的做法，在五年逐日搜索时性能仍然够用（NFR6）。
- **演示**：为父母规划一次三个月的回国探亲，对比"出行"和"不出行"，看最晚返回日期。

### B6 — U6 报告、备份与数据安全

- **单元**：U6 u6-reports-backup
- **完成标准**：US6.1 至 US6.3、US7.1 至 US7.5 的验收标准通过；黄金测试覆盖 PRD T-21、T-22、T-24；备份、清空、再恢复之后事实和结果完全一致（FR16.3）；来自更新版本的备份被拒绝（C7）；CSV 防公式注入（FR15.4）；覆盖率不低于 80%。
- **这个 Bolt 要证明什么**：C7 备份格式和迁移规则能保住家人的数据；从这里开始，B4 之后录入的数据可以备份。
- **演示**：导出备份 → 重置所有数据 → 恢复 → 结果与之前一致；导出 CSV 并用表格软件打开，中文正常显示；打印一份"需要确认"的报告，每页有"未完成"标注。
- **里程碑**：第一、第二增量全部完成。建议这时立即为家人做第一次备份。

### B7 — U7 CSV 导入与居住日历（可以推迟）

- **单元**：U7 u7-import-calendar
- **完成标准**：US3.9、US4.10 的验收标准通过；导入整体成功或整体不生效（PRD T-14）；日历月汇总与规则结果一致（FR12.2）；覆盖率不低于 80%。
- **这个 Bolt 要证明什么**：C8 的列定义能让用户从表格软件导入历史出行，并与 C1 的重叠检查一致。
- **演示**：下载模板、填入几次历史出行、预览错误行、确认导入；在日历上查看某个月的四种状态。
- **可以推迟**（Q10）：U7 是 Should 级别。进度吃紧时，公开发布可以先不带 U7。推迟时，需要先调整计划，去掉依赖图中 U8 对 U7 的依赖，再构建 B8。

### B8 — U8 发布准备

- **单元**：U8 u8-release
- **完成标准**：US8.2、US8.4 的验收标准通过；PRD T-23、T-25 的离线和安装端到端测试通过；中英文案没有未翻译的文字；axe 扫描无严重问题并完成一次纯键盘走查（NFR4）；最新两个大版本的浏览器兼容检查完成（NFR9）；所有界面和报告都有免责说明（FR21）。
- **这个 Bolt 要证明什么**：产品满足 PRD 第 12 节的公开发布标准。
- **演示**：在 iPhone Safari 和 Android Chrome 上安装到主屏幕，飞行模式下完成录入、计算和导出。
- **前提**：免费托管服务和网址已选定；PR 边界规则已核实（见 `external-dependency-map.md`）。公开发布本身仍需产品负责人另外明确批准（团队实践 Deployment）。

## 构建方式

- 构建按单元逐个进行（unit-major，串行）：每个单元做完功能设计、非功能设计、代码生成和测试，产品负责人在检查点确认后，才开始下一个单元。
- B1 完成并经产品负责人确认之后，后面的单元才开始（团队实践 Walking Skeleton）。
- 每个单元完成时运行同一条验证命令。现在项目里还没有代码，命令在第一个检查点时由产品负责人确定（Q8）。
- 改动直接推送到 `main`，推送后运行 CI；CI 失败时先修复（团队实践 Way of Working）。

## Sources

- Workflow-selected scope: mvp
- `inception/units-generation/unit-of-work.md`、`unit-of-work-dependency.md`、`unit-of-work-story-map.md`
- `inception/contract-design/contract-summary.md`（C1 至 C8）
- `inception/requirements-analysis/requirements.md`
- `inception/practices-discovery/team-practices.md`
- [Q1] 顺序 U1 → U8；[Q3] 一个 Bolt 一个单元；[Q4] 串行；[Q7] [Q9] U4 后家人正式使用；[Q8] 验证命令以后再定；[Q10] U7 可以推迟

## Assumptions & Open Questions

None.
