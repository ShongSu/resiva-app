## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-23
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/infrastructure-design/infrastructure-specification.md > 仓库级配置和依赖改动（eslint.config.js 行）与 cicd-pipeline.md 第 1 节 | 引擎导入限制是按名字写的 `no-restricted-imports`，而且 flat config 里后面的块会整体替换前面同名规则。现有 `eslint.config.js` 的 `apps/web/**` 块只含 dexie 限制，新块写错顺序或漏复制就会悄悄丢掉限制。契约 `contract-summary.md` C2 把入籍函数写作 `evaluateCitizenshipPresence`，U4 功能设计和这里写的是 `evaluateCitizenshipResidency`，名字对不上时限制不会报错也不会生效。`import * as` 命名空间导入和深路径导入也能绕过 `importNames`。nfr-design（performance-design.md 第 62 行）要求用故意违规的文件手动验证一次，基础设施设计和流水线都没有把这一步放进去，之后再改配置就没有保护。 | 在 `cicd-pipeline.md` 里写明：新块必须排在现有 `apps/web/**` 块之后；代码生成时以实际导出的函数名为准，并说明与契约 C2 的名字差异；限制同时覆盖命名空间导入；加一个自动化的 lint 自检测试（用 ESLint 的 Linter 接口对违规样例断言报错，覆盖读系统时间、导入引擎、`dangerouslySetInnerHTML`、dexie 四条），而不是只做一次手动检查。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/infrastructure-design/infrastructure-specification.md > Shared Infrastructure（第一行：消费单元 U5、U6） | 已如实写出 U5 规划要在 `CalculationProvider` 之外调用引擎，并把决定交给 U5，这一点成立。但 U6 的打印报告要对每个人在指定日期给出规则结果（`unit-of-work.md` U6 涉及 ResidencyEngine），同样会碰到"只有 `CalculationProvider.tsx` 能调用引擎"，这里只提到 U6 读事实清单和规则结果，没有提它。U5 的"最早达标日期"要逐日搜索最多五年，也不太可能走缓存提供者。 | 把 U6 报告页加入这条提醒：U5 和 U6 都需要在各自设计里说明经提供者的 hook 取结果，还是需要例外；并在 U5 的 NFR 或基础设施设计里把 ESLint 例外调整列为必做项。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/infrastructure-design/infrastructure-specification.md > Shared Infrastructure（第一行"U4（PR 规则由 U1 建立，U4 扩充）"） | 清单把 `normalizeDays` 归在 U4 名下供 U7 使用，但它是 U1 在 `packages/domain/src/engine/days.ts` 建立的（`contract-summary.md` C2、U1 functional-spec 第 213 行）。U4 并不拥有它。 | 把 `normalizeDays` 的所有者改为 U1，或拆成单独一行，只在 U4 拥有的函数上写 U4。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/infrastructure-design/cicd-pipeline.md > 第 4 节 发布注意（回滚） | "旧版本忽略 `documentReminderDays`、读出不报错"与代码一致：`packages/domain/src/contracts/entities.ts` 里的 `LocalSettingsSchema` 是普通 `z.object`（会去掉未知字段），只有 `LocalSettingsPatchSchema` 是 `.strict()`，它只用于写入的 patch。但旧版本的 `update()` 是 `{...(await read()), ...patch}` 再 `put`，`read()` 已经去掉了该字段，所以回滚后只要保存过一次设置，用户选的提醒范围就丢失，重新上线后回到 180。文档没有写这一点。 | 在回滚说明里补一句：回滚期间保存设置会丢掉 `documentReminderDays`，重新上线后恢复默认 180，属于可接受的小损失。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/infrastructure-design/cicd-pipeline.md > 第 1 节最后一条（CI 多约 2 至 3 分钟）与 monitoring-design.md > Metrics（20 人规模 < 1 秒） | "多约 2 至 3 分钟"没有依据：文件里没有当前 CI 耗时，也没有 20 人夹具（每人 1,000 次出行，20 人即 2 万条出行）生成和 jsdom 渲染加 axe 的估算，U3 的"1 至 2 分钟"同样没有测量。总耗时上限仍是 `ci.yml` 的 20 分钟。另外 Node 里 < 1 秒的断言在 `vitest --coverage`（v8 插桩）下运行，共享的 GitHub 运行器上可能偶发超时，而 CI 只对 Playwright 设了重试。 | 把"约 2 至 3 分钟"改成估计并注明依据；第一次推送后记录实际耗时；给 < 1 秒的断言留出余量或写明超时时的处理（例如先重跑，连续两次超时再当作复杂度退化）。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u4-citizenship-results/infrastructure-design/traceability.json > NFR9.3、NFR13.4 两行 | NFR9.3 要求"构建产物检查"证明规则核实清单不在构建产物里，但 `scripts/check-dist.mjs` 只检查 `dist` 里的每个文件都在预缓存清单中，并且没有跨域网址，不检查 `docs/rules` 缺席。结论本身成立：`docs/` 在 `.prettierignore` 和 ESLint 忽略列表里，Vite 的根目录是 `apps/web`，`docs/` 不会进入 `dist`，所以不在预缓存里。NFR13.4 要求的测试"没有传 `knownThrough` 的调用只出现在 `packages/domain` 的测试里"在 `cicd-pipeline.md` 第 2 节没有对应项，目标列只写了 ESLint 和 `useToday` 测试。 | NFR9.3 目标改写为"构建输入不含 `docs/`，`check:dist` 已保证 `dist` 内文件都预缓存"，或给 `check:dist` 加一条断言；NFR13.4 的目标补上 `knownThrough` 调用点测试，并在 `cicd-pipeline.md` 第 2 节列出它。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 逐项核对 `ci.yml` 与 `cross-browser.yml` | 通过 | `ci.yml` 运行 `format:check`、`lint`、`typecheck`、`test:coverage`、`check:dist` 和 `test:e2e`（两个 Chromium 项目），改 `eslint.config.js` 和新增测试文件都会被自动执行，"`ci.yml` 不改"成立。`cross-browser.yml` 运行全部四个 Playwright 项目，超时 30 分钟 |
| 核对 `apps/web/package.json` | 通过 | `apps/web` 目前没有依赖 `@resiva/test-fixtures`，只有 `packages/domain` 的 devDependencies 有；加依赖的说法成立。npm 工作区已把它链到 `node_modules/@resiva/test-fixtures`，加依赖主要是让 `package-lock.json` 保持一致，`npm ci` 才不会失败，文档已写明要同时改锁文件 |
| 核对 `packages/persistence/src/migrations/index.ts` | 通过 | `documents: 'id, profileId'` 索引存在，`anyOf` 批量读取不需要新索引，不升级版本的说法成立 |
| 核对 `eslint.config.js` 与 `apps/web/src` 现有用法 | 通过 | `apps/web/src` 里直接读系统时间的只有 `main.tsx`（`new Date().toISOString()`）和 `lib/today.ts`（`new Date()` 默认参数），引擎导入只有 `CalculationProvider.tsx`，三个例外与现状吻合，新规则不会让现有代码在 lint 上失败。现有 `apps/web/**` 块只有 dexie 限制，复制要求正确 |
| 核对 `vitest.config.ts` | 通过 | `packages/domain/src/**` 95% 门槛已存在，"不改 `vitest.config.ts`"成立；各测试目录都在现有 `include` 之内（`packages/domain/test`、`packages/persistence/test`、`packages/i18n/test`、`apps/web/src/**/*.test.{ts,tsx}`），e2e 在 `apps/web/e2e`，`apps/web/playwright.config.ts` 的 `testDir` 是 `./e2e` |
| 核对 `docs/rules` 与预缓存 | 通过 | `docs/rules` 目录尚不存在；`docs/` 被 `.prettierignore` 和 ESLint 忽略，也在 Vite 构建输入之外，不会进入 `dist` 或预缓存。`check:dist` 本身不断言这一点（见 Minor） |
| 核对 `LocalSettingsSchema` 与旧版本回滚 | 通过 | 普通 `z.object`，旧版本读出会去掉 `documentReminderDays` 而不报错，说法成立；回滚期间保存设置会丢字段（见 Minor） |
| 核对 `traceability.json` | 通过 | `upstream_ids` 的 26 项与 `nfr-requirements` 里定义的 NFR 编号完全一致，没有缺项；每个目标指向的章节和测试行都存在于三份文档中；N/A 和 Deferred 的去向与 `unit-of-work.md` 的 U8 负责清单一致 |

### Summary

没有 Critical，也没有 Major：U4 不改数据格式、不新增基础设施，"`ci.yml` 不改、`eslint.config.js` 和 `apps/web/package.json` 要改"的说法与仓库现状一致，追溯目标也都能在文档里找到。需要处理的是 6 个 Minor，主要是 ESLint 引擎导入限制缺少自动化自检、函数名与契约 C2 不一致、U6 的引擎调用没有一并提醒，以及 CI 耗时估计没有依据。开发者无需额外架构指导即可按此实现。
