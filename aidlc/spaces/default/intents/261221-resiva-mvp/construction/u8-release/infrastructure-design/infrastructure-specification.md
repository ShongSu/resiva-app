# U8 u8-release — 基础设施规格（Infrastructure Specification）

依据：本单元 `nfr-design/security-design.md`（第 1 至 15 节）、`nfr-requirements/security-requirements.md`、`nfr-requirements/tech-stack-decisions.md`，`inception/domain-design/components.md`（应用外壳、本地存储、计算模块都在浏览器里），`inception/contract-design/contract-summary.md`（C2 `listRuleDefinitions`、C7 备份格式）。U1 至 U7 的基础设施照常适用：静态构建、Service Worker 预缓存、IndexedDB 本地存储、GitHub Actions 的 CI 和每周跨浏览器工作流。

U8 是 `packaging` 单元，没有自己的 `functional-spec.md`；各功能单元 `functional-spec.md` 里与发布有关的约定（免责整句、报告每页的免责声明）已经由 `security-design.md` 第 2 节落实，本文件不再重复。

Resiva 没有服务器、数据库服务或云资源。U8 的"基础设施"是构建产物、构建检查、发布前在本机运行的测量和核对脚本，以及托管选定后的检查清单。按团队实践（`team.md` 的部署一节），托管服务暂不决定，U8 不配置任何部署流水线，也不创建云资源；零预算，不用付费服务。

## 1. 部署（Deployment）

| Facet | Choice | Rationale |
|---|---|---|
| 计算模型 | 无服务器端计算；全部代码在用户浏览器里运行（主线程加规划用的专用 Worker） | 本地优先，没有后端（PRD 约束） |
| 网络 | 只有一次静态文件下载；之后由 Service Worker 离线提供；运行时没有任何网络请求，官方资料链接只在用户点击时在新窗口打开 | NFR1.9、U1 CSP `connect-src 'self'` |
| 存储 | 浏览器 IndexedDB（数据格式版本 4，15 张表），U8 不改数据格式 | U6 code-summary |
| 环境 | 本地开发（`vite dev`）、本地生产预览（`vite preview`，端口 4173）、CI（GitHub Actions，`ubuntu-latest`）；没有预发布和生产环境，托管选定后再定 | `team.md` 部署一节 |
| 构建产物 | `apps/web/dist/`：带内容哈希的 JS 和 CSS、`index.html`（首个子元素是 CSP 标签）、`manifest.webmanifest`、`sw.js`、图标（新增 PNG）、`.vite/manifest.json`（新增，供体积检查） | security-design 第 11、12 节 |
| IaC | 不适用：没有云资源。托管的设置写成清单（`docs/release/hosting-checklist.md`），选定托管后人工执行 | security-design 第 6 节 |
| 资源规模 | 首屏 JS gzip 合计不超过 300 kB；全部预缓存文件随构建变化，`check:dist` 输出总数和首屏体积 | NFR6.34 |
| 发布产物的版本号 | 根 `package.json` 的 `version` 经 Vite `define` 注入为 `__APP_VERSION__` | security-design 第 15 节 |

## 2. 基础设施服务（Infrastructure Services）

| Service | Role | Configuration | Notes |
|---|---|---|---|
| GitHub（个人账号 Shongsu，仓库 `ShongSu/resiva-app`，私有；`team.md` 写作 `Shongsu/resiva-app`，GitHub 的账号名不区分大小写，指的是同一个仓库，远程地址以 `git remote` 为准） | 代码托管和 CI | SSH 推送用仓库本地的 `core.sshcommand`；不使用 `gh` 命令行 | `project.md`；公开发布时改为公开 |
| GitHub Actions `ci.yml` | 推送检查 | 现有步骤加"License check"（`npm run licenses:check`），见 `cicd-pipeline.md` | 只用只读 `GITHUB_TOKEN` |
| GitHub Actions `cross-browser.yml` | 每周跨浏览器端到端 | 不改；U8 新增的端到端文件自动纳入 | NFR9.7 |
| Playwright（本机） | 发布前性能实测、回滚核对 | `apps/web/perf/perf.config.ts`，`workers: 1`，Chromium（性能）和三种浏览器（回滚） | 不进 CI，见 `cicd-pipeline.md` 第 3 节 |
| `vite preview`（本机） | 生产构建的本地服务 | 端口 4173，`strictPort` | 回滚核对依次在同一端口运行三份构建 |
| 托管服务（未选定） | 静态文件托管 | 只能用免费服务；要求 HTTPS；能设响应头时设五个头 | security-design 第 6 节 |
| 域名（未购买） | 无 | 暂不购买 | 约束 |

## 3. 共享资源（Shared Infrastructure）

U8 是最后一个单元，它改动的是全部单元共用的构建和检查文件。

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| `scripts/check-dist.mjs` | U1（U5 加 Worker 检查） | 全部 | U8 只新增检查函数，已有检查不改 |
| `apps/web/vite.config.ts` | U1 | 全部 | U8 改清单图标、加 `define`、`build.manifest`、`build.sourcemap: false`，CSP 插件和 Workbox 设置不改 |
| `vitest.config.ts` | U1 | 全部 | U8 新增 `scripts` 项目；覆盖率阈值和 `coverage.include` 不改 |
| `eslint.config.js` | U1 | 全部 | `target="_blank"` 的选择器并入 `apps/web/src/**` 已有的 `no-restricted-syntax` 数组 |
| `packages/i18n/src/*.json` | 各单元 | 全部 | 新增 `common.disclaimer`，删除引导免责键，改写 `planner.notGuaranteed`；断言旧文本的测试一并更新 |
| `packages/domain/src/engine/rules.ts` | U1、U4 | 全部 | U8 不改 `boundaryStatus`；只有规则核实通过后由产品负责人改 |
| `docs/rules/rules-verification.md` | U4 | U8 | 加"规则"列和"规则状态"表 |
| 浏览器里的 IndexedDB 库 | U1 至 U6 | 全部 | 回滚核对只在 `.tmp/rollback/` 的专用浏览器资料目录里操作，不碰开发者自己的浏览器资料 |

## 4. 本机临时目录

| 路径 | 用途 | 清理 |
|---|---|---|
| `.tmp/build-a/`、`.tmp/build-b/` | 两次干净构建的 `git worktree` | `compare-builds.mjs` 结束时 `git worktree remove` |
| `.tmp/rollback/<浏览器>/` | 回滚核对的持久化浏览器资料 | 核对结束后脚本删除；失败时保留供排查，下次运行前清空 |
| `.tmp/rollback-builds/<提交>/` | 旧提交（`92fbb78`、`08b5505`）的构建 | 同上 |
| `apps/web/perf/results.json` | 性能实测的原始结果 | 不提交（`.gitignore`）；`docs/release/performance.md` 提交 |

`.gitignore` 新增 `.tmp/` 和 `apps/web/perf/results.json`；`eslint.config.js` 的 `ignores` 和 `.prettierignore` 也加 `.tmp/**`，否则 `.tmp/` 里的整份源码检出会被本机的 `npm run lint` 和 `format:check` 检查到。

## Sources

- `construction/u8-release/nfr-design/security-design.md`
- `construction/u8-release/nfr-requirements/security-requirements.md`、`tech-stack-decisions.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`
- `aidlc/spaces/default/memory/team.md`、`project.md`
- 源码：`apps/web/vite.config.ts`、`scripts/check-dist.mjs`、`vitest.config.ts`、`eslint.config.js`、`.github/workflows/ci.yml`、`.github/workflows/cross-browser.yml`

## Assumptions & Open Questions

None.
