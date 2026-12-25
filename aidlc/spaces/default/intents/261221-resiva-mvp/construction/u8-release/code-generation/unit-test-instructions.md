# U8 u8-release — 单元测试说明

## 测试框架和配置

- Vitest 5（根 `vitest.config.ts`，按包分项目）。U8 新增项目 `scripts`：node 环境，`include: ['scripts/test/**/*.test.ts']`。
- React Testing Library 和 jsdom（`web` 项目，`apps/web/src/test/setup.ts`）。
- Playwright（`apps/web/playwright.config.ts`，`testDir: './e2e'`，在 `npm run build` 的产物上运行）。
- 性能和回滚脚本用单独的 `apps/web/perf/perf.config.ts`，不属于单元测试，也不进 CI。
- 测试只用虚构人物；日期在测试里写死，不读系统当天日期。

## 起点命令（Step 1，在任何改动之前运行）

在仓库根目录运行，确认现有测试全部通过：

```bash
npx vitest run --project domain --project persistence --project i18n --project ui --project web
```

## 本单元的测试命令

每条命令都在仓库根目录按原样运行，只跑 U8 的测试文件。

计算层（规则状态与清单一致）：

```bash
npx vitest run packages/domain/test/rules-verification.test.ts
```

文案（免责整句和词表）：

```bash
npx vitest run packages/i18n/test/wording-release.test.ts
```

测试数据（夹具虚构名字）：

```bash
npx vitest run packages/domain/test/fixtureSentinels.test.ts
```

（`packages/test-fixtures` 没有自己的 Vitest 项目，这条测试放在 `domain` 项目里，导入夹具检查。）

脚本（SPDX、许可证、构建检查函数、敏感模式和发布文档、目录比较）：

```bash
npx vitest run --project scripts
```

网页应用（官方链接、设置三节、免责句位置、文案完整性、性能标记、ESLint 守卫）：

```bash
npx vitest run apps/web/src/components/OfficialLink.test.tsx apps/web/src/features/settings apps/web/src/app/i18nCompleteness.test.tsx apps/web/src/lib/perfMarks.test.ts apps/web/src/lib/eslintGuards.test.ts
```

端到端（先构建并检查产物，再跑 U8 的两个文件，Chromium 两种视口）：

```bash
npm run build
```

```bash
npm run check:dist
```

```bash
npx playwright test --config apps/web/playwright.config.ts apps/web/e2e/release-a11y.spec.ts apps/web/e2e/install-offline.spec.ts --project=chromium-mobile --project=chromium-desktop
```

许可证列表与锁文件一致：

```bash
npm run licenses:check
```

## 覆盖率目标

- 全项目行覆盖率不低于 80%，`packages/domain/src` 不低于 95%（Testing Contract）。这是全项目的阈值，由 Build and Test 在完整测试集上检查；只跑上面某一条命令时不判定它。
- 上面的命令不加 `--coverage`，所以不会因为全项目阈值而失败。
- `scripts/` 不在 `coverage.include` 里，不计入覆盖率；它由自己的单元测试保证。

## 模拟和替身

- `beforeinstallprompt`：在测试里构造一个带 `prompt` 和 `userChoice` 的事件对象并派发到 `window`；`appinstalled` 直接派发。
- 浏览器判断：用 `Object.defineProperty(navigator, 'userAgent', …)` 和替换 `window.matchMedia` 模拟 iOS Safari、Firefox 电脑版、Chromium 和已安装（`display-mode: standalone`）。
- `performance.mark`：在测试里删掉或替换，断言没有时不报错。
- Worker：`PlannerProvider` 已支持注入 `createWorker`；让它抛错来走主线程退回路径。
- 规则核实清单：测试读仓库里的 `docs/rules/rules-verification.md`；失败条件用内存里的假表格测试，不改仓库文件。
- 许可证：用小的假 `package-lock.json` 对象，不读真实锁文件（只有 `licenses:check` 读真实锁文件）。
- 构建检查函数：输入是假的文件列表和内容（包括手写的最小 PNG 字节），不依赖真实 `dist`。

## 测试数据

- 复用 `packages/test-fixtures` 的家庭和规模夹具；新增 `fixtureSentinels.mjs` 列出的虚构名字必须在夹具里出现。
- 端到端沿用 `apps/web/e2e/fixtures.ts`。
- 性能实测的备份 JSON 由 `apps/web/perf/fixtures.ts` 在运行时生成到 `.tmp/perf/`，不提交。
