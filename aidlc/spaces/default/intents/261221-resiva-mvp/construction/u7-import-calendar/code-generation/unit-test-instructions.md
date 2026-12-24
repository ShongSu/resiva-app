# U7 u7-import-calendar — 单元测试说明

## 测试框架和配置
沿用 U1 至 U5：Vitest（根目录 `vitest.config.ts`）、jsdom、React Testing Library、fake-indexeddb、Playwright（`apps/web/playwright.config.ts`，在 `vite preview` 端口 4173 上运行）、axe。Node.js 22，先在根目录运行 `npm ci`。测试配置和仓库配置都不改（`eslint.config.js`、`scripts/check-dist.mjs`、`vitest.config.ts` 照旧，`packages/domain/src/**` 的 95% 门槛已配置）。

## 运行本单元的测试
以下命令都在工作区根目录执行。

起点（Step 1，U7 的新文件还不存在时）：
```bash
npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src
```

单元、存储、文案和组件测试（只运行 U7 的测试文件）：
```bash
npx vitest run packages/domain/test/import packages/domain/test/calendar-u7.test.ts packages/domain/test/fixtures-u7.test.ts packages/persistence/test/import-u7.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/import apps/web/src/features/calendar
```

覆盖率门槛检查（单独一条命令，在完整测试套件上运行）：
```bash
npx vitest run --coverage
```

端到端测试（先构建，再只运行 U7 的端到端文件，两个 Chromium 视口）：
```bash
npm run build && npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop apps/web/e2e/import-calendar.spec.ts
```

每写完一层测试，就用"单元、存储、文案和组件测试"那条命令运行；文件还没写到的层，Vitest 会因找不到文件报错，那一层先只运行已经存在的文件。

## 测试数量（标准策略）
| 组件 | 测试数（约） |
|---|---|
| CSV 解析器 | 20 |
| 重叠索引和参考实现对照 | 12 |
| 导入检查、模板和规格场景 | 22 |
| 日历计算和与 PR 规则的一致性、规模 | 16 |
| 测试数据夹具 | 3 |
| 存储层（`importTrips`、回滚、`STALE`、标记、调用次数、规模、重构不变） | 20 |
| 中英文和用词检查 | 8 |
| 导入对话框组件 | 22 |
| 日历组件 | 18 |
| 端到端 | 4 |

每个组件都覆盖正常流程和至少两个错误或边界情况。

## 覆盖率目标
- 全项目代码行覆盖率不低于 80%；`packages/domain/src` 行覆盖率不低于 95%。两者都由 `vitest.config.ts` 的门槛在 `npx vitest run --coverage` 里，对完整测试套件检查，Build and Test 也在完整套件上检查。只运行 U7 文件的命令不判断这两个门槛。不能为了让某一步通过而降低阈值。

## 模拟和替身
- 解析、检查、日历计算是纯函数，不需要模拟；快照、已有出行和计划直接用夹具构造，"今天"和 `knownThrough` 写死（规格的共同前提：今天 2026-06-01，`knownThrough` 2026-05-31）。
- 随机数据用手写的固定种子伪随机函数（mulberry32），不用 `Math.random`（domain 的 lint 规则禁止）；失败时打印种子和那一组输入。
- 解析器的字符步数计数器通过只在测试里导入的钩子读取，不进入公开接口；线性和提前停止都断言步数，不断言耗时。
- 耗时只用固定上限：Node 里解析加检查 3 秒，fake-indexeddb 写入 5 秒（与 U4、U5 的做法相同，只拦复杂度退化）。
- 存储层用 fake-indexeddb：
  - 写入失败通过包装 `db.trips.bulkAdd` 在第 3 组对应的调用时抛错模拟（一次 `bulkAdd` 写全部，所以按"第 3 条记录"判断后抛错）。
  - `STALE`：预览后用存储接口归档一个人，或新建一条重叠出行，再调用 `importTrips`。
  - 标记碰撞：注入返回固定值的 `markerFactory`，并预先写入带同一标记的参与记录。
  - 调用次数：用注入的包装统计 `loadPlanContext`、`bulkAdd`、`add`、`put`。
  - 通知用订阅 `DataChangeBus` 收集。
- jsdom 里的文件：用 `new File([bytes], 'trips.csv')` 构造；非 UTF-8 用一段非法字节。jsdom 缺 `File.arrayBuffer` 时在测试准备文件里补一个只读取 `Blob` 的替身。
- 下载模板：`URL.createObjectURL` 和 `revokeObjectURL` 用 `vi.fn()` 替身，断言各调用一次。
- 分段检查的让出和取消用 `vi.useFakeTimers({ toFake: ['setTimeout'] })` 控制。
- 控制台输出测试用 `vi.spyOn(console, 'error')` 收集输出。

## 测试数据
- 只用虚构人物（例如 "Test Mom"、"Test Dad"、"测试我"），日期全部写死。
- CSV 用 `packages/test-fixtures` 的 `buildImportCsv(rows)` 生成；规格 T2 的十行文件和规模文件（20 人每人 1,000 次出行，加 5,000 行）也在那里。
- 端到端用的 CSV 放在 `apps/web/e2e/data/`，其中的昵称、日期、备注加入 `apps/web/e2e/fixtures.ts` 的 `SENSITIVE_VALUES`。
