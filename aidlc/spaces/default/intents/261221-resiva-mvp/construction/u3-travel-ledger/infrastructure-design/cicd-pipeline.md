# U3 u3-travel-ledger — CI/CD 流水线（CI/CD Pipeline）

依据：U1 建立的 `.github/workflows/ci.yml` 和 `cross-browser.yml`（每次推送跑完整检查，每周跑三种浏览器）、团队实践、`construction/u3-travel-ledger/nfr-design/performance-design.md`、`security-design.md`。

## 1. 不变的部分

- 工作流文件、触发方式、权限、超时、步骤全部沿用 U1，不改 `ci.yml` 和 `cross-browser.yml`。
- 验证命令仍是 `npm run verify`（产品负责人已批准，每个单元的检查点都用它）。
- 直接推送到 `main`，推送后运行 CI；只用个人账号 Shongsu，不用 `gh`。
- 不部署。
- 边界 lint 规则沿用 U1 的配置（`packages/domain` 不依赖存储和界面，校验放在 domain），U3 的新代码同样受它检查。
- `ci.yml` 不改，是因为它运行 `npm run lint`、`test:coverage` 和 `test:e2e`，会自动使用改动后的 `eslint.config.js` 和 `vitest.config.ts`。`vitest.config.ts` 里为 `packages/domain/src/**` 加 95% 的门槛后，全局 80% 门槛适用于其余文件。新的 ESLint 规则块要保留已有的 `NO_INNER_HTML` 限制，不被覆盖。U3 增加的测试预计让 CI 多约 1 至 2 分钟，仍在 20 分钟的超时内。

## 2. U3 新增的测试如何进入流水线

| 测试 | 位置 | 在哪一步运行 |
|---|---|---|
| `planTripChange`、重叠、`computeOriginalShared`、`computeTripBasis`、国家代码清单（纯函数） | `packages/domain/test/` | Vitest 步骤 |
| 存储：`saveTrip`（多人、进行中）、`previewTripChange`、`applyTripChange`、`listTrips`（批量取数计数、`matchedParticipationIds`）、事务回滚、`STALE`、预览与实际一致、10 人和 1,000 次出行的规模测试 | `packages/persistence/test/` | Vitest 步骤 |
| 文案：键一致（去掉复数后缀）、整句输出、每个国家代码在两种语言下都能解析出名称 | `packages/i18n/test/` | Vitest 步骤 |
| 组件：出行页三个标签、表格和卡片（用 `matchMedia` 模拟）、筛选和搜索、添加和编辑表单、改谁、预览、删除、对话框 `dismissible`、日志不含个人数据 | `apps/web/src/features/trips/`、`packages/ui/` | Vitest 步骤 |
| 端到端：添加共享出行、编辑（只改一个人、所有同行人）、删除，以及这些流程的网络和 CSP 检查、axe 扫描、360 px 和 1280 px 下的触摸目标尺寸断言 | `apps/web/e2e/` | Playwright 步骤（两个 Chromium 视口），每周工作流跑全部浏览器 |

新测试文件放在上述目录中，Vitest 和 Playwright 会自动发现。覆盖率门槛：全局 80% 不变；`packages/domain/src/**` 的 95% 门槛由 `vitest.config.ts` 的 `coverage.thresholds` 执行（见基础设施规格的"代码侧的配置改动"）。

## 3. 性能数值的测量

NFR6.9、NFR6.10 的数值不在每次推送的 CI 里测（耗时且受机器波动影响），在 U8 发布前用一个独立的 Playwright 脚本一次性测量：脚本放在 `apps/web/perf/`（不在 `apps/web/e2e/`，所以 `npm run verify` 不会运行它），用单独的命令手动运行；Chromium，开启 4 倍 CPU 降速，在本地构建上载入 1,500 条参与记录的虚构数据，记录首屏时间、筛选更新时间和搜索更新时间；超出目标时按 NFR6.13 在 U8 加分页或虚拟滚动。U3 的 CI 只检查结构（查询次数不随数据量增长、搜索不读存储）。

## 4. 发布注意

- U3 不改数据格式，回滚方式是代码回滚：`git revert` 后推送。已有数据不会损坏，但 U3 写入的出行里，目的地保存的是国家代码，回滚到 U1、U2 的代码后会显示成普通文字（如 CN）；这个差别只在还没有后续单元写入新数据时成立。
- U3 发布给家人使用前，用一份虚构的多人共享出行数据在本地手动走一遍"添加、只改一个人、所有同行人、删除"。

## Sources

- U1、U2 的 `cicd-pipeline.md`
- `inception/practices-discovery/team-practices.md`
- `construction/u3-travel-ledger/nfr-design/performance-design.md`、`security-design.md`

## Assumptions & Open Questions

None.
