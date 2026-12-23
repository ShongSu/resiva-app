## Review

**Verdict:** NOT-READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明没有给出 `Date for this review:` 一行，未填写
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/security-design.md > 第 3 节 `basis` 与 `STALE`；logical-components.md > 契约结构一行 | `STALE` 和 `basis` 是新增内容，但设计没有说明怎样写回契约和功能规格。现状：`packages/domain/src/contracts/common.ts` 的 `ISSUE_CODES` 没有 `DUPLICATE` 和 `STALE`；`functional-spec.md` 第 40 行写明"只新增一个细分代码 `DUPLICATE`"；第 125 至 144 行的 `TripChange` 拆分形状没有 `basis` 字段；第 144 行的写回清单也没有 `basis` 和 `STALE`。设计只说"`TripChange` 带着它"，没有给出 update 和 delete 两种形状里 `basis` 的类型和位置。设计也没有说 `STALE` 作为 `Issue` 返回时 `path` 填什么（`Issue.path` 是必填）。如果出行已被另一个窗口删除，返回 `NOT_FOUND` 还是 `STALE` 也没有定。 | 在 security-design.md 里列出写回清单：`contract-summary.md` C1 的 `TripChange`（update 和 delete 都加 `basis: string`）、`ISSUE_CODES` 加 `STALE`、`functional-spec.md` 第 40 行和第 144 行的清单。写明 `STALE` 的 `Issue.path`（例如 `['basis']`），并定出"出行已被删除"一律返回 `NOT_FOUND`，还是返回 `STALE`。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/security-design.md > 第 2 节 "抛出内部的回滚信号"；performance-design.md > 第 4 节 | "回滚信号"的做法与现有代码冲突，两处文字还互相矛盾。`householdFactsRepository.ts` 的 `write()` 用 `guardStorage` 包住事务，`guardStorage` 会把任何抛出的错误换成 `StorageFailure`。所以抛出的信号会变成 `StorageFailure`，而设计要求"方法返回 `Result` 错误（不是 `StorageFailure`）"。反过来，现有做法是事务体里校验失败时直接 `return err(...)`，Dexie 此时会提交事务，只因为失败发生在写入之前才不留半途数据。设计第 2 节既说"先校验所有参与人再写入"，又说"校验失败抛出回滚信号"，没有说明哪一种才是实际机制，也没有说明哪一类失败需要真正回滚。 | 二选一并写清楚。要么沿用"全部校验在第一次写入之前完成，失败直接 `return err`，不抛信号"，并说明只有写入阶段的意外错误才抛出并回滚（T3、T18）；要么写明自定义信号类，以及 `write()` 怎样识别它、转成 `Result`、不发 `DataChanged`。两种做法都要写明 `previewTripChange` 使用的只读事务。 | New |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 6 节 "沿用 `packages/ui` 的 Dialog（删除、提交进行中时 Esc 和关闭键禁用）"；security-design.md > 第 1 节 | 这条"复用"声明与 `packages/ui/src/components/dialog.tsx` 不符。现有 Dialog 只是 Radix Root 加 `DialogContent`。它没有任何"提交中禁止关闭"的机制：`DialogContent` 里内置的关闭按钮 `DialogPrimitive.Close` 始终可点，且没有 `disabled` 属性可传；没有 `onEscapeKeyDown`、`onInteractOutside` 的封装；点遮罩也会关闭。`apps/web` 中没有任何地方实现过这种行为。设计把它说成现成能力，`logical-components.md` 却没有列 `packages/ui` 的任何改动。"提交中不能中途关闭"是 NFR3.6、NFR8.4 的防护点（防重复提交和中途关闭），所以不能漏。 | 在 logical-components.md 增加 `packages/ui` Dialog 的改动：增加 `dismissible`（或 `busy`）属性，为 `true` 时对 `onEscapeKeyDown`、`onPointerDownOutside`、`onInteractOutside` 调用 `preventDefault`，并禁用内置关闭按钮。在设计里加对应的组件测试（提交中按 Esc、点遮罩、点关闭键都不关闭）。 | New |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/traceability.json > upstream_ids 和 coverage | traceability 漏掉了设计正文已经处理的六个上游 ID：`NFR4.3`（performance-design 第 6 节）、`NFR10.4`、`NFR13.3`、`NFR14.3`（第 8 节）、`NFR11.3`、`NFR11.4`（第 7 节）。它们都是 `tech-stack-decisions.md` 里的要求，但 `upstream_ids` 和 `coverage` 里都没有。另外两处状态不诚实：`NFR6.9` 标 `OK`，而设计只做结构、数值要到 U8 才能测出（应与 `NFR6.13` 一样标 `Deferred` 并写明 U8，或在目标里说明"结构在 U3、数值在 U8"）；`NFR5.2` 标 `N/A`，目标文字却写"已推迟到 U8"，这是 `Deferred`。 | 把这六个 ID 加进 `upstream_ids` 和 `coverage`，状态 `OK`，目标指向对应章节。把 `NFR5.2` 改为 `Deferred`（目标 `u8-release`）。给 `NFR6.9` 的目标写清"U3 只保证结构，数值在 U8 实测"，或改成 `Deferred`。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 2 节 "用 CSS 媒体查询切换……用 `window.matchMedia` 选择渲染" | 同一段里两种机制并存：说"用 CSS 媒体查询切换"，又说用 `matchMedia` 决定只渲染一份。两者不能同时成立（CSS 切换必须渲染两份）。`apps/web` 现有代码没有用过 `matchMedia`，jsdom 也没有它的实现，设计没有说明组件测试怎样在表格和卡片两种形态下运行（需要测试用的 `matchMedia` 模拟和一个测试辅助函数）。首屏第一次渲染的取值也没有说明。 | 删掉"CSS 媒体查询"一句，保留 `matchMedia`。写明一个 `useMediaQuery` 钩子：首次渲染就同步读取 `matchMedia`，订阅 `change` 事件，并在 `apps/web` 测试的 setup 里提供可切换的模拟。说明 360 px 和 1280 px 两种形态由 Playwright 覆盖，jsdom 组件测试用模拟切换。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 8 节 NFR13.3 | "不再留 `defaultNow` 例外"的范围不完整。`defaultNow` 目前还被 `packages/persistence/src/db.ts` 的 `openDatabase`（`ensureHousehold` 用）、`settingsRepository.ts` 和 `householdFactsRepository.ts` 使用。`main.tsx` 里 `openDatabase({ onVersionChange })` 并没有传 `now`。`packages/persistence/test/helpers.ts` 和 `infrastructure.test.ts` 也直接调用 `openDatabase({ name })`，依赖默认值。设计只提到仓储和 `main.tsx`，没有说 `openDatabase`、设置仓储和这些测试怎么改，如果照做，lint 会在这些位置报错，现有测试会因为没有 `now` 而失败。另外设计写的是"仓储构造函数接收"，实际接收方式是 `deps` 对象。 | 在设计里列出需要改的位置：`openDatabase` 的 `now` 改为必填（或保留默认时钟并只对这一处加有说明的 lint 例外）、`settingsRepository`、`main.tsx` 同时给 `openDatabase` 和 `createStorageServices` 传 `now`、persistence 测试辅助函数补上 `now`。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/security-design.md > 第 3 节 `basis` 指纹 | `basis` 靠出行的 `updatedAt` 反映目的、备注、目的地的变化，而 NFR13.3 要求测试传入固定时钟。如果测试用一个恒定的 `now()`，另一个连接只改目的或备注时，`updatedAt` 不变，指纹也不变，"预览后另一个连接改动，被 `STALE` 拒绝"的测试会漏判（现有测试辅助函数的 `now` 每次递增，所以目前不会暴露）。指纹的字段拼接也没有规定分隔方式。 | 要么在指纹里直接包含 `purpose`、`notes`、`destinations`，要么规定测试时钟必须每次调用递增，并在设计里写明。规定固定的分隔符（例如 JSON 数组序列化），避免字段边界歧义。 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 1 节 查询次数测试 | "用查询计数器断言批量查询次数不超过固定值"没有说明计数器怎么实现（fake-indexeddb 没有内置计数）。步骤 3 里 `bulkGet` 对已被删除、不存在的出行会返回 `undefined`，设计没有说明怎样处理；`planTripChange` 的 `context` 类型（其他出行的形状、是否排除本出行）也没有定义。 | 写明计数方式（例如对 `db.trips`、`db.tripParticipations` 的方法做 spy 并只统计读取调用），说明孤立参与记录的处理（跳过并只用 `logErrorCode`），并在 logical-components.md 里给出 `context` 的字段列表。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 代码核对：`packages/persistence/src/migrations/index.ts` | `tripParticipations: 'id, tripId, profileId'`，两个索引都存在 | `listTrips` 的第 1、3 步（`profileId` 索引、`tripId` 的 `anyOf`）可以按设计实现；`'all'` 只能全表读取，设计已承认 |
| 代码核对：`packages/domain/src/contracts/entities.ts` | `TripSchema` 有 `updatedAt`（`DateTimeSchema`） | `basis` 可以使用 `updatedAt`，但见上面关于固定时钟的 Minor |
| 代码核对：`common.ts` 的 `ISSUE_CODES` | 没有 `DUPLICATE`、`STALE` | 两个都是待写回项；`DUPLICATE` 在功能规格里已登记，`STALE` 没有（Major 1） |
| 代码核对：`packages/ui/src/components/dialog.tsx`、`apps/web/src` | 没有 Esc 或遮罩或关闭键禁用的机制，没有 `matchMedia` 用法 | Major 3 和 Minor（matchMedia）成立 |
| 代码核对：`eslint.config.js` | persistence 目前只限制导入，没有 `Date` 限制 | NFR13.3 的 lint 扩展需要新增规则，并且要处理现有的 `defaultNow` 使用点 |
| 边界检查：`planTripChange` 放在 `packages/domain` | 通过：设计把"每人其他出行、已归档的人、`today`"作为参数传入，domain 不访问存储 | 不违反 NFR10.4；只需要补上 `context` 类型（Minor） |
| 追溯检查：`traceability.json` | 缺 `NFR4.3`、`NFR10.4`、`NFR11.3`、`NFR11.4`、`NFR13.3`、`NFR14.3`；`NFR5.2` 状态不实 | Major 4 |

### Summary

存储层的执行计划本身可以实现（索引和 `updatedAt` 都存在，domain 边界没有被破坏）。但 `STALE` 与 `basis` 没有写回计划、回滚机制与现有 `guardStorage` 冲突、Dialog "提交中禁止关闭"是不存在的能力、traceability 漏了六个上游 ID，共四个 Major，超过两个，所以是 NOT-READY。
