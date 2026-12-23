# Delivery Planning — 澄清问题

输入：`inception/units-generation/unit-of-work.md`（U1 至 U8）、`unit-of-work-dependency.md`（依赖图）、`unit-of-work-story-map.md`（49 条故事）、`inception/contract-design/contract-summary.md`（C1 至 C8 和待定问题）、`inception/domain-design/components.md`、`inception/requirements-analysis/requirements.md`、`inception/practices-discovery/team-practices.md`。

本阶段要定的是构建的先后顺序。构建阶段按"Bolt"推进：一个 Bolt 是对一部分工作的一次完整构建，结束时得到能运行的东西。已经定下的：
- 第一个 Bolt 是 U1，即"最薄的端到端版本"：先做一条从界面到存储、再到计算的完整通路，证明整体能跑通，再往里加功能（团队实践 Walking Skeleton）。依赖图里 U1 也是唯一的起点。
- 一人开发，所有单元都由 AI 开发助手（aidlc-developer-agent）写代码，产品负责人审阅和批准。
- 依赖图限制了顺序：U4 要在 U2 之后，U5 要在 U3 和 U4 之后，U6 要在 U2 至 U5 之后，U8 最后。
- 范围定义里的第一个增量"家人可用的核心功能"包含备份；但备份在 U6，而 U6 依赖 U5（备份要包含计划）。

## Q1. [顺序] U1 之后按什么顺序构建？

背景：依赖图允许几种顺序，区别在于先做哪些。

A. 按价值顺序，贴合范围定义的增量：U1 → U2 → U3 → U4 → U5 → U6 → U7 → U8。U6 完成后家人就能开始用（含备份），U7 和 U8 在公开发布前完成
B. 先做风险最大的计算：U1 → U2 → U4 → U3 → U5 → U6 → U7 → U8。入籍计算提前，早点发现规则问题；共享出行稍后
C. 先让家人早点用上：U1 → U3 → U2 → U4，然后先给家人试用（此时还没有备份），再做 U5 → U6 → U7 → U8
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [顺序] 要不要用打分模型给工作排序？

背景：WSJF（加权最短作业优先）是一种打分方法：用"价值 + 紧迫性 + 降低风险的作用"除以"工作量"，分高的先做。

A. 不打分。依赖图已经限制了大部分顺序，直接写明每一步的理由即可
B. 用 WSJF 给每个单元打分，按分数排序（仍需遵守依赖图）
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [Bolt 大小] 一个 Bolt 包含多少？

背景：每个 Bolt 结束时你要审阅和批准一次。Bolt 越小，每次审阅的内容越少，批准次数越多。

A. 一个 Bolt 一个单元，共 8 个 Bolt
B. 把小的单元合并：U7 和 U8 合成一个 Bolt，其余每个单元一个 Bolt，共 7 个 Bolt
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q4. [并行] Bolt 可以同时构建吗？

背景：依赖图允许 U2 和 U3、U5 和 U7 同时做。同时做更快，但你要同时审阅两份改动，合并时也可能冲突。

A. 一个接一个：每个单元做完设计、代码和验证，你确认后再开始下一个
B. 在依赖图允许时同时构建（U2 和 U3、U5 和 U7），各自在独立的项目副本里进行
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q5. [外部依赖] 有哪些团队外的事情会卡住进度？

背景：没有外部团队，但有几件只有你能做、或者要等外部资料的事。

A. 这三件：① 在 GitHub 网页上用 Shongsu 账号创建私有仓库 `Shongsu/resiva-app`（U1 推送和运行 CI 之前要有）；② 对照 IRCC 官方资料核实 PR 评估日、五周年和 2 月 29 日的边界规则（不阻塞开发，阻塞去掉"待核实"标注和公开发布）；③ 选定免费托管服务和网址（U8 公开发布之前）
B. 除了上面三件，还要等政策术语的官方中文译法核对（公开发布之前）
C. 没有外部依赖
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q6. [风险] 这次构建你最担心什么？我们会尽早处理它。

A. 计算结果不对（日期边界、滚动窗口、半天折算），所以 U1 和 U4 的黄金测试要尽早、尽量全
B. 浏览器清除数据导致家人的记录丢失，所以备份要尽早可用
C. 一个人做不完，范围太大
D. PWA 离线缓存和安装不熟悉，所以 U1 要先把离线和安装跑通
X. Other (please specify)

[Answer]: C

## Q7. [发布] 什么时候开始给家人自用？

A. U6 完成后（备份和恢复已经可用），这时第一、第二增量都已完成
B. U4 完成后就开始试用，同时提醒家人这时还不能备份
C. 全部完成（U8）后再用
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q8. [验证] 每个单元做完后，用什么命令证明它能跑通？

背景：每个单元完成时都要运行一条验证命令，包括 lint、类型检查、单元测试和覆盖率、构建、端到端测试。现在项目里还没有代码，所以也可以等第一个检查点时再定。

A. 现在先不定。U1 建好项目后，第一个检查点时再问你
B. 现在定为 `pnpm verify`（使用 pnpm 管理多包结构；U1 在根目录的 package.json 里创建这个脚本）
C. 现在定为 `npm run verify`（使用 npm workspaces）
D. Not yet defined
X. Other (please specify)

[Answer]: A

## 追问

## Q9. [发布] Q1 和 Q7 的答案不一致，以哪个为准？

背景：Q1 选的顺序里写着"U6 完成后家人就能开始用（含备份）"；Q7 选的是"U4 完成后就开始试用，这时还不能备份"。U4 到 U6 之间，浏览器一旦清除数据，家人录入的记录就会丢失，无法恢复。

A. 两者都要：U4 完成后家人开始"试用"，明确告诉他们这段时间的数据可能丢失、要另外留底；U6 完成、备份可用后才算正式使用
B. 以 Q1 为准：U6 完成后才给家人用
C. 以 Q7 为准：U4 完成后就正式使用，接受这段时间数据可能丢失的风险
X. Other (please specify)

[Answer]: C

## Q10. [风险] 担心范围太大、一个人做不完，打算怎么应对？

背景：Q6 选了"范围太大"。U7（CSV 导入和日历）是 Should 级别，其余都是 Must。

A. 把 U7 定为可以推迟的单元：进度吃紧时，公开发布可以先不含 U7，以后再补
B. 不预先砍：每个 Bolt 结束时看一次进度，再决定是否调整
C. 两者都要：U7 可以推迟，每个 Bolt 结束时也看一次进度
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- 顺序（Q1）：U1 → U2 → U3 → U4 → U5 → U6 → U7 → U8，与依赖图的一种拓扑顺序完全一致，没有偏离。
- 排序方法（Q2）：不打分，按价值顺序，并写明每一步的理由。
- Bolt 大小（Q3）：一个 Bolt 一个单元，共 8 个 Bolt。U1 是最薄的端到端版本。
- 并行（Q4）：一个接一个构建，每个单元做完设计、代码和验证，你确认后再开始下一个。
- 外部依赖（Q5）：① 在 GitHub 网页上用 Shongsu 账号创建私有仓库 `Shongsu/resiva-app`（U1 推送和 CI 之前）；② 核实 PR 边界规则（阻塞去掉"待核实"和公开发布）；③ 选定免费托管和网址（U8 公开发布之前）。
- 最大的担心（Q6）：范围太大、一个人做不完。
- 家人使用（Q7、Q9）：U4 完成后家人就正式使用，接受 U4 到 U6 之间没有备份、浏览器清除数据会丢失记录的风险。这一点偏离了范围定义里"第一个增量包含备份"的安排，作为你接受的风险写入计划。
- 范围应对（Q10）：U7（CSV 导入和日历，Should 级别）可以推迟；进度吃紧时公开发布可以先不带 U7。注意：现在依赖图里 U8 依赖 U7，真要推迟 U7 时，需要先调整计划，去掉 U8 对 U7 的依赖，再构建 U8。
- 验证命令（Q8）：现在先不定，U1 建好项目后在第一个检查点再问你。

Does this all look correct before I generate the artifact?

Looks correct
Request changes

[Answer]: Looks correct
