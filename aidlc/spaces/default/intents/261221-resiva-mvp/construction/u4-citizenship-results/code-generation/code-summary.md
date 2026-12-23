# U4 u4-citizenship-results — 代码总结（Code Summary）

依据：`code-generation-plan.md`（已批准，14 步）、`unit-test-instructions.md`、开发助手六次构建的报告（其中一次因网络中断重做）。

## 1. 如何运行

与 U1 至 U3 相同，在仓库根目录：`npm ci`（Node.js 22）、`npm run dev -w apps/web`、`npm run verify`。本单元的测试命令见 `unit-test-instructions.md`。

## 2. 本单元新增和修改

完整清单见 `source-manifest.json`。

| 层 | 内容 |
|---|---|
| `packages/domain` | `engine/scan.ts`（`scanWindow` 单遍扫描）、`decide.ts`（共用的状态判断、最好情况、首五年）、`evaluation.ts`、`citizenshipResidency.ts`（`evaluateCitizenshipResidency`、`isManualReview`、`formatHalfDays`）；`prResidency.ts` 重写（规则版本 0.2.0、`conditionalWithExceptions`）；`days.ts` 的 `DayClassifier` 加 `knownThrough`；`rules.ts`：两条规则的定义、`isOfficialUrl`、按规则 id 取来源；契约：`knownThrough`、`EvaluationCounts.citizenship`、`estimatedRanges`、`FUTURE_UNKNOWN`、`guidanceLinks`、`LocalSettings.documentReminderDays`、`citizenshipSafetyMarginDays` 的 `.max(365)`、`listDocumentsForProfiles` |
| `packages/persistence` | `normalizeSettingsRow`（读出前规范化）、`defaultSettings` 加提醒范围、`listDocumentsForProfiles`（`anyOf` 一次读取，坏行计数跳过） |
| `packages/i18n` | U4 全部文字（`result.*`、`explanation.*`、`reminders.*`、设置）、`formatDays`、U1 和 U2 里"合格天数"类用词改成"计入的天数" |
| `packages/test-fixtures` | `buildFamily(n)`、入籍黄金场景夹具 |
| `apps/web` | `CalculationProvider`（快照缓存存 Promise、结果缓存、两条规则、`knownThrough`）；`useToday`（轮询加焦点事件）、`parseCalculationDate`、`suggestedCitizenshipDays`；总览（计算日期条、每人两张卡片、缺失清单、说明面板、证件提醒）；设置页的安全余量和提醒范围 |
| 配置和文档 | `eslint.config.js`（`apps/web/src/**` 的读系统时间和引擎导入限制，复制已有限制）、`apps/web/package.json`（开发依赖 `@resiva/test-fixtures`）、`docs/rules/rules-verification.md`（规则核实清单）、`contract-summary.md` 的 C2、C5 写回（含 `evaluateCitizenshipPresence` 改名） |

## 3. 测试结果（实际运行）

| 检查 | 结果 |
|---|---|
| `npm run verify` | 退出码 0（评审修复后重跑） |
| Vitest | 43 个文件，628 个测试全部通过（U4 新增约 250 个；评审修复后新增 2 个） |
| 覆盖率（全项目） | 行 96.16%、语句 94.48%、分支 86.57%、函数 93.5%；门槛：全局 80%，`packages/domain/src` 95%（`engine` 99.76%、`contracts` 97.98%、`calendar` 100%） |
| 端到端 | 36 个通过（两个 Chromium 视口），其中 U4 新增 `overview.spec.ts` 4 个用例 × 2 |
| 审计和构建 | 0 个漏洞；`check:dist` 通过 |

## 4. 被取代的 U1 黄金测试

U1 的黄金测试 G1 至 G19 **没有任何期望值需要改**，全部不改就通过；只有 `engine.test.ts` 里两处写死规则版本的断言改为 `0.2.0`。

## 5. 写了但没有运行的测试

| 测试 | 原因 |
|---|---|
| `firefox-desktop`、`webkit-mobile` | 只在每周跨浏览器工作流运行；GitHub 仓库尚未创建，CI 没有运行过 |

## 6. 与计划的偏离

| 偏离 | 原因 |
|---|---|
| 设置页没有做"设置已重置为默认值"的一次性提示 | 读出规范化不向界面暴露"发生过重置"的信号，也没有对应文案键；要做需要改存储契约，超出本步范围。读到非对象的损坏行时仍会用默认值，并不报错 |
| 安全余量输入框在输入过程中每个有效前缀都保存一次（输入 `366` 会先保存 `36`） | 实现方式；最终值正确，且 `update()` 严格校验会拒绝超出范围的值；输入时中间状态的写入是多余的，留给后续改进（可改为失焦或回车保存） |
| 入籍 730 个半天封顶不作为 `excludedRanges` 条目 | 规格没有规定哪些 PR 之前的日子被封顶。评审修复后，说明面板在封顶生效时显示一行"封顶前 N 天，封顶后 M 天"（`explanation.capLine`，测试 id `explanation-cap-line`） |
| `source-manifest.json` 列出的 `CalcToDateControl.tsx` 已不存在 | 本单元先建后删，由 `CalculationDateBar.tsx` 取代 |
| `FUTURE_IN_CANADA` 现在对首五年的所有结果都带上 | U1 只在达标和首五年两个状态时带；G6 仍通过 |
| `conditionalWithExceptions` 在 `needs-review` 的结果对象里仍然有值，由卡片隐藏 | 说明面板仍列出例外和可加的天数 |
| `isOfficialUrl` 在 `rules.ts` 里局部声明 `URL` | 计算层的 tsconfig 没有 DOM 库，没有改 tsconfig |
| 夹具测试放在 `packages/domain/test/` | 没有任何 vitest 项目包含 `packages/test-fixtures/test`，不改配置 |
| `packages/persistence` 的测试导入 `@resiva/test-fixtures` 没有在 `package.json` 声明依赖 | 经工作区解析，验证通过；这是 U4 留下的一处隐式依赖，建议后续补一行开发依赖 |
| 组件测试导入 `axe-core`，它只是 `@axe-core/playwright` 的传递依赖，没有在 `apps/web/package.json` 声明 | 同上，建议后续补声明 |
| 开发助手用 `sed -i` 改过两个新测试文件里的测试标题一次 | 违反了不用 shell 写文件的约定；内容只是标题，没有其他 shell 写入 |
| 更新了 `onboarding`、`offline`、`network-and-csp`、`accessibility` 端到端和 `completeOnboarding` | 它们依赖 U1 的旧选择器 `result-card-*` 和文字 `1826 / 730 days`，改为新的 `card-status`、`days-count`、`card-badge-boundary` 和"Days counted: 1,826 / 730" |
| `packages/ui` 里的旧 `ResultCard` 没有删除 | `apps/web` 不再用，但 `packages/ui` 自己的测试还在用；删除要改那边的测试 |
| 保留了旧的 `result.status.*` 文案键 | 英文的 `packages/ui` 测试断言"Information incomplete"；新状态在 `result.state.*` |
| 测试名称用英文 | 与已有的网页测试一致 |

## 6a. 评审修复（第 1 轮，READY，2 个 Major）

- `TripsPage.test.tsx` 删除确认用例：先等预览读完再断言对话框文字（`waitFor`），消除完整套件中的时序失败。
- 说明面板补上入籍封顶说明行（中英文案 `explanation.capLine`），新增两个测试：封顶生效时显示、不生效时不显示。
- 另修 `offline.spec.ts`：总览列出全部人员，最后一处检查改为限定在 Test Mom 的结果区域，不再取"第一张卡片"。
- 其余 Minor（设置重置提示、安全余量逐前缀保存、两处未声明依赖、`SettingsAnalysis.test.tsx` 命名、ESLint 守卫未覆盖相对路径导入和再导出、旧 `ResultCard`）留给后续单元，U8 清理清单收录。

## 7. 留给后续单元的说明

- **U5（规划）**：规划要在假设的出行下再次调用两条规则，逐日搜索不一定走缓存提供者。ESLint 现在限制只有 `CalculationProvider.tsx` 能导入引擎函数；U5 的设计要决定是扩展 `CalculationProvider` 还是新增一个同样受限的提供者，并相应调整 ESLint 例外和 `eslintGuards.test.ts` 里的调用点扫描。
- **U6（报告和备份）**：打印报告要在 `CalculationProvider` 之外取规则结果和说明，同样要处理上面的限制；备份和恢复要带 `documentReminderDays`，恢复时同样用 `normalizeSettingsRow` 规范化。
- **U7**：CSV 导入的国家代码校验沿用 U3 的清单。
- **U8**：
  - 性能数值实测：NFR6.9、NFR6.10、NFR6.14 至 NFR6.17（`apps/web/perf/`，Chromium，4 倍 CPU 降速）；
  - 列表分页或虚拟滚动（NFR6.13）；
  - U2 的触摸目标检查（NFR5.2）；
  - 规则核实：对照 `docs/rules/rules-verification.md` 核对边界规则，核对后把两条规则定义的 `boundaryStatus` 改为 `verified`，卡片上的"边界规则待核实"才会消失。
- **回滚**：U4 不改数据格式，`git revert` 即可；旧版本读到带 `documentReminderDays` 的设置会忽略它；回滚后只要保存过一次设置，用户选的提醒范围就丢失，重新上线回到 180。

## 8. 没有做的

- 假设性规划和对比（U5）、报告和导出（U6）、CSV 导入和日历（U7）、性能实测和分页决定（U8）。
- 不提交、不推送；GitHub 仓库 `Shongsu/resiva-app` 仍未创建（D1）。
