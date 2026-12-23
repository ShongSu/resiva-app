# Resiva — 风险与排序理由（Risk and Sequencing Rationale）

依据：`bolt-plan.md`（本目录）、`inception/units-generation/unit-of-work-dependency.md`、`inception/contract-design/contract-summary.md`、`inception/requirements-analysis/requirements.md`、`ideation/scope-definition/scope-document.md`、团队实践、本阶段 Q1 至 Q10。

这里的 **Bolt** 指构建阶段的一次完整构建：把一个工作单元从设计、写代码、测试一直做到能运行。**最薄的端到端版本（walking skeleton）** 指第一个 Bolt 只做一条最细但完整的通路，先证明整体结构能跑通。

## 1. 采用的排序方法

- 第一个 Bolt 用"最薄端到端版本优先"（Cockburn，*Crystal Clear*）：团队实践已经确定，依赖图里 U1 也是唯一起点。
- 之后用"价值优先"：按范围定义的增量顺序交付，让每完成一步都对家人更有用（Q1）。
- 不使用 WSJF 之类的打分模型（Q2）。WSJF 是用"价值 + 紧迫性 + 降低风险的作用"除以"工作量"来排序的方法；本项目依赖图已经限定了大部分顺序，打分不会改变结果，所以只写明每一步的理由。

## 2. 每一步的理由

| 顺序 | 单元 | 为什么放在这里 |
|---|---|---|
| 1 | U1 | 唯一起点；建立多包结构、CI、存储、计算和离线。完整 PR 计算放在这里，最难的规则风险最早暴露（Units Generation Q3） |
| 2 | U2 | U4 需要完整的身份时间线和排除期（依赖 U4 → U2）；家人的档案是录入一切的前提 |
| 3 | U3 | "一次出行只录一次"是核心价值；U5、U7 都依赖它 |
| 4 | U4 | 补齐第二条规则和结果说明；完成后两条规则都能用，家人开始使用（Q7、Q9） |
| 5 | U5 | 依赖 U3 和 U4；第二增量的规划 |
| 6 | U6 | 依赖 U2 至 U5（备份要包含计划）；完成后数据可以备份 |
| 7 | U7 | Should 级别，排在 Must 之后；可以推迟（Q10） |
| 8 | U8 | 依赖 U2 至 U7；发布走查覆盖全部功能 |

## 3. 与依赖图的对照

依赖图（`unit-of-work-dependency.md`）的边：U2 → U1、U3 → U1、U4 → U1 和 U2、U5 → U3 和 U4、U6 → U2 至 U5、U7 → U3 和 U4、U8 → U2 至 U7。

本计划的顺序 U1、U2、U3、U4、U5、U6、U7、U8 中，每个单元依赖的单元都排在它前面，是依赖图的一种合法拓扑顺序，**没有偏离**。

依赖图允许的其他顺序（例如 U3 在 U2 之前，或 U7 在 U5、U6 之前）没有采用，原因：U2 在前能让 U4 尽早开始；U7 是 Should 级别，排在 Must 之后。依赖图允许 U2 和 U3、U5 和 U7 同时构建，但产品负责人选择逐个构建（Q4），避免同时审阅两份改动和合并冲突。

## 4. 风险登记

| ID | 风险 | 可能性 | 影响 | 应对 |
|---|---|---|---|---|
| R1 | 范围太大，一个人做不完（Q6，产品负责人最担心的一项） | 中 | 高 | U7 定为可以推迟（Q10）；一个 Bolt 一个单元，每个 Bolt 都能单独完成和使用；U1 到 U4 完成后家人就能使用，即使后面停下也有价值 |
| R2 | B4 完成到 B6 完成之间没有备份，浏览器清除数据会让家人的记录丢失（Q9 选择接受） | 中 | 高 | 产品负责人已接受这个风险。这偏离了范围定义"第一个增量包含备份"的安排。缓解：U1 已申请持久存储并提示可能丢失数据的情况（FR18.1）；B6 完成后立即为家人做第一次备份；这段时间尽量缩短 |
| R3 | 计算规则出错：日期边界、滚动窗口、半天折算（可行性 R-01、R-02） | 中 | 高 | 完整 PR 计算放在 B1，入籍计算在 B4；黄金测试对照 IRCC 官方示例（团队实践 Testing Posture）；评估日当天不计入并标"待核实"（FR8.3） |
| R4 | PR 评估日、五周年、2 月 29 日的边界规则尚未核实 | 高 | 中 | 不阻塞开发；核实前界面保留"边界规则待核实"；公开发布前必须核实（`external-dependency-map.md` D2） |
| R5 | GitHub 仓库 `Shongsu/resiva-app` 还没有创建，B1 的 CI 无法运行 | 高 | 中 | B1 推送前由产品负责人在 GitHub 网页上用 Shongsu 账号创建（D1）；在此之前可以只在本地提交和运行验证命令 |
| R6 | PWA 离线缓存和 IndexedDB 是产品负责人不熟悉的技术（可行性） | 中 | 中 | 离线和存储都放在 B1，最早暴露问题；Playwright 离线测试 |
| R7 | 推迟 U7 时，依赖图中 U8 依赖 U7，B8 会被挡住 | 低 | 中 | 决定推迟时，先调整计划去掉 U8 对 U7 的依赖，再构建 B8（Q10） |
| R8 | 契约设计审阅留下的 3 条 Major 发现（计划转实际、导入预览、跨单元类型结构）在构建时造成返工 | 中 | 中 | 在对应单元的功能设计阶段补齐：R-03 的 `TripInput` 在 U1，R-01 在 U5，R-02 在 U7 |

## 5. 检查点和继续条件

- B1 完成后：验证命令跑通、产品负责人确认端到端可用，才开始 B2（团队实践 Walking Skeleton）。
- 每个 Bolt 完成后：完成标准全部达到、CI 通过，产品负责人确认后才开始下一个。
- B4 完成后：家人开始使用。
- B6 完成后：立即做第一次备份。
- B7 之前：产品负责人决定是做 U7，还是推迟。

## Sources

- `bolt-plan.md`
- `inception/units-generation/unit-of-work-dependency.md`
- `inception/contract-design/contract-summary.md`
- `inception/requirements-analysis/requirements.md`
- `ideation/scope-definition/scope-document.md`
- [Q1] 价值顺序；[Q2] 不打分；[Q4] 串行；[Q6] 范围太大；[Q7] [Q9] U4 后正式使用并接受风险；[Q10] U7 可以推迟

## Assumptions & Open Questions

None.
