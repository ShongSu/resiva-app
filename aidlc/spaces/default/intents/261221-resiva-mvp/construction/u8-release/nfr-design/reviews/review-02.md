## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-25T03:59:54Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 13 节 真实浏览器的回滚核对 | 回滚核对要在同一个源（端口 4173）上依次换三份构建，但应用注册了 Service Worker（`vite.config.ts` 里 `registerType: 'prompt'`，作用域 `/`，预缓存全部文件，`navigateFallback` 为 `/index.html`）。换成旧构建后，浏览器仍由第一次安装的 Service Worker 提供新构建的预缓存文件，旧构建的页面根本不会加载；新版本还会因 prompt 模式一直处于等待状态。步骤 1 和 3 会在没有测到旧构建的情况下"通过"，核对结论失真。设计还没有说明三个步骤之间 IndexedDB 如何保留：每个 Playwright 测试默认新建上下文，库会丢失。 | 在设计里写明：回滚脚本用持久化上下文（或保存并复用存储状态）保留 IndexedDB；上下文设 `serviceWorkers: 'block'`，或每次换构建前注销 Service Worker 并清缓存（不清 IndexedDB）；每步先断言页面里实际运行的是目标构建的版本号，再继续后面的断言。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 10 节 性能实测（降速和规划 Worker） | 设计用 `page.context().newCDPSession(page)` 加 `Target.setAutoAttach`（`flatten: true`），再对 `Target.attachedToTarget` 里的 Worker 会话设 4 倍降速。Playwright 的 `CDPSession.send` 没有 `sessionId` 参数，扁平模式下的子会话无法从这个对象寻址；Playwright 自己也已在页面会话上对 Worker 做了自动连接。所以 Worker 降速按文中写法做不到，只剩"测的是主线程路径"这条退路。NFR6.18、NFR6.19、NFR6.20 的搜索主要在规划 Worker 里运行，Worker 不降速时 1 秒、2 秒的判定会偏乐观，直接影响 `tech-stack-decisions.md` 第 1 节里 U5 的通过判定。设计也没有说明这个做法在哪个 Playwright 版本上试过。 | 换一种可行的降速办法并写明：例如非扁平的 `Target.setAutoAttach` 加 `Target.sendMessageToTarget`；或让规划 Worker 的计时在 Worker 内部用固定工作量校准后换算；或在报告里把 Worker 内的计时单列、明确标注未降速并给出换算依据。同时写出这个办法在当前 Playwright 版本上的验证方式，并说明 NFR6.18、NFR6.19 的判定基于哪一条路径。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 2 节 文案检查 | 按设计的白名单（FR21.1 整句、报告免责句、官方资料名称），现有文案会让新测试直接失败，设计没有说明怎么处理。(1) `packages/i18n/src/zh-Hans.json` 的 `notGuaranteed`（"不代表保证安全"）含"保证"，英文 `notGuaranteed` 也属于担保一类说法，都不在白名单里。(2) 第 4 步要求四处的键"都指向 FR21.1 的整句"，但现有引导免责键（zh 第 86 行"独立规划工具，不是政府服务，不提供法律意见。"，en 第 86 行）不是需求原文"Resiva 是独立的规划工具，不是政府服务，也不提供法律意见；结果仅供参考。"，报告用的又是另一句（含 IRCC 的免责句）。设计没有说"整句"到底是哪一句、哪几个键必须改文案。 | 在设计里列出需要改动的现有文案键：给出 FR21.1 整句的唯一键和中英文本，规定引导、结果说明、关于页引用它，报告页允许使用的加长句作为白名单项单列；对 `notGuaranteed` 二选一：改写成不含禁用词的说法，或明确加入白名单并写明来源和理由。 | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 8 节 发布文档不写敏感信息，对照第 4 节 | 第 4 节要求把全仓扫描用的 `id_ed25519`、`/Users/` 写进发布清单（`docs/release/release-checklist.md`），而第 8 节的 `release-docs.test.ts` 会扫描 `docs/release/` 下全部文件并对这两个字符串报错。清单一写出来，测试就失败。 | 二选一并写明：清单里不直接写这些字面量（改为"见扫描脚本里的模式"），或测试对 `release-checklist.md` 里标注为扫描模式的行设定明确的例外。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 13 节 步骤 2（`VITE_FAIL_UPGRADE_V4`） | 升级失败的测试开关要放进 `packages/persistence/src/migrations/index.ts` 的版本 4 升级函数（现有的 `MIGRATION_V4.upgrade` 没有任何开关）。设计让 `check:dist` 去检查"生产构建里没有这个开关的代码路径生效"，没有说明怎么检查，`check:dist` 目前只检查 CSP 和预缓存，也无从区分一份构建是不是带开关构建出来的。持久层是不依赖 Vite 环境变量的包，在里面读 `import.meta.env` 还会碰到包自己的类型检查。 | 说明开关放在哪里、类型怎么声明；`check:dist` 的具体判断（例如在生产 `dist` 里搜索开关的独有字符串，找到即失败）；或者改为不修改生产代码的办法，例如在回滚脚本里用浏览器自带的方式让版本 4 的升级事务失败。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 1 节 外部链接和不从外部加载 | 现有代码已有同类机制：`packages/domain/src/engine/rules.ts` 的 `isOfficialUrl`（按域名白名单）和 `apps/web/src/features/overview/ruleParts.tsx` 的 `OfficialLink`（已带 `target="_blank"` 和 `rel="noopener noreferrer"`）。设计另建 `OFFICIAL_LINKS`（按完整网址）和 `ExternalLink`，两套判定并存；ESLint 限制只覆盖 `features/settings/**`，总览里的现有链接不受约束。设计还用了 `logErrorCode('EXTERNAL_LINK_BLOCKED')`，但 `ErrorCode` 联合类型里没有这个值。 | 写明是复用或迁移 `OfficialLink` 与 `isOfficialUrl`，还是并存及其理由；ESLint 限制扩到 `apps/web/src/**`（`ExternalLink` 文件本身除外）；在设计里加上 `ErrorCode` 新增 `EXTERNAL_LINK_BLOCKED`。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 3 节 规则核实的发布检查 | 上游 NFR13.9 要求每条规则记录核对人、核对日期、结果和依据的来源网址；第 10 节要求规则核对清单写下次核对时间。设计的"规则状态"表只有规则 id、状态、核对人、核对日期。V 表新增的"规则"列又说按"官方来源"一列推导，但 V11 的来源是"（产品决定 Q2）"，V1、V12 等行的来源横跨 PR 和入籍，推导规则对这几行不成立。 | 状态表补上来源网址和下次核对日期两列；V 表的"规则"列改为人工填写的值（`PR`、`入籍`、`两者`），测试只校验取值合法，不从来源推导。 | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 5 节 依赖许可证，第 15 节 | `scripts/licenses.mjs --check` 要加入 `npm run verify`，但 `.github/workflows/ci.yml` 是逐步列出每个检查、没有调用 `verify`，设计没说要在 CI 里加这一步。新的 `scripts/test/*.test.ts` 和 `scripts/lib/spdx.mjs` 也不在任何包的类型检查范围里（`npm run typecheck` 只跑各工作区）。 | 写明在 `ci.yml` 的 `audit:check` 之后加许可证检查步骤；说明 `scripts/` 下测试的类型检查和 ESLint 如何覆盖。 | Resolved (reviewer) |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/traceability.json > upstream_ids 和 coverage | 追溯文件只列了 `security-requirements.md` 的 9 个编号。`tech-stack-decisions.md` 的 NFR4.8、NFR5.8、NFR6.33、NFR6.34、NFR8.22、NFR9.7、NFR9.8、NFR10.9、NFR11.10、NFR14.8 在 `security-design.md` 第 9 至 15 节里已设计，但没有出现在追溯里，检查通过只是因为没有把它们当作上游。 | 把这十个编号加入 `upstream_ids` 和 `coverage`，目标指向对应小节（第 10、11、12、13、14、15 节）。 | Resolved (reviewer) |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 1 节 ESLint 一条 | `eslint.config.js` 里 `apps/web/src/**` 的 `no-restricted-syntax` 数组（`NO_INNER_HTML, ...WEB_CLOCK`）会整体替换前面的配置，文档没说新规则要追加进这个数组。只在别处新增一个配置块，规则会被覆盖或覆盖别人。 | 写明把 `target="_blank"` 的限制并入该数组，`OfficialLink.tsx` 单独设例外，并保留 `NO_INNER_HTML`。 | New |
| R-11 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-design/security-design.md > 第 4 节 scan-repo 一条 | `scan-repo.mjs` 只默认跳过 `aidlc/` 和 `.kiro/`，但 `sensitivePatterns.mjs` 和 `release-docs.test.ts`（含报错样例）自己会命中模式。 | 默认再跳过这两个文件，或在结果里列为已说明的命中。 | New |

> R-01 Reviewer note: 已改为持久化上下文（`launchPersistentContext`）保留 IndexedDB，`serviceWorkers: 'block'` 避开预缓存，每步先比对入口脚本哈希文件名确认运行的是目标构建，并写明核对的是数据格式回滚而不是 SW 更新过程。; Required action: 无

> R-02 Reviewer note: 已放弃单独给 Worker 降速：判定走"删除 `window.Worker` 后的主线程退回路径 + 4 倍降速"，Worker 路径仅作参考，并有路径标记和降速自检。; Required action: 无

> R-03 Reviewer note: 已给出 `common.disclaimer` 的中英全文、引导旧句替换、报告叠加、`planner.notGuaranteed` 的新中英文，白名单限定为 `reports.disclaimer` 和官方资料名称。; Required action: 无

> R-04 Reviewer note: 清单只写命令不写模式字面量，模式只在 `sensitivePatterns.mjs`。; Required action: 无

> R-05 Reviewer note: 改用 `addInitScript` 包装 `createObjectStore`（`restorePoints` 是版本 4 新建的表），不需要生产开关。; Required action: 无

> R-06 Reviewer note: 已写明复用 `OfficialLink`、`isOfficialUrl`，不新增错误代码，ESLint 范围扩到 `apps/web/src/**`。落地方式见 R-10。; Required action: 无

> R-07 Reviewer note: 状态表已含来源网址和下次核对日期两列；V 表"规则"列改人工填写，测试只校验取值。; Required action: 无

> R-08 Reviewer note: CI 新增"License check"步骤，`scripts/tsconfig.json` 并入 `typecheck`，ESLint 覆盖已说明。; Required action: 无

> R-09 Reviewer note: `upstream_ids` 和 `coverage` 已含 tech-stack-decisions 的 10 个编号，外加 NFR2.7。; Required action: 无

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability（主机重跑） | pass: true，gaps 为空，19 个编号 | 确认 R-09 已解决 |
| 源码核对（文案键、`PlannerProvider`、迁移版本 4、`eslint.config.js`、`ci.yml`、`package.json`） | 设计的现状描述与源码一致，发现 R-10、R-11 两处小缺口 | 不阻塞 |

### Summary

上一轮的三个 Major 和六个 Minor 都已在设计里解决，且我对着源码核对过依据。新增两个 Minor（ESLint 规则要并入既有数组、全仓扫描会命中自己的模式文件），没有 Critical 和 Major，开发者可以据此实现，判定 READY。
