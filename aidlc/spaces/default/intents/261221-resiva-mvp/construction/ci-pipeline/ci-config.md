# CI Pipeline — CI 配置

依据：`ci-pipeline-questions.md`（Q1 至 Q4 都选 A）；`construction/build-and-test/build-and-test-summary.md`、`construction/build-and-test/test-results.md`（Build and Test 记录的命令）；各单元 `code-generation/code-summary.md`（U1 建立 `ci.yml` 和 `cross-browser.yml`，U8 新增许可证检查步骤）；`aidlc/spaces/default/memory/team.md`（直接推送到 `main`、只用个人账号 Shongsu、托管未选定不配置部署、零预算）。

## 决定

| 项 | 决定 | 来源 |
|---|---|---|
| CI 工具 | GitHub Actions，仓库 `ShongSu/resiva-app` | [Q1] |
| 触发 | `ci.yml`：推送到 `main` 和手动触发；`cross-browser.yml`：每周一 UTC 06:00 和手动触发 | [Q2]、`team.md` |
| 分支 | 主干开发，直接推送到 `main`，不用 pull request；CI 在推送之后运行，失败时下一件事就是修复 | [Q2]、`team.md` |
| 质量关口 | 现有 `ci.yml` 全部步骤；跨浏览器每周跑，失败阻塞发布，不阻塞推送（详见 `quality-gates.md`） | [Q3] |
| 构建产物 | 不保存 `dist/`；只在端到端失败时上传 Playwright 报告，保留 7 天 | [Q4] |
| 密钥 | 不需要任何密钥；只用 GitHub 自动提供的只读 `GITHUB_TOKEN`，`permissions: contents: read`，`persist-credentials: false` | 现有配置、U1 security-design |
| 部署 | 不配置；托管选定后另行设计 | `team.md` |

本阶段不修改两个工作流文件：现有配置已经覆盖 Build and Test 记录的全部命令（见下面的对照表）。

## 1. `.github/workflows/ci.yml`（每次推送）

`ubuntu-latest`，超时 20 分钟，`CI: 'true'`，Node 版本读 `.nvmrc`（22），开启 npm 缓存。

| 顺序 | 步骤 | 命令 | Build and Test 的对应命令 |
|---|---|---|---|
| 1 | 取代码 | `actions/checkout@v4.2.2`，`persist-credentials: false` | — |
| 2 | 安装 Node | `actions/setup-node@v4.4.0` | — |
| 3 | 安装依赖 | `npm ci` | `build-instructions.md` 的依赖安装 |
| 4 | 格式检查 | `npm run format:check` | `npm run verify` 第 1 步 |
| 5 | 代码检查 | `npm run lint` | `verify` 第 2 步 |
| 6 | 类型检查 | `npm run typecheck`（各工作区加 `scripts/`） | `verify` 第 3 步 |
| 7 | 测试和覆盖率 | `npm run test:coverage`（全项目 80%，`packages/domain/src` 95%） | `verify` 第 4 步；`test-results.md` 的完整套件覆盖率命令 |
| 8 | 生产依赖漏洞 | `npm run audit:check` | `verify` 第 5 步 |
| 9 | 许可证检查 | `npm run licenses:check` | `verify` 第 6 步 |
| 10 | 全部依赖漏洞（只提示） | `npm audit --audit-level=high`，`continue-on-error: true` | — |
| 11 | 生产构建 | `npm run build` | `verify` 第 7 步 |
| 12 | 构建产物检查 | `npm run check:dist`（CSP、预缓存、源码映射、测试数据、图标、首屏 gzip 300 kB） | `verify` 第 8 步 |
| 13 | 安装 Chromium | `npx playwright install --with-deps chromium` | — |
| 14 | 端到端 | `npm run test:e2e -- --project=chromium-mobile --project=chromium-desktop` | `verify` 第 9 步 |
| 15 | 失败时上传报告 | `actions/upload-artifact@v4.6.2`，`playwright-report/`，保留 7 天 | — |

## 2. `.github/workflows/cross-browser.yml`（每周）

`ubuntu-latest`，超时 30 分钟。`npm ci`、`npm run build`、`npx playwright install --with-deps`，然后 `npm run test:e2e` 跑全部四个 Playwright 项目（`chromium-mobile`、`chromium-desktop`、`firefox-desktop`、`webkit-mobile`），失败时上传报告保留 7 天。发布前在发布提交上手动触发一次（`docs/release/release-checklist.md`）。

## 3. 不在 CI 里的检查

这些是发布前在本机运行的命令（U8 的 `cicd-pipeline.md` 第 2 节），按 [Q3] 不放进 CI：

- `npm run perf`（性能实测，GitHub 的机器性能不稳定）
- `npm run rollback-check`（真实浏览器回滚核对，要检出旧提交）
- `node scripts/compare-builds.mjs`（两次干净构建比较）
- `node scripts/scan-repo.mjs`（公开仓库前扫描）

## 4. 已知的 CI 时间

本机 `npm run verify` 约 6 分钟（Build and Test 记录）；`ci.yml` 的 20 分钟超时留有余量。U5 随机对照测试已单独放宽到 30 秒（提交 `166f8ba`），避免覆盖率插桩下的超时。

## Sources

- `construction/ci-pipeline/ci-pipeline-questions.md`：Q1 至 Q4
- `construction/build-and-test/build-and-test-summary.md`、`test-results.md`、`build-instructions.md`
- 各单元 `code-generation/code-summary.md`（U1、U8）
- `construction/u8-release/infrastructure-design/cicd-pipeline.md`
- `.github/workflows/ci.yml`、`.github/workflows/cross-browser.yml`
- `aidlc/spaces/default/memory/team.md`

## Assumptions & Open Questions

None.
