# U2 u2-household-profiles — 单元测试说明

## 测试框架和配置

沿用 U1：Vitest（根目录 `vitest.config.ts`）、jsdom、React Testing Library、fake-indexeddb、Playwright（`apps/web/playwright.config.ts`，在 `vite preview` 端口 4173 上运行）、axe。Node.js 22，先在根目录运行 `npm ci`。不改测试配置。

## 运行本单元的测试

以下命令都在工作区根目录执行。

单元、存储、文案和组件测试（只运行 U2 的测试文件）：

```bash
npx vitest run packages/domain/test/intervals.test.ts packages/domain/test/contracts-u2.test.ts packages/persistence/test/householdFacts-u2.test.ts packages/persistence/test/migrations.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/family apps/web/src/lib/today.test.ts apps/web/src/app/CalculationProvider.test.tsx
```

覆盖率门槛检查（单独一条命令，在完整测试套件上运行）：

```bash
npx vitest run --coverage
```

端到端测试（先构建，再只运行 U2 的端到端文件，两个 Chromium 视口）：

```bash
npm run build && npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop apps/web/e2e/household.spec.ts
```

Step 1 时第一条命令里的文件还不存在，先运行 U1 的完整命令 `npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src` 确认起点；之后每写完一层测试，就用第一条命令运行。

## 测试数量（标准策略）

| 组件 | 测试数（约） |
|---|---|
| 区间规则和契约结构 | 20 |
| 存储层（含删除事务、归档检查） | 20 |
| 数据格式升级 | 4 |
| 中英文 | 6 |
| 网页应用组件 | 22 |
| U1 测试缺口（today、CalculationProvider） | 5 |
| 端到端 | 3 |

每个组件都覆盖正常流程和至少两个错误或边界情况。

## 覆盖率目标

- 全项目代码行覆盖率不低于 80%（Testing Contract、团队实践），由 Build and Test 在完整测试套件上检查；上面的第二条命令就是完整套件。不能为了让某一步通过而降低阈值。
- 计算层 `packages/domain/src` 行覆盖率保持不低于 95%。

## 模拟和替身

- 计算层是纯函数，不需要模拟。
- 存储层用 fake-indexeddb；模拟删除中途失败时，在删除 `tripParticipations` 后让下一步抛错，检查八张表都不变、没有通知。
- 数据格式升级测试用两个 Dexie 实例（只登记版本 1 的和登记到版本 2 的）操作同一个 fake-indexeddb 数据库名。
- "今天"作为参数注入（仓储构造函数和 `apps/web` 的 `today()`），测试中固定为写死日期；`today.test.ts` 用 Vitest 假时钟。
- 控制台输出测试用 `vi.spyOn(console, 'error')` 收集输出。

## 测试数据

- 只用虚构人物（例如 "Test Mom"、"Test Dad"、"测试我"），日期全部写死。
- 共享出行的测试数据直接写入存储（共享出行的界面在 U3）。
