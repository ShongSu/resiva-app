# U8 u8-release — 技术栈决定（Tech Stack Decisions）

依据：U1 至 U7 的技术栈决定（已建成并通过 `npm run verify`：Node.js 22、npm workspaces、React、Vite、Tailwind、shadcn/ui、React Router、Dexie、zod、i18next、Vitest、React Testing Library、fake-indexeddb、Playwright、axe、vite-plugin-pwa），U1 至 U7 的 `nfr-requirements/performance-requirements.md`，`inception/requirements-analysis/requirements.md`，`inception/units-generation/unit-of-work.md`（U8），以及各单元 `code-summary.md` 里留给 U8 的事项。

U8 不引入新的依赖。性能实测用 Playwright 自带的 Chrome DevTools Protocol 会话设置 CPU 降速，不加性能测试库；许可列表用 Node 脚本读 `package-lock.json` 生成，不加许可证扫描工具；PNG 图标用一次性的手动步骤从现有 SVG 导出后提交到仓库，不加图片处理依赖。

托管服务和最终网址按团队实践在公开发布前由产品负责人决定，零预算、域名暂不购买（约束一节）。U8 只产出不依赖托管服务的发布准备：构建产物、发布说明、构建说明、规则核对清单和走查记录；依赖托管的检查（HTTPS 和响应头，见 `security-requirements.md` 的 NFR2.25）写成选定托管后执行的清单项。

| 层 | 选择 | 说明 | 来源 |
|---|---|---|---|
| 界面 | 设置里新增"规则来源"、"安装"、"关于"三节；复用 `packages/ui` 的现有组件 | 规则来源的数据来自现有规则版本元数据（名称、版本、来源链接、核对日期、`boundaryStatus`），不另存一份 | unit-of-work U8、FR21.2 |
| 安装 | 浏览器的 `beforeinstallprompt` 加 `appinstalled`；iOS Safari 和 Firefox 电脑版显示文字说明；清单补齐 PNG 图标（NFR9.8） | 已有 vite-plugin-pwa 的清单和 Service Worker | FR20.1、AC8.2.1、AC8.2.2、U1 code-summary |
| 版本号 | 构建时用 Vite 的 `define` 从根 `package.json` 注入 `__APP_VERSION__`，替换 U6 的常量 `0.1.0` | 备份文件里的 `appVersion` 和"关于"页的版本号来自同一个值 | U6 code-summary |
| 分包 | 规划、报告、导入、日历、设置五个路由用 `React.lazy` 按需加载；首屏 JS 体积预算见 NFR6.34 | U1 至 U6 的主包约 664 至 850 kB，超过 Vite 的 500 kB 提示 | U5、U6 code-summary |
| 性能实测 | `apps/web/perf/`（新）：Playwright 脚本，Chromium，4 倍 CPU 降速，按规模夹具测量 NFR6.33 表里的每一项，输出 JSON 和 `docs/release/performance.md` | 不进入每次推送的 CI，只在发布前手动运行（`npm run perf`），结果写进发布说明 | U1 至 U7 performance-requirements |
| 构建检查 | `scripts/check-dist.mjs` 加检查（无 `.map`、无测试数据、清单图标都存在、首屏 JS 体积）；新增 `scripts/licenses.mjs`；新增 `scripts/compare-builds.mjs` | 前两个加入 `npm run verify`；`compare-builds` 发布前手动运行 | NFR2.23、NFR2.24、NFR6.34、NFR9.8、NFR10.9 |
| 文档 | `docs/release/`：发布说明、构建说明、规则核对清单、无障碍和兼容走查记录、回滚核对记录、性能报告 | Markdown，纳入版本控制 | NFR10、unit-of-work U8 |
| 测试 | Vitest（许可证判定、文案检查、免责整句、外部链接、规则状态与清单一致）、React Testing Library（三节设置）、Playwright（安装和离线 PRD T-23、T-25，axe 全页扫描） | 沿用已有配置 | 团队实践 Testing Posture |

## 1. 发布前性能实测清单（NFR6.33）

NFR6.33：发布前用 `apps/web/perf/` 在本地生产构建上逐项实测下表，测量基准沿用 U3 至 U7：Playwright 的 Chromium，4 倍 CPU 降速。每项在 `docs/release/performance.md` 里记录实测值（取 5 次的中位数）、目标、规模夹具、是否达到。

规模夹具（放在 `packages/test-fixtures`，沿用已有的）：

- **单人**：一个人五年数据，1,000 次出行，50 段身份区间、50 段例外和排除期。
- **出行页基准**：5 人，共 1,500 条参与记录（U3）。
- **家庭基准**：20 人，每人 1,000 次出行，十年以上历史，每人 20 个证件（上游 NFR7、U4 NFR7.4）。
- **计划基准**：家庭基准加 200 条计划（U5 NFR7.5）。
- **导入基准**：家庭基准加一个 5,000 行的 CSV 文件（U7 NFR7.6）。

| 单元 | 编号 | 测量内容 | 目标（4 倍降速） | 夹具 |
|---|---|---|---|---|
| U1 | NFR6.1 | 一个人的 PR 计算（每日状态归一加判断） | 少于 250 ms | 单人 |
| U1 | NFR6.2 | 本地数据已加载时打开总览 | 少于 2 秒 | 家庭基准 |
| U1 | NFR7.1 | 完整规模下的计算结果正确 | 与小规模等价数据手算一致 | 家庭基准 |
| U2 | NFR6.6 | 打开人员详情 | 少于 1 秒 | 单人 |
| U2 | NFR6.7 | 删除预览统计 | 少于 500 ms | 单人 |
| U3 | NFR6.9 | 打开出行页到列表出现 | 少于 1 秒 | 出行页基准 |
| U3 | NFR6.10 | 改一个筛选条件到列表更新；输入一个搜索字符到列表更新 | 少于 300 ms；少于 100 ms | 出行页基准 |
| U3 | NFR6.13 | 列表规模处理的决定 | 见下面的说明 | 出行页基准 |
| U4 | NFR6.14 | 20 个人两条规则合计 | 约 800 ms 以内 | 家庭基准 |
| U4 | NFR6.15 | 改计算日期到卡片更新 | 少于 1 秒 | 家庭基准 |
| U4 | NFR6.16 | "这是怎么算的"展开"显示全部" | 少于 200 ms | 单人（500 段区间） |
| U4 | NFR6.17 | 证件提醒区域读取 | 少于 100 ms | 家庭基准 |
| U5 | NFR6.18 | 勾选计划或改评估日期到对比表全部更新；第一个人的结果出现 | 少于 1 秒（见下面的说明）；少于 300 ms | 计划基准，20 人、3 个评估日期 |
| U5 | NFR6.19 | 一个人两条规则的最早达标日期（搜满五年）加最晚返回日期 | 合计少于 2 秒 | 单人 |
| U5 | NFR6.20 | 搜索期间主线程上的长任务；搜索期间点击勾选框的反应 | 没有超过 50 ms 的长任务；200 ms 内有反应 | 计划基准 |
| U5 | NFR6.22 | "计划"标签首屏渲染 | 少于 1 秒 | 计划基准 |
| U6 | NFR6.27 | 导出完整备份，从确认到开始下载 | 少于 2 秒 | 家庭基准 |
| U6 | NFR6.28 | 恢复，从选好文件到预览出现 | 少于 3 秒 | 家庭基准的备份文件 |
| U6 | NFR6.29 | 恢复和重置的写入事务 | 少于 4 秒 | 家庭基准 |
| U6 | NFR6.30 | 全家 CSV 导出 | 少于 1 秒 | 家庭基准 |
| U6 | NFR6.31 | 选好一个人到报告预览出现 | 少于 1.5 秒 | 单人 |
| U7 | NFR6.23 | 选好文件到导入预览出现 | 少于 2 秒 | 导入基准 |
| U7 | NFR6.24、NFR6.32 | 5,000 行导入的写入事务（含导入前恢复点） | 少于 4 秒 | 导入基准 |
| U7 | NFR6.25 | 日历换月到网格更新 | 少于 200 ms | 单人 |
| U7 | NFR6.26 | 导入预览展开一块（"显示全部"） | 少于 500 ms | 导入基准，5,000 行错误 |

说明：

- **U5 对比的目标以 1 秒为准**。1 秒是需求阶段人确认的目标（U5 NFR6.18）。2.5 秒是 U5 NFR 设计按估算给出的退路，U5 代码评审实测纯计算约 109 ms（不降速），说明 1 秒很可能达到。判定：
  - 达到 1 秒为通过。
  - 在 1 至 2.5 秒之间、且第一个人 300 ms 内出现时，记为已知偏离，写进发布说明，由产品负责人决定是否接受。
  - 超过 2.5 秒为不通过，在 U8 内优化后重测。
- **Worker 的降速**：CDP 的 `Emulation.setCPUThrottlingRate` 只作用在页面主线程。`apps/web/perf/` 用 `Target.setAutoAttach` 连上规划用的专用 Worker，对 Worker 同样设 4 倍降速；连不上时改测主线程退回路径，并在报告里写明测的是哪条路径。
- **NFR6.13 的触发规模统一为 1,500 条参与记录**（U3 出行页基准）。NFR6.9 或 NFR6.10 在这个规模下没达到目标时，U8 给出行列表加分页或虚拟滚动后重测；NFR6.22 的"计划"列表沿用同一个决定。
- **其他没达到的项**：超出目标不到 20% 的，记为已知偏离写进发布说明，由产品负责人决定；超出 20% 及以上的，在 U8 内优化后重测。
- 验证方式：运行 `npm run perf`（不在 `verify` 里），输出 `docs/release/performance.md`；产品负责人看过后在发布说明里确认。

## 2. 其他技术栈要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR4.8 | 全应用无障碍走查，以 WCAG 2.2 AA 为目标：axe 扫描每个路由和每个对话框，没有严重或较严重的问题；一次纯键盘走查覆盖全部核心流程；一次 VoiceOver（macOS Safari 或 iOS）走查；200% 缩放下核心流程可用。人工走查的步骤和结果写进 `docs/release/accessibility-walkthrough.md` | Playwright 加 axe 遍历全部路由和对话框；人工走查记录由产品负责人签字确认（在记录里写日期和"通过/问题"） | NFR4、unit-of-work U8 |
| NFR5.8 | 触摸目标和窄屏：补做 U2 的人员详情触摸目标检查（NFR5.2）；全部路由在 360 px 下无横向滚动，交互元素不小于 44 × 44 px | Playwright 在 360 px 下遍历全部路由，复用现有的横向滚动和触摸目标助手 | NFR5、U2 code-summary |
| NFR6.33 | 发布前性能实测，逐项见第 1 节 | 第 1 节 | NFR6、NFR7、U1 至 U7 performance-requirements |
| NFR6.34 | 首屏 JS 体积预算：打开总览时加载的 JS（入口块和它静态导入的块）gzip 后合计不超过 300 kB。规划、报告、导入、日历、设置五个路由按需加载。按需加载后主块仍超过 Vite 的 500 kB 提示时，接受这个提示，把主块大小和 NFR6.2 的实测值写进发布说明；300 kB 的 gzip 预算是硬性检查 | `check:dist` 从 Vite 的 `.vite/manifest.json` 找出入口块和它的静态导入，计算 gzip 大小，超出时失败；NFR6.2 的实测在第 1 节 | NFR6、U5 和 U6 code-summary |
| NFR8.22 | 真实浏览器里的回滚核对，在 Chromium、Firefox、WebKit 各做一次：(1) 数据版本 4 的库用 U7 时（版本 3）的构建打开，能打开、13 张数据表能读写、两张恢复点表的数据保留，再用版本 4 的构建打开时恢复点完好；(2) 版本 3 的库升级到 4 时升级失败（用测试构建让升级函数抛错），原数据不变，显示存储错误页；(3) U5 的回滚风险：版本 3 的库用版本 2 的构建打开并删除一个人后，再用新构建打开，"计划"标签跳过孤立的计划参与记录并显示无法读取的条数。步骤和每种引擎的结果写进 `docs/release/rollback-check.md`，发布说明引用它 | 回滚核对记录，产品负责人签字确认；任一项与 fake-indexeddb 上的结果（U5、U6 code-summary）不同时，在发布说明里写明影响和处理办法 | NFR8、U5 和 U6 code-summary |
| NFR9.7 | 浏览器兼容：每周跨浏览器工作流（Chromium、Firefox、WebKit）全部通过；发布说明列出各平台安装到主屏幕的限制（iOS 只能从 Safari 的分享菜单添加，Firefox 电脑版不支持安装，Android Chrome 支持安装提示）；Firefox 和 Safari 各打印一次多页报告，确认每页都有免责声明和未完成标记 | 跨浏览器工作流结果；发布说明的平台限制表；兼容走查记录 | NFR9、FR20.1、U6 code-summary |
| NFR9.8 | 安装图标：清单除 SVG 外补齐 PNG 图标（192 × 192、512 × 512、512 × 512 的 `maskable`），`index.html` 加 180 × 180 的 `apple-touch-icon`；全部随应用打包并进入 Service Worker 预缓存，不从外部加载 | `check:dist` 检查清单里的每个图标文件都在 `dist` 里且在预缓存清单里；Playwright 在 Chromium 上断言页面可安装（清单可解析、图标可加载）；iOS 主屏幕图标在兼容走查里人工确认 | US8.2、FR20.1、U1 code-summary |
| NFR10.9 | 构建可重复：同一提交在两个干净目录里各运行一次 `npm ci` 加 `npm run build`，`dist` 的文件清单和每个文件的 SHA-256 完全相同（Vite 的文件名是内容哈希，Service Worker 预缓存清单的 `revision` 也是内容哈希，不含时间戳，所以不允许任何差异；出现差异时找出原因并写进构建说明）。构建说明写清 Node 版本（`.nvmrc`）、命令和输出目录；规则核对清单写清每条规则的来源网址、核对日期和下次核对时间 | `scripts/compare-builds.mjs` 在发布前手动运行，输出比较结果写进构建说明；构建说明和规则核对清单 | NFR10 |
| NFR11.10 | 文案完整性：中英两份文案键完全一致（已有测试）；界面上没有未翻译的文字：组件测试在两种语言下渲染每个路由，断言没有出现文案键原样（形如 `xxx.yyy`）或另一种语言的固定文字 | 文案完整性测试 | NFR11、unit-of-work U8 |
| NFR14.8 | 测试：全项目行覆盖率不低于 80%，`packages/domain/src` 不低于 95%；PRD T-23（离线核心操作）、T-25（安装和替代说明）有端到端用例；U1 至 U7 黄金测试不改 | CI 覆盖率检查和端到端 | NFR14、PRD 第 10 节 |

## Sources

- U1 至 U7 的 `nfr-requirements/performance-requirements.md`、`nfr-requirements/tech-stack-decisions.md` 和 `code-generation/code-summary.md`
- `inception/requirements-analysis/requirements.md`
- `inception/units-generation/unit-of-work.md`：U8
- `inception/user-stories/stories.md`：US8.2、US8.4

## Assumptions & Open Questions

None.
