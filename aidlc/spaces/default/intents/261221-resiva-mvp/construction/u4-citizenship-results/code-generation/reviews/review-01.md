## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | apps/web/src/features/trips/TripsPage.test.tsx > 测试 'deletes a trip only after confirmation'（第 107 至 109 行） | 我在本机运行了三次完整的 `npx vitest run`（其中一次带 `--coverage`），这个测试每次都失败：点击删除按钮后立刻断言对话框文字，此时对话框还显示"Delete this trip? Checking the changes…"，要等预览读完才出现"The trip from … will be deleted."。单独运行这个文件三次都通过。所以它依赖时序，在 43 个文件并行时稳定失败。code-summary.md 写的"626 个测试全部通过"在这里没有复现，覆盖率也因此没有跑出结果。`npm run verify` 和 CI 都会被它挡住 | 断言对话框文字前先等待预览完成，例如用 `await waitFor(() => expect(dialog).toHaveTextContent(...))` 或 `findByText`；修好后在完整套件里连续运行几次确认稳定，并重新记录覆盖率 | New |
| R-02 | Major | apps/web/src/features/overview/ExplanationPanel.tsx > PanelBody 的"结果和天数"和"排除的区间"；packages/domain/src/engine/scan.ts > `excludedRanges` | 功能规格第 7 节第 3 点要求"排除的区间"列出原因：排除期、封顶、身份空档。引擎和面板只给了排除期和身份空档，730 个半天的封顶没有出现。面板只显示封顶后的"PR 之前"天数（`preprHalfDays`），不显示封顶前的数（`preprRawHalfDays`，引擎已经算出），用户看不出封顶让他少算了多少天。`zh-Hans.json` 里有 `explanation.reason.cap`，没有任何代码使用。code-summary.md 把这一点记成偏离，理由是"规格没有规定哪些日子被封顶"，但这个理由只说明不能按日期列区间，不能说明面板可以不展示封顶的影响 | 在面板的入籍结果区加一行"PR 之前：封顶前 N 天，封顶后 M 天"（数据已在 `counts.citizenship` 里），封顶生效时才显示；删除未使用的 `explanation.reason.cap`，或者让它对应这一行。同时在 functional-spec 或 code-summary 里注明封顶不以日期区间的形式列出 | New |
| R-03 | Minor | apps/web/src/features/settings/SettingsPage.tsx > CitizenshipMarginField `change`；code-summary.md 第 6 节 | 安全余量每输入一个有效前缀就保存一次。输入 `366` 时先保存 `36`，随后字段显示 `366` 和错误，而卡片上的建议天数按已保存的 36 算，显示值和保存值不一致。每次按键还会触发一次设置写入。code-summary.md 已如实记录 | 改成失焦或按回车时保存，只在校验通过时保存；同时在组件测试里加一条逐字输入 `366` 的用例，确认最终保存的值是上一个有效值 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/nfr-design/security-design.md > 读出宽松；infrastructure-design/monitoring-design.md > Logs & Tracing；packages/persistence/src/settingsRepository.ts > `normalizeSettingsRow` | 已批准的设计要求设置行损坏（不是对象）时显示一次"设置已重置为默认值"，并记录 `CORRUPT_DATA`。代码只做了回退默认值，没有提示，也没有记录。回退本身是安全的（读出不会抛错，`update()` 之后会写回有效值），所以只是偏离了设计的可观察性要求 | 在 U6（备份与恢复）或 U8 里补上这个提示和日志，并写进那个单元的计划；在此之前，保持 code-summary.md 里的偏离记录 | New |
| R-05 | Minor | packages/persistence/test/settings-u4.test.ts > 导入 `@resiva/test-fixtures`；apps/web 组件测试 > 导入 `axe-core` | `packages/persistence` 没有在 package.json 声明 `@resiva/test-fixtures`；`axe-core` 只是 `@axe-core/playwright` 的传递依赖，`apps/web/package.json` 没有声明。现在靠工作区和 npm 提升解析，验证能过，但依赖树一变就会无声失败 | 在 `packages/persistence/package.json` 加开发依赖 `@resiva/test-fixtures`，在 `apps/web/package.json` 加开发依赖 `axe-core`（版本与锁文件中已解析的一致），并更新 package-lock.json | New |
| R-06 | Minor | apps/web/src/lib/eslintGuards.test.ts > 'ESLint self-checks for apps/web/src'、'restricted engine names' | 守卫本身正确：`eslint.config.js` 里 `apps/web/src/**` 的块复制了 dexie 限制和 `NO_INNER_HTML`，三个例外块各自保留其余限制，`npx eslint .` 通过，测试覆盖了具名导入、命名空间导入、时钟、dexie 和调用点扫描。缺口：没有测试走相对路径（`**/engine`）和 `@resiva/domain/*` 子路径的 `patterns` 分支，也没有测试 `export { … } from` 的再导出；'restricted engine names' 只读取 `paths[0]`；调用点扫描跳过名为 `test` 的目录，`apps/web/src/test/**` 对引擎和时钟都不受限 | 加两条违规用例（相对路径导入引擎、再导出引擎）；在代码注释里写明 `apps/web/src/test/**` 只放测试辅助代码，不放生产代码 | New |
| R-07 | Minor | apps/web/src/features/settings/SettingsAnalysis.test.tsx > 文件名 | 文件实际测试的是设置页的安全余量和提醒范围校验（T32、T22），名字"Analysis"容易让人以为与"分析"功能有关。内容和测试本身没有问题 | 改名为 `SettingsU4.test.tsx` 或并入 `SettingsPage.test.tsx`，同步更新 source-manifest.json | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/code-generation/code-summary.md > 第 6 节（`sed -i` 一行） | 开发助手用 `sed -i` 改了两个测试文件的标题，违反"不用 shell 写文件"的约定。我核对了这两个文件，改动只限标题，没有看到其他影响；记录是诚实的 | 可以接受；后续让开发助手一律用文件编辑工具改文件 | New |
| R-09 | Minor | packages/ui/src/index.ts > `ResultCard`；packages/i18n/src/zh-Hans.json > `result.status.*` | 旧 `ResultCard` 和 `result.status.*` 键留在 `packages/ui` 和 i18n 里，`apps/web` 已不再使用，只有 `packages/ui` 自己的测试还在引用。合理的暂留（删除需要改那边的测试），会随时间变成死代码，并保留着旧状态文案 | 在 U8 的清理清单里加一条删除 `ResultCard` 和旧键；写进 code-summary.md 第 7 节 | New |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/code-generation/source-manifest.json > `apps/web/src/features/overview/CalcToDateControl.tsx` | 清单列了 `CalcToDateControl.tsx`，该文件已不存在（U1 建的控件被 `CalculationDateBar.tsx` 取代）。条目表示的是"已删除"，但清单里没有区分写入和删除，读者会以为它还在 | 在 code-summary.md 第 2 节注明 U4 删除了 `CalcToDateControl.tsx`，由 `CalculationDateBar.tsx` 取代 | New |
| R-11 | Minor | apps/web/src/app/CalculationProvider.tsx > `evaluate` 的快照读取失败分支 | 快照读取返回失败结果时统一记录 `ENGINE_ERROR`，丢掉了存储层给出的真实原因；结果缓存只在 `knownThrough` 变化时清理，用户反复切换计算日期会让条目一直增长（家庭规模小，影响很小） | 可在后续单元里改为透传存储层的错误代码，并给结果缓存设一个上限；本单元不必修 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `npx eslint .` | 通过，无输出 | 守卫配置在当前代码上无违规 |
| `npm run typecheck` | 通过 | 各工作区类型检查通过 |
| `npx vitest run`（共三次，其中一次带 `--coverage`） | 625 通过，1 失败（43 个文件中的 TripsPage.test.tsx），三次结果相同 | 支持第一条 Major；失败的测试单独运行三次都通过，覆盖率因测试失败没有输出，code-summary.md 的覆盖率数字我没有复核 |
| source-manifest.json 路径核对 | 70 个路径中 1 个不存在（`CalcToDateControl.tsx`） | 见最后一条 Minor |
| traceability.json 目标文件核对 | 所有非 `u8-release` 的目标文件都存在；`NFR6.13`、`NFR5.2` 标 `Deferred` 到 `u8-release`，该单元在 unit-of-work-dependency.md 里存在；`NFR6.9`、`NFR6.10` 标 `N/A` 并写明理由 | 覆盖行对应真实文件，没有发现虚报；个别行（例如 AC4.4.4、AC4.6.1）指向源文件而不是测试，但对应的测试在 citizenship-golden 和 engine-u4 里存在 |

**逐项结论**

1. 计划步骤：14 步都有对应产物（引擎、契约写回、规则核实清单 `docs/rules/rules-verification.md` 的 V1 至 V16、存储层、i18n、提供者、总览和设置界面、端到端用例）。设置重置提示和封顶展示是两处未完成项，见上面的发现。
2. 引擎：`scan.ts` 单遍扫描，`DayClassifier` 对大于 `knownThrough` 的日子一律返回未知，没传时不裁剪；入籍按半天计，PR 池每天 2、PR 之前每天 1 并封顶 730，最好情况公式与规格第 4 节一致；`decide.ts` 的判断顺序与第 3 节一致（含 500/100/150 的首五年用例）；PR 规则版本 0.2.0、入籍规则版本 0.1.0，`ruleVersion` 按规则 id 比较；`isManualReview` 与规格一致；排除期只对入籍生效；`BOUNDARY_RULE_PENDING` 和边界规则提示由 `boundaryStatus: 'pending'` 驱动，卡片和面板都显示；`FUTURE_UNKNOWN` 的触发条件是窗口末端晚于 `knownThrough`。未发现与规格不符的计算错误。
3. `CalculationProvider` 和 `useToday`：快照缓存存 Promise，失败即删（只删自己）；`DataChanged` 删除对应人员的快照和结果并递增版本，`restore` 和 `reset` 带全部人员 id；写回结果前检查快照 Promise 和 `knownThrough` 是否仍是当前的，在途旧读取不会写回；缓存键含 `knownThrough`，安全余量不在键里；`useToday` 建立在注入的 `today()` 上，60 秒轮询加 `focus`、`pageshow`、`visibilitychange`，隐藏时停止轮询，卸载时清理。测试覆盖了这些路径。没有发现正确性问题。
4. ESLint 守卫及其测试：见 Minor 一条，守卫有效，有少量测试缺口。
5. traceability 诚实：见上表。
6. code-summary.md 记录的偏离：设置重置提示未实现（Minor，可接受并转入后续）；安全余量逐前缀保存（Minor，建议改为失焦或回车保存）；730 封顶不体现在 `excludedRanges`（Major，需要在面板里让封顶可见，不一定要列日期区间）；未声明依赖 `@resiva/test-fixtures` 与 `axe-core`（Minor，补一行依赖）；`SettingsAnalysis.test.tsx` 命名（Minor）；`sed -i`（Minor，可接受）；旧 `ResultCard` 与 `result.status.*` 残留（Minor，可接受，转入 U8 清理）。

### Summary

引擎、缓存、`useToday` 和 ESLint 守卫与功能规格一致，traceability 没有虚报；需要在 Build and Test 之前处理的是两条 Major：TripsPage 删除测试在完整套件里稳定失败（单独运行通过），以及入籍封顶的影响没有在说明面板里显示。两条 Major 都是小改动，不涉及架构，其余为 Minor，按判定规则（无 Critical，Major 不超过 2）给出 READY。
