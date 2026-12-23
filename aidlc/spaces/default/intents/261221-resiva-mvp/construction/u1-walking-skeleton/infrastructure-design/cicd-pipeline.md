# U1 u1-walking-skeleton — CI/CD 流水线（CI/CD Pipeline）

依据：团队实践（Way of Working、Testing Posture、Deployment）、`aidlc/spaces/default/memory/project.md`（Mandated、Forbidden）、`construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`、`construction/u1-walking-skeleton/nfr-design/security-design.md`（第 1、5 节）、`performance-design.md`（第 7 节）、本阶段 Q1、Q2。

## 1. 前提

- 仓库：个人账号的 `Shongsu/resiva-app`，先设为私有。仓库需要产品负责人先在 GitHub 网页上创建（交付计划 D1）；在此之前只在本地提交和运行检查。
- 推送：直接推送到 `main`，推送后运行 CI；CI 失败时先修复，再继续加功能（团队实践 Way of Working）。
- 身份：本地 git 用 Shongsu <chinhouu1992@gmail.com> 和 `~/.ssh/id_ed25519_personal`；不使用公司账号，不使用 `gh` 命令行（project.md）。
- 部署：暂不配置任何部署流水线（团队实践 Deployment）。本文只有 CI。

## 2. 工作流一：推送检查（`.github/workflows/ci.yml`）

触发：推送到 `main`，以及手动触发（`workflow_dispatch`）。权限：`contents: read`。并发：同一分支的运行排队执行（`cancel-in-progress: false`），每次推送都完整验证。超时：`timeout-minutes: 20`。

### 2.1 检查范围

- Prettier、ESLint 和 TypeScript 只检查应用代码：`apps/`、`packages/`、根目录配置文件。`.prettierignore` 和 ESLint 的 `ignores` 排除 `.kiro/`、`aidlc/`、`docs/`、`dist/`、`coverage/`、`playwright-report/`、`node_modules/`。AI-DLC 框架文件不属于应用代码，不参与检查。
- 覆盖率：Vitest 的 `coverage.include` 明确列出 `packages/*/src/**` 和 `apps/web/src/**`，没有测试的文件也计入分母，避免虚高。排除项只有：类型声明（`*.d.ts`）、测试文件本身、`packages/test-fixtures`、`apps/web/src/main.tsx`（入口挂载）和 `packages/i18n` 的 JSON 文案。行覆盖率按全部包合并计算，阈值 80%。界面代码用 React Testing Library 组件测试覆盖，端到端测试不计入覆盖率。

按顺序执行，任一步失败即停止并标记失败：

| # | 步骤 | 命令或内容 | 失败条件 | 对应要求 |
|---|---|---|---|---|
| 1 | 取代码 | `actions/checkout`（固定版本） | — | — |
| 2 | 安装 Node | `actions/setup-node`，读 `.nvmrc`（Node 22），开启 npm 缓存 | — | NFR10 |
| 3 | 安装依赖 | `npm ci` | lockfile 与 package.json 不一致 | NFR2.4 |
| 4 | 格式检查 | `npm run format:check`（Prettier） | 有未格式化的文件 | 团队实践 Code Style |
| 5 | 代码检查 | `npm run lint`（ESLint，含边界规则和禁用规则） | 任何错误 | NFR10.1、NFR2.2、NFR12.1、NFR13.1 |
| 6 | 类型检查 | `npm run typecheck`（全部包 `tsc --noEmit`，严格模式） | 任何类型错误 | NFR10 |
| 7 | 单元、规则和组件测试 | `npm run test:coverage`（Vitest，含黄金测试 G1 至 G19） | 任何测试失败，或行覆盖率低于 80% | NFR14.1 |
| 8 | 漏洞检查 | `npm audit --audit-level=high --omit=dev`；另跑一次包含开发依赖的 `npm audit --audit-level=high`，设 `continue-on-error: true`，只提示 | 生产依赖有高危或严重漏洞（例外按 security-design 5 处理） | NFR2.5 |
| 9 | 构建 | `npm run build`（生产 CSP） | 构建失败 | NFR2.1 |
| 9a | 构建产物检查 | `npm run check:dist`：一个小脚本检查 `dist/index.html` 的第一个 `<head>` 子元素是生产 CSP 标签、Service Worker 预缓存清单包含全部 js、css、html、字体和图标文件 | 缺少 CSP 或有文件不在预缓存里 | NFR2.1、NFR6.2、FR20.2 |
| 10 | 端到端测试 | `npx playwright install --with-deps chromium`，然后 `npm run test:e2e -- --project=chromium-mobile --project=chromium-desktop`。Playwright 配置在 `apps/web`，`test:e2e` 脚本直接调用 `playwright test` 并把参数原样传过去；`webServer` 运行 `vite preview`（使用第 9 步的构建产物，不重新构建），`reuseExistingServer: false` | 任何测试失败、CSP 违规、外部请求、axe 严重问题 | NFR1.1、NFR2.1、NFR4.1、NFR5.1、FR20.2 |
| 11 | 测试报告 | 端到端失败时上传 `playwright-report`，保留 7 天 | — | monitoring-design |

Playwright 项目：`chromium-mobile`（视口 360×740）、`chromium-desktop`（1280×800）；工作流二另有 `firefox-desktop` 和 `webkit-mobile`。端到端用例至少包括：引导到 PR 结果的完整流程、断网刷新后数据仍在（FR20.2）、CSP 和外部请求检查、axe 扫描。应用更新的端到端场景（先装旧版本、再发布新版本）放到 U8 一起做；更新模式在代码生成计划中定（NFR 设计审阅 R-01）。

不上传应用构建产物 `dist`（Q2）。

## 3. 工作流二：每周跨浏览器检查（`.github/workflows/cross-browser.yml`）

触发：每周一次定时（`schedule`，UTC 周一 06:00），以及手动触发（Q1）。

步骤 1 至 3 和 9 同工作流一，然后 `npx playwright install --with-deps`（三种引擎），运行全部四个 Playwright 项目（NFR9.1）。`timeout-minutes: 30`。失败时同样上传测试报告。

## 4. 本地验证

`package.json` 根目录提供一个 `verify` 脚本，依次执行上面第 4 至 10 步（端到端测试只跑 Chromium），让本地检查和 CI 一致。是否用它作为每个单元的验证命令，在第一个检查点由产品负责人决定（交付计划 Q8）。

## 5. 依赖更新和仓库设置

- 产品负责人在 GitHub 网页上（不用 `gh`）打开：依赖关系图（Dependency graph）、Dependabot 安全提醒（Dependabot alerts）；Actions 的工作流令牌默认权限设为只读。
- Dependabot 只开安全提醒；不开安全更新的自动 pull request（团队实践不用 pull request）。
- 收到提醒后，在本地更新依赖、运行 `verify`，通过后推送。

## 6. 回滚

- 没有线上部署，所以没有部署回滚。
- 代码回滚：在本地 `git revert` 出问题的提交，推送后 CI 重新验证。不使用强制推送。
- 数据：应用更新不会删除用户的本地数据；升级失败时回滚到原数据（performance-design 6）。

## 7. 密钥

CI 不需要任何密钥；只使用 GitHub 自动提供、权限为只读的 `GITHUB_TOKEN`（security-design 7a）。

## Sources

- `inception/practices-discovery/team-practices.md`
- `aidlc/spaces/default/memory/project.md`
- `construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`
- `construction/u1-walking-skeleton/nfr-design/security-design.md`、`performance-design.md`
- `inception/delivery-planning/external-dependency-map.md`（D1）
- [Q1] 推送只跑 Chromium，每周跑三种引擎；[Q2] 不保存构建产物

## Assumptions & Open Questions

None.
