# 构建说明

## 环境和命令

- Node 版本：以仓库根目录的 `.nvmrc` 为准（两次构建比较时为 v22.24.0）。
- 安装依赖：`npm ci`（按 `package-lock.json` 精确安装）。
- 生产构建：`npm run build`。
- 输出目录：`apps/web/dist`。
- 构建产物检查：`npm run check:dist`（无源码映射、无测试数据、清单图标齐全并在预缓存里、首屏 JS gzip 不超过 300 kB）。
- 完整检查：`npm run verify`。
- 版本号来自根 `package.json` 的 `version`，构建时注入应用，备份文件和"关于"页显示同一个值。
- 重画安装图标：运行 `node scripts/render-icons.mjs`，它用 Playwright 的 Chromium 把 `apps/web/public/icons/icon.svg` 渲染成 PNG 图标；生成的 PNG 文件需要提交。
- 代码托管、提交、推送和打标签使用项目指定的个人 GitHub 账号。

## 托管

托管还没有选定，所以本说明不包含任何部署步骤。`docs/release/hosting-checklist.md` 在托管选定之后才执行。

## 两次构建比较

- 日期：2026-12-26
- 比较的提交：`6d2a8278a58307ecf02862d169b0966d442951be`
- Node：v22.24.0；npm：10.9.9
- 方法：在 `.tmp/build-a`、`.tmp/build-b` 两次检出同一提交，各自 `npm ci` 和 `npm run build`，比较两个 `apps/web/dist` 的全部文件（包括 `.vite/manifest.json`）的清单和 SHA-256，不设例外。
- 文件数：32
- 运行时间：21 秒
- 运行时工作区有 4 处未提交的改动（`--allow-dirty`）；两个工作树检出的是已提交的内容，构建不受这些改动影响。
- 结果：**相同**。文件清单和每个文件的 SHA-256 完全一致。
