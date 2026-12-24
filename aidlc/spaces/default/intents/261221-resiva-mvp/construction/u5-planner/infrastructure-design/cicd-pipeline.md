# U5 u5-planner — CI/CD 流水线（CI/CD Pipeline）

依据：U1 建立的 `.github/workflows/ci.yml` 和 `cross-browser.yml`（每次推送跑完整检查，每周跑三种浏览器；仓库 `ShongSu/resiva-app` 已建好，CI 已在 GitHub 上通过）、团队实践、`construction/u5-planner/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`。

## 1. 不变的部分

- 工作流文件、触发方式、权限、超时、步骤全部沿用 U1，不改 `ci.yml` 和 `cross-browser.yml`；它们运行 `npm run verify` 里的各步，会自动使用改动后的 `eslint.config.js` 和 `check-dist.mjs`。
- 验证命令仍是 `npm run verify`（产品负责人已批准）。
- 直接推送到 `main`，推送后运行 CI；只用个人账号 Shongsu，不用 `gh`；不部署。
- 不新增依赖，`npm ci` 和 `npm audit` 不受影响。

## 2. U5 新增的检查如何进入流水线

| 测试或检查 | 位置 | 在哪一步运行 |
|---|---|---|
| 投影分类、前缀和、`comparePlan`、`findEarliestMetDate`、`findLatestReturnDate`；PRD T-16 黄金测试和规格 T1 至 T20；快慢路径对照（固定夹具加 200 组随机小数据，随机数种子固定）；分类计数器；20 人耗时上限；打乱顺序和冻结输入的确定性测试；U1 至 U4 黄金测试照常运行且不改 | `packages/domain/test/` | Vitest 步骤 |
| 存储：`MIGRATION_V3`（除 `schemaVersion` 外逐项相等、13 张表）；计划增删改查；上限（第 201 条、编辑不计数）；`convertToActual` 的事务回滚、重复转换、两个并发调用、提交后才发通知；`deletePerson` 清理计划；读出宽松（损坏的行、孤立的参与记录） | `packages/persistence/test/` | Vitest 步骤 |
| 文案：`planner.*` 键一致、词语检查（不含"合格"，"保证安全"只在固定否定句里，英文受限词） | `packages/i18n/test/` | Vitest 步骤 |
| ESLint 守卫：规划函数只在三个文件里调用；`CalculationProvider.tsx` 不碰计划；违规片段报错 | `apps/web/src/lib/eslintGuards.test.ts` | Vitest 步骤 |
| 组件：计划标签（空、列表、重叠提醒、已转换分组）、计划表单、对比面板（逐人出结果、旧结果作废、需要确认的格子）、最早达标和最晚返回、转为实际对话框（已归档的人、双击）；Worker 退回路径（模拟 Worker 创建失败）；日志只含错误代码 | `apps/web/src/features/planner/` | Vitest 步骤（jsdom 里没有 Worker，组件测试走主线程退回路径；Worker 本身在端到端里测） |
| 端到端：新建计划、对比、看最早达标和最晚返回、转为实际后总览变化、删除人员后计划消失；断网下打开"计划"标签并对比；axe；360 px 和 1280 px 下无横向滚动和触摸目标；网络请求记录 | `apps/web/e2e/planner.spec.ts` | Playwright 步骤（两个 Chromium 视口）；每周工作流跑三种浏览器 |
| 构建产物：预缓存清单里有规划 Worker 文件，且不跨源 | `scripts/check-dist.mjs` | `check:dist` 步骤 |

新测试文件放在上述目录中，Vitest 和 Playwright 会自动发现。覆盖率门槛沿用：全局 80%，`packages/domain/src/**` 95%。耗时上限的断言在覆盖率插桩下放宽到 3 秒，只作为复杂度退化的粗检查；精确数值由 U8 实测。

## 3. 性能数值

NFR6.18 至 NFR6.22 的精确数值不在每次推送的 CI 里测。CI 只检查结构：Node 总耗时上限、分类计数、快慢路径一致、逐人出结果、旧结果作废。精确数值由 U8 用 `apps/web/perf/` 的脚本实测（Chromium，4 倍 CPU 降速），追加到 `unit-of-work.md` 的 U8 实测清单。20 人时全部结果 2.5 秒是对需求"1 秒"的偏离，在 `code-summary.md` 里写明，由 U8 实测后决定是否调整。

## 4. 发布和回滚

- U5 改了数据格式（版本 2 到 3）。`git revert` 后，旧版本代码打开已升级到版本 3 的数据库时，Dexie 会因版本更低而打开失败，显示 U1 的存储错误页。所以回滚不能只靠代码回滚：
  - 推送前，在本地用一份虚构数据从版本 2 升到 3，确认原有数据完整。
  - 如果上线后必须回滚，要发布一个"向前修复"的版本（保留版本 3 的数据格式、关闭"计划"标签），而不是回到版本 2 的代码。
  - 这一条写进 `code-summary.md` 的回滚说明，U6 的备份和恢复也要知道版本 3 的格式。
- 给家人使用前，用一份虚构的多人数据在本地手动走一遍：新建计划、对比、看两个日期、转为实际、删除人员。

## Sources

- U1 至 U4 的 `cicd-pipeline.md`
- `inception/practices-discovery/team-practices.md`
- `construction/u5-planner/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`

## Assumptions & Open Questions

None.
