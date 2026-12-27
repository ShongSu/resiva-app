# CI Pipeline — 质量关口

依据：`ci-pipeline-questions.md` 的 Q3（选 A）；`construction/build-and-test/build-and-test-summary.md` 的目标验证矩阵和 `construction/build-and-test/test-results.md`；各单元 `code-generation/code-summary.md`；`aidlc/spaces/default/memory/team.md`（CI 失败时下一件事就是修复）。

团队直接推送到 `main`，CI 在推送之后运行，所以关口不是"合并前拦截"，而是"失败时停下来修"：任何一个阻塞关口失败，先修复再继续加功能。

## 1. 阻塞关口（`ci.yml`，每次推送）

| 关口 | 命令 | 通过条件 | 来源 |
|---|---|---|---|
| 格式 | `npm run format:check` | Prettier 无差异 | `team.md` Code Style |
| 代码检查 | `npm run lint` | ESLint 无错误（含模块边界规则、`target="_blank"` 限制） | `team.md`、U8 NFR1.9 |
| 类型 | `npm run typecheck` | 严格模式下无错误（各工作区和 `scripts/`） | PRD NFR-10 |
| 测试和覆盖率 | `npm run test:coverage` | 全部测试通过；全项目行覆盖率不低于 80%，`packages/domain/src` 不低于 95% | Testing Contract、`test-results.md`（本次 96.65%、99.29%） |
| 生产依赖漏洞 | `npm run audit:check` | 无高危和严重（例外见 `docs/security/audit-exceptions.json`） | U1 NFR2.5、U8 NFR2.24 |
| 许可证 | `npm run licenses:check` | 生产依赖都在允许清单内，许可列表与锁文件一致 | U8 NFR2.24 |
| 构建 | `npm run build` | 成功 | — |
| 构建产物 | `npm run check:dist` | 生产 CSP、无内联脚本、预缓存完整且同源、无源码映射、无测试数据、清单图标正确、首屏 JS gzip 不超过 300 kB | U1、U5、U8 NFR2.23、NFR6.34、NFR9.8 |
| 端到端 | `npm run test:e2e -- --project=chromium-mobile --project=chromium-desktop` | 两种视口全部通过（含 axe、360 px、离线、安装、CSP、网络请求） | 各单元 NFR4、NFR5、NFR14 |

## 2. 发布关口（不阻塞推送）

| 关口 | 方式 | 通过条件 |
|---|---|---|
| 跨浏览器 | `cross-browser.yml`，每周一次；发布前在发布提交上手动触发 | Chromium、Firefox、WebKit 全部通过 |
| 只提示的漏洞检查 | `ci.yml` 里的 `npm audit --audit-level=high`（含开发依赖） | 不阻塞；发布前看一次 |
| 本机发布检查 | `docs/release/release-checklist.md` 列出的性能实测、回滚核对、两次构建比较、公开前扫描、人工走查、规则核实、托管清单 | 由产品负责人逐项确认 |

## 3. 已知的、不由 CI 判定的项

Build and Test 已记录、产品负责人选择 Accept failure 的项不在 CI 关口里，也不因此放宽任何关口：

- 10 项性能目标没达到（`docs/release/performance.md`），以后优化；
- 13 项没核对：托管相关的 HTTPS 和响应头、人工走查、Firefox 和 WebKit 的结果、规则核实；
- 追溯记录缺口（`cross-unit-traceability.md`）。

## 4. 关口与 Build and Test 命令的对照

Build and Test 记录的 `npm run verify` 共 9 步，与第 1 节的阻塞关口一一对应（格式、lint、类型、覆盖率、生产依赖漏洞、许可证、构建、构建产物、Chromium 端到端）。各单元 `unit-test-instructions.md` 的单元级命令都是这些全量命令的子集，CI 跑全量即覆盖它们。

## Sources

- `construction/ci-pipeline/ci-pipeline-questions.md`：Q3
- `construction/build-and-test/build-and-test-summary.md`、`test-results.md`、`cross-unit-traceability.md`
- 各单元 `code-generation/code-summary.md`、`unit-test-instructions.md`
- `.github/workflows/ci.yml`、`.github/workflows/cross-browser.yml`
- `docs/release/release-checklist.md`、`docs/release/performance.md`
- `aidlc/spaces/default/memory/team.md`

## Assumptions & Open Questions

None.
