# U1 u1-walking-skeleton — 技术栈决定（Tech Stack Decisions）

依据：PRD 第 8 节（技术栈建议）、`inception/requirements-analysis/requirements.md`（NFR4、NFR9、NFR10、NFR11、NFR14）、`inception/contract-design/contract-summary.md`、`inception/refined-mockups/design-system-mapping.md`、团队实践、本阶段 `nfr-requirements-questions.md` Q1 至 Q6。

U1 建立整个项目的技术栈，后面的单元沿用。所有工具都是免费的开源软件（约束 C-O03）。具体版本号在代码生成时选当时的稳定版，并由 lockfile 锁定。

| 层 | 选择 | 理由 | 来源 |
|---|---|---|---|
| 运行环境 | Node.js 22 LTS，写进 `.nvmrc` 和 package.json `engines`；CI 读 `.nvmrc` | 本地和 CI 版本一致，构建可重复 | Q6、NFR10 |
| 包管理 | npm workspaces；`package-lock.json`；CI 用 `npm ci` | Node 自带，不需另装工具 | Q1 |
| 代码结构 | PRD 8.1 多包：`apps/web`、`packages/domain`、`packages/persistence`、`packages/ui`、`packages/i18n`、`packages/test-fixtures` | 计算规则可以单独测试和检查边界 | Units Q4、NFR10 |
| 语言 | TypeScript，严格模式 | 团队实践 | NFR10 |
| 界面 | React，Vite 构建 | PRD 第 8 节 | PRD |
| 样式和组件 | Tailwind CSS、shadcn/ui（组件代码放进仓库）、lucide 图标（打包进应用） | 可访问的组件，不加载外部资源 | 界面设计 Q1、NFR4 |
| 路由 | React Router | 常用、文档全 | Q3 |
| 界面状态 | React Context 和 hooks，不加状态库 | 状态少，大部分数据来自存储接口 | Q3 |
| 本地存储 | IndexedDB，经 Dexie.js；存储接口定义在 `packages/domain`，实现在 `packages/persistence` | PRD 第 8 节；契约 Q3 | PRD、契约 |
| 数据校验 | zod，所有公开接口都在运行时检查 | 契约 Q2 | 契约 |
| 日期 | 不用日期库。`packages/domain` 里自写日历日工具：YYYY-MM-DD 与整数天数互换、加减天数、"五年前/后同一天"（2 月 29 日取 3 月 1 日）、区间计数 | 计算只涉及日历日，自写更小、更可控，不受时区影响 | Q2、NFR13 |
| 日期显示 | 浏览器自带的 `Intl.DateTimeFormat` 按语言格式化（只在界面层使用） | 不需要额外依赖 | functional-spec WF5 |
| 离线和安装 | vite-plugin-pwa（Web App Manifest 和 Service Worker）；只缓存应用资源，个人数据只在 IndexedDB | PRD 8.2 | FR20 |
| 中英文 | i18next 和 react-i18next；文案放在 `packages/i18n`，en-CA 和 zh-Hans 两套 | PRD 第 8 节 | FR19、NFR11 |
| 测试 | Vitest（单元、规则、黄金测试，含覆盖率）、React Testing Library、Playwright（端到端、离线、网络请求检查）、axe-core 的 Playwright 集成（无障碍扫描） | 团队实践 | NFR4、NFR14 |
| 代码质量 | Prettier、ESLint（含边界规则、禁止 `dangerouslySetInnerHTML` 和 `console.log`） | 团队实践 | NFR10、NFR12 |
| CI | GitHub Actions（个人账号 Shongsu 的仓库）：`npm ci` → lint → 类型检查 → 测试和 80% 覆盖率 → `npm audit --audit-level=high` → 构建 → Playwright | 团队实践 | NFR14、Q4 |
| 依赖提醒 | GitHub Dependabot（免费） | Q4 | NFR2 |
| 托管 | 暂不决定，U8 发布前由产品负责人选免费的静态托管 | 团队实践 Deployment | — |

## 放弃的方案

| 方案 | 放弃原因 |
|---|---|
| pnpm | 产品负责人选择 npm workspaces，少装一个工具（Q1） |
| date-fns、Temporal polyfill | 计算只需要日历日运算；自写工具更小，行为完全可控（Q2） |
| Zustand、TanStack Router 和 Query | 第一版状态简单，React 自带能力够用（Q3） |

## 技术栈带来的其他非功能要求

U1 是 ui 类型，没有单独的可靠性、可观测性文档；与技术栈直接相关的其余要求列在这里。

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR4.1 | 界面以 WCAG 2.2 AA 为目标：键盘可完成全部 U1 流程，焦点可见，表单有可见标签，状态变化用 `aria-live` 读出，状态不只靠颜色 | Playwright 加 axe 扫描 U1 的每个页面，无严重问题；U8 再做人工走查 | NFR4、`accessibility-checklist.md` |
| NFR8.1 | 每个写操作在一个 IndexedDB 事务里完成，失败时整体回滚，不自动重试，不悄悄删除事实 | 单元测试模拟写入失败，检查数据不变 | NFR8、契约 Q7 |
| NFR9.1 | 构建目标覆盖上面"浏览器支持"所列浏览器；Playwright 至少在 Chromium、Firefox、WebKit 三种引擎上跑 U1 的端到端流程 | CI 配置 | NFR9 |
| NFR11.1 | 所有界面文字来自 `packages/i18n` 的翻译键，不拼接文字片段；en-CA 和 zh-Hans 的键必须一一对应 | 单元测试比较两套文案的键 | NFR11、FR19 |
| NFR13.1 | 计算函数是纯函数，不读取系统时间和随机数，同一组输入永远得到同一结果；"今天"由界面层传入 | 单元测试同一输入多次计算结果相同；ESLint 禁止 `packages/domain` 使用 `Date.now` 和 `new Date()` | NFR13、functional-spec 4.2 |
| NFR14.1 | 代码行覆盖率不低于 80%，由 Vitest 覆盖率在 CI 中检查，低于 80% 时 CI 失败；计算规则有黄金测试（functional-spec 第 10 节 G1 至 G19） | CI 配置 | NFR14、团队实践 |

## 浏览器支持

Chrome、Edge、Firefox（电脑），Safari（Mac、iPhone、iPad），Chrome（Android），各自的最新两个大版本（NFR9）。构建目标按这个范围设置。

## Sources

- PRD 第 8 节（`docs/requirements/resiva-prd-v1.0.md`）
- `inception/requirements-analysis/requirements.md`
- `inception/contract-design/contract-summary.md`
- `inception/refined-mockups/design-system-mapping.md`
- `inception/practices-discovery/team-practices.md`
- [Q1] npm workspaces；[Q2] 自写日期工具；[Q3] React Router 加 Context；[Q4] CSP 和依赖扫描；[Q6] Node.js 22 LTS

## Assumptions & Open Questions

None.
