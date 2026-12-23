# U1 u1-walking-skeleton — 基础设施规格（Infrastructure Specification）

依据：`construction/u1-walking-skeleton/nfr-design/`（performance-design.md、security-design.md、logical-components.md）、`construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`、`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`、团队实践、本阶段 Q1 至 Q3。

Resiva 没有服务器、云数据库、队列或任何后端资源。"基础设施"只有三部分：用户浏览器里的运行环境、构建出的静态文件，以及个人 GitHub 账号 Shongsu 仓库里的 CI。

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| 计算模型 | 无服务器端计算；全部代码在用户浏览器中运行 | 个人数据只在本设备（NFR1、约束 C-T01） |
| 网络 | 只有一次性地从托管网址下载静态文件；之后由 Service Worker 离线提供；`connect-src 'self'` 阻止一切外部连接 | NFR1.1、security-design 1、4 |
| 存储 | 用户浏览器的 IndexedDB（Dexie）；localStorage 只存主题值；Service Worker 缓存只存应用文件 | components.md、security-design 6、PRD 8.2 |
| 环境 | 本地开发（`vite` 开发服务器，开发版 CSP）；本地预览（`vite build` 加 `vite preview`，生产 CSP，端到端测试在这里跑）；CI（GitHub Actions，同样跑生产构建）；线上托管暂不决定 | 团队实践 Deployment、Walking Skeleton；Q2 |
| 基础设施即代码 | 不需要云资源 IaC；构建和 CI 配置都在仓库里：`vite.config.ts`、`.github/workflows/*.yml`、`.nvmrc` | NFR10 |
| 资源规模 | 不适用；构建产物大小在 U8 记录 | — |
| 构建产物 | 不保存到 CI；需要试用时本地构建（Q2） | Q2 |

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| IndexedDB（浏览器） | database | 数据库名 `resiva`；Dexie 版本号即数据格式版本；表：household、people、statusPeriods、coveragePeriods、trips、tripParticipations、settings | 每个写操作一个事务；首次保存后申请持久存储 |
| Service Worker（vite-plugin-pwa） | cdn（本地缓存） | 预缓存全部构建出的文件：`globPatterns` 为 `**/*.{js,css,html,woff2,svg,png,ico,webmanifest}`；不设 `runtimeCaching`（应用不请求本站以外的地址，也没有需要运行时缓存的接口）；由 CI 步骤 9a 检查预缓存清单完整 | 不缓存个人数据。产品负责人选择后台更新、下次打开生效（NFR 设计 Q4）；为避免已打开页面混用新旧文件，具体注册方式（静默等待所有页面关闭后生效，或处理动态加载失败）在代码生成计划里定（NFR 设计审阅 R-01） |
| Web App Manifest | — | 名称 Resiva、图标、`display: standalone`、`start_url: /` | 安装到主屏幕（FR20.1，U8 完善说明） |
| GitHub Actions | CI | 见 `cicd-pipeline.md` | 只在个人账号 Shongsu 的仓库 `Shongsu/resiva-app` |
| GitHub Dependabot | 依赖提醒 | 只开启安全提醒，`npm` 生态 | 免费 |
| 静态托管 | cdn / dns | 暂不决定；必须免费、HTTPS，能设 `frame-ancestors` 响应头 | U8 发布前由产品负责人选定 |

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| IndexedDB 数据库 `resiva` 和数据格式版本 | U1 | U2 至 U7 | 只能经 `packages/persistence` 访问；新增表或字段必须加版本号和升级步骤（契约 C7） |
| CI 工作流 | U1 | 全部单元 | 后续单元只能新增检查，不能降低覆盖率门槛或删除检查（团队实践 Testing Posture） |
| CSP 插件和 Service Worker 配置 | U1 | 全部单元 | 改动需在安全设计里说明原因 |

## Sources

- `construction/u1-walking-skeleton/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`
- `construction/u1-walking-skeleton/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`
- `inception/practices-discovery/team-practices.md`
- [Q2] 不保存构建产物

## Assumptions & Open Questions

None.
