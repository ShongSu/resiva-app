# U8 u8-release — CI/CD 流水线（CI/CD Pipeline）

依据：本单元 `nfr-design/security-design.md`、`nfr-requirements/tech-stack-decisions.md`，`inception/contract-design/contract-summary.md`（C7 备份格式，回滚核对用备份文件导入数据），现有的 `.github/workflows/ci.yml` 和 `cross-browser.yml`，`team.md`（主干开发、直接推送到 `main`、部署方式暂不决定）。

U8 不新增部署流水线：托管还没选定，团队实践写明在那之前不配置任何部署。U8 做三件事：把新增的检查加进每次推送的 CI 和本地 `verify`；提供发布前在本机运行的测量和核对；写出一份人工执行的发布流程。

## 1. 每次推送的 CI（`ci.yml`）

现有步骤顺序不变，新增或改动的项用"新"标出。

| 顺序 | 步骤 | 命令 | 失败时 | 对应 |
|---|---|---|---|---|
| 1 | 取代码、装 Node、`npm ci` | 不变 | 失败 | |
| 2 | 格式检查 | `npm run format:check` | 失败 | |
| 3 | 代码检查 | `npm run lint`（新：`target="_blank"` 限制并入已有数组；`scripts/` 新文件自动纳入） | 失败 | NFR1.9 |
| 4 | 类型检查 | `npm run typecheck`（新：各工作区之后再跑 `tsc -p scripts/tsconfig.json`） | 失败 | |
| 5 | 测试和覆盖率 | `npm run test:coverage`（新：`scripts` 项目，含 `spdx`、`licenses`、`release-docs` 测试；`wording-release`、`rules-verification`、`i18nCompleteness` 等新测试） | 失败 | NFR2.24、NFR12.10、NFR13.8、NFR13.9、NFR11.10 |
| 6 | 生产依赖漏洞 | `npm run audit:check` | 失败 | NFR2.24 |
| 7 | 新：许可证检查 | `npm run licenses:check` | 失败；提示运行 `node scripts/licenses.mjs --write` 或处理不允许的许可证 | NFR2.24 |
| 8 | 全部依赖漏洞（只提示） | 不变 | 不失败 | |
| 9 | 生产构建 | `npm run build`（新：版本号注入、PNG 图标、`build.manifest`、`sourcemap: false`） | 失败 | NFR9.8、NFR6.34 |
| 10 | 构建产物检查 | `npm run check:dist`（新：源码映射、测试数据、清单图标、首屏 gzip 体积） | 失败 | NFR2.23、NFR6.34、NFR9.8 |
| 11 | 端到端（Chromium 两种视口） | 不变；新文件 `release-a11y.spec.ts`、`install-offline.spec.ts` 自动纳入 | 失败 | NFR4.8、NFR5.8、NFR14.8 |

`npm run verify` 同步加入 `licenses:check`（在 `audit:check` 之后），与 CI 一致。`.github/workflows/cross-browser.yml` 不改，新的端到端文件在 Firefox 和 WebKit 上每周运行；打印报告的用例仍在这两种浏览器上跳过，改由人工兼容走查（NFR9.7）。

`apps/web/perf/` 的 Playwright 配置单独存放，`playwright.config.ts` 的 `testDir` 不包含它，所以性能和回滚脚本不会在 CI 里运行。

## 2. 发布前在本机运行（不进 CI）

| 命令 | 内容 | 输出 | 耗时估计 |
|---|---|---|---|
| `npm run perf` | 构建、`vite preview`、在 4 倍降速的 Chromium 上跑 `tech-stack-decisions.md` 第 1 节全部项，每项 5 次；先跑降速自检和规划路径自检 | `apps/web/perf/results.json`、`docs/release/performance.md` | 约 20 至 40 分钟 |
| `npm run rollback-check` | 检出 `92fbb78`（版本 2）、`08b5505`（版本 3）到 `.tmp/rollback-builds/` 并构建；当前提交构建；在 Chromium、Firefox、WebKit 上依次执行 security-design 第 13 节三步 | 控制台结果，由人抄进 `docs/release/rollback-check.md` | 约 15 分钟 |
| `node scripts/compare-builds.mjs` | 两个干净的 `git worktree` 各 `npm ci` 加 `npm run build`，比较 `dist` 的文件清单和 SHA-256 | 控制台结果，写进 `docs/release/build.md` | 约 5 分钟 |
| `node scripts/scan-repo.mjs` | 公开仓库前扫描已跟踪文件的敏感模式 | 命中列表 | 不到 1 分钟 |

这几条命令都要求代码没有未提交的改动，避免测到没提交的代码：用 `git status --porcelain` 检查，但忽略 `docs/release/` 和 `.tmp/` 下的改动（这些命令自己写结果的地方）。所以可以依次运行四条命令、把结果写进 `docs/release/`，最后一次性提交这些文档；文档的提交不改代码，不需要重测。旧提交的构建用它们自己的 `package-lock.json` 执行 `npm ci`，所以每份构建用的是当时的依赖。

## 3. 发布流程（人工）

按 `docs/release/release-checklist.md` 逐项执行，全部打勾后由产品负责人明确批准（`team.md`：公开发布必须由产品负责人批准，并满足 PRD 第 12 节的发布标准）。

1. 根 `package.json` 的 `version` 改为发布版本，提交。
2. 本地 `npm run verify` 通过；推送后 CI 通过；在这个发布提交上手动触发一次 `cross-browser.yml`（`workflow_dispatch`）并通过，不用更早的每周结果。
3. 运行第 2 节的四条命令，把结果写进对应文档；性能未达标的项按 `monitoring-design.md` 第 2 节处理。
4. 人工走查：无障碍（键盘、VoiceOver、200% 缩放）、兼容（Firefox 和 Safari 打印多页报告、iOS 主屏幕图标）、"界面和图标没有仿政府标识"。
5. 规则核实：产品负责人对照官方来源填写 `docs/rules/rules-verification.md`；通过的规则改 `boundaryStatus` 和 `reviewedOn`，CI 的一致性测试通过；未通过的保留 `pending`，发布说明写明。
6. 写发布说明（`docs/release/release-notes.md`），提交并推送。
7. 打标签：`git tag v<版本>`，推送标签（用个人账号的 SSH，不用 `gh`）。
8. 托管选定后：按 `docs/release/hosting-checklist.md` 发布 `dist/`，检查 HTTPS 和响应头；不能设响应头时，发布说明里写点击劫持风险说明。家人在自己的手机上安装和使用需要一个 HTTPS 网址（Service Worker 和安装只在 HTTPS 或 `localhost` 下可用），所以"先给家人自用"这一步要等托管选定。在那之前，U8 能做到的只是产品负责人在自己的设备上用本地生产构建（`vite preview`）试用；这比团队实践写的"给家人自用"少了一步，发布清单里单列一项"选定免费托管"，由产品负责人决定后再进行家人自用和公开发布。

## 4. 回滚

| 情况 | 做法 |
|---|---|
| 代码回滚 | 主干上 `git revert` 对应提交，推送；CI 通过后重新构建。U8 不改数据格式（仍是版本 4），回滚 U8 本身不涉及数据 |
| 已部署后的回滚（托管选定后） | 重新发布上一个标签的 `dist/`。用户设备上的 Service Worker 是 `prompt` 模式，旧版本在所有页面关闭后下次打开生效 |
| 回滚到 U6 之前（版本 3 及更早） | 按 `docs/release/rollback-check.md` 的真实浏览器结论：旧代码能打开版本 4 的库，恢复点表保留但不可见；回滚期间不要删除人员（U5 的孤立计划风险） |
| 规则核实后发现错误 | 把 `boundaryStatus` 改回 `pending`，更新"规则状态"表为"不通过"，发补丁版本 |

## 5. 密钥

- CI 只用 GitHub 自动提供的只读 `GITHUB_TOKEN`，不需要任何密钥（现有）。
- 推送和打标签在本机用仓库本地配置的个人 SSH 密钥；构建说明只写"使用项目指定的个人 GitHub 账号"，不写邮箱和密钥文件名（NFR12.10）。
- 托管选定后如果需要部署令牌，另行设计，存放在 GitHub 的仓库 Secrets，不写进仓库。

## Sources

- `construction/u8-release/nfr-design/security-design.md`
- `construction/u8-release/nfr-requirements/tech-stack-decisions.md`
- `inception/contract-design/contract-summary.md`：C7
- `aidlc/spaces/default/memory/team.md`、`project.md`
- 源码：`.github/workflows/ci.yml`、`.github/workflows/cross-browser.yml`、`apps/web/playwright.config.ts`、根 `package.json`

## Assumptions & Open Questions

None.
