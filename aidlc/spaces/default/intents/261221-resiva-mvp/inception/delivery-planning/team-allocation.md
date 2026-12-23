# Resiva — 团队分配（Team Allocation）

依据：`bolt-plan.md`（本目录）、团队实践（`inception/practices-discovery/team-practices.md`）、`inception/units-generation/unit-of-work.md`、本阶段 Q3、Q4。

本项目的工作流范围是 mvp，没有单独的"团队组建"阶段。团队只有一个人：产品负责人，同时也是唯一的开发者和决策人（团队实践 Way of Working）。

这里的 **Bolt** 指构建阶段的一次完整构建：把一个工作单元从设计、写代码、测试一直做到能运行，结束时由产品负责人确认。**Mob** 指一起构建某个 Bolt 的一组成员；本项目每个 Bolt 的成员都是同一组：AI 开发助手写代码，产品负责人审阅和批准。

## 分配表

| Bolt | 单元 | 写代码 | 设计 | 审阅和批准 | 构建方式 |
|---|---|---|---|---|---|
| B1 | U1 u1-walking-skeleton | aidlc-developer-agent | aidlc-architect-agent（功能设计、非功能设计） | 产品负责人 | 串行，最先完成并单独确认 |
| B2 | U2 u2-household-profiles | aidlc-developer-agent | aidlc-architect-agent | 产品负责人 | 串行 |
| B3 | U3 u3-travel-ledger | aidlc-developer-agent | aidlc-architect-agent | 产品负责人 | 串行 |
| B4 | U4 u4-citizenship-results | aidlc-developer-agent | aidlc-architect-agent | 产品负责人 | 串行 |
| B5 | U5 u5-planner | aidlc-developer-agent | aidlc-architect-agent | 产品负责人 | 串行 |
| B6 | U6 u6-reports-backup | aidlc-developer-agent | aidlc-architect-agent | 产品负责人 | 串行 |
| B7 | U7 u7-import-calendar | aidlc-developer-agent | aidlc-architect-agent | 产品负责人 | 串行，可以推迟 |
| B8 | U8 u8-release | aidlc-developer-agent | aidlc-architect-agent | 产品负责人 | 串行 |

## 说明

- 所有 Bolt 都在本机一个会话里依次构建，不分给其他人（Q4）。一个单元的代码由一个开发助手完成，不同时派出两个。
- 产品负责人在每个单元的检查点审阅代码和验证结果，确认后才推送并开始下一个 Bolt（团队实践 Way of Working：代码在推送前由产品负责人在本地审阅）。
- 提交、推送和 CI 只用个人 GitHub 账号 Shongsu，不使用 `gh` 命令行（project.md Mandated、Forbidden）。
- 只有产品负责人能做的事（创建 GitHub 仓库、核实规则、选托管）列在 `external-dependency-map.md`。
- 只有一个团队，因此不需要多团队的协调看板（Program Board）。

## Sources

- `bolt-plan.md`
- `inception/practices-discovery/team-practices.md`
- `inception/units-generation/unit-of-work.md`
- [Q3] 一个 Bolt 一个单元；[Q4] 串行

## Assumptions & Open Questions

None.
