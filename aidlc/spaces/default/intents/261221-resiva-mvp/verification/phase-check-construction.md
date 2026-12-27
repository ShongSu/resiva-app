# 构建阶段到运维阶段的边界核对（Construction → Operation）

日期：2026-12-27。mvp 范围不包含运维阶段的各步，CI Pipeline 是本工作流的最后一步。

## 判定

**未通过，产品负责人已接受已知问题。** 不是所有条件都满足；未满足的项都已在 Build and Test 的失败询问中由产品负责人选择 Accept failure 记录。

| 检查 | 结果 | 依据 |
|---|---|---|
| 全部单元已构建并测试 | 通过：U1 至 U8 的代码生成都已完成、审阅、检查点已批准 | `aidlc-state.md`；各单元 `code-generation/` |
| 代码生成表没有未处理的发现 | 通过：各单元代码生成审阅为 READY，留下的 Minor 已在代码摘要里说明 | 各单元 `code-generation/reviews/` |
| 跨单元 FR、NFR、AC 关口 | **未通过**：传感器未覆盖 FR9.5、AC2.8.1、NFR2、NFR4、NFR5、NFR6、NFR14。除 NFR2.7（HTTPS，托管未选定）和 NFR6.13（分页，已决定推迟）外都是追溯记录缺口，功能有测试证据 | `construction/build-and-test/cross-unit-traceability.md` |
| 目标验证矩阵 | **未全部满足**：195 项中 10 项 `Not Met`（性能，已决定以后优化），13 项 `Unverified`（托管、人工走查、Firefox 和 WebKit、规则核实） | `construction/build-and-test/build-and-test-summary.md` |
| CI 关口执行 Build and Test 的命令 | 通过：`ci.yml` 的步骤与 `npm run verify` 的 9 步一一对应 | `construction/ci-pipeline/quality-gates.md` 第 4 节 |

## 公开发布前要回到的项

- 选定免费托管后核对 HTTPS 和响应头（NFR2.7、NFR2.25）。
- 人工走查和签字、Firefox 和 WebKit 的回滚核对、规则核实（`docs/release/release-checklist.md`）。
- 性能优化和 NFR6.13 分页。
- 补齐追溯记录（AC2.8.1、NFR4、NFR5.2、NFR6.6、NFR6.9、NFR14 的记录行）。
- 公开仓库前处理 `aidlc/` 和 `.kiro/` 里的个人信息。
