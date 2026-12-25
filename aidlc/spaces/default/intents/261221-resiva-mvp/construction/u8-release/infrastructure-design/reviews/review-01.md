## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-25T04:05:15Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/infrastructure-design/cicd-pipeline.md > 第 2 节与第 3 节第 3 步 | 第 2 节要求 perf、rollback-check、compare-builds、scan-repo 四条命令都在工作区干净时才运行，否则拒绝。但第 3 节第 3 步让人运行这四条命令并把结果写进 docs/release/ 下的文件（perf 还会自己改写 docs/release/performance.md）。性能报告写出后工作区已有未提交改动，接下来的命令会拒绝运行。按文档写的顺序，流程走不通。 | 在发布流程里写明顺序：每条命令跑完就提交它写出的文档，再跑下一条；或者把"干净"改成只检查源码目录（不含 docs/release/）没有改动。同时说明 compare-builds 与 rollback-check 测的是哪个提交（发布提交本身还是之前的提交）。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/infrastructure-design/cicd-pipeline.md > 第 3 节第 8 步 | team.md 写明发布分两步：先给家人自用，再公开。第 8 步把"给家人自用"改成只在产品负责人自己的设备上用 vite preview 的本地构建，不提供网址。这等于去掉了家人自用这一步：家人没有网址就用不上，应用也没法在家人的设备上安装，而且文档没有说明这一步被降级。 | 如实写出：托管未选定时第一步（家人自用）无法进行，只能做本机自测，家人自用要等托管选定；或者给出不违反零预算和暂不部署的家人使用办法。发布说明和发布清单里同步这一点，并让产品负责人确认。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/infrastructure-design/infrastructure-specification.md > 第 3 节"eslint.config.js"行与第 4 节 | 回滚核对和构建比较会在仓库下的 .tmp/ 里放整份源码的检出（失败时还保留供排查）。eslint.config.js 的 ignores 没有 .tmp/，所以之后本机运行 npm run lint 会检查这些检出里的源码，可能报错或重复报错。Prettier 会读 .gitignore，不受影响；vitest 的 include 限定在各包目录，也不受影响。规格对 eslint.config.js 的改动清单里没有这一项。 | 在 eslint.config.js 的改动里加一条 ignores（`.tmp/**`），并写进共享资源表。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/infrastructure-design/cicd-pipeline.md > 第 3 节第 2 步 | 发布前只要求"最近一次每周跨浏览器工作流通过（或手动触发一次）"。每周工作流跑的是当时 main 的提交，可能早于发布提交，结果不能证明发布提交在 Firefox 和 WebKit 上通过。 | 要求在发布提交推送之后手动触发一次 cross-browser.yml，或写明最近一次通过的运行对应的提交就是发布提交。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/infrastructure-design/monitoring-design.md > 第 2 节"性能未达标"行 | 上游 tech-stack-decisions 第 1 节规定，NFR6.13 在 1,500 条记录下没达标时，U8 给出行列表加分页或虚拟滚动后重测。监控设计的处理表只写了 20% 规则和 U5 的 1 秒 / 2.5 秒，漏了这一条会改代码的处理，也没说改完后要重新走 CI 和重新运行 perf。 | 在该行补上 NFR6.13 的分页或虚拟滚动决定，并写明改代码后重新跑 verify、perf 和 CI。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/infrastructure-design/infrastructure-specification.md > 第 2 节"GitHub"行 | 仓库写作 ShongSu/resiva-app，而 team.md 写的是 Shongsu/resiva-app，大小写不一致。 | 与 team.md 一致，或直接写个人账号 Shongsu 而不重复仓库名。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability（主机已运行） | pass true，gaps 为空 | 追溯关系完整，不影响判定。 |
| 对照 .github/workflows/ci.yml | 现有步骤顺序与文档第 1 节一致；"License check"和 check:dist 新增项为计划改动，目前尚未存在 | 与现有 CI 相符，新增项只在设计里。 |
| 对照 apps/web/playwright.config.ts | testDir 为 ./e2e，apps/web/perf/ 不会被 CI 的 test:e2e 拾取；webServer 用 4173 端口且 reuseExistingServer 为 false | 文档"perf 不进 CI"的说法成立；端口 4173 在 perf 与 rollback-check 里需顺序使用，文档已写。 |
| 对照 vitest.config.ts、eslint.config.js、.prettierignore | vitest include 限定各包目录；eslint ignores 不含 .tmp/；Prettier 默认读 .gitignore | 只有 eslint 受 .tmp/ 影响（见 Minor 一条）。 |
| 对照 git log | 92fbb78 与 08b5505 存在，对应 U1 至 U4 和 U5 加 U7 | 回滚核对用的提交有效。 |

### Summary

没有 Critical，有 2 个 Major：发布流程里"工作区必须干净"与"命令把结果写进 docs/release/"互相冲突；"给家人自用"在托管未选定时被悄悄改成只在自己设备上用，与 team.md 的两步发布不符。其余是小问题，整体与现有 CI、"托管未选定不配置部署"的团队实践相符，开发者可以按这份设计实现，两个 Major 建议在代码生成前或随同修订。
