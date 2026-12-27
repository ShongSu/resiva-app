# CI Pipeline — 问题

现状：仓库里已有两个 GitHub Actions 工作流。`.github/workflows/ci.yml` 在每次推送到 `main` 后运行格式、lint、类型、覆盖率（80%，域层 95%）、生产依赖漏洞、许可证、构建、构建产物检查和 Chromium 两种视口的端到端；`.github/workflows/cross-browser.yml` 每周一和手动触发时在 Chromium、Firefox、WebKit 上跑端到端。Build and Test 记录的命令（`npm run verify` 的各步）都已在 `ci.yml` 里。团队实践：直接推送到 `main`，不用 pull request；只用个人账号 Shongsu；零预算；托管未选定，不配置部署。

## Q1 CI 工具

用哪个 CI 工具？

A. 继续用 GitHub Actions（现有两个工作流，免费额度够用）（推荐）
B. 换成其他 CI 服务
X. Other (please specify)

[Answer]: A

## Q2 触发方式和分支

CI 什么时候运行？

A. 保持现状：每次推送到 `main` 后运行 `ci.yml`，可手动触发；跨浏览器每周一次加手动（推荐，符合团队实践"直接推送到 main"）
B. 改为 pull request 流程，合并前必须通过 CI
C. 推送到任何分支都运行 `ci.yml`
X. Other (please specify)

[Answer]: A

## Q3 质量关口

CI 里阻止通过的检查用哪一组？

A. 保持现有 `ci.yml` 的全部步骤（格式、lint、类型、覆盖率门槛、生产依赖漏洞、许可证、构建、构建产物检查、Chromium 端到端），跨浏览器每周跑、失败时阻塞发布不阻塞推送（推荐）
B. 在 A 的基础上，每次推送也跑 Firefox 和 WebKit 端到端（CI 时间大约翻倍）
C. 在 A 的基础上，把性能实测（`npm run perf`）也放进 CI（GitHub 的机器性能不稳定，数字只能作参考）
X. Other (please specify)

[Answer]: A

## Q4 构建产物

构建出的 `dist/` 要不要在 CI 里保存？

A. 不保存：托管还没选定，没有部署；端到端失败时照常上传测试报告，保留 7 天（推荐）
B. 每次成功的构建把 `dist/` 作为 Actions 产物上传，保留 7 天，方便下载试用
X. Other (please specify)

[Answer]: A
