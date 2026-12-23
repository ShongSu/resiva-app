# U1 u1-walking-skeleton — 单元测试说明

## 测试框架和配置

- Vitest（根目录 `vitest.config.ts`，按包分项目）：单元、规则、黄金、存储集成和组件测试。
- 组件测试环境：jsdom，加 @testing-library/react、@testing-library/user-event、@testing-library/jest-dom。
- 存储测试：fake-indexeddb（每个测试前新建数据库）。
- 端到端：Playwright（`apps/web/playwright.config.ts`），在生产构建的 `vite preview`（端口 4173）上运行；无障碍扫描用 @axe-core/playwright。
- 运行环境：Node.js 22（`.nvmrc`），先在根目录运行 `npm ci`。

## 运行本单元的测试

以下命令都在工作区根目录执行。

单元、规则、存储和组件测试（只运行本单元的测试文件）：

```bash
npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src
```

覆盖率门槛检查（单独一条命令，见下方"覆盖率目标"）：

```bash
npx vitest run --coverage packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src
```

端到端测试（先构建，再在两个 Chromium 视口上运行）：

```bash
npm run build && npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop
```

Step 2 完成时，第一条命令必须已经可以运行（冒烟测试通过），之后的测试步骤都用它。

## 测试数量（标准策略）

| 组件 | 测试数（约） |
|---|---|
| 日历日工具 | 12 |
| 契约类型和结构 | 10 |
| 计算规则（含黄金测试 G1 至 G19、规模对照、确定性） | 30 |
| 存储层 | 20 |
| 中英文 | 6 |
| 共用界面组件 | 12 |
| 网页应用组件 | 25 |
| 端到端 | 8 |

每个组件都覆盖正常流程和至少两个错误或边界情况。

## 覆盖率目标

- 全项目代码行覆盖率不低于 80%（Testing Contract 和团队实践），由 Build and Test 在完整测试套件上检查，CI 中低于 80% 即失败。不能为了让某一步通过而降低这个阈值。
- 本单元是第一个单元，本单元的测试就是当前的全部测试，所以上面第二条命令的结果也就是全项目的结果；如果它只因为覆盖率阈值退出非零、而全部测试都通过，记录为覆盖率差距，不算测试失败。
- 计算层（`packages/domain/src`）目标更高：行覆盖率不低于 95%，因为它决定结果是否正确。

## 模拟和替身

- 计算层是纯函数，不需要任何模拟。
- 存储层用 fake-indexeddb，不模拟 Dexie 本身；模拟写入失败时，在测试中让第二个表的写入抛错，检查事务整体回滚。
- 组件测试中用真实的存储实现（配合 fake-indexeddb）或手写的内存仓储（实现同一接口），不模拟 React Router 以外的内部模块。
- "今天"作为参数注入；测试中固定为写死的日期，不读系统时间。
- `navigator.storage.persist` 在组件测试中用替身返回 `true` 或 `false`。

## 测试数据

- 只用虚构人物（例如 "Test Mom"、"测试爸爸"），日期全部写死。
- 黄金测试的输入和期望值放在 `packages/domain/test/golden/` 的测试文件中，与功能设计第 10 节的 G1 至 G19 一一对应。
- 规模数据由 `packages/test-fixtures` 的确定性生成函数产生（固定种子），不提交生成后的大文件。
