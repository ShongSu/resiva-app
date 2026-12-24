# U5 u5-planner — 单元测试说明

## 测试框架和配置
沿用 U1 至 U4：Vitest（根目录 `vitest.config.ts`）、jsdom、React Testing Library、fake-indexeddb、Playwright（`apps/web/playwright.config.ts`，在 `vite preview` 端口 4173 上运行）、axe。Node.js 22，先在根目录运行 `npm ci`。测试配置不改（`packages/domain/src/**` 的 95% 门槛已配置）。仓库配置的改动只有计划 Step 2 写明的 `eslint.config.js`、`apps/web/vite.config.ts`（`worker.format`）和 `scripts/check-dist.mjs`。

## 运行本单元的测试
以下命令都在工作区根目录执行。

起点（Step 1，U5 的新文件还不存在时）：
```bash
npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src
```

单元、存储、文案和组件测试（只运行 U5 的测试文件）：
```bash
npx vitest run packages/domain/test/planner-u5.test.ts packages/domain/test/golden/planner-golden.test.ts packages/domain/test/fixtures-u5.test.ts packages/persistence/test/planner-u5.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/planner apps/web/src/lib/eslintGuards.test.ts
```

覆盖率门槛检查（单独一条命令，在完整测试套件上运行）：
```bash
npx vitest run --coverage
```

端到端测试（先构建，再只运行 U5 的端到端文件，两个 Chromium 视口）：
```bash
npm run build && npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop apps/web/e2e/planner.spec.ts
```

每写完一层测试，就用"单元、存储、文案和组件测试"那条命令运行；文件还没写到的层，Vitest 会因找不到文件报错，那一层先只运行已经存在的文件。

## 测试数量（标准策略）
| 组件 | 测试数（约） |
|---|---|
| 规划计算、PRD T-16 黄金、快慢路径对照、分类计数、确定性、规模 | 60 |
| 测试数据夹具 | 4 |
| 存储层（迁移、计划增删改查、上限、转换事务、删除人员） | 30 |
| 中英文和用词检查 | 10 |
| 规划执行器、Worker 退回、提供者、ESLint 守卫 | 20 |
| 计划标签组件（列表、表单、对比、两个日期、转换） | 40 |
| 端到端 | 4 |

每个组件都覆盖正常流程和至少两个错误或边界情况。

## 覆盖率目标
- 全项目代码行覆盖率不低于 80%；`packages/domain/src` 行覆盖率不低于 95%。两者都由 `vitest.config.ts` 的门槛在 `npx vitest run --coverage` 里，对完整测试套件检查，Build and Test 也在完整套件上检查。只运行 U5 文件的命令不判断这两个门槛。不能为了让某一步通过而降低阈值。
- `planner.worker.ts` 只做消息转发，几行代码；逻辑在 `plannerRunner.ts` 里，由组件和单元测试覆盖。

## 模拟和替身
- 规划计算是纯函数，不需要模拟；快照和计划直接用夹具构造，"今天"和 `knownThrough` 写死（规格的共同前提：今天 2026-06-01，`knownThrough` 2026-05-31）。
- 快慢路径对照的随机数据用固定种子的伪随机函数，失败时打印种子和那一组输入。
- 分类计数器通过只在测试里导入的钩子读取，不进入公开接口。
- 存储层用 fake-indexeddb：
  - 迁移测试先用版本 2 的定义写入数据，再用版本 3 打开。
  - 回滚实测反过来：先用版本 3 写入，再用版本 2 的定义打开。
  - 事务失败通过在第二步注入抛错模拟。
  - 并发转换用 `Promise.all` 同时调用两次。
  - 通知用订阅 `DataChangeBus` 收集。
- jsdom 里没有 `Worker`：组件测试让 `PlannerProvider` 走主线程退回路径；"Worker 创建失败"用一个抛错的 `Worker` 替身模拟。Worker 本身由端到端测试覆盖。
- 主线程退回的让出和作废，用 `vi.useFakeTimers({ toFake: ['setTimeout'] })` 控制。
- 控制台输出测试用 `vi.spyOn(console, 'error')` 收集输出。
- ESLint 守卫用 Node API 的 `ESLint.lintText`，对 `apps/web/src/` 路径下故意违规的代码片段运行。

## 测试数据
- 只用虚构人物（例如 "Test Mom"、"Test Dad"、"测试我"），日期全部写死。
- 规模数据用 `packages/test-fixtures` 的 `buildFamily(20)` 加每人若干计划；黄金场景用小夹具手算（规格第 11 节）。
