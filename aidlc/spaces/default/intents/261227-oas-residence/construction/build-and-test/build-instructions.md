# 构建说明：OAS 居住年限参考统计

这次改动没有新增依赖、环境变量或配置文件，构建方式和 MVP 相同。依据：`code-generation-plan.md`、`unit-test-instructions.md`、`code-summary.md`。

## 前提

- Node 22.x（`.nvmrc`），npm workspaces。
- 已安装依赖：`npm ci`（仓库根目录）。
- 端到端测试需要 Playwright 浏览器：`npx playwright install chromium firefox webkit`。本次在本机补装了 Firefox 和 WebKit（之前只有 Chromium）。
- 跑端到端或 `npm run verify` 之前，先停掉占用 4173 端口的预览服务；端口仍被占用时用 `lsof -nP -iTCP:4173 -sTCP:LISTEN` 找到进程再结束。

## 构建和检查

全部在仓库根目录运行：

```bash
npm run verify
```

它依次运行：Prettier 检查、ESLint、TypeScript 检查、带覆盖率的全部单元测试、依赖审计、许可证检查、生产构建、构建产物检查、Chromium 两个项目的端到端测试。约 6 分钟。

单独构建：

```bash
npm run build
```

产物在 `apps/web/dist/`。

## 构建验证

- `npm run check:dist` 检查构建产物（没有外部脚本、没有测试夹具数据）。
- `npm run preview -w apps/web` 在 4173 端口预览。浏览器里要关掉所有 `localhost:4173` 标签页再打开，才能拿到新版本（Service Worker 提示模式）。

## 常见问题

- **Prettier 报新文件格式不对**：运行 `npx prettier --write <文件>`。本次两个新文件第一次检查时就是这个原因。
- **端到端用了旧构建**：Playwright 的 `webServer` 不会重新构建，先运行 `npm run build`。
- **Firefox 或 WebKit 打不开**：运行 `npx playwright install firefox webkit`。
