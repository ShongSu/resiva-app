## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明里没有 `Date for this review:` 这一行，未填写日期
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/infrastructure-specification.md > Shared Infrastructure（第一行，U7 的访问边界） | 规格写 U7 导入"复用 `saveTrip` 的校验"。但 U7 要求"确认后整体写入"，而 `saveTrip` 每次调用各开一个 Dexie 事务，逐条调用 `saveTrip` 无法做到整批要么全成功要么全不生效（上游 NFR8）。另外 `planTripChange` 的 `context.otherParticipationsByProfile` 来自存储里已有的数据，导入文件内部各行之间的重叠检查没有入口。规格只说明了"只能经 `packages/persistence` 访问"，没有给 U7 一个可用的接口。 | 在规格里补充 U3 为 U7 预留的接口：一个只校验不写入的入口，以及一个在同一个事务里写入多条出行的入口（事务范围包括 `people`、`trips`、`tripParticipations`）。同时说明批内重叠检查如何把同批其他行当作 `otherParticipationsByProfile` 传入。若决定留给 U7 自己设计，则在这里明确写出这一点和理由。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/traceability.json > coverage 中 NFR8.4、NFR2.12、NFR6.12、NFR10.4 四行的 target | 四个 target 指向的内容在被引用的文件里不存在。NFR8.4 指向"infrastructure-specification.md IndexedDB 事务"，但规格没有任何事务内容，只讲了 `listTrips` 的索引用法。NFR2.12 指向"共享资源：planTripChange 的归档检查"，但共享资源表没有提归档检查。NFR6.12 指向"索引查询"，但规格只覆盖 `listTrips`，没有 `previewTripChange` 按 `tripId`、`profileId` 索引取数。NFR10.4 指向 cicd-pipeline.md 第 1 节"沿用 CI lint 边界规则"，第 1 节没有这句话。 | 在规格里补上三段内容：写方法在 `trips`、`tripParticipations`、`people` 范围内的单个 `rw` 事务；归档检查只针对新加入的参与人；`previewTripChange` 是只读事务并按索引取数。在 cicd-pipeline.md 第 1 节补上 lint 边界规则仍由 `npm run lint` 执行。也可以把四行的 target 改到确实有内容的位置。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/monitoring-design.md > Metrics & KPIs（代码行覆盖率行）；infrastructure-specification.md > 代码侧的配置改动（vitest.config.ts 行） | 已核对：安装的 vitest 是 5.1.2，`coverage.thresholds` 的类型定义支持按 glob 设置 `lines` 等阈值，`packages/domain/src/**` 与现有 `coverage.include`（`packages/*/src/**`）一致，该门槛可以强制执行。当前 `packages/domain/src` 的行覆盖率约 98.5%（取自仓库里已有的 `coverage/coverage-summary.json`），有余量。但文档写"全局 ≥ 80%；domain ≥ 95%"，没有说明 Vitest 对匹配到 glob 的文件改用 glob 阈值，全局 80% 实际只约束其余文件。 | 在 monitoring-design.md 里写明"全局 80% 针对 domain 以外的文件，domain 单独按 95%"。代码生成时故意把一个 domain 文件的覆盖率降到 95% 以下，确认 CI 会失败。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/infrastructure-specification.md > 代码侧的配置改动（eslint.config.js 行） | 现状已核对：`packages/persistence/src` 里只有 `db.ts` 的 `defaultNow` 含 `new Date()`，所以扩展规则可行。但规格没有写三件事：（1）必须同时删除 `defaultNow` 并让 `householdFactsRepository.ts`、`settingsRepository.ts`、`openDatabase` 改为必须传入 `now`，否则新规则会让 lint 失败（nfr-design 第 8 节写了，规格没有）；（2）`eslint.config.js` 里 persistence 的新块如果设置 `no-restricted-syntax`，会整体覆盖基础块里的 `NO_INNER_HTML`，需要把它一并带上；（3）persistence 不应带入 domain 的 `Math.random` 禁令，除非确认不会误伤。 | 规格补一句这几点，并让 NFR13.3 的 target 同时指向这项源码改动。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/cicd-pipeline.md > 3. 性能数值的测量 | NFR6.9、NFR6.10 的测量脚本没有写放在哪里。`apps/web/playwright.config.ts` 的 `testDir` 是 `./e2e`，凡是放在 `apps/web/e2e` 的 `*.spec.ts` 都会被 CI 里的 `npm run test:e2e` 跑到，带 4 倍 CPU 降速和时间断言就会让 `verify` 变慢或不稳定。降速还需要 CDP，只适用于 Chromium。 | 写明脚本的位置（例如不在 `e2e` 目录下，单独的 npm 脚本），以及它不属于 `npm run verify`。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/traceability.json > NFR6.9、NFR6.13 的 Deferred 记录 | 推迟到 `u8-release` 与 U1、U2 的做法一致。但 `inception/units-generation/unit-of-work.md` 里 U8 的"负责"清单没有出行页性能实测、分页或虚拟滚动，也没有 NFR5.2。nfr-requirements 说"U8 的交付计划要列入这一项"，本阶段没有说明谁来记录、记在哪里。同时上游列表里没有带上 nfr-design 里已标 Deferred 的 NFR5.2。 | 写明推迟项由哪个后续文件登记，例如 U8 的交付计划或一次 unit-of-work 更新。同时把 NFR5.2 作为已推迟项列入 upstream_ids。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/traceability.json > NFR8.5 一行 | 状态是 N/A，但 target 里又写了"测试见 monitoring-design.md"，monitoring-design.md 里确有预览与实际一致的测试行。N/A 与有对应检查互相矛盾。 | 改为 OK，target 指向 monitoring-design.md 的对应行。 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/cicd-pipeline.md > 4. 发布注意（回滚方式） | 索引和版本号确实不变：`packages/persistence/src/migrations/index.ts` 里 `trips` 是 `id`，`tripParticipations` 是 `id, tripId, profileId`，版本号为 2，`listTrips` 不需要改表结构。存储的 `returnDate` 在 U1 就已可为 `null`，`ongoing` 也已存在。但"数据不受影响"不够准确：U3 之后 `destinations` 里存的是国家代码，回滚到 U1 或 U2 的代码时界面会把代码当自由文本显示。另外 U3 之后 U5 到 U7 的单元可能又写入新内容，这时单独回滚 U3 就不是纯代码回滚了。 | 写明回滚后国家代码会按原文显示，以及回滚只在 U3 之后没有新单元写数据的时候成立。 | New |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/infrastructure-design/cicd-pipeline.md > 1. 不变的部分 | 已核对：`.github/workflows/ci.yml` 通过 `npm run lint`、`npm run test:coverage`、`npm run test:e2e` 执行检查，`eslint.config.js` 和 `vitest.config.ts` 的改动自然被带入，说法"`ci.yml` 不改"成立。`npm run verify` 与 CI 步骤一致。没有估算新增 1,000 次出行、10 人的存储测试和三个视口的端到端测试会增加多少 CI 时间，当前超时是 20 分钟。 | 代码生成后记录一次实际耗时；接近超时时再调整。不需要现在改设计。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 核对 `vitest` 5.1.2 的 `coverage.thresholds` 类型 | 支持 `[glob: string]` 键，值可含 `lines` | 95% 的 domain 门槛可以强制执行 |
| 核对 `coverage/coverage-summary.json` | `packages/domain/src` 行覆盖约 98.5% | 现状满足 95%，U3 新增代码需保持 |
| 核对 `packages/persistence/src/migrations/index.ts` | `tripParticipations: 'id, tripId, profileId'`，版本 2 | `listTrips` 不需要改表结构，规格成立 |
| 搜索 `new Date`、`Date.now`、`defaultNow`（persistence、web、domain 的 src） | 只有 `db.ts`、两个仓储文件使用 `defaultNow`，`apps/web/src/lib/today.ts` 有一处默认参数 `new Date()` | 扩展 ESLint 规则可行，但需要同时删除 `defaultNow`；`today.ts` 在 web 里，不受 persistence 规则影响 |
| 核对 `.github/workflows/ci.yml` 与 `package.json` 的 `verify` | 步骤一致，只跑两个 Chromium 项目 | "`ci.yml` 不改"成立 |
| 核对 `apps/web/vite.config.ts` 的 workbox `globPatterns` | `**/*.{js,css,html,...}` | 新文件自动进入预缓存，说法成立 |

### Summary

没有 Critical，Major 两项（U7 的批量写入接口缺失；追溯文件里四处引用指向不存在的内容），按规则（Critical 为零、Major 不超过 2）判为 READY。建议在进入代码生成前先补上这两项，其余 Minor 可在代码生成计划里处理。
