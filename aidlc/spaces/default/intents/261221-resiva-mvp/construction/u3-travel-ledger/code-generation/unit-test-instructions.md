# U3 u3-travel-ledger — 单元测试说明

## 测试框架和配置
沿用 U1、U2：Vitest（根目录 `vitest.config.ts`）、jsdom、React Testing Library、fake-indexeddb、Playwright（`apps/web/playwright.config.ts`，在 `vite preview` 端口 4173 上运行）、axe。Node.js 22，先在根目录运行 `npm ci`。测试配置只改 Step 2 写明的一处：`vitest.config.ts` 为 `packages/domain/src/**` 增加 95% 的行覆盖门槛，全局 80% 不变。

## 运行本单元的测试
以下命令都在工作区根目录执行。
单元、存储、文案和组件测试（只运行 U3 的测试文件）：
```bash
npx vitest run packages/domain/test/trips-plan.test.ts packages/domain/test/countries.test.ts packages/persistence/test/trips-u3.test.ts packages/i18n/test/i18n.test.ts packages/ui/test apps/web/src/features/trips
```
覆盖率门槛检查（单独一条命令，在完整测试套件上运行）：
```bash
npx vitest run --coverage
```
端到端测试（先构建，再只运行 U3 的端到端文件，两个 Chromium 视口）：
```bash
npm run build && npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop apps/web/e2e/trips.spec.ts
```
Step 1 时第一条命令里的 U3 文件还不存在，先运行 U1、U2 的完整命令 `npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src` 确认起点；之后每写完一层测试，就用第一条命令运行。

## 测试数量（标准策略）
| 组件 | 测试数（约） |
|---|---|
| 出行计划规则、契约结构、国家代码清单 | 30 |
| 存储层（含回滚、`STALE`、批量取数计数、规模） | 35 |
| 中英文和国家名称 | 10 |
| `Dialog` 的 `dismissible` | 4 |
| 网页应用组件 | 35 |
| 端到端 | 3 |
每个组件都覆盖正常流程和至少两个错误或边界情况。

## 覆盖率目标
- 全项目代码行覆盖率不低于 80%；`packages/domain/src` 行覆盖率不低于 95%，由 `vitest.config.ts` 的门槛在 `npx vitest run --coverage` 里直接检查。不能为了让某一步通过而降低阈值。

## 模拟和替身
- 计算层是纯函数，不需要模拟；`planTripChange` 的 `context` 直接构造。
- 存储层用 fake-indexeddb；模拟保存中途失败时，让第二个人的写入抛错，检查两个人都没有记录、没有通知，并重新打开数据库连接核对。预览后改动出行用第二个数据库连接。
- 批量取数计数用 `vi.spyOn(db.trips, 'bulkGet')`、`vi.spyOn(db.tripParticipations, 'where')` 等对 Dexie 表方法计数，在 100 次和 1,000 次出行下比较。
- "今天"和"现在"都作为参数注入（仓储的 `today()` 和 `now()`），测试里固定为写死的值。
- 手机布局用 `vi.stubGlobal('matchMedia', ...)` 模拟，并触发 `change` 事件测试切换。
- 控制台输出测试用 `vi.spyOn(console, 'error')` 收集输出。

## 测试数据
- 只用虚构人物（例如 "Test Mom"、"Test Dad"、"测试我"），日期全部写死。
- 规模数据用 `packages/test-fixtures` 的确定性生成器：一个人 1,000 次出行；10 人共享出行；1,500 条参与记录。
