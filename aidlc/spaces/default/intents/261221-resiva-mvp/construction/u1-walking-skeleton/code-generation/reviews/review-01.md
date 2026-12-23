## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明中没有 `Date for this review:` 一行，按规定不自行推断日期
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | apps/web/src/features/family/PersonFormPage.tsx > saveExisting（第 121 至 135 行附近） | 编辑人员时先调用 `updatePerson`，成功后再单独调用 `saveStatusPeriod` 或 `deleteStatusPeriod`，是两个独立事务。第二次写入抛出存储故障时，昵称等字段已经保存，PR 获批日期却没有改；`runSave` 返回 `failed`，界面显示 `errors.saveFailed`“保存失败，数据没有改动。”，这句话此时不成立。功能设计 WF7 第 2 条要求“写入失败 → 整笔操作不生效”。code-summary 第 7 节把它列为偏离，理由是“契约 C1 没有合并方法”；但功能设计第 7 节和契约第 5 节允许新增方法，本单元已经这样加了 `createPersonWithInitialFacts`，所以这条偏离不能接受。预检只能挡住校验错误，挡不住存储故障。 | 在 `HouseholdFactsRepository` 中按 `createPersonWithInitialFacts` 的做法新增一个方法（例如同时更新人员并设置或清除 PR 区间），在一个 Dexie `rw` 事务里完成，成功后只发一次通知；`PersonFormPage` 改用这个方法。在 `packages/persistence/test/householdFacts.test.ts` 中加一个测试：模拟 PR 区间那一步写入失败，断言人员记录没有改动、没有发出通知。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u1-walking-skeleton/code-generation/traceability.json > coverage 中 NFR6.2、NFR10.2、NFR2.5 | 有三条标成 `OK`，但目标文件并没有实现这些要求。NFR6.2（总览 2 秒内打开）按 performance-requirements 在 U8 实测，目标 `apps/web/vite.config.ts` 没有实现它，而且主包现在约 664 kB，这一条还不能算满足。NFR10.2（只用 Shongsu 账号）的目标写成 `.github/workflows/ci.yml`，但工作流里没有任何与账号有关的内容；我在本地运行 `git config user.email`，得到 `chinhouu1992@gmail.com`，说明这项做法本身是对的，只是目标填错了。NFR2.5 还要求开启 Dependabot，仓库还没有建，这部分没有做。 | NFR6.2 改为 `Deferred`，目标写 U8（`u8-release`）。NFR10.2 的目标改成实际起作用的地方（仓库本地 git 身份），或者改为 `N/A` 并写明这是提交前的人工检查。NFR2.5 保留 `OK`，但目标里写明 Dependabot 要等 D1 建仓后再开启，或者把这部分单独记成 `Deferred`。 | New |
| R-03 | Minor | apps/web/src/lib/today.ts > deviceLocalToday；apps/web/src/app/CalculationProvider.tsx > usePrEvaluation 的错误分支 | 覆盖率报告显示 `today.ts` 行覆盖率只有 20%（第 5 至 8 行没有执行），`CalculationProvider.tsx` 第 106 至 108 行、第 114 至 117 行没有执行。`deviceLocalToday` 是整个应用里唯一读系统时间、决定评估日的函数（NFR13），却没有单元测试；计算失败和读取存储失败时显示错误代码的分支也没有测试。总体覆盖率已达标，这两处是行为上的缺口。 | 给 `deviceLocalToday` 加单元测试：传入固定的 `Date`，包括当地时间接近午夜、UTC 已经到第二天的情况，断言返回的是当地日期。再加一个组件测试：让 `getPersonSnapshot` 抛出 `StorageFailure`，断言结果卡片显示错误状态，而且不显示旧结果。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `npx vitest run packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src` | PASS：17 个测试文件，158 个测试全部通过，用时 2.80 秒 | 与 code-summary 第 5 节一致 |
| `npx vitest run --coverage packages/domain/test packages/persistence/test packages/i18n/test packages/ui/test apps/web/src` | PASS：158/158；全项目行 95.70%、语句 92.86%、分支 84.05%、函数 92.13%；calendar 100%，contracts 96.12%，engine 99.27% | 超过 80% 门槛，计算层也超过 95% 的目标；`today.ts` 只有 20%，见第三条 Minor 发现 |
| `npm run verify` | PASS：格式检查（Prettier）、ESLint、六个包的类型检查、测试和覆盖率、`audit:check`（生产依赖 0 个漏洞）、构建（主包超过 500 kB 的警告）、`check:dist`（CSP 是 `<head>` 第一个子元素，预缓存 14 个文件，没有跨域网址）、Playwright 两个 Chromium 视口共 16 个用例全部通过，用时 35.9 秒 | 整条 `&&` 链跑到最后一步，没有失败输出。CI 工作流本身没有在 GitHub 上运行过，因为仓库还没有建；firefox 和 webkit 项目也没有运行（code-summary 第 6 节已经说明） |
| `git config user.email` | `chinhouu1992@gmail.com` | 本地身份符合 project.md 的 Mandated 规则 |

### Summary

计算核心、存储事务和通知、CSP 和 Service Worker、计算缓存都与已批准的计划、功能设计和契约 C1、C2、C3、C5 一致。G4、G7、G9、G11、G14 的期望值我逐一核对过，都正确。全部测试、覆盖率和 `npm run verify` 都实际运行并通过。主要问题是编辑人员时分两次写入，违反了 WF7“整笔操作不生效”，存储故障时会显示不真实的“数据没有改动”。另外有追溯状态和测试缺口两条 Minor 发现。
