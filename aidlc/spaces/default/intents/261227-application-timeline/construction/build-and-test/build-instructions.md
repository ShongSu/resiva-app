# 构建说明：申请进度卡片和时间线

全部命令在仓库根目录运行。没有新增依赖，没有环境变量，没有本地服务。

## 依赖安装
```bash
npm ci
```
Node 版本见 `.nvmrc`。Playwright 浏览器只需安装一次：`npx playwright install`（本机已装 Chromium、Firefox、WebKit）。

## 构建
```bash
npm run build
```
产物在 `apps/web/dist`。端到端和性能脚本不会自己重新构建，代码改动后要先运行这一条。

## 构建检查
```bash
npm run check:dist
```
检查 CSP 是 `<head>` 第一个子元素、预缓存不含跨域文件、首屏 JS 不超过 300 KB（gzip）。

## 完整检查（与 CI 相同）
```bash
npm run verify
```
依次运行：`format:check`、`lint`、`typecheck`、`test:coverage`、`audit:check`、`licenses:check`、`build`、`check:dist`、两个 Chromium 项目的端到端测试。约 6 分钟。前一步失败时后面的步骤不会运行。

## 注意事项
- 运行端到端或性能测试前，先停掉占用 4173 端口的预览服务：`lsof -nP -iTCP:4173 -sTCP:LISTEN` 查到进程后结束它。
- 产品负责人在 `apps/web/vite.config.ts` 里有未提交的 `preview.host: true` 改动，不影响构建。
- `vite build` 会提示主包超过 500 kB（未压缩）。这是已有提示，`check:dist` 的 gzip 上限检查才是判定。
- 新构建后，浏览器里要关掉所有 `localhost:4173` 标签页才会拿到新版本（Service Worker）。

## 常见问题
- `format:check` 失败：对新文件运行 `npx prettier --write <文件>`。
- 本机 Firefox 引导第 3 步卡住：`navigator.storage.persist()` 不返回，是已有问题（见 `test-results.md`）。
