# U1 u1-walking-skeleton — 代码总结（Code Summary）

依据：`code-generation-plan.md`（已批准，19 步）、`unit-test-instructions.md`、开发助手三次构建的报告。

## 1. 如何运行

在仓库根目录：

| 目的 | 命令 |
|---|---|
| 安装依赖（Node.js 22，见 `.nvmrc`） | `npm ci` |
| 本地开发 | `npm run dev -w apps/web` |
| 全部检查（格式、lint、类型、测试和覆盖率、漏洞、构建、产物检查、端到端） | `npm run verify` |
| 本地试用生产构建 | `npm run build`，然后 `npm run preview -w apps/web`（http://localhost:4173） |
| 本单元的测试 | 见 `unit-test-instructions.md` |

## 2. 项目结构

| 目录 | 内容 |
|---|---|
| `packages/domain` | 日历日工具（`calendar/`）、契约类型和 zod 结构（`contracts/`）、计算核心（`engine/`：每日状态归一、`countFullDaysAbroad`、`findTripOverlap`、`evaluatePrResidency`、规则定义）；不依赖其他包，不含 DOM 类型 |
| `packages/persistence` | Dexie 数据库 `resiva`（版本 1）、事实仓储、设置仓储、改动通知、数据格式升级入口、持久存储申请 |
| `packages/i18n` | en-CA 和 zh-Hans 文案、i18next 初始化、`formatDisplayDate` |
| `packages/ui` | shadcn/ui 基础组件、DateField、ResultCard |
| `packages/test-fixtures` | 虚构人物构建器、固定日期、确定性规模数据生成 |
| `apps/web` | 应用外壳、引导、总览、家庭、出行、设置、报告占位；计算缓存；CSP 插件；Service Worker；主题初始化脚本；端到端测试 |
| `.github/workflows` | `ci.yml`（每次推送）、`cross-browser.yml`（每周和手动） |
| `scripts` | `check-dist.mjs`、`audit-check.mjs` |

## 3. 新建和修改的文件

全部为新建；完整清单见 `source-manifest.json`。仓库里原有的 `.gitignore`、`AGENTS.md`、`docs/requirements/resiva-prd-v1.0.md` 没有改动（`.gitignore` 已包含 `node_modules`、`dist/`、`coverage/`、`playwright-report/`、`test-results/`，无需追加）。

## 4. 关键实现决定

- **结果字段**：按契约 C2，`cannot-calculate` 时 `counts` 为 `null`，`not-applicable` 时为 0；`window` 总是有值（计划"审阅留下的做法"第一行）。
- **"计算到"和评估日**："今天"由 `apps/web` 读取设备当地日期后注入；"计算到"默认且最晚为昨天；评估日为"计算到"的后一天。计算函数不读系统时间（ESLint 规则禁止）。
- **计算缓存**：键为"人员 id + 评估日 + 规则版本"；收到 `DataChanged` 只让涉及的人员失效。
- **存储**：每个写方法先 zod 校验，再在一个 Dexie 事务里写入；读出时再校验，失败抛 `StorageFailure('CORRUPT_DATA')`；不重试；成功后才发通知。
- **CSP**：Vite 插件按模式生成 meta 标签，放在 `<head>` 第一个位置；生产版不允许内联脚本；样式允许内联（NFR 设计 Q1）；`check:dist` 在构建后检查。
- **Service Worker**：`registerType: 'prompt'` 且不显示提示，新版本在所有页面关闭后下次打开生效；预缓存 14 个文件，无跨域网址。
- **主题**：`public/theme-init.js` 在第一帧前按 localStorage 或系统设置加 class；IndexedDB 中的设置为准，启动时同步 localStorage。
- **漏洞检查**：`scripts/audit-check.mjs` 读取 `docs/security/audit-exceptions.json`（当前为空），例外过期同样失败。
- **监控阈值**：推送工作流超时 20 分钟，`monitoring-design.md` 中"CI 运行时长不超过 15 分钟"的阈值按计划改为 20 分钟。

## 5. 测试结果（实际运行）

| 检查 | 结果 |
|---|---|
| Vitest（单元、规则、黄金、存储、组件） | 17 个测试文件，158 个测试全部通过 |
| 覆盖率（全项目） | 行 95.70%、语句 92.86%、分支 84.05%、函数 92.13%；门槛 80% |
| 计算层行覆盖率 | calendar 100%、contracts 96.12%、engine 99.27%（目标 95%） |
| 黄金测试 | G1 至 G19 全部通过 |
| 端到端（chromium-mobile、chromium-desktop） | 8 个用例 × 2 个视口 = 16 个，全部通过 |
| `npm run verify` | 退出码 0 |
| `npm audit`（生产依赖） | 0 个漏洞 |

测试数量：网页应用组件测试 48 个，比计划的约 25 个多；其他各组件与计划相当。

## 6. 写了但没有运行的测试

| 测试 | 原因 |
|---|---|
| `firefox-desktop` 和 `webkit-mobile` 两个 Playwright 项目 | 按基础设施设计 Q1，只在每周跨浏览器工作流中运行；本地只安装了 Chromium。GitHub 仓库尚未创建，CI 也还没有运行过 |
| CI 工作流本身 | 仓库 `Shongsu/resiva-app` 尚未在 GitHub 上创建（交付计划 D1），工作流还没有真正运行；本地用 `npm run verify` 跑了同样的步骤 |

## 7. 与计划的偏离

| 偏离 | 原因 |
|---|---|
| 安装图标只有 SVG，没有 PNG | 文件工具不能生成二进制图片；PNG 图标在 U8 补齐 |
| 家庭区域"新建人员"使用 `createPersonWithInitialFacts`，而不是 `createPerson` | 与引导第 3 步字段相同，也带"出行都会录全"勾选框，并且在一个事务里写入 |
| 编辑人员时，人员和 PR 区间分两次写入 | 契约 C1 没有合并方法；先预检全部字段，再依次写入，降低半途失败的可能 |
| 测试环境加 ResizeObserver 替身 | jsdom 没有这个接口，Radix Checkbox 需要它 |
| 第三方 Action 固定到版本标签，不是提交 SHA | 构建时不能联网核对 SHA；需要产品负责人在 GitHub 上核对后再改 |
| 用 Prettier 格式化了 15 个前几步写的文件 | `format:check` 首次运行失败；只改格式，不改内容 |
| Playwright 夹具回调参数 `use` 改名为 `provide` | React Hooks lint 规则误报；没有关闭任何规则 |
| 首屏主包约 664 kB，超过 Vite 的 500 kB 提示 | 只是警告；体积在 U8 实测和处理 |

## 8. 没有做的

- 没有提交、没有推送，没有使用 `gh`。
- 构建过程中开发助手第一次运行超时（一小时），完成了第 1 至 14 步；之后分两次完成第 15、16 步和第 17、18 步。
