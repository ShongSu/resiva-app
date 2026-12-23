# U4 u4-citizenship-results — CI/CD 流水线（CI/CD Pipeline）

依据：U1 建立的 `.github/workflows/ci.yml` 和 `cross-browser.yml`（每次推送跑完整检查，每周跑三种浏览器）、团队实践、`construction/u4-citizenship-results/nfr-design/performance-design.md`、`security-design.md`。

## 1. 不变的部分

- 工作流文件、触发方式、权限、超时、步骤全部沿用 U1，不改 `ci.yml` 和 `cross-browser.yml`；它们运行 `npm run lint`、`test:coverage` 和 `test:e2e`，会自动使用改动后的 `eslint.config.js`。
- 验证命令仍是 `npm run verify`（产品负责人已批准）。
- 直接推送到 `main`，推送后运行 CI；只用个人账号 Shongsu，不用 `gh`；不部署。
- 边界 lint 规则沿用 U1 的配置（`packages/domain` 不依赖存储和界面）；U4 在 `eslint.config.js` 里新增的 `apps/web/src/**` 块要保留已有的 dexie 导入限制和 `NO_INNER_HTML`（每个块都复制）。
- `apps/web/package.json` 新增的开发依赖 `@resiva/test-fixtures` 是工作区内的包，`npm ci` 照常工作；`npm audit` 不受影响。
- CI 耗时没有测过的基线；U3 的 `npm run verify` 本地约 2 分钟（含端到端），U4 增加一个端到端文件和 20 人规模测试，预计仍在 20 分钟超时之内，以第一次真正在 GitHub 上运行 CI 的结果为准。20 人规模的"少于 1 秒"断言在覆盖率插桩下运行，有偶发超时的风险，所以这条断言的上限放宽到 3 秒，并只作为复杂度退化的粗检查（精确数值由 U8 实测）。
- 自动化自检（补上审阅的 Minor）：一条测试读取 `eslint.config.js` 和契约文档，断言限制导入的名字都是 `packages/domain` 实际导出的函数名；另一条测试用 ESLint 的 Node API（`ESLint.lintText`）对一段故意违规的代码（在 `apps/web/src/` 路径下直接 `new Date()`、导入 `evaluatePrResidency`、使用 `dangerouslySetInnerHTML`）运行，断言三条限制都报错，这样"后面的块覆盖了前面的块"会被测试发现；"没有传 `knownThrough` 的调用只出现在 `packages/domain` 的测试里"用一条在 `apps/web/src` 里搜索引擎函数调用点的测试断言只有 `CalculationProvider.tsx` 一处。

## 2. U4 新增的测试如何进入流水线

| 测试 | 位置 | 在哪一步运行 |
|---|---|---|
| 入籍规则、PR 规则新判断、`scanWindow`、`decide`、`knownThrough` 裁剪、`isManualReview`、`formatHalfDays`、黄金测试（PRD T-09 至 T-13、T-18、T-19，T-20 按保守口径）、打乱顺序和冻结快照的确定性测试、`isOfficialUrl`、20 人规模测试 | `packages/domain/test/` | Vitest 步骤 |
| 存储：设置读出前规范化（400、-5、"abc"、1.5、非对象行）和严格写入、`listDocumentsForProfiles`（调用次数和跳过计数）、表名集合不含结果表 | `packages/persistence/test/` | Vitest 步骤 |
| 文案：键一致、U4 命名空间的用词检查、整句输出、`formatDays` | `packages/i18n/test/` | Vitest 步骤 |
| 组件：计算日期选择器和提示、结果卡片各状态、缺失清单和"去补充"、说明面板（展开后才挂载、前 10 条）、证件区域、设置两项、跨日（注入的 `today` 加 `focus` 事件）、快照缓存不重复读取、日志不含个人数据 | `apps/web/src/features/overview/`、`apps/web/src/features/settings/`、`apps/web/src/app/` | Vitest 步骤 |
| `useToday` 的轮询 | `apps/web/src/lib/useToday.test.ts` | Vitest 步骤（只假装间隔计时器） |
| 端到端：总览（含将来的计算日期）、说明面板展开、断网展开、设置里改余量和提醒范围、证件区域；网络和 CSP 检查、axe、360 px 和 1280 px 下的无横向滚动和触摸目标 | `apps/web/e2e/overview.spec.ts` | Playwright 步骤（两个 Chromium 视口），每周工作流跑全部浏览器 |

新测试文件放在上述目录中，Vitest 和 Playwright 会自动发现。覆盖率门槛沿用：全局 80%，`packages/domain/src/**` 95%。

## 3. 性能数值和规则核实

- NFR6.14 至 NFR6.17 的数值不在每次推送的 CI 里测，U4 的 CI 只检查结构（单遍扫描的 Node 总耗时上限、缓存命中、批量读取次数、只渲染前 10 条）。精确数值由 U8 用 `apps/web/perf/` 里的脚本实测（Chromium，4 倍 CPU 降速），已写入 `unit-of-work.md` 的 U8 负责清单。
- 《规则核实清单》（`docs/rules/rules-verification.md`）是文档，不进入构建，也不参与 CI；核对结果由产品负责人手动填写，改动只涉及清单和测试数据。

## 4. 发布注意

- U4 不改数据格式，回滚方式是代码回滚：`git revert` 后推送。旧版本读到带 `documentReminderDays` 的设置记录时，会忽略这个字段（旧版本的设置结构不是严格模式，读出不报错）；回滚后只要保存过一次设置，用户选的提醒范围就会丢失，重新上线后回到默认 180；`citizenshipSafetyMarginDays` 已在 U1 存在。这只在还没有后续单元写入新数据时成立。
- U4 发布给家人使用前，用一份虚构的多人、含排除期和例外的数据在本地手动走一遍：总览、选将来的计算日期、展开说明面板、改余量和提醒范围。
- 结果里始终带"边界规则待核实"，直到产品负责人核对清单并把相应规则定义的 `boundaryStatus` 改为 `verified`；这是公开发布前的 U8 检查项。

## Sources

- U1 至 U3 的 `cicd-pipeline.md`
- `inception/practices-discovery/team-practices.md`
- `construction/u4-citizenship-results/nfr-design/performance-design.md`、`security-design.md`

## Assumptions & Open Questions

None.
