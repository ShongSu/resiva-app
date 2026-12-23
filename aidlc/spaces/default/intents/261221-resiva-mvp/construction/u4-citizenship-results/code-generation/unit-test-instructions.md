# U4 u4-citizenship-results — 单元测试说明

## 测试框架和配置
沿用 U1 至 U3：Vitest（根目录 `vitest.config.ts`）、jsdom、React Testing Library、fake-indexeddb、Playwright（`apps/web/playwright.config.ts`，在 `vite preview` 端口 4173 上运行）、axe。Node.js 22，先在根目录运行 `npm ci`。测试配置不改（`packages/domain/src/**` 的 95% 门槛 U3 已配置）；唯一的仓库配置改动是 Step 2 写明的 `eslint.config.js` 和 `apps/web/package.json`（加工作区开发依赖）。

## 运行本单元的测试
以下命令都在工作区根目录执行。
单元、存储、文案和组件测试（只运行 U4 的测试文件）：
```bash
npx vitest run packages/domain/test packages/persistence/test/settings-u4.test.ts packages/i18n/test/i18n.test.ts packages/test-fixtures apps/web/src/features/overview apps/web/src/features/settings apps/web/src/app apps/web/src/lib
```
覆盖率门槛检查（单独一条命令，在完整测试套件上运行）：
```bash
npx vitest run --coverage
```
端到端测试（先构建，再只运行 U4 的端到端文件，两个 Chromium 视口）：
```bash
npm run build && npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop apps/web/e2e/overview.spec.ts
```
Step 1 时第一条命令里的 U4 新文件还不存在，先运行 U1 至 U3 的完整命令 `npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src` 确认起点；之后每写完一层测试，就用第一条命令运行。

## 测试数量（标准策略）
| 组件 | 测试数（约） |
|---|---|
| 规则、黄金、判断顺序、确定性、链接白名单、契约名字 | 60 |
| 测试数据夹具 | 6 |
| 存储层（设置读出和写入、批量证件读取） | 16 |
| 中英文和用词检查 | 12 |
| 计算提供者、`useToday`、`parseCalculationDate`、ESLint 自检 | 20 |
| 网页应用组件（卡片、面板、总览、设置、证件） | 45 |
| 端到端 | 4 |
每个组件都覆盖正常流程和至少两个错误或边界情况。

## 覆盖率目标
- 全项目代码行覆盖率不低于 80%；`packages/domain/src` 行覆盖率不低于 95%，由 `vitest.config.ts` 的门槛在 `npx vitest run --coverage` 里直接检查。不能为了让某一步通过而降低阈值。

## 模拟和替身
- 规则是纯函数，不需要模拟；快照直接用夹具构造，日期写死。
- 存储层用 fake-indexeddb；坏设置行直接写入 `db.settings` 后再读出；批量读取次数用 `vi.spyOn(db.documents, 'where')` 计数，只调用 `listDocumentsForProfiles`（不经过 `getPersonSnapshot`）。
- "今天"作为参数注入（`AppContext` 的 `today`、仓储的 `today()`），测试里固定并在跨日测试中改变返回值；`useToday` 的轮询测试单独用 `renderHook` 加 `vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })`，组件级测试不假装计时器，改用 `window` 的 `focus` 事件触发检查。
- 展开 `details`：先把元素的 `open` 设为 `true`，再触发 `toggle` 事件。
- 控制台输出测试用 `vi.spyOn(console, 'error')` 收集输出。
- ESLint 自检用 Node API 的 `ESLint.lintText`，对 `apps/web/src/` 路径下一段故意违规的代码（直接 `new Date()`、导入 `evaluatePrResidency`、使用 `dangerouslySetInnerHTML`）运行。

## 测试数据
- 只用虚构人物（例如 "Test Mom"、"Test Dad"、"测试我"），日期全部写死。
- 规模数据用 `packages/test-fixtures` 的 `buildFamily(20)`；黄金场景用小夹具手算。
