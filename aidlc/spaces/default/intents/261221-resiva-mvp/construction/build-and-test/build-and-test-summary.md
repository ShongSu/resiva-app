# Build and Test 总结（Build and Test Summary）

范围：Resiva MVP 的八个单元（u1-walking-skeleton、u2-household-profiles、u3-travel-ledger、u4-citizenship-results、u5-planner、u6-reports-backup、u7-import-calendar、u8-release）装配后的整个仓库。Scope `mvp`，Test Strategy `Standard`。

消费的上游产物：各单元的 `code-generation-plan.md`（Testing Contract）、`unit-test-instructions.md`、`code-summary.md`，以及各单元的 `nfr-requirements/*` 和 `nfr-design/*`、`docs/release/performance.md`、`rollback-check.md`、`build.md`。`nfr-design/*` 里出现的全部 NFR 编号都已在 `nfr-requirements/*` 里，没有新增可度量目标。

## 1. 总体状态

| 项 | 结果 |
|---|---|
| 构建 | 成功：`npm run build` 退出码 0（本次共运行 9 次构建，全部成功） |
| 单元和集成测试（Vitest） | 106 个文件，1,623 个测试，全部通过（Node、fake-indexeddb、jsdom；不是真实浏览器） |
| 端到端（Playwright，真实 Chromium，两个视口） | 80 个通过，0 失败，0 偶发（40 个用例乘 `chromium-mobile` 和 `chromium-desktop`） |
| `npm run verify`（产品负责人批准的验证命令） | 退出码 0 |
| 覆盖率 | 全项目行 96.65%（阈值 80%）；`packages/domain/src` 行 99.29%（阈值 95%） |
| 已知偶发测试 | 两条都没有失败，没有重跑 |
| 目标验证矩阵 | 见第 5 节：195 行（覆盖 178 个 NFR 编号和 CI 义务）；`Met` 169，`Not Met` 10（8 个性能子项加 NFR6.13，再加汇总行 NFR6.33），`Unverified` 13，`N/A` 3（CI 义务，拥有阶段 `ci-pipeline`） |
| 阶段结论 | **未通过失败判定**：存在 `Not Met` 和 `Unverified` 目标（见第 7 节）。所有命令都成功，没有执行回环（loop-back） |

命令清单、退出码、计数和覆盖率明细在 `test-results.md`。

## 2. 测试类型清单

| 类型 | 生成的文件或来源 | 说明 |
|---|---|---|
| 构建说明 | `build-instructions.md` | 本阶段生成 |
| 集成测试说明 | `integration-test-instructions.md` | Standard 策略生成 |
| 单元测试 | 各单元 `unit-test-instructions.md`（沿用） | 去重后每条命令运行一次 |
| 端到端、无障碍（axe）、离线、安装、网络和 CSP 检查 | `apps/web/e2e/*.spec.ts`（沿用） | 真实 Chromium |
| 性能 | `docs/release/performance.md`（U8 实测，沿用） | 本阶段没有重跑；见第 6 节 |
| 回滚核对 | `docs/release/rollback-check.md`（U8 实测，沿用） | 只有 Chromium |
| 性能和安全测试说明文件 | 不生成 | 这两类属于 Comprehensive 策略；性能和安全要求已由上面的测试和记录覆盖 |

## 3. 覆盖率预期

- 全项目行覆盖率不低于 80%，`packages/domain/src` 行覆盖率不低于 95%（Testing Contract；阈值写在 `vitest.config.ts`，没有调低）。
- 各单元没有各自的覆盖率目标，都沿用上面两个全项目阈值。`packages/domain/src` 的 95% 有自己的阈值和单独核对（见 `test-results.md` 第 4 节）。
- 实测：全项目行 96.65%（5,896 / 6,100），语句 94.93%，分支 87.65%，函数 95.41%；`packages/domain/src` 行 99.29%（1,389 / 1,399）。

## 4. 浏览器证据范围

- 真实浏览器：Chromium 161（Playwright 1.66.1），两个视口。端到端、axe、离线、安装、网络请求、CSP 和打印以外的页面行为目标都在这里运行。
- jsdom（DOM 模拟器）：全部组件和页面测试。这些是集成证据，不算浏览器证据。
- Node：规则、存储（fake-indexeddb）、脚本测试。
- Firefox 和 WebKit：本机不运行，由每周跨浏览器工作流（`.github/workflows/cross-browser.yml`）运行；需要这两种引擎的目标记为 `Unverified`。

## 5. Target Verification Matrix（目标验证矩阵）

### 5.1 简写

来源简写：`U<n>P` = `construction/u<n>-*/nfr-requirements/performance-requirements.md`，`U<n>S` = 同目录 `security-requirements.md`，`U<n>T` = 同目录 `tech-stack-decisions.md`。

证据简写：

| 简写 | 内容 |
|---|---|
| VT | 全项目 Vitest 覆盖率运行（命令 C02，1,623 个测试通过；Node、fake-indexeddb、jsdom） |
| E2E | 全部 Chromium 端到端（命令 C19，80 个通过；真实 Chromium，360 px 级和 1280 px 级两个视口） |
| LINT | `npm run verify` 里的 `format:check`、`lint`、`typecheck`（命令 C27，退出码 0） |
| DIST | `npm run check:dist`（命令 C17，通过） |
| PERF | `docs/release/performance.md`（U8 实测，Chromium，4 倍降速，5 次取中位数；本阶段没有重跑） |
| RB | `docs/release/rollback-check.md`（U8 实测，Chromium；本阶段没有重跑） |
| REV-U<n> | `construction/u<n>-*/code-generation/reviews/review-01.md`，结论 READY（只用于原验证方式是"代码审阅"的目标，并同时给出自动检查） |

命令编号 C01 至 C27 见 `test-results.md`。"拥有阶段"为 `build-and-test` 表示本阶段已执行检查；`none scheduled` 表示计划里没有后续阶段负责。

### 5.2 已由产品负责人作出的决定（只记录，不重开）

- 性能（U8 NFR6.33）：NFR6.10 筛选 1030 ms（目标 300 ms）、NFR6.10 搜索 167 ms（100 ms）、NFR6.17 252 ms（100 ms）、NFR6.18 全部 1184 ms（1000 ms）、NFR6.18 第一个人 341 ms（300 ms）、NFR6.20 最长任务 68 ms（50 ms）、NFR6.22 1545 ms（1000 ms）、NFR6.29 恢复 4631 ms（4000 ms）记为 `Not Met`。产品负责人在 Code Generation 选择记为已知问题、以后再优化；NFR6.13（分页或虚拟滚动）与它们一起推迟。裁决保持 `Not Met`，没有放宽任何目标。`docs/release/release-notes.md` 的"性能结论"一节已列出这些项。
- 规则：两条规则（PR 居住义务、入籍实际居住）的 `boundaryStatus` 保持 `pending`，是设计如此（发布前由产品负责人核实），不是测试失败。
- 依赖托管的目标（HTTPS、响应头）：托管还没选定，属于以后的发布工作。`aidlc-state.md` 里 Operation 阶段（4.1 至 4.7）全部 SKIP，`ci-pipeline`（3.7）是 EXECUTE 但只负责 CI 配置，没有后续阶段负责这些目标，所以记为 `Unverified` 并写明原因。
- 人工走查（VoiceOver、200% 缩放、纯键盘、Firefox 和 Safari 打印、iOS 主屏幕图标、产品负责人签字）没有做；计划里没有后续阶段负责，记为 `Unverified`。
- CI 义务：`aidlc-state.md` 里 `ci-pipeline` 是 `EXECUTE`，复选框为 `[ ]`（还在后面），所以 CI 义务拥有阶段为 `ci-pipeline`，裁决 `N/A`，原因是"CI Pipeline, later in this plan, sets up CI to run these tests before merge"。

### 5.3 矩阵

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| CI-OBL | 各单元 Testing Contract `scope_floor` | Run the selected tests in CI before merge；CI 里覆盖率低于 80% 即失败（NFR14.x 的 CI 部分） | CI Pipeline, later in this plan, sets up CI to run these tests before merge | `aidlc-state.md`：`ci-pipeline — EXECUTE`，复选框 `[ ]` | ci-pipeline | N/A |
| NFR1.1 | U1S | 无含人员数据的网络请求；首次加载后除更新检查外无请求 | 通过：请求都在本站，请求里无测试数据 | E2E（`network-and-csp.spec.ts`，Chromium） | build-and-test | Met |
| NFR1.2 | U1S | 无统计、追踪、外部字体、图标、脚本 | 无外部资源；CSP 阻止外部资源，全部端到端无 CSP 违规 | E2E、DIST、REV-U1 | build-and-test | Met |
| NFR1.3 | U2S | U2 无新增网络请求，覆盖人员详情和删除 | 通过 | E2E（`household.spec.ts`） | build-and-test | Met |
| NFR1.4 | U3S | U3 无新增网络请求；国家名用 `Intl.DisplayNames` | 通过 | E2E（`trips.spec.ts`）、VT | build-and-test | Met |
| NFR1.5 | U4S | U4 无新增网络请求；断网时说明面板正常 | 通过 | E2E（`overview.spec.ts` 断网用例） | build-and-test | Met |
| NFR1.6 | U5S | U5 无新增请求；Worker 同源、离线可用、CSP 允许 | 通过 | E2E（`planner.spec.ts` 断网用例）、DIST | build-and-test | Met |
| NFR1.7 | U7S | U7 无新增请求；断网下可导入和看日历 | 通过 | E2E（`import-calendar.spec.ts`） | build-and-test | Met |
| NFR1.8 | U6S | U6 无新增请求；备份、CSV、恢复、重置、报告断网可用 | 通过 | E2E（`backup-reports.spec.ts` 断网用例） | build-and-test | Met |
| NFR1.9 | U8S | U8 无新增请求；外部链接有 `rel="noopener noreferrer"` 且在固定清单；规则来源、安装、关于断网正常 | 通过 | VT（`OfficialLink.test.tsx`，jsdom）、E2E（`install-offline.spec.ts`） | build-and-test | Met |
| NFR2.1 | U1S | 生产 CSP meta 是 `<head>` 首个子元素；端到端无 CSP 违规 | 通过 | DIST、E2E（`network-and-csp.spec.ts`） | build-and-test | Met |
| NFR2.2 | U1S | 禁止 `dangerouslySetInnerHTML`（ESLint） | `lint` 退出码 0；`eslintGuards.test.ts` 通过 | LINT、VT | build-and-test | Met |
| NFR2.3 | U1S | 写入和读出都经 zod 校验，非法输入返回 `VALIDATION_FAILED` | 通过 | VT（存储和契约测试） | build-and-test | Met |
| NFR2.4 | U1S | CI 用 `npm ci` 安装，依赖由锁文件锁定 | CI Pipeline, later in this plan, sets up CI to run these tests before merge | `aidlc-state.md`：`ci-pipeline` 复选框 `[ ]`；锁文件存在（`licenses:check` 读取通过） | ci-pipeline | N/A |
| NFR2.5 | U1S | CI 运行 `npm audit --audit-level=high`，高危即失败；开启 Dependabot | CI Pipeline, later in this plan, sets up CI to run these tests before merge（CI 配置和仓库设置） | `aidlc-state.md`：`ci-pipeline` 复选框 `[ ]` | ci-pipeline | N/A |
| NFR2.5-local | U1S（本地部分） | 生产依赖无高危和严重漏洞 | 0 个漏洞（任何级别），0 个例外 | `npm run verify` 内的 `audit:check`（C27） | build-and-test | Met |
| NFR2.6 | U1S | 代码和配置无密钥或令牌 | 无发现 | REV-U1 至 REV-U8（审阅），`lint` 通过 | build-and-test | Met |
| NFR2.7 | U1S | 托管网站使用 HTTPS（选定托管时落实） | 托管还没选定，无网址可检查 | `docs/release/hosting-checklist.md`（状态：暂不执行）；Operation 阶段全部 SKIP，计划里没有后续阶段负责 | none scheduled | Unverified |
| NFR2.8 | U2S | 备注 500、昵称 40 字符上限，zod 校验 | 通过 | VT | build-and-test | Met |
| NFR2.9 | U2S | 存储接口拒绝已归档的人加入新出行（`PERSON_ARCHIVED`） | 通过 | VT（`householdFacts-u2.test.ts`、`trips-u3.test.ts`） | build-and-test | Met |
| NFR2.10 | U3S | 目的 200、备注 2000 字符上限 | 通过 | VT | build-and-test | Met |
| NFR2.11 | U3S | 目的地只存有效国家代码，日期必须有效 | 通过 | VT（`trips-u3.test.ts`、`countries.test.ts`） | build-and-test | Met |
| NFR2.12 | U3S | 编辑和新增同行人时存储接口执行归档规则，只检查新加入的人 | 通过 | VT | build-and-test | Met |
| NFR2.13 | U4S | 设置写入严格、读出宽松 | 通过 | VT（`settings-u4.test.ts`） | build-and-test | Met |
| NFR2.14 | U4S | 来源链接只来自内置规则定义，`https:` 且在域名白名单，`rel="noopener noreferrer"` | 通过 | VT（规则定义链接测试，`OfficialLink.test.tsx`） | build-and-test | Met |
| NFR2.15 | U4S | 计算日期有效、不早于 1900-01-01、不晚于今天起 5 年，无效时不调用引擎 | 通过 | VT（`OverviewPage` 组件测试，jsdom）、E2E（`overview.spec.ts`） | build-and-test | Met |
| NFR2.16 | U5S | 计划数据在存储接口和界面两处校验；读出宽松并计数 | 通过 | VT（`planner-u5.test.ts`）、RB（步骤 3） | build-and-test | Met |
| NFR2.17 | U5S | 最多 200 条计划（第 201 条 `LIMIT_REACHED`）、最多勾选 10 条、评估日期最多 3 个 | 通过 | VT | build-and-test | Met |
| NFR2.18 | U7S | CSV 超过 1,048,576 字节不读取，UTF-8 严格解码，只接受 `.csv` | 通过 | VT（`import-u7.test.ts`、导入组件测试） | build-and-test | Met |
| NFR2.19 | U7S | CSV 解析器单遍状态机，5,001 行立即停止，NUL 和未闭合引号报 `INVALID_FILE` | 通过 | VT（`packages/domain/test/import`） | build-and-test | Met |
| NFR2.20 | U7S | 文件内重叠按排序一次扫描，结果与两两比较参考实现一致；5,000 行同一人少于 1 秒（Node） | 通过 | VT | build-and-test | Met |
| NFR2.21 | U6S | 恢复文件大于 50 MB 不读取，严格解码，只用 `JSON.parse`，逐项检查 | 通过 | VT（`backup-check.test.ts`、`backup-u6.test.ts`） | build-and-test | Met |
| NFR2.22 | U6S | CSV 导出防公式注入，RFC 4180，UTF-8 BOM，导入导出对称 | 通过 | VT（`backup-u6.test.ts`、`packages/domain/test/import`） | build-and-test | Met |
| NFR2.23 | U8S | 生产产物无 `.map`、无测试夹具和 `e2e/` 文件；CSP 为生产版本 | `check:dist passed`：CSP meta 在首位，29 个预缓存文件都在本站 | DIST；发布清单里的"公开仓库前扫描"由产品负责人在公开前执行，不属于本阶段目标 | build-and-test | Met |
| NFR2.24 | U8S | 许可证列表由锁文件生成；允许清单；SPDX 判定；不合格时构建失败 | 43 个生产依赖，许可证都在允许清单内 | C18（`licenses:check`）、C15（`scripts` 项目 81 个测试） | build-and-test | Met |
| NFR2.25 | U8S | HTTPS 和 HTTP 跳转；托管支持时设五个响应头；不支持时发布说明写明点击劫持风险 | 托管还没选定，无网址可检查；发布说明里"点击劫持风险"仍是占位 | `docs/release/hosting-checklist.md`（暂不执行）、`release-notes.md`；Operation 阶段全部 SKIP，计划里没有后续阶段负责 | none scheduled | Unverified |
| NFR3.1 | U1S | 引导和设置说明浏览器存储不等于加密，建议开启锁屏 | 通过 | VT、E2E（`onboarding.spec.ts`） | build-and-test | Met |
| NFR3.2 | U1S | 首次保存后申请持久存储；被拒时只显示状态 | 通过 | VT（模拟 `navigator.storage.persist`） | build-and-test | Met |
| NFR3.3 | U2S | 永久删除前二次确认，默认焦点在"取消"，取消不改数据 | 通过 | VT、E2E（`household.spec.ts`） | build-and-test | Met |
| NFR3.4 | U2S | 删除一个人时全部表的记录在同一事务里删除 | 通过 | VT（`householdFacts-u2.test.ts`） | build-and-test | Met |
| NFR3.5 | U2S | 证件只有类型、到期日、昵称，没有证件号字段 | 通过 | VT（组件测试，jsdom） | build-and-test | Met |
| NFR3.6 | U3S | 改和删共享出行前先问范围并显示预览；预览失败时"确认"禁用 | 通过 | VT、E2E（`trips.spec.ts`） | build-and-test | Met |
| NFR3.7 | U4S | 计算结果不写入任何存储 | 通过 | VT（`settings-u4.test.ts`：表名集合固定，无结果字段） | build-and-test | Met |
| NFR3.8 | U5S | 规划结果不写入存储；只新增三张表 | 通过 | VT（`planner-u5.test.ts`，升级测试） | build-and-test | Met |
| NFR3.9 | U7S | 原始文件和解析结果只在内存；不新建表，数据格式版本不变 | 通过 | VT（`import-u7.test.ts`） | build-and-test | Met |
| NFR3.10 | U6S | 导出前提示未加密；文件名只含日期；备份内容不进 `localStorage`、网址 | 通过 | VT、E2E（`backup-reports.spec.ts`） | build-and-test | Met |
| NFR3.11 | U8S | "关于"和隐私说明里有三句敏感数据说明 | 通过 | VT（`apps/web/src/features/settings`，jsdom） | build-and-test | Met |
| NFR4.1 | U1T | U1 页面通过 axe，无严重问题；键盘可完成流程 | 通过 | E2E（`onboarding.spec.ts`、`release-a11y.spec.ts`，Chromium） | build-and-test | Met |
| NFR4.2 | U2T | 人员详情和两个确认框通过 axe | 通过 | E2E（`household.spec.ts`） | build-and-test | Met |
| NFR4.3 | U3T | 出行页和各对话框通过 axe；纯键盘完成"添加共享出行"和"取消删除" | 通过 | E2E（`trips.spec.ts`） | build-and-test | Met |
| NFR4.4 | U4T | 总览和设置通过 axe；说明面板展开状态对读屏可见 | 通过 | E2E（`overview.spec.ts`）、VT | build-and-test | Met |
| NFR4.5 | U5T | "计划"标签和对话框通过 axe；`aria-live` 读出 | 通过 | E2E（`planner.spec.ts`）、VT | build-and-test | Met |
| NFR4.6 | U7T | 导入对话框和日历通过 axe；键盘操作 | 通过 | E2E（`import-calendar.spec.ts`）、VT | build-and-test | Met |
| NFR4.7 | U6T | 报告页、备份、恢复、重置对话框通过 axe | 通过 | E2E（`backup-reports.spec.ts`） | build-and-test | Met |
| NFR4.8a | U8T | axe 扫描每个路由和每个对话框，无严重或较严重问题 | 通过 | E2E（`release-a11y.spec.ts`，Chromium，两个视口） | build-and-test | Met |
| NFR4.8b | U8T | 纯键盘走查、VoiceOver 走查、200% 缩放走查，产品负责人签字 | 没有做：`accessibility-walkthrough.md` 的表格和确认都是空的 | `docs/release/accessibility-walkthrough.md`；计划里没有后续阶段负责 | none scheduled | Unverified |
| NFR5.1 | U1P | 360 px 到桌面都能用，触摸目标不小于 44 × 44 px | 通过 | E2E（`chromium-mobile`、`chromium-desktop`） | build-and-test | Met |
| NFR5.2 | U2P | 人员详情分组在 360 px 不截断，触摸目标不小于 44 × 44 px | 通过 | E2E（`household.spec.ts`、`release-a11y.spec.ts`） | build-and-test | Met |
| NFR5.3 | U3P | 出行页、表单、对话框在 360 px 不截断，无横向滚动 | 通过 | E2E（`trips.spec.ts`） | build-and-test | Met |
| NFR5.4 | U4P | 总览和设置在 360 px 无横向滚动 | 通过 | E2E（`overview.spec.ts`） | build-and-test | Met |
| NFR5.5 | U5P | "计划"标签和对话框在 360 px 无横向滚动 | 通过 | E2E（`planner.spec.ts`） | build-and-test | Met |
| NFR5.6 | U7P | 导入对话框、预览、日历在 360 px 无横向滚动，日历格不小于 44 px | 通过 | E2E（`import-calendar.spec.ts`） | build-and-test | Met |
| NFR5.7 | U6P | 报告页和对话框在 360 px 不截断；打印样式在 A4 和 Letter 隐藏导航、每页有免责声明 | 通过（Chromium `emulateMedia` 和 `page.pdf()`） | E2E（`backup-reports.spec.ts`） | build-and-test | Met |
| NFR5.8 | U8T | 全部路由在 360 px 无横向滚动，交互元素不小于 44 × 44 px | 通过 | E2E（`release-a11y.spec.ts`） | build-and-test | Met |
| NFR6.1 | U1P | 一个人的两条规则重新计算，第一张卡片出现少于 250 ms（4 倍降速） | 19 ms | PERF | build-and-test | Met |
| NFR6.2 | U1P | 打开总览到全部人的结果出现少于 2 秒 | 615 ms | PERF | build-and-test | Met |
| NFR6.3 | U1P | 每次计算只遍历一次计算范围，不做每天乘每条记录的嵌套循环 | 一人两条规则最早达标加最晚返回合计 42 ms；规则测试通过 | PERF（NFR6.19）、VT、REV-U1 | build-and-test | Met |
| NFR6.4 | U1P | 只让受影响的人的计算缓存失效 | 通过 | VT（`CalculationProvider.test.tsx`，jsdom） | build-and-test | Met |
| NFR6.5 | U1P | "整天在外"实时显示，只算两个日期之差，不读存储 | 通过 | VT | build-and-test | Met |
| NFR6.6 | U2P | 打开人员详情少于 1 秒 | 110 ms | PERF | build-and-test | Met |
| NFR6.7 | U2P | 删除预览统计少于 500 ms，按索引查询 | 98 ms；索引查询测试通过 | PERF、VT | build-and-test | Met |
| NFR6.8 | U2P | 每次写入只发一条 `DataChanged`，只含相关人员 | 通过 | VT | build-and-test | Met |
| NFR6.9 | U3P | 打开出行页到列表出现少于 1 秒（1,500 条参与记录） | 268 ms | PERF | build-and-test | Met |
| NFR6.10-filter | U3P | 改一个筛选条件到列表更新少于 300 ms | 1030 ms | PERF；产品负责人在 Code Generation 选择记为已知问题、以后优化；`release-notes.md` 已列出 | build-and-test | Not Met |
| NFR6.10-search | U3P | 输入一个搜索字符到列表更新少于 100 ms | 167 ms | PERF；同上 | build-and-test | Not Met |
| NFR6.10-struct | U3P | 筛选只调用一次 `listTrips`，搜索不触发存储读取，批量取数 | 通过 | VT（`trips-u3.test.ts`、`apps/web/src/features/trips`） | build-and-test | Met |
| NFR6.11 | U3P | 保存、编辑、删除只让涉及的人的缓存失效，只发一条 `DataChanged` | 通过 | VT | build-and-test | Met |
| NFR6.12 | U3P | `previewTripChange` 只读、按索引查询 | 通过 | VT | build-and-test | Met |
| NFR6.13 | U3P、U8T | 1,500 条参与记录下 NFR6.9 或 NFR6.10 未达标时，给出行列表加分页或虚拟滚动后重测 | NFR6.10 未达标；分页或虚拟滚动没有做，随上面各项一起推迟到以后优化 | PERF（"NFR6.13"一节）；产品负责人决定 | build-and-test | Not Met |
| NFR6.14 | U4P | 两条规则合计：一个人少于 10 ms（桌面）；20 人约 800 ms 以内（4 倍降速） | 245 ms（20 人） | PERF、VT（Node 基准少于 1 秒） | build-and-test | Met |
| NFR6.15 | U4P | 改计算日期到 20 人全部更新少于 1 秒；改安全余量不重新计算规则 | 第一张卡片 248 ms；缓存失效测试通过 | PERF、VT | build-and-test | Met |
| NFR6.16 | U4P | "显示全部"展开少于 200 ms；收起时区间行不超过 10 条 | 5 ms；组件测试通过 | PERF、VT | build-and-test | Met |
| NFR6.17 | U4P | 证件提醒区域出现少于 100 ms（20 人，每人 20 个证件） | 252 ms | PERF；产品负责人记为已知问题、以后优化 | build-and-test | Not Met |
| NFR6.17-struct | U4P | 证件读取次数固定，不随人数增长 | 通过 | VT（存储测试，5 人和 20 人相同） | build-and-test | Met |
| NFR6.18-all | U5P | 20 人、3 个评估日期，对比表全部更新少于 1 秒（4 倍降速） | 1184 ms | PERF；产品负责人记为已知问题、以后优化 | build-and-test | Not Met |
| NFR6.18-first | U5P | 第一个人的结果出现少于 300 ms | 341 ms | PERF；同上 | build-and-test | Not Met |
| NFR6.18-struct | U5P | CI 基准：不降速 Node 里同样规模纯计算少于 1 秒 | 通过 | VT | build-and-test | Met |
| NFR6.19 | U5P | 搜满五年的最早达标日期加最晚返回日期合计少于 2 秒；与逐日参考实现结果相同 | 42 ms；对照测试通过 | PERF、VT | build-and-test | Met |
| NFR6.20-longtask | U5P | 搜索期间主线程最长长任务不超过 50 ms | 68 ms | PERF；产品负责人记为已知问题、以后优化 | build-and-test | Not Met |
| NFR6.20-response | U5P | 搜索期间点击勾选框 200 ms 内有反应 | 80 ms | PERF | build-and-test | Met |
| NFR6.20-struct | U5P | 搜索未完成时对比表已显示 | 通过 | VT（`apps/web/src/features/planner`，jsdom） | build-and-test | Met |
| NFR6.21 | U5P | 旧的对比和搜索作废，连续改动五次只显示最后一次 | 通过 | VT（假定时器） | build-and-test | Met |
| NFR6.22 | U5P | 200 条计划时"计划"标签首屏渲染少于 1 秒 | 1545 ms | PERF；产品负责人记为已知问题、以后优化 | build-and-test | Not Met |
| NFR6.22-struct | U5P | 200 条夹具渲染并通过 axe | 通过 | VT、E2E | build-and-test | Met |
| NFR6.23 | U7P | 选好文件到导入预览出现少于 2 秒（5,000 行） | 1876 ms | PERF | build-and-test | Met |
| NFR6.24 | U7P | 5,000 行导入写入事务少于 4 秒（含恢复点） | 2098 ms；一次导入只调用一次 `loadPlanContext` | PERF、VT | build-and-test | Met |
| NFR6.25 | U7P | 日历换月到网格更新少于 200 ms | 8 ms | PERF、VT | build-and-test | Met |
| NFR6.26 | U7P | 预览展开一块少于 500 ms；首屏行元素不超过 200 个 | 431 ms；组件测试通过 | PERF、VT | build-and-test | Met |
| NFR6.27 | U6P | 导出完整备份少于 2 秒 | 1066 ms；每张表读取一次 | PERF、VT | build-and-test | Met |
| NFR6.28 | U6P | 恢复：选好文件到预览出现少于 3 秒 | 456 ms | PERF、VT | build-and-test | Met |
| NFR6.29-restore | U6P | 恢复写入事务少于 4 秒 | 4631 ms | PERF；产品负责人记为已知问题、以后优化 | build-and-test | Not Met |
| NFR6.29-reset | U6P | 重置写入事务少于 4 秒 | 1142 ms | PERF | build-and-test | Met |
| NFR6.29-struct | U6P | 每张数据表 `clear` 和 `bulkAdd` 各一次，恢复点表 `add` 一次 | 通过 | VT（存储测试统计调用次数） | build-and-test | Met |
| NFR6.30 | U6P | 全家 CSV 导出少于 1 秒 | 21 ms | PERF、VT | build-and-test | Met |
| NFR6.31 | U6P | 打开报告页到报告预览出现少于 1.5 秒 | 267 ms | PERF | build-and-test | Met |
| NFR6.32 | U6P | 5,000 行导入（含导入前恢复点）少于 4 秒 | 2098 ms | PERF、VT | build-and-test | Met |
| NFR6.33 | U8T | 发布前性能实测，逐项达到各自目标（汇总行；8 个子项见上，不重复计数） | 27 个测量项：19 达到，2 已知偏离，6 需要优化，0 无效；按产品负责人的裁决 8 项为 `Not Met` | PERF | build-and-test | Not Met |
| NFR6.34 | U8T | 首屏 JS gzip 合计不超过 300 kB | 249,551 字节（815,159 字节原始），上限 307,200 | DIST | build-and-test | Met |
| NFR7.1 | U1P | 20 人规模下计算结果与小规模等价数据一致 | 一致，不一致 0 | PERF、VT | build-and-test | Met |
| NFR7.2 | U2P | 50 段身份、50 段例外、20 个证件时列表照常显示，重叠检查正确 | 通过 | VT | build-and-test | Met |
| NFR7.3 | U3P | 1,000 次出行重叠检查、10 人共享出行保存、编辑、删除正确 | 通过 | VT | build-and-test | Met |
| NFR7.4 | U4P | 20 人规模规则结果与手算黄金值一致，总览通过 axe | 通过 | VT（黄金测试）、E2E | build-and-test | Met |
| NFR7.5 | U5P | 计划上限 200，第 11 个勾选框不可用，规模下结果正确 | 通过 | VT | build-and-test | Met |
| NFR7.6 | U7P | 第 5,001 行和 1 MB 加 1 字节被拒绝，规模下结果正确 | 通过 | VT | build-and-test | Met |
| NFR7.7 | U6P | 恢复文件上限 50 MB；导出超限不下载；恢复点最多 3 个 | 通过 | VT | build-and-test | Met |
| NFR8.1 | U1T | 每个写操作在一个事务里，失败整体回滚 | 通过 | VT（`packages/persistence/test`） | build-and-test | Met |
| NFR8.2 | U2T | 删除、归档和新增写操作在一个 Dexie 事务里，失败回滚 | 通过 | VT | build-and-test | Met |
| NFR8.3 | U2T | 数据格式 1 升到 2 保留全部数据，升级失败回滚 | 通过 | VT（`migrations.test.ts`） | build-and-test | Met |
| NFR8.4 | U3S | 共享出行保存、编辑、删除在一个事务里，失败整次不生效 | 通过 | VT（`trips-u3.test.ts`） | build-and-test | Met |
| NFR8.5 | U3S | 预览和应用共用一个纯函数；`basis` 在事务内重算，数据变了拒绝 | 通过 | VT | build-and-test | Met |
| NFR8.6 | U4S | 结果对象和文案无 `isEligible`、`eligible`、`qualified`；`needs-review` 卡片不显示天数 | 通过 | VT、`wording-release.test.ts`（C13） | build-and-test | Met |
| NFR8.7 | U4S | 规则计算是纯函数，打乱顺序结果相等 | 通过 | VT（`packages/domain/test`） | build-and-test | Met |
| NFR8.8 | U5S | 计划永远不进入实际结果 | 通过 | VT、`eslintGuards.test.ts` | build-and-test | Met |
| NFR8.9 | U5S | `convertToActual` 是一个事务，重复调用只生成一条出行 | 通过 | VT（`planner-u5.test.ts`） | build-and-test | Met |
| NFR8.10 | U5S | `deletePerson` 同一事务删除此人的计划参与记录 | 通过 | VT | build-and-test | Met |
| NFR8.11 | U5S | 规划计算是纯函数，`needs-review` 时不给日期或天数 | 通过 | VT | build-and-test | Met |
| NFR8.12 | U7S | 导入是一个事务，失败整体回滚，提交后才发通知 | 通过 | VT（`import-u7.test.ts`） | build-and-test | Met |
| NFR8.13 | U7S | 确认时重新检查（`STALE`），批次标记唯一 | 通过 | VT | build-and-test | Met |
| NFR8.14 | U7S | 日历用 `normalizeDays`，不显示规则结论 | 通过 | VT（`calendar-u7.test.ts`） | build-and-test | Met |
| NFR8.15 | U6S | `replaceAll` 一个事务，各步失败整体回滚，成功后才发通知 | 通过 | VT（`backup-u6.test.ts`） | build-and-test | Met |
| NFR8.16 | U6S | `resetAll` 一个事务，重置后写入新的 Household 和默认设置 | 通过 | VT、E2E | build-and-test | Met |
| NFR8.17 | U6S | 导出、重置、恢复往返后 13 张表逐行相等，同日结果相等 | 通过 | VT（`backup-roundtrip.test.ts`）、E2E（`backup-reports.spec.ts`） | build-and-test | Met |
| NFR8.18 | U6S | 恢复点最多 3 个，导入前恢复点随事务回滚 | 通过 | VT | build-and-test | Met |
| NFR8.19 | U6S | 恢复点保存原样行，损坏行也留在恢复点里 | 通过 | VT | build-and-test | Met |
| NFR8.20 | U6S | `replaceAll` 入口再校验；版本 4 升级失败时旧数据不变 | 通过 | VT、RB（步骤 2，Chromium） | build-and-test | Met |
| NFR8.21 | U6S | 恢复和重置确认步骤提示关闭其他标签页 | 通过 | VT（jsdom） | build-and-test | Met |
| NFR8.22 | U8T | Chromium、Firefox、WebKit 各做一次回滚核对（三个步骤），产品负责人签字 | Chromium 三个步骤通过；Firefox 和 WebKit 没有运行（本机没有这两种引擎）；签字栏是空的 | RB（Chromium）；计划里没有后续阶段在这两种引擎上运行 | none scheduled | Unverified |
| NFR9.1 | U1T | Playwright 至少在 Chromium、Firefox、WebKit 上跑 U1 端到端流程（CI 配置） | Chromium 通过（E2E）；Firefox 和 WebKit 本机没有运行，由每周跨浏览器工作流负责，本阶段没有它的结果 | E2E（只有 Chromium）；`.github/workflows/cross-browser.yml` | none scheduled | Unverified |
| NFR9.2 | U4T | U4 只用 U1 已支持的浏览器能力；每周跨浏览器工作流覆盖 U4 用例 | Chromium 通过；Firefox 和 WebKit 没有运行 | E2E；同上 | none scheduled | Unverified |
| NFR9.3 | U4T | 规则定义随应用打包，断网可用；核实清单不进构建产物 | 通过 | DIST、E2E（`overview.spec.ts` 断网用例） | build-and-test | Met |
| NFR9.4 | U5T | 模块 Worker，不支持时退回主线程；每周跨浏览器工作流覆盖 U5 用例 | 两种路径的单元测试通过（VT）；Firefox 和 WebKit 没有运行 | VT、E2E（只有 Chromium） | none scheduled | Unverified |
| NFR9.5 | U7T | U7 只用已支持的浏览器能力；每周跨浏览器工作流覆盖 U7 用例 | Chromium 通过；Firefox 和 WebKit 没有运行 | E2E；同上 | none scheduled | Unverified |
| NFR9.6 | U6T | 打印在 Chromium、Firefox、WebKit 上都能打开打印对话框；每周跨浏览器工作流覆盖 U6 用例 | Chromium 通过；Firefox 和 WebKit 没有运行 | E2E；同上 | none scheduled | Unverified |
| NFR9.7a | U8T | 每周跨浏览器工作流（Chromium、Firefox、WebKit）全部通过 | 本阶段没有该工作流的结果；Firefox 和 WebKit 没有在本机运行 | `.github/workflows/cross-browser.yml` | none scheduled | Unverified |
| NFR9.7b | U8T | Firefox 和 Safari 各打印一次多页报告，每页有免责声明和未完成标记 | 没有做：`compatibility-walkthrough.md` 表格是空的 | `docs/release/compatibility-walkthrough.md` | none scheduled | Unverified |
| NFR9.7c | U8T | 发布说明列出各平台安装限制表 | 已列出（iOS、Firefox 电脑版、Android Chrome、电脑版 Chrome 和 Edge） | `docs/release/release-notes.md` | build-and-test | Met |
| NFR9.8a | U8T | 清单补齐 192、512、512 maskable PNG 图标和 180 的 `apple-touch-icon`，都在预缓存；页面可安装（Chromium） | 通过 | DIST、E2E（`install-offline.spec.ts`，Chromium） | build-and-test | Met |
| NFR9.8b | U8T | iOS 主屏幕图标人工确认 | 没有做：`compatibility-walkthrough.md` 的安装表是空的 | `docs/release/compatibility-walkthrough.md` | none scheduled | Unverified |
| NFR10.1 | U1S | `packages/domain` 不引用界面、存储、浏览器 API 或 Capacitor（ESLint 边界规则） | `lint` 退出码 0 | LINT | build-and-test | Met |
| NFR10.2 | U1S | 提交和推送只用个人 GitHub 账号，不用 `gh` | 仓库本地身份与 `project.md` Mandated 一致；远程为 `git@github.com:ShongSu/resiva-app.git` | `git config` 和 `git remote -v`（只读） | build-and-test | Met |
| NFR10.3 | U2T | 新增代码通过边界 lint 规则 | `lint` 退出码 0 | LINT | build-and-test | Met |
| NFR10.4 | U3T | 校验、预览逻辑在 `packages/domain`，存储在 `packages/persistence` | `lint` 退出码 0 | LINT、REV-U3 | build-and-test | Met |
| NFR10.5 | U4T | 规则判断只在 `packages/domain`，界面无规则分支 | `lint` 退出码 0；`eslintGuards.test.ts` 通过 | LINT、VT | build-and-test | Met |
| NFR10.6 | U5T | 规划判断只在 `packages/domain`；只有一个提供者调用规划计算 | 通过 | LINT、VT（`eslintGuards.test.ts`） | build-and-test | Met |
| NFR10.7 | U7T | CSV 解析和日历汇总在 `packages/domain`，不依赖浏览器接口 | 通过 | LINT、REV-U7 | build-and-test | Met |
| NFR10.8 | U6T | 备份检查在 `packages/persistence`，CSV 和报告事实在 `packages/domain`，`apps/web` 不直接用 dexie | 通过 | LINT、VT（`eslintGuards.test.ts`） | build-and-test | Met |
| NFR10.9 | U8T | 同一提交两次干净构建，文件清单和 SHA-256 完全相同 | `docs/release/build.md` 记录 2026-12-26，提交 `6d2a8278a583`，文件数 32，结果相同；本阶段没有重跑，只验证了当前构建可重复生成并通过 `check:dist` | `docs/release/build.md`、DIST | build-and-test | Met |
| NFR11.1 | U1T | 界面文字来自翻译键，en-CA 和 zh-Hans 键一一对应 | 通过 | VT（`i18n.test.ts`） | build-and-test | Met |
| NFR11.2 | U2T | U2 界面文字两种语言键一致 | 通过 | VT | build-and-test | Met |
| NFR11.3 | U3T | U3 文案键一致，整句插值 | 通过 | VT | build-and-test | Met |
| NFR11.4 | U3T | 国家代码清单有效，两种语言都能解析出名称 | 通过 | VT（`countries.test.ts`） | build-and-test | Met |
| NFR11.5 | U4T | `result.*` 等命名空间中文无"合格"，英文无 `eligible`、`qualified` | 通过 | VT（`wording-release.test.ts`，C13） | build-and-test | Met |
| NFR11.6 | U4T | 天数显示：整数不带小数，半天一位小数，按语言格式化 | 通过 | VT | build-and-test | Met |
| NFR11.7 | U5T | `planner.*` 文案键一致，差值带正负号 | 通过 | VT | build-and-test | Met |
| NFR11.8 | U7T | `import.*`、`calendar.*` 文案键一致；模板和导入用 UTF-8 带 BOM | 通过 | VT | build-and-test | Met |
| NFR11.9 | U6T | `reports.*`、`backup.*`、`privacy.*` 文案键一致；重置确认文字随语言 | 通过 | VT | build-and-test | Met |
| NFR11.10 | U8T | 两种语言渲染每个路由，无文案键原样或另一种语言的固定文字 | 通过 | VT（`i18nCompleteness.test.tsx`，C16） | build-and-test | Met |
| NFR12.1 | U1S | 不用 `console.log` 输出人员、身份、出行数据（ESLint） | `lint` 退出码 0 | LINT | build-and-test | Met |
| NFR12.2 | U1S | 测试数据只用虚构人物，仓库无真实个人数据 | 夹具虚构名字测试通过（8 个） | C14（`fixtureSentinels.test.ts`）、REV-U1 | build-and-test | Met |
| NFR12.3 | U1S | 敏感数据不进入网址 | 无发现；路由只用随机 id | REV-U1 至 REV-U8（审阅）、E2E | build-and-test | Met |
| NFR12.4 | U2S | 删除、归档、校验失败只用 `logErrorCode` | 通过 | VT | build-and-test | Met |
| NFR12.5 | U3S | 出行失败只输出错误代码，筛选和搜索条件不写入网址、存储、日志 | 通过 | VT（断言控制台输出） | build-and-test | Met |
| NFR12.6 | U4S | 计算、设置、证件失败只输出错误代码 | 通过 | VT | build-and-test | Met |
| NFR12.7 | U5S | 计划失败只输出错误代码 | 通过 | VT | build-and-test | Met |
| NFR12.8 | U7S | 检查和导入失败只输出错误代码 | 通过 | VT | build-and-test | Met |
| NFR12.9 | U6S | 意外错误只用新增错误代码输出 | 通过 | VT、LINT（类型检查） | build-and-test | Met |
| NFR12.10 | U8S | `docs/release/` 和 `docs/rules/` 不含账号、密钥、个人路径或真实人名 | 扫描测试通过 | C15（`scripts` 项目，81 个测试） | build-and-test | Met |
| NFR13.1 | U1T | 计算函数是纯函数，ESLint 禁止 `packages/domain` 用 `Date.now` 和 `new Date()` | 通过 | VT、LINT | build-and-test | Met |
| NFR13.2 | U2T | 存储接口不读系统时间 | 通过 | VT、LINT | build-and-test | Met |
| NFR13.3 | U3T | 仓储通过构造函数接收 `today()` 和 `now()` | 通过 | VT、LINT | build-and-test | Met |
| NFR13.4 | U4T | 引擎不读系统时间；`apps/web` 只经 `today()` | 通过 | VT、LINT（`eslintGuards.test.ts`） | build-and-test | Met |
| NFR13.5 | U5S | 规划结果显示计算假设和"不代表保证安全"；文案无保证词 | 通过 | VT（`wording-release.test.ts`） | build-and-test | Met |
| NFR13.6 | U7S | 导入和日历文案不暗示官方结论；月汇总范围说明始终显示 | 通过 | VT | build-and-test | Met |
| NFR13.7 | U6S | 每个打印页有免责声明；未完成时每页有标记；文案无"合格"和 `eligible` | 通过（Chromium `page.pdf()` 多页） | E2E（`backup-reports.spec.ts`）、VT | build-and-test | Met |
| NFR13.8 | U8S | FR21.1 免责整句在引导、结果说明、报告、"关于"；无国旗、枫叶、政府徽章；词表检查 | 通过 | VT（`wording-release.test.ts`，C13；`apps/web/src/features/settings`） | build-and-test | Met |
| NFR13.9a | U8S | 规则状态与核实清单一致（`boundaryStatus` 与 `docs/rules/rules-verification.md`） | 10 个测试通过；两条规则保持 `pending`，卡片显示"边界规则待核实" | C12（`rules-verification.test.ts`） | build-and-test | Met |
| NFR13.9b | U8S | 产品负责人对照官方来源核实两条规则，通过的改为 `verified` | 没有核实：两条规则保持 `pending`，是设计如此（发布前由产品负责人核实，发布清单项），不是测试失败 | `docs/rules/rules-verification.md`；`docs/release/release-checklist.md`；计划里没有后续阶段负责 | none scheduled | Unverified |
| NFR14.1 | U1T | 全项目行覆盖率不低于 80%；黄金测试 G1 至 G19 | 96.65%；黄金测试通过 | C02、C27；CI 部分见 CI-OBL | build-and-test | Met |
| NFR14.2 | U2T | 全项目行覆盖率不低于 80%；V1 至 V10、T1 至 T22 有测试 | 96.65% | C02 | build-and-test | Met |
| NFR14.3 | U3T | 全项目 80%；`packages/domain/src` 不低于 95%（`vitest.config.ts` 阈值）；V1 至 V9、T1 至 T33 有测试 | 全项目 96.65%；`packages/domain/src` 99.29%；阈值已配置，命令退出码 0 | C02 | build-and-test | Met |
| NFR14.4 | U4T | 全项目 80%，`packages/domain/src` 95%；R1 至 R10、T1 至 T32；PRD T-09 至 T-13、T-18、T-19 有用例 | 96.65% 和 99.29%；黄金测试通过 | C02 | build-and-test | Met |
| NFR14.5 | U5T | 全项目 80%，`packages/domain/src` 95%；PRD T-16 有黄金测试 | 96.65% 和 99.29%；`planner-golden.test.ts` 通过 | C02、C08 | build-and-test | Met |
| NFR14.6 | U7T | 全项目 80%，`packages/domain/src` 95%；PRD T-14 有用例 | 96.65% 和 99.29% | C02、C10 | build-and-test | Met |
| NFR14.7 | U6T | 全项目 80%，`packages/domain/src` 95%；PRD T-21、T-22、T-24 有用例 | 96.65% 和 99.29%；`backup-roundtrip.test.ts`、`backup-reports.spec.ts` 通过 | C02、C19 | build-and-test | Met |
| NFR14.8 | U8T | 全项目 80%，`packages/domain/src` 95%；PRD T-23（离线核心操作）、T-25（安装和替代说明）有端到端用例；黄金测试不改 | 96.65% 和 99.29%；`install-offline.spec.ts` 通过（Chromium） | C02、C26 | build-and-test | Met |

### 5.4 裁决汇总

按矩阵行统计（共 195 行）：

| 裁决 | 行数 | 说明 |
|---|---|---|
| Met | 169 | |
| Not Met | 10 | NFR6.10-filter、NFR6.10-search、NFR6.13、NFR6.17、NFR6.18-all、NFR6.18-first、NFR6.20-longtask、NFR6.22、NFR6.29-restore，共 9 个实际目标；加汇总行 NFR6.33（它汇总上述性能子项，不是第 10 个独立目标） |
| Unverified | 13 | NFR2.7、NFR2.25、NFR4.8b、NFR8.22、NFR9.1、NFR9.2、NFR9.4、NFR9.5、NFR9.6、NFR9.7a、NFR9.7b、NFR9.8b、NFR13.9b |
| N/A | 3 | CI-OBL、NFR2.4、NFR2.5（拥有阶段 `ci-pipeline`，原因：CI Pipeline, later in this plan, sets up CI to run these tests before merge） |
| Pending | 0 | |

## 6. 就绪评估

| 项 | 评估 | 依据 |
|---|---|---|
| build-ready | 是 | 构建、类型检查、格式检查、静态检查、`check:dist`、`audit:check`、`licenses:check` 全部通过 |
| test-ready | 是（Chromium 和 jsdom 范围内） | 1,623 个 Vitest 测试和 80 个 Chromium 端到端测试全部通过，覆盖率超过两个阈值；Firefox 和 WebKit 未运行 |
| deployment-ready | 否 | 托管没选定（HTTPS 和响应头 `Unverified`）；8 个性能目标 `Not Met`；人工走查、规则核实、Firefox 和 WebKit 核对没有做；`release-checklist.md` 的各项（版本号、公开前扫描、产品负责人批准）没有完成 |

## 7. 已知限制和未决事项

1. 失败判定：存在 `Not Met` 和 `Unverified` 目标，所以按阶段文件的判定，本阶段不是成功结果。所有命令的退出码都是 0，没有走回环；原因是 `Not Met` 的性能项已由产品负责人决定记为已知问题、以后优化，`Unverified` 项需要托管、其他浏览器引擎或人工走查，不是本阶段能在本地执行的。
2. 性能和回滚数字来自 U8 的实测记录，本阶段没有重跑（`npm run perf`、`npm run rollback-check` 不在批准的命令清单里）。
3. 两项交接在追溯上缺少接收方记录，见 `cross-unit-traceability.md`：AC8.3.2（U1 交给 U6）、AC2.8.1（U2 交给 U4）。两项都有测试覆盖，但接收单元的 `traceability.json` 没有列出。`aidlc engine sensor-traceability` 在本次运行中被权限规则拒绝，没有取得它的输出。
4. 浏览器证据：`Unverified` 的 NFR9.x 和 NFR8.22 需要 Firefox 和 WebKit，由每周跨浏览器工作流运行，结果不在本阶段。
5. 发布清单里的手动项（版本号、`scan-repo.mjs`、公开前处理 `aidlc/` 和 `.kiro/` 里的个人信息、产品负责人批准）都不属于本阶段目标，没有执行。
6. 已知偶发测试（U4 `OverviewPage.test.tsx`、`SettingsAnalysis.test.tsx`）本次都没有失败。

## Sources

- `.kiro/aidlc-common/stages/construction/build-and-test.md`
- `aidlc-state.md`（`ci-pipeline` 为 EXECUTE 且复选框 `[ ]`；`4.1` 至 `4.7` 为 SKIP；Test Strategy `Standard`；Construction Autonomy Mode `autonomous`）
- `construction/u1-walking-skeleton` 至 `construction/u8-release` 的 `code-generation/code-generation-plan.md`、`code-generation/unit-test-instructions.md`、`code-generation/code-summary.md`、`code-generation/reviews/review-01.md`
- 同一批单元的 `nfr-requirements/*` 和 `nfr-design/*`
- `docs/release/performance.md`、`rollback-check.md`、`build.md`、`release-checklist.md`、`release-notes.md`、`hosting-checklist.md`、`accessibility-walkthrough.md`、`compatibility-walkthrough.md`
- `package.json`、`vitest.config.ts`、`apps/web/playwright.config.ts`
- 本次运行的命令输出（见 `test-results.md`）

## Assumptions & Open Questions

- [assumption] 原验证方式只写"代码审阅"的目标（NFR2.6、NFR12.3 等），本阶段用各单元 Code Generation 的审阅记录（结论 READY）加上相关自动检查作为证据，没有另做一轮审阅。
- [assumption] `docs/release/performance.md`、`rollback-check.md` 和 `build.md` 是 U8 在本仓库里运行脚本生成的记录；本阶段把它们当作实测证据，没有重跑。
- [assumption] NFR2.4、NFR2.5 的 CI 配置部分与"在 CI 里运行所选测试"同类，按 CI 义务记为 `N/A`，拥有阶段 `ci-pipeline`；NFR2.5 的本地审计检查另列一行 `Met`。
- [assumption] NFR14.x 的覆盖率阈值在本地全套运行里判定；"在 CI 里检查"这一部分归 CI-OBL。
- [Q1] `aidlc engine sensor-traceability --stage build-and-test` 被本次运行的权限规则拒绝。是否需要由编排器用有权限的会话再运行一次，并用输出核对 `cross-unit-traceability.md`？
