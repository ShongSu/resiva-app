# 构建说明（Build Instructions）

范围：Resiva MVP 全部八个单元（u1-walking-skeleton 至 u8-release）装配后的整个仓库。本文是 Build and Test 阶段使用的构建步骤，已在本机按原样执行（结果见 `test-results.md`）。

## 1. 依赖安装

| 项 | 内容 |
|---|---|
| Node.js | 22.x，以仓库根目录 `.nvmrc` 为准（本次运行 v22.24.0） |
| npm | 10.x（本次运行 10.9.9） |
| 安装命令 | `npm ci`（按 `package-lock.json` 精确安装；本次运行沿用已安装的 `node_modules`，没有重新安装） |
| 工作区 | npm workspaces：`apps/web`、`packages/domain`、`packages/persistence`、`packages/i18n`、`packages/ui`、`packages/test-fixtures` |
| 浏览器 | Playwright 的 Chromium（`npx playwright install chromium`，本机已装）。Firefox 和 WebKit 不在本机运行，由每周跨浏览器工作流（`.github/workflows/cross-browser.yml`）负责 |

## 2. 环境设置

- 不需要环境变量、配置文件里的密钥或本地服务；应用没有后端、账号和网络 API。
- 端到端测试由 `apps/web/playwright.config.ts` 在生产构建产物上启动 `vite preview`（端口 4173），所以运行端到端测试前必须先构建。
- 代码托管、提交、推送和 CI 只使用项目指定的个人 GitHub 账号，不使用 `gh` 命令行（`project.md` Mandated 和 Forbidden）。本阶段不提交、不推送。

## 3. 构建命令

| 目的 | 命令 | 输出 |
|---|---|---|
| 生产构建（编译、打包、生成 Service Worker 和清单） | `npm run build` | `apps/web/dist`（含 `sw.js`、`workbox-*.js`、`.vite/manifest.json`） |
| 类型检查 | `npm run typecheck`（六个工作区加 `scripts/tsconfig.json`） | 无输出即通过 |
| 格式检查 | `npm run format:check` | Prettier |
| 静态检查 | `npm run lint` | ESLint（含模块边界规则） |
| 完整验证（产品负责人批准的验证命令） | `npm run verify` | 依次运行上面三项、覆盖率测试、`audit:check`、`licenses:check`、构建、`check:dist`、Chromium 端到端 |

## 4. 构建验证步骤

1. `npm run build` 退出码为 0；输出里有 `✓ built`、`PWA v2.0.0 mode generateSW`、`files generated dist/sw.js`。
2. `npm run check:dist` 通过：CSP meta 是 `<head>` 的第一个子元素；预缓存文件都在本站；首屏 JS gzip 不超过 300 kB（本次 249,551 字节，上限 307,200）；无 `.map` 文件；无测试数据；清单图标齐全并在预缓存里。
3. `npm run licenses:check` 通过：生产依赖的许可证都在允许清单内（本次 43 个）。
4. `npm run audit:check` 通过：生产依赖没有未例外的高危或严重漏洞（本次 0 个）。
5. 两次构建比较（发布前手动）：`node scripts/compare-builds.mjs`；`docs/release/build.md` 记录 2026-12-26 在提交 `6d2a8278a58307ecf02862d169b0966d442951be` 上的结果为"相同"。本阶段没有重跑这一项。

本项目不是基础设施即代码，没有 `terraform`、`cdk` 或 `cfn-lint` 一类的静态检查。

## 5. 常见构建问题

| 现象 | 原因和处理 |
|---|---|
| Vite 提示"Some chunks are larger than 500 kB" | 已知并接受：主块约 815 kB（gzip 约 251 kB），低于 NFR6.34 的 300 kB gzip 硬性预算；`check:dist` 才是判定 |
| `check:dist` 报"没有构建产物" | 先运行 `npm run build` |
| Playwright 报端口 4173 被占用或页面打不开 | 结束占用端口的旧 `vite preview` 进程；端到端测试用的是 `apps/web/dist`，改了源码要重新构建 |
| Playwright 报找不到浏览器 | 运行 `npx playwright install chromium` |
| Node 版本不是 22.x | 用 `nvm use`（读取 `.nvmrc`）；`package.json` 的 `engines` 要求 22.x |
| 覆盖率命令因阈值退出非零 | 阈值在 `vitest.config.ts`：全项目行覆盖率 80%，`packages/domain/src/**` 95%；不得调低，补测试 |
| 单元测试偶发失败 | 已知偶发的两条：U4 `OverviewPage.test.tsx` "follows today by default"、U4 `SettingsAnalysis.test.tsx` "sets the margin and the reminder range without a pointer"；只重跑失败的那个文件一次，不改测试（本次两条都没有失败） |

## Sources

- `.kiro/aidlc-common/stages/construction/build-and-test.md`（Step 2）
- `package.json`、`vitest.config.ts`、`.nvmrc`、`apps/web/playwright.config.ts`
- `docs/release/build.md`
- 各单元的 `construction/<unit>/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/memory/project.md`（Mandated、Forbidden）
- 本次运行的构建输出（`npm run build`、`npm run check:dist`、`npm run licenses:check`、`npm run verify`）

## Assumptions & Open Questions

None.
