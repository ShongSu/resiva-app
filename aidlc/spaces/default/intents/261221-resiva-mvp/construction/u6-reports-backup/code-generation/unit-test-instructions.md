# U6 u6-reports-backup — 单元测试说明

## 测试框架和配置
沿用 U1 至 U5、U7：Vitest（根目录 `vitest.config.ts`）、jsdom、React Testing Library、fake-indexeddb、Playwright（`apps/web/playwright.config.ts`，在 `vite preview` 端口 4173 上运行）、axe。Node.js 22，先在根目录运行 `npm ci`。测试配置和仓库配置都不改（`eslint.config.js`、`scripts/check-dist.mjs`、`vitest.config.ts` 照旧，`packages/domain/src/**` 的 95% 门槛已配置）。超过默认 5 秒的规模测试在各自的 `it` 上写明超时（`{ timeout: 30_000 }`），不改全局配置。

## 运行本单元的测试
以下命令都在工作区根目录执行。

起点（Step 1，U6 的新文件还不存在时）：
```bash
npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src
```

单元、存储、文案和组件测试（只运行 U6 的测试文件，以及被 U6 改动的 U7 导入测试）：
```bash
npx vitest run packages/domain/test/backup-u6.test.ts packages/domain/test/import packages/domain/test/fixtures-u6.test.ts packages/persistence/test/backup-check.test.ts packages/persistence/test/backup-u6.test.ts packages/persistence/test/backup-roundtrip.test.ts packages/persistence/test/import-u7.test.ts packages/persistence/test/migrations.test.ts packages/i18n/test/i18n.test.ts apps/web/src/features/reports apps/web/src/features/backup apps/web/src/features/privacy apps/web/src/features/overview apps/web/src/app apps/web/src/lib/eslintGuards.test.ts
```

覆盖率门槛检查（单独一条命令，在完整测试套件上运行）：
```bash
npx vitest run --coverage
```

端到端测试（先构建，再只运行 U6 的端到端文件，两个 Chromium 视口）：
```bash
npm run build && npx playwright test --config apps/web/playwright.config.ts --project=chromium-mobile --project=chromium-desktop apps/web/e2e/backup-reports.spec.ts
```

每写完一层测试，就用"单元、存储、文案和组件测试"那条命令运行；文件还没写到的层，Vitest 会因找不到文件报错，那一层先只运行已经存在的文件。

## 测试数量（标准策略）
| 组件 | 测试数（约） |
|---|---|
| CSV 写出、往返和 U7 调整 | 20 |
| 提醒判定、报告事实、备份结构 | 25 |
| 测试数据夹具 | 4 |
| 备份检查和迁移 | 18 |
| 导出、恢复、恢复点、重置、带恢复点的导入、版本 4 升级 | 30 |
| 往返契约 | 4 |
| 中英文和用词检查 | 8 |
| 备份、隐私、横幅组件 | 30 |
| 应用刷新、计算入口、ESLint 守卫 | 10 |
| 报告页组件 | 20 |
| 端到端 | 5 |

每个组件都覆盖正常流程和至少两个错误或边界情况。

## 覆盖率目标
- 全项目代码行覆盖率不低于 80%；`packages/domain/src` 行覆盖率不低于 95%。两者都由 `vitest.config.ts` 的门槛在 `npx vitest run --coverage` 里，对完整测试套件检查，Build and Test 也在完整套件上检查。只运行 U6 文件的命令不判断这两个门槛。不能为了让某一步通过而降低阈值。

## 模拟和替身
- 计算层是纯函数，不需要模拟；"今天"写死（规格的共同前提：今天 2026-06-01）。
- 存储层用 fake-indexeddb：
  - 注入失败：包装 `restorePoints.add`、某张数据表的 `clear` 或 `bulkAdd`，让它抛错。
  - 调用次数：用注入的包装统计 `clear`、`bulkAdd`、`add`、`put`、`bulkDelete`。
  - 损坏行：直接用 Dexie 写入不能通过结构校验的行。
  - 50 MB 上限：通过注入参数缩小上限来测，不生成真的 50 MB 文件。
  - 版本 4 升级失败：用一个 `upgrade` 抛错的迁移列表打开数据库。
  - 回滚实测：用版本 3 的定义打开已升级到 4 的库，记录实际行为。
  - 通知：订阅 `DataChangeBus` 收集。
- 耗时只用固定上限：
  - Node 里的检查和 CSV 各 3 秒（覆盖率插桩下也是同一个值）；
  - fake-indexeddb 上导出 10 秒、恢复 15 秒、带恢复点的导入 10 秒。
- jsdom 里的文件用 `new File([bytes], 'backup.json')` 构造；非 UTF-8 用一段非法字节。
- 下载：`URL.createObjectURL` 和 `revokeObjectURL` 用 `vi.fn()` 替身。
- 打印：`window.print` 用 `vi.fn()` 替身。
- 分段检查的让出和取消用 `vi.useFakeTimers({ toFake: ['setTimeout'] })` 控制。
- 控制台输出测试用 `vi.spyOn(console, 'error')` 收集。
- 端到端的打印只在 Chromium 上运行：数 `page.pdf()` 字节里 `/Type /Page` 出现的次数（不算 `/Pages`）；`page.emulateMedia({ media: 'print' })` 后检查元素的计算样式。

## 测试数据
- 只用虚构人物（例如 "Test Mom"、"Test Dad"、"测试我"），日期全部写死。
- 备份夹具（规格 T2 的家庭、版本 2 和 3 的手写备份、规模夹具、损坏行生成函数）放在 `packages/test-fixtures`。
- 端到端用的备份和 CSV 放在 `apps/web/e2e/data/`，其中的昵称、日期和备注加入 `apps/web/e2e/fixtures.ts` 的 `SENSITIVE_VALUES`。
