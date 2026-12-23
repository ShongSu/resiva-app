# Resiva — 外部依赖（External Dependency Map）

依据：`bolt-plan.md`（本目录）、`inception/requirements-analysis/requirements.md` 第 8 节（待定问题）、团队实践、project.md 的 Mandated 和 Forbidden 规则、本阶段 Q5。

这里的 **Bolt** 指构建阶段的一次完整构建：把一个工作单元从设计、写代码、测试一直做到能运行。本项目没有外部团队、外部 API 或外部数据源；下面几项是只有产品负责人能做、或要等外部资料的事情（Q5）。

| ID | 依赖 | 负责人 | 所需时间 | 阻塞的 Bolt | 延误时怎么办 |
|---|---|---|---|---|---|
| D1 | 在 GitHub 网页上用个人账号 Shongsu 创建私有仓库 `Shongsu/resiva-app`。不使用公司账号，也不使用 `gh` 命令行（project.md） | 产品负责人 | 约 5 分钟 | B1 的推送和 CI | 先在本地提交、在本地运行验证命令；仓库建好后再推送并让 CI 跑一遍 |
| D2 | 对照 IRCC 官方资料核实 PR 评估日、五周年和 2 月 29 日的边界规则（FR8.3，PRD D-10） | 产品负责人 | 不确定 | 不阻塞开发；阻塞去掉"边界规则待核实"标注和公开发布（B8 之后） | 保持保守口径和"待核实"标注；只给家人自用，不公开发布 |
| D3 | 选定免费的静态托管服务和网址（团队实践 Deployment，约束 C-O03） | 产品负责人 | 不确定 | B8 之后的公开发布 | 继续只在本地或家人设备上使用；B8 的检查可以在本地构建上完成 |

## 说明

- 托管只能用免费服务，不购买域名（约束 C-O03）。
- 公开发布本身还需要产品负责人另外明确批准，并满足 PRD 第 12 节的标准（团队实践 Deployment）。
- 政策术语中文译法的核对（requirements 第 8 节）不列为阻塞项（Q5 选 A）；U8 做文案完整性检查时一并处理。

## Sources

- `bolt-plan.md`
- `inception/requirements-analysis/requirements.md` 第 8 节
- `inception/practices-discovery/team-practices.md`
- `aidlc/spaces/default/memory/project.md`（Mandated、Forbidden）
- [Q5] 三项外部依赖

## Assumptions & Open Questions

None.
